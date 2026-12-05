"""Single-video yt-dlp adapter. No business state or credentials on disk; diagnostics are bounded and sanitized."""
import functools
import http.client
import math
import os
import re
import socket
import sys
from datetime import date
from http.cookiejar import Cookie
from pathlib import Path
from urllib.parse import parse_qs, urlsplit, urlunsplit

from yt_dlp import YoutubeDL
from yt_dlp.globals import plugin_dirs
from yt_dlp.utils import DownloadError, ContentTooShortError, PostProcessingError
from yt_dlp.networking.exceptions import RequestError, HTTPError, IncompleteRead
from yt_dlp.networking import Request
from yt_dlp.version import __version__

from network import GuardedRH, TargetError, MediaRangeError, validate_client_hints, validate_browser_environment
from cookie_scope import scoped_jar
from diagnostics import sanitize_diagnostic
from douyin import DouyinIE, video_id as douyin_video_id
from local_tools import installed_tool, javascript_runtime
import runtime_dependencies
import local_cover
import local_video
import keyframes
import audio_excerpt
import transcription
import author_profile
import douyin_cover
import media_album
import xiaohongshu
import weixin_channels
import bilibili

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vendor/dtk/upstream/src'))
import dtk_adapter
from video_formats import select_format, public_formats
from dtk.core.errors import DtkError

ENGINE_VERSION = '0.18.5'
PROTOCOL_VERSION = 3
YTDLP_VERSION = '2026.11.23'
DEFAULT_UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
              '(KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Edg/150.0.0.0')

# Disable discovery before constructing any YoutubeDL or extractor instance.
plugin_dirs.value = []


class EngineError(Exception):
    def __init__(self, code, stage='engine', diagnostic=None):
        super().__init__(code)
        self.code, self.stage = code, stage
        self.diagnostic = diagnostic


def error_code(error=None, message=''):
    pending, chain, seen = [error], [], set()
    while pending:
        item = pending.pop()
        if not isinstance(item, BaseException) or id(item) in seen:
            continue
        seen.add(id(item))
        chain.append(item)
        pending.extend([getattr(item, 'cause', None), item.__cause__, item.__context__])
        exc_info = getattr(item, 'exc_info', None)
        if isinstance(exc_info, tuple) and len(exc_info) == 3:
            pending.append(exc_info[1])
    for item in chain:
        if isinstance(item, (EngineError, TargetError)):
            return item.code
        if isinstance(item, MediaRangeError):
            return 'INCOMPLETE_MEDIA'
    for item in chain:
        if isinstance(item, HTTPError):
            return {401: 'ACCESS_DENIED', 403: 'ACCESS_DENIED', 404: 'NOT_FOUND',
                    429: 'RISK_CONTROL'}.get(item.status, 'NETWORK_ERROR')
        if isinstance(item, (IncompleteRead, http.client.IncompleteRead, ContentTooShortError)):
            return 'INCOMPLETE_MEDIA'
        if isinstance(item, (TimeoutError, socket.timeout)):
            return 'TIMEOUT'
        if isinstance(item, PostProcessingError):
            return 'MEDIA_MERGE_FAILED'
    if any(isinstance(item, RequestError) for item in chain):
        return 'NETWORK_ERROR'
    # yt-dlp sometimes discards the exception after exhausting its native retries.
    # Require an HTTP label and bounded three-digit code, never arbitrary digits.
    lower = (message or str(error or '')).lower()
    status = re.search(r'\bhttp(?:\s+error|\s+status(?:\s+code)?)?[:\s]+(401|403|404|429|500|502|503|504)\b', lower)
    if status:
        return {401: 'ACCESS_DENIED', 403: 'ACCESS_DENIED', 404: 'NOT_FOUND',
                429: 'RISK_CONTROL'}.get(int(status[1]), 'NETWORK_ERROR')
    if re.search(r'\b\d+ bytes read, \d+ more expected\b', lower):
        return 'INCOMPLETE_MEDIA'
    for words, code in ((('risk_control',), 'RISK_CONTROL'),
                        (('network_target_rejected',), 'INVALID_INPUT'),
                        (('requested format is not available',), 'FORMAT_UNAVAILABLE'),
                        (('fresh cookies', 'sign in', 'login required', 'uifid cookie is required'), 'ACCESS_DENIED'),
                        (('not found',), 'NOT_FOUND'), (('timed out', 'timeout'), 'TIMEOUT'),
                        (('incomplete', 'content too short'), 'INCOMPLETE_MEDIA'),
                        (('unable to download', 'connection', 'name resolution'), 'NETWORK_ERROR'),
                        (('no video formats',), 'UNSUPPORTED_CONTENT')):
        if any(word in lower for word in words):
            return code
    return 'UPSTREAM_CHANGED'


class SafeLogger:
    def __init__(self, params=None):
        self.code = 'UPSTREAM_CHANGED'
        self.params = params
        self.messages = []

    @property
    def diagnostic(self):
        return '\n'.join(self.messages)[-4096:] or None

    def debug(self, message, **kwargs):
        pass

    info = debug
    def warning(self, message, **kwargs):
        if text := sanitize_diagnostic(message, self.params):
            self.messages.append(text)
            self.messages = self.messages[-8:]

    def error(self, message, **kwargs):
        self.code = error_code(sys.exception(), message)
        self.warning(message)


def progress_number(value, maximum, *, integer=False, positive=False):
    if (type(value) not in (int, float) or not math.isfinite(value)
            or value < (1 if positive else 0) or value > maximum or (integer and value != int(value))):
        return None
    return int(value) if integer else value


class DownloadProgress:
    """Per-operation stream counters. Finished hooks describe streams, never the task."""
    def __init__(self, emit):
        self.emit, self.streams, self.merging = emit, {}, False

    def prepare(self, info):
        for fmt in info.get('requested_formats') or [info]:
            self.streams[str(fmt.get('format_id') or '')] = dict(count=0,
                total=progress_number(fmt.get('filesize'), 2**53 - 1, integer=True, positive=True),
                estimate=progress_number(fmt.get('filesize_approx'), 2**53 - 1, integer=True, positive=True))

    @property
    def transferred(self):
        return sum(s['count'] for s in self.streams.values())

    def __call__(self, data):
        if data.get('status') not in ('downloading', 'finished'):
            return
        key = str((data.get('info_dict') or {}).get('format_id') or '')
        if key not in self.streams:
            if len(self.streams) != 1:
                raise EngineError('ENGINE_PROTOCOL_ERROR', 'progress_stream')
            key = next(iter(self.streams))
        stream = self.streams[key]
        count = progress_number(data.get('downloaded_bytes'), 2**53 - 1, integer=True)
        if count is None:
            raise EngineError('ENGINE_PROTOCOL_ERROR', 'progress_bytes')
        stream['count'] = max(count, stream['count'])
        total = progress_number(data.get('total_bytes'), 2**53 - 1, integer=True, positive=True)
        estimate = progress_number(data.get('total_bytes_estimate'), 2**53 - 1, integer=True, positive=True)
        stream['total'] = total or stream['total']
        stream['estimate'] = estimate or stream['estimate']
        if stream['total'] is not None and stream['count'] > stream['total']:
            raise EngineError('INCOMPLETE_MEDIA', 'progress_bytes')
        totals = [s['total'] for s in self.streams.values()]
        estimates = [s['total'] or s['estimate'] for s in self.streams.values()]
        total = sum(totals) if all(totals) else None
        estimate = sum(estimates) if total is None and all(estimates) else None
        speed = progress_number(data.get('speed'), 10**12)
        eta = progress_number(data.get('eta'), 7 * 86400)
        if len(self.streams) > 1:
            eta = (max(0, (total or estimate) - self.transferred) / speed
                   if (total or estimate) and speed else None)
            eta = progress_number(eta, 7 * 86400)
        self.emit('progress', downloaded_bytes=self.transferred, total_bytes=total,
                  total_bytes_estimate=estimate, speed_bps=speed, eta_seconds=eta)

    def postprocess(self, data):
        if data.get('postprocessor') == 'Merger' and data.get('status') == 'started' and not self.merging:
            self.merging = True
            self.emit('progress', downloaded_bytes=self.transferred, total_bytes=None,
                      total_bytes_estimate=None, speed_bps=None, eta_seconds=None, phase='merging')


def http_chunk_size(profile=None, platform=None):
    # A saved YouTube mode takes precedence over the legacy probe override.
    # None preserves per-stream extractor defaults; zero explicitly clears them.
    if profile is not None and 'http_chunk_size' in profile:
        value = profile['http_chunk_size']
        if (platform != 'youtube' or value is not None and
                (type(value) is not int or value != 0 and
                 (not 1048576 <= value <= 1073741824 or value % 1048576))):
            raise EngineError('CONFIG_INVALID', 'http_chunk_size')
        return value
    # Deployment/test override. Unset preserves extractor defaults (including YouTube chunks).
    value = os.environ.get('YINGQU_HTTP_CHUNK_SIZE', '0')
    if value not in ('0', '10485760'):
        raise EngineError('CONFIG_INVALID', 'http_chunk_size')
    return int(value)


def parse_input(text):
    if not isinstance(text, str):
        raise EngineError('INVALID_INPUT', 'input')
    urls = re.findall(r'https?://[^\s<>"\u3000]+', text)
    if len(urls) != 1:
        raise EngineError('INVALID_INPUT', 'input')
    url = urls[0].rstrip('.,;!?，。；！）》)')
    try:
        parts = urlsplit(url)
        if parts.username or parts.password or parts.port not in (None, 80 if parts.scheme == 'http' else 443):
            raise ValueError()
        host = parts.hostname
        if host == 'weixin.qq.com':
            try:
                return 'weixin', weixin_channels.canonical_share(parts), False
            except weixin_channels.WeixinError as error:
                raise EngineError(str(error), 'input') from None
        if host in (*xiaohongshu.NOTE_HOSTS, *xiaohongshu.SHORT_HOSTS):
            return xiaohongshu.parse_link(parts)
        if host in (*bilibili.HOSTS, 'b23.tv'):
            return bilibili.parse_link(parts)
        if video_id := douyin_video_id(parts):
            return 'douyin', 'https://www.douyin.com/video/' + video_id, False
        platform = ('douyin' if host in ('douyin.com', 'www.douyin.com', 'v.douyin.com')
                    else 'tiktok' if host in ('www.tiktok.com', 'tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com')
                    else None)
        if not platform:
            if host in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'):
                video_id = (parts.path.strip('/') if host == 'youtu.be' else
                            parse_qs(parts.query).get('v', [''])[0] if parts.path == '/watch' else
                            parts.path.rstrip('/').split('/')[-1] if re.fullmatch(r'/(?:shorts|embed)/[^/]+/?', parts.path) else '')
                if not re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id):
                    raise EngineError('UNSUPPORTED_CONTENT', 'input')
                return 'youtube', 'https://www.youtube.com/watch?v=' + video_id, False
            raise EngineError('UNSUPPORTED_PLATFORM', 'input')
        short = host in ('v.douyin.com', 'vt.tiktok.com', 'vm.tiktok.com')
        pattern = r'/[A-Za-z0-9_-]+/?' if short else (
            r'/(?:video|note)/\d+/?' if platform == 'douyin' else r'/@[\w.-]+/(?:video|photo)/\d+/?')
        if not re.fullmatch(pattern, parts.path):
            raise EngineError('UNSUPPORTED_CONTENT', 'input')
        # Share tracking query is unnecessary for single-video identity.
        host = 'www.' + platform + '.com' if not short else host
        return platform, urlunsplit(('https', host, parts.path, '', '')), short
    except ValueError:
        raise EngineError('INVALID_INPUT', 'input') from None


def profile_config(profile, *, defer_cookie=False):
    if not isinstance(profile, dict) or set(profile) - {'cookie', 'user_agent', 'proxy', 'http_chunk_size', 'login_session', 'client_hints', 'browser_environment'}:
        raise EngineError('CONFIG_INVALID', 'config')
    ua, cookie, proxy = profile.get('user_agent', DEFAULT_UA), profile.get('cookie', ''), profile.get('proxy')
    try:
        validate_client_hints(profile.get('client_hints', {}))
        validate_browser_environment(profile.get('browser_environment', {}))
    except ValueError:
        raise EngineError('CONFIG_INVALID', 'config') from None
    if (not isinstance(ua, str) or not ua or not isinstance(cookie, str)
            or type(profile.get('login_session', False)) is not bool
            or any(c in ua for c in '\r\n')):
        raise EngineError('CONFIG_INVALID', 'config')
    if proxy is not None:
        try:
            p = urlsplit(proxy)
            if (p.scheme not in ('http', 'socks5') or not p.hostname or not p.port
                    or p.path not in ('', '/') or p.query or p.fragment):
                raise ValueError()
        except (ValueError, TypeError, AttributeError):
            raise EngineError('CONFIG_INVALID', 'config') from None
    return ua, cookie if defer_cookie else parse_cookie_header(cookie), proxy


def parse_cookie_header(cookie):
    if any(c in cookie for c in '\r\n'):
        raise EngineError('CONFIG_INVALID', 'config')
    cookies = {}
    for item in cookie.split(';'):
        if not item.strip():
            continue
        name, sep, value = item.strip().partition('=')
        if not sep or not re.fullmatch(r"[!#$%&'*+.^_`|~0-9A-Za-z-]+", name):
            raise EngineError('CONFIG_INVALID', 'config')
        cookies[name] = value
    return cookies


def add_cookies(jar, cookies, platform, *, login_session=False):
    # Bilibili authentication is also required by api.bilibili.com.
    scoped_login = login_session and platform != 'bilibili'
    domain = ('www.' if scoped_login else '.') + platform + '.com'
    for name, value in cookies.items():
        jar.set_cookie(Cookie(0, name, value, None, False, domain, not scoped_login,
                             not scoped_login, '/', True, True, None, True, None, None, {}))


def cover_url(info):
    # Prefer Douyin's designed cover, then the existing resolution/origin ordering.
    candidates = [t for t in info.get('thumbnails', []) if isinstance(t, dict)
                  and isinstance(t.get('url'), str) and urlsplit(t['url']).scheme == 'https']
    if candidates:
        return max(enumerate(candidates), key=lambda item: (
            item[1].get('id') == 'cover_original_scale',
            (item[1].get('width') or 0) * (item[1].get('height') or 0),
            str(item[1].get('id', '')).startswith(('origin_cover', 'originCover')),
            item[1].get('preference') or 0, item[0]))[1]['url']
    url = info.get('thumbnail')
    return url if isinstance(url, str) and urlsplit(url).scheme == 'https' else None


def read_cover(ydl, url, *, optional=False):
    try:
        # Goes through the same guarded transport, proxy, cookies and timeout as the video.
        request = Request(url, extensions={'timeout': 5}) if optional else url
        with ydl.urlopen(request) as response:
            body = response.read(10 * 1024 * 1024 + 1)
        valid = (body.startswith(b'\xff\xd8\xff') or body.startswith(b'\x89PNG\r\n\x1a\n')
                 or (body.startswith(b'RIFF') and body[8:12] == b'WEBP'))
        if not valid or len(body) > 10 * 1024 * 1024:
            return None
        return body
    except (OSError, RequestError, TargetError, DownloadError):
        return None


def download_cover(ydl, info, stage):
    url = cover_url(info)
    body = read_cover(ydl, url) if url else None
    if body is None:
        return dict(cover_error='COVER_UNAVAILABLE')
    candidates = [candidate for candidate in info.get('_yingqu_douyin_covers', []) if candidate != url]
    if candidates:
        body = douyin_cover.upgrade(body, candidates, lambda candidate: read_cover(ydl, candidate, optional=True))
    try:
        partial = stage / 'cover.part'
        partial.write_bytes(body)
        partial.rename(stage / 'cover')
        return dict(cover_filename='cover', cover_bytes=len(body))
    except (OSError, RequestError, TargetError, DownloadError):
        return dict(cover_error='COVER_UNAVAILABLE')


def publication_metadata(info):
    for timestamp_key, date_key in (('release_timestamp', 'release_date'), ('timestamp', 'upload_date')):
        timestamp = info.get(timestamp_key)
        if type(timestamp) is int and 0 < timestamp <= 253_402_300_799:
            return {'published_at': timestamp}
        value = info.get(date_key)
        if isinstance(value, str) and re.fullmatch(r'[0-9]{8}', value):
            try:
                return {'published_date': date.fromisoformat(value).isoformat()}
            except ValueError:
                pass
    return {}


def metadata(info, platform):
    video_id = info.get('id')
    id_pattern = {'bilibili': bilibili.VIDEO_ID + r'_p[1-9][0-9]{0,3}', 'youtube': r'[A-Za-z0-9_-]{11}', 'xiaohongshu': r'[0-9a-f]{24}',
                  'weixin': r'[0-9a-f]{64}'}
    if (info.get('_type', 'video') != 'video' or info.get('is_live') or info.get('live_status') == 'is_live'
            or not isinstance(video_id, str) or not re.fullmatch(
                id_pattern.get(platform, r'\d{1,30}'), video_id)):
        raise EngineError('UNSUPPORTED_CONTENT', 'detail')
    canonical = info.get('webpage_url')
    actual, canonical, short = parse_input(canonical)
    if (actual != platform or short or (platform != 'weixin'
            and input_identity(platform, canonical, 'auto', canonical)['video_id'] != video_id)):
        raise EngineError('UPSTREAM_CHANGED', 'detail')
    duration = info.get('duration')
    duration_ms = (round(duration * 1000) if isinstance(duration, (float, int))
                   and math.isfinite(duration) and duration >= 0 else None)
    cover = cover_url(info) if platform not in ('xiaohongshu', 'weixin') else None
    selected = {}
    for field in ('width', 'height', 'filesize', 'filesize_approx'):
        value = info.get(field)
        valid = (type(value) in (int, float) and math.isfinite(value) and value > 0
                 and (field == 'filesize_approx' or value == int(value)))
        selected[field] = max(1, round(value)) if valid else None
    return dict(platform=platform, video_id=video_id, canonical_url=canonical,
                title=info.get('title'), description=info.get('description'), author=info.get('uploader'), cover_url=cover,
                author_profile=author_profile.metadata(info, platform),
                duration_ms=duration_ms, resolver='yt-dlp', kind='video',
                formats=public_formats(info, platform in ('youtube', 'bilibili')), selected_format_id=info.get('_yingqu_format_id'),
                **selected, **publication_metadata(info))


def input_identity(platform, url, resolver, source_url):
    if resolver not in ('auto', 'yt-dlp', 'dtk'):
        raise EngineError('CONFIG_INVALID', 'resolver')
    album = '/note/' in url or '/photo/' in url
    actual = 'dtk' if resolver == 'dtk' or (resolver == 'auto' and album) else 'yt-dlp'
    if platform in ('youtube', 'xiaohongshu', 'bilibili') and actual != 'yt-dlp':
        raise EngineError('UNSUPPORTED_CONTENT', 'resolver')
    if actual == 'yt-dlp' and album:
        raise EngineError('UNSUPPORTED_CONTENT', 'resolver')
    parts = urlsplit(url)
    video_id = parse_qs(parts.query)['v'][0] if platform == 'youtube' else parts.path.rstrip('/').rsplit('/', 1)[-1]
    if platform == 'bilibili':
        video_id = bilibili.identity(url)
    return dict(platform=platform, video_id=video_id, canonical_url=url,
                kind='image_album' if album else 'video', resolver=actual, source_url=source_url)


def operate_weixin(method, params, emit, phase, url, ua, cookies, proxy, preview, stage, expected):
    import local_media
    logger = SafeLogger(params)
    downloading = method == 'download_video'
    progress = DownloadProgress(emit)
    options = dict(proxy=proxy or '', http_headers={'User-Agent': ua}, logger=logger,
                   quiet=True, noprogress=True, cachedir=False, allowed_extractors=[],
                   outtmpl=str(stage / 'video.%(ext)s') if stage else 'unused.%(ext)s',
                   overwrites=False, continuedl=False, socket_timeout=30, retries=1,
                   progress_hooks=[progress] if downloading else [], fixup='never',
                   postprocessors=[], js_runtimes={}, remote_components=set())
    try:
        if downloading and not installed_tool('ffprobe'):
            raise EngineError('FFPROBE_UNAVAILABLE', 'media_validation')
        ffmpeg = installed_tool('ffmpeg') if downloading else None
        if downloading and not ffmpeg:
            raise EngineError('FFMPEG_UNAVAILABLE', 'media_validation')
        for attempt in range(2 if downloading else 1):
            phase('resolving_link' if method == 'identify_input' else 'fetching_metadata')
            hints = params.get('profiles', {}).get('weixin', {}).get('client_hints', {})
            info = weixin_channels.resolve(url, ua, cookies, proxy, logger, **({'client_hints': hints} if hints else {}))
            identity = dict(platform='weixin', video_id=info['id'], canonical_url=url,
                            kind='video', resolver='weixin', source_url=url)
            if method == 'identify_input':
                emit('identified', result=identity)
                return
            if downloading and (info['id'] != expected['video_id'] or expected.get('kind', 'video') != 'video'):
                raise EngineError('UPSTREAM_CHANGED', 'identity')
            phase('selecting_formats')
            fmt = next(select_format(info, params.get('format_id'))) if downloading else None
            with YoutubeDL(options) as ydl:
                ydl._request_director = ydl.build_request_director(
                    [functools.partial(GuardedRH, platform='weixin-media')])
                if not downloading and preview:
                    weixin_channels.probe_media_metadata(ydl, info['formats'], installed_tool('ffprobe'))
                if not downloading:
                    fmt = next(select_format(info, params.get('format_id')))
                selected = {**info, **fmt, 'title': info.get('title') or '微信视频号作品'}
                if not downloading:
                    result = metadata(selected, 'weixin') | identity
                    if preview:
                        phase('loading_preview')
                        result.update(download_cover(ydl, info, preview))
                        if avatar := author_profile.avatar_url(ydl, info, 'weixin'):
                            phase('loading_author')
                            with YoutubeDL(options) as avatar_ydl:
                                avatar_ydl._request_director = avatar_ydl.build_request_director(
                                    [functools.partial(GuardedRH, platform='weixin-avatar')])
                                result.update(author_profile.download_avatar(avatar_ydl, avatar, preview))
                    emit('resolved', result=result)
                    return
                progress.prepare(selected)
                try:
                    ydl.process_info(selected)
                except (DownloadError, HTTPError) as error:
                    if error_code(error) != 'ACCESS_DENIED' and logger.code != 'ACCESS_DENIED':
                        raise
                    # CDN rejected the signed address; refresh once before surfacing failure.
                    if attempt or progress.transferred:
                        raise EngineError('WEIXIN_MEDIA_EXPIRED', 'download') from None
                    for name in ('video.mp4', 'video.mp4.part'):
                        (stage / name).unlink(missing_ok=True)
                    logger.code = 'UPSTREAM_CHANGED'
                    continue
                file = Path(ydl.prepare_filename(selected))
                if file.parent != stage or file.is_symlink() or not file.is_file() or not file.stat().st_size:
                    raise EngineError('IO_ERROR', 'output')
                try:
                    media = local_media.probe({'source': str(file), 'validate_mp4': True,
                                               'expected_codec': fmt.get('vcodec')})
                    size = file.stat().st_size
                    local_media.validate_download(file, ffmpeg, lambda: emit(
                        'progress', downloaded_bytes=size, total_bytes=size))
                except local_media.MediaInfoError as error:
                    raise EngineError(str(error), 'media_validation') from None
                emit('download_finished', platform='weixin', video_id=info['id'], filename=file.name,
                     bytes=size, container='mp4', format_id=fmt['_yingqu_format_id'],
                     width=media['width'], height=media['height'], **download_cover(ydl, info, stage))
                return
    except weixin_channels.WeixinError as error:
        raise EngineError(str(error), 'weixin') from None
    except (DownloadError, RequestError, TargetError, OSError) as error:
        code = error_code(error)
        if isinstance(error, DownloadError) and code == 'UPSTREAM_CHANGED':
            code = logger.code
        raise EngineError(code, 'weixin', logger.diagnostic) from None


def operate(method, params, emit):
    if not isinstance(params, dict):
        raise EngineError('ENGINE_PROTOCOL_ERROR', 'protocol')
    if method in ('identify_douyin_link', 'scan_author_posts'):
        import douyin_author
        operation = douyin_author.identify_link if method == 'identify_douyin_link' else douyin_author.scan
        operation(params, emit)
        return
    try:
        runtime_dependencies.configure(params.get('runtime_directory'), params.get('runtime_fallback_directories'))
        if method == 'get_audio_excerpt':
            emit('audio_excerpt', **audio_excerpt.extract(params))
            return
        if method == 'extract_keyframes':
            emit('keyframes_extracted', **keyframes.extract(params, emit))
            return
        if method == 'probe_local_video':
            emit('local_video_probed', **local_video.probe(params))
            return
        if method == 'transcribe_video':
            emit('transcribed', **transcription.transcribe(params, emit))
            return
        if method == 'probe_video':
            import local_media
            try:
                emit('video_metadata', **local_media.probe(params))
            except local_media.MediaInfoError as error:
                raise EngineError(str(error), 'media_metadata') from None
            return
        if method == 'extract_cover':
            emit('cover_extracted', **local_cover.extract(params))
            return
        if method in ('check_dependencies', 'install_dependency'):
            result = (runtime_dependencies.status() if method == 'check_dependencies' else
                      runtime_dependencies.install(params.get('tool'), params.get('staging_dir'), emit, params.get('variant')))
            emit('dependencies', result=result)
            return
    except transcription.TranscriptionError as error:
        raise EngineError(str(error), 'transcription') from None
    except keyframes.KeyframeError as error:
        raise EngineError(str(error), 'keyframes') from None
    except audio_excerpt.AudioError as error:
        raise EngineError(str(error), 'audio') from None
    except local_video.ProbeError as error:
        raise EngineError(str(error), 'local_video') from None
    except runtime_dependencies.DependencyError as error:
        raise EngineError(str(error), 'dependencies') from None
    platform, url, short = parse_input(params.get('input'))
    report_progress = params.get('report_resolve_progress', False)
    if type(report_progress) is not bool:
        raise EngineError('CONFIG_INVALID', 'resolve_progress')

    def phase(value):
        if report_progress and method in ('identify_input', 'resolve_video'):
            emit('resolve_progress', phase=value)
    source_url = url
    resolver = params.get('resolver', 'auto')
    if platform == 'weixin' and resolver not in ('auto', 'weixin'):
        raise EngineError('UNSUPPORTED_CONTENT', 'resolver')
    identity = None if short or platform == 'weixin' else input_identity(platform, url, resolver, source_url)
    if method == 'identify_input' and identity and platform != 'xiaohongshu':
        emit('identified', result=identity)
        return
    profiles = params.get('profiles', {})
    if not isinstance(profiles, dict):
        raise EngineError('CONFIG_INVALID', 'config')
    phase('loading_configuration')
    profile = profiles.get(platform, {})
    ua, cookies, proxy = profile_config(profile, defer_cookie=platform == 'weixin')
    login_session = profile.get('login_session', False)
    if platform == 'xiaohongshu':
        ua = xiaohongshu.user_agent(url, short, ua, DEFAULT_UA)
    chunk_size = http_chunk_size(profiles.get(platform, {}), platform)
    chunk_configured = 'http_chunk_size' in profiles.get(platform, {})
    downloading = method == 'download_video'
    expected = params.get('expected')
    batch_author = expected.get('author_id') if downloading and isinstance(expected, dict) else None
    if resolver not in ('auto', 'yt-dlp', 'dtk', 'weixin') or (resolver == 'weixin' and platform != 'weixin'):
        raise EngineError('CONFIG_INVALID', 'resolver')
    stage = None
    if downloading:
        if (not isinstance(expected, dict) or expected.get('platform') != platform
                or not isinstance(expected.get('video_id'), str)):
            raise EngineError('ENGINE_PROTOCOL_ERROR', 'protocol')
        if batch_author is not None and (platform != 'douyin' or resolver != 'dtk' or short
                                        or not isinstance(batch_author, str)
                                        or not re.fullmatch(r'[A-Za-z0-9_-]{10,256}', batch_author)):
            raise EngineError('ENGINE_PROTOCOL_ERROR', 'protocol')
        try:
            stage = Path(params['staging_dir'])
            if not stage.is_absolute() or not stage.is_dir() or stage.is_symlink() or any(stage.iterdir()):
                raise ValueError()
        except (KeyError, TypeError, ValueError, OSError):
            raise EngineError('IO_ERROR', 'staging') from None

    preview = None
    if not downloading and params.get('preview_dir'):
        preview = Path(params['preview_dir'])
        if not preview.is_absolute() or not preview.is_dir() or preview.is_symlink() or any(preview.iterdir()):
            raise EngineError('IO_ERROR', 'preview')

    if platform == 'weixin':
        operate_weixin(method, params, emit, phase, url, ua, cookies, proxy, preview, stage, expected)
        return

    audio_context = {}

    def match_filter(info, *, incomplete=False):
        if info.get('_type', 'video') in ('playlist', 'multi_video') or info.get('is_live'):
            raise EngineError('UNSUPPORTED_CONTENT', 'detail')
        if downloading and info.get('id') and info['id'] != expected['video_id']:
            raise EngineError('UPSTREAM_CHANGED', 'identity')
        # The pinned selector callback only receives formats, not top-level language.
        # match_filter sees the complete info before that callback runs.
        for field in ('original_language', 'language'):
            if isinstance(info.get(field), str) and info[field]:
                audio_context[field] = info[field]
        return None

    progress = DownloadProgress(emit)

    logger = SafeLogger(params)
    options = dict(proxy=proxy or '', http_headers={'User-Agent': ua},
        logger=logger, quiet=True, noprogress=True, cachedir=False, noplaylist=True,
        allowed_extractors={'douyin': ['Douyin$'], 'youtube': ['Youtube$'], 'bilibili': ['BiliBili$'],
                            'xiaohongshu': ['XiaoHongShu$'], 'tiktok': ['TikTok$', r'vm\.tiktok$']}[platform],
        format=lambda context: select_format({**context, **audio_context}, params.get('format_id') if downloading else None, platform in ('youtube', 'bilibili')), match_filter=match_filter, progress_hooks=[progress] if downloading else [],
        postprocessor_hooks=[progress.postprocess],
        outtmpl=str(stage / 'video.%(ext)s') if stage else 'unused.%(ext)s',
        overwrites=False, continuedl=False, socket_timeout=30, retries=1,
        retry_sleep_functions={'http': lambda n: 1}, http_chunk_size=chunk_size or 0,
        extractor_retries=0, fragment_retries=0, file_access_retries=0,
        postprocessors=[], fixup='never', external_downloader=None,
        js_runtimes={}, remote_components=set())
    if platform == 'youtube':
        options['js_runtimes'] = javascript_runtime()
        if not options['js_runtimes']:
            raise EngineError('JS_RUNTIME_UNAVAILABLE', 'runtime')
        options['ffmpeg_location'] = installed_tool('ffmpeg')
    elif platform == 'bilibili':
        options['ffmpeg_location'] = installed_tool('ffmpeg')
    try:
        with YoutubeDL(options) as ydl:
            ydl._yingqu_browser_environment = profile.get('browser_environment', {})
            if login_session:
                ydl.cookiejar = scoped_jar()
            if cookies:
                add_cookies(ydl.cookiejar, cookies, platform, login_session=login_session)
            if platform == 'douyin':
                ydl.add_info_extractor(DouyinIE())
            elif platform == 'tiktok':
                ydl.add_info_extractor(author_profile.TikTokIE(login_session=login_session))
            ydl._request_director = ydl.build_request_director(
                [functools.partial(GuardedRH, platform=platform, client_hints=profile.get('client_hints', {}))])
            note = None
            if platform == 'xiaohongshu':
                if short:
                    phase('resolving_link')
                phase('fetching_metadata')
                url, note = xiaohongshu.fetch_note(ydl, url, short)
            elif short:
                phase('resolving_link')
                with ydl.urlopen(url) as response:
                    resolved_platform, url, still_short = parse_input(response.url)
                if resolved_platform != platform or still_short:
                    raise EngineError('UNSUPPORTED_CONTENT', 'short_link')
            identity = identity or input_identity(platform, url, resolver, source_url)
            actual_resolver = identity['resolver']
            xhs_album = note is not None and xiaohongshu.is_album(note)
            if method == 'identify_input':
                if note is not None:
                    identity.update(canonical_url=url, kind='image_album' if xhs_album else 'video')
                emit('identified', result=identity)
                return
            content = None
            album = None
            avatar = None
            fetch_batch_avatar = bool(batch_author) and params.get('fetch_author_avatar') is True
            if note is None:
                phase('fetching_metadata')
            if actual_resolver == 'dtk':
                video_id = url.rstrip('/').split('/')[-1]
                if batch_author:
                    from douyin_author import has_login
                    if not has_login(ydl.cookiejar):
                        raise EngineError('AUTHOR_LOGIN_REQUIRED', 'content_detail')
                    try:
                        content = dtk_adapter.extract(ydl, platform, video_id, ua, None, proxy)
                    except HTTPError as error:
                        code = {401: 'AUTHOR_LOGIN_REQUIRED', 429: 'AUTHOR_API_LIMIT'}.get(error.status)
                        raise EngineError(code or error_code(error), 'content_detail') from None
                    except EngineError as error:
                        if error.code == 'RISK_CONTROL':
                            raise EngineError('AUTHOR_API_LIMIT', 'content_detail') from None
                        raise
                    if content.author.sec_uid != batch_author or str(content.kind) != expected.get('kind'):
                        raise EngineError('UPSTREAM_CHANGED', 'identity')
                else:
                    content = dtk_adapter.extract(ydl, platform, video_id, ua, None if login_session else cookies, proxy)
                if str(content.kind) == 'image_album':
                    result = dtk_adapter.metadata(content)
                    album = dtk_adapter.image_choices(content)
                    if (preview or fetch_batch_avatar) and content.author.avatar:
                        avatar = content.author.avatar.url
                else:
                    info = ydl.process_ie_result(dtk_adapter.video_info(content, ydl), download=False)
            elif note is not None:
                if xhs_album:
                    album = xiaohongshu.image_choices(note, media_album.MAX_IMAGES)
                    avatar = xiaohongshu.avatar_url(note) if preview else None
                    result = dict(xiaohongshu.metadata(note, url), kind='image_album',
                                  images=[dict(width=c['width'], height=c['height'], quality_source=c['quality_source']) for c in album])
                else:
                    info = ydl.process_ie_result(xiaohongshu.video_info(ydl, note, url, params.get('format_id')), download=False)
            elif 'douyin_web_detail' in params:
                detail = params['douyin_web_detail']
                if (platform != 'douyin' or cookies or login_session or batch_author
                        or actual_resolver != 'yt-dlp' or not isinstance(detail, dict)
                        or detail.get('aweme_id') != identity['video_id']
                        or not isinstance(detail.get('video'), dict) or detail.get('images')):
                    raise EngineError('UPSTREAM_CHANGED', 'browser_detail')
                captured = DouyinIE(ydl)._parse_aweme_video_app(detail)
                captured.update(webpage_url=identity['canonical_url'], extractor='Douyin', extractor_key='Douyin')
                info = ydl.process_ie_result(captured, download=False)
            else:
                info = ydl.extract_info(url, download=False)
            if album is not None:
                phase('selecting_formats')
                result['source_url'] = source_url
                if downloading:
                    if (result['video_id'] != expected['video_id']
                            or expected.get('kind', 'video') != 'image_album'
                            or (not batch_author and len(album) != expected.get('image_count'))):
                        raise EngineError('UPSTREAM_CHANGED', 'identity')
                    # Album counters keep their existing conservative retry policy.
                    ydl.params['retries'] = 0
                    media_album.download_images(
                        ydl, album, platform, result['video_id'], actual_resolver, stage, emit,
                        author_profile=None if batch_author else author_profile.downloaded_profile(result),
                        **({'metadata': result, 'avatar_url': avatar} if batch_author else {}))
                else:
                    if preview:
                        phase('loading_preview')
                        names = media_album.preview_images(ydl, album, preview)
                        for image, choice, name in zip(result['images'], album, names):
                            image['preview_filename'] = name
                            image.update(width=choice['width'], height=choice['height'])
                        phase('loading_author')
                        result.update(author_profile.download_avatar(ydl, avatar, preview))
                    emit('resolved', result=result)
                return
            if not isinstance(info, dict):
                raise EngineError('UPSTREAM_CHANGED', 'detail')
            if platform == 'bilibili':
                bilibili.normalize_thumbnails(info)
                bilibili.attach_author(ydl, info)
            # Selected stream fields can overwrite top-level language with None.
            # Keep the same captured preference for the public choices and selector.
            phase('selecting_formats')
            result = metadata({**info, **audio_context}, platform)
            result['resolver'] = actual_resolver
            result['source_url'] = source_url
            if content and content.music:
                result['music'] = dict(title=content.music.title, author=content.music.author)
            if not downloading:
                if preview:
                    phase('loading_preview')
                    result.update(download_cover(ydl, info, preview))
                    phase('loading_author')
                    result.update(author_profile.download_avatar(ydl,
                        author_profile.avatar_url(ydl, info, platform), preview))
                emit('resolved', result=result)
                return
            if result['video_id'] != expected['video_id'] or expected.get('kind', 'video') != 'video':
                raise EngineError('UPSTREAM_CHANGED', 'identity')
            if batch_author:
                result['cover_url'] = None
            # The validated single-file format and identity remain in this process;
            # start media I/O only after validation, never forward a URL to Rust.
            if platform == 'douyin':
                # Web 4K CDN variants require the platform root Referer.
                info.setdefault('http_headers', {})['Referer'] = 'https://www.douyin.com/'
            if info.get('requested_formats') and not options.get('ffmpeg_location'):
                raise EngineError('FFMPEG_UNAVAILABLE', 'merge')
            if info.get('requested_formats'):
                from yt_dlp.postprocessor.ffmpeg import FFmpegMergerPP
                if not FFmpegMergerPP(ydl).available:
                    raise EngineError('FFMPEG_UNAVAILABLE', 'merge')
            if chunk_size is not None and (chunk_configured or 'YINGQU_HTTP_CHUNK_SIZE' in os.environ):
                # Global 0 falls back to extractor downloader_options in HttpFD.
                # Apply the explicit mode to the selected streams only.
                for fmt in info.get('requested_formats') or [info]:
                    fmt.setdefault('downloader_options', {})['http_chunk_size'] = options['http_chunk_size']
            progress.prepare(info)
            ydl.process_info(info)
            file = Path(ydl.prepare_filename(info))
            if file.parent != stage or file.is_symlink() or not file.is_file() or file.stat().st_size == 0:
                raise EngineError('IO_ERROR', 'output')
            if fetch_batch_avatar or platform == 'bilibili':
                avatar = author_profile.avatar_url(ydl, info, platform)
            profile = None if batch_author else author_profile.downloaded_profile(result)
            emit('download_finished', platform=platform, video_id=result['video_id'],
                 filename=file.name, bytes=file.stat().st_size, container=info['ext'],
                 format_id=result['selected_format_id'], width=result['width'], height=result['height'],
                 **({'metadata': result} if batch_author else {}),
                 **({'author_profile': profile} if profile is not None else {}),
                 **({'transferred_bytes': progress.transferred} if platform in ('youtube', 'bilibili') else {}),
                 **(author_profile.download_avatar(ydl, avatar, stage) if avatar else {}),
                 **download_cover(ydl, info, stage))
    except DtkError as error:
        raise EngineError('UPSTREAM_CHANGED', 'dtk_signing') from None
    except DownloadError as error:
        code = error_code(error)
        if code == 'UPSTREAM_CHANGED':
            code = 'MEDIA_MERGE_FAILED' if progress.merging else logger.code
        raise EngineError(code, 'yt_dlp', logger.diagnostic) from None
    except TargetError as error:
        raise EngineError(error.code, 'network_target') from None
    except RequestError as error:
        if isinstance(error.cause, TargetError):
            raise EngineError(error.cause.code, 'network_target') from None
        raise EngineError(error_code(error), 'request') from None


def check_version():
    import dtk
    if __version__ != YTDLP_VERSION or dtk.__version__ != dtk_adapter.VERSION:
        raise EngineError('ENGINE_UNAVAILABLE', 'version')
