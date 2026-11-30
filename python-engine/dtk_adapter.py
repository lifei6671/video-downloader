"""Pinned DTK parameter/signature/parser slice; all IO uses the existing guard."""
import asyncio
import json
from types import SimpleNamespace

import structlog
from yt_dlp.networking import Request
from author_profile import normalize_bio, public_details
from douyin import original_scale_cover, cover_candidates
from media_album import MAX_IMAGES


def discard_log(_logger, _method, _event):
    # stdout belongs to the JSONL bridge; upstream free text is never forwarded.
    raise structlog.DropEvent


structlog.configure(processors=[discard_log])

from dtk.core.errors import DtkError
from dtk.platforms.douyin.adapter import ADAPTER as DOUYIN
from dtk.platforms.tiktok.adapter import ADAPTER as TIKTOK
from dtk.signing.base import RequestSpec, SigningSession, StaticFingerprint
from dtk.signing.native.signer import NativeSigner
from dtk._desktop_revision import COMMIT, VERSION

def image_choices(content):
    """Known Douyin original_images shape, then the upstream full-size image list.

    Unknown present original shapes fail instead of silently claiming originals.
    Never choose download_url_list (watermark), thumbnails or rewrite CDN URLs.
    """
    from engine import EngineError
    images = content.media.images
    if not 1 <= len(images) <= MAX_IMAGES:
        raise EngineError('UNSUPPORTED_CONTENT', 'images')
    originals = (content.raw or {}).get('original_images') if str(content.platform) == 'douyin' else None
    if originals is not None and (not isinstance(originals, list) or len(originals) != len(images)):
        raise EngineError('UPSTREAM_CHANGED', 'original_images')
    result = []
    for index, image in enumerate(images):
        original = originals[index] if originals is not None else None
        if original is not None and not isinstance(original, dict):
            raise EngineError('UPSTREAM_CHANGED', 'original_image')
        urls = original.get('url_list') if original else None
        if urls is not None and (not isinstance(urls, list) or not urls
                                 or not all(isinstance(u, str) and u.startswith('https://') for u in urls)):
            raise EngineError('UPSTREAM_CHANGED', 'original_image')
        if original and urls is None:
            raise EngineError('UPSTREAM_CHANGED', 'original_image')
        result.append(dict(url=urls[0] if urls else image.url, hd_url=image.url,
                           width=original.get('width', image.width) if urls else image.width,
                           height=original.get('height', image.height) if urls else image.height,
                           quality_source='original' if urls else 'high_definition', hd_width=image.width, hd_height=image.height))
        # DTK already parses the clip attached to each Douyin live-photo slide.
        # The post-level video can be background music, so never use it here.
        clip = getattr(image, 'video', None) if str(content.platform) == 'douyin' else None
        if clip is not None:
            if clip.watermark:
                raise EngineError('UNSUPPORTED_CONTENT', 'live_photo')
            result[-1]['video_url'] = clip.url
        for field in ('width', 'height', 'hd_width', 'hd_height'):
            value = result[-1][field]
            result[-1][field] = value if type(value) is int and 0 < value <= 4294967295 else None
    return result


def request_json(ydl, adapter, endpoint, ua, cookies, proxy, **arguments):
    from engine import EngineError
    device_id = None
    if str(adapter.platform) == 'tiktok':
        # The media URLs bind the device id to this same visitor's cookie jar.
        # Read the upstream page through our existing guarded transport; never
        # persist the id or substitute a random id when the page is unavailable.
        with ydl.urlopen(Request(adapter.device_id_page(), headers={'User-Agent': ua})) as response:
            page = response.read(4 * 1024 * 1024 + 1)
        if len(page) > 4 * 1024 * 1024:
            raise EngineError('UPSTREAM_CHANGED', 'dtk_device_id')
        device_id = adapter.read_device_id(page.decode('utf-8', errors='replace'))
        if device_id is None:
            raise EngineError('UPSTREAM_CHANGED', 'dtk_device_id')
        # The home page can refresh msToken; sign with the cookies actually sent,
        # rather than the original imported snapshot.
        cookies = None
    environment = getattr(ydl, '_yingqu_browser_environment', {})
    memory = environment.get('device_memory', 8)
    if type(memory) is float and memory.is_integer(): memory = int(memory)
    screen = (f"{environment['screen_width']}x{environment['screen_height']}"
              if environment.get('screen_width') and environment.get('screen_height') else '1920x1080')
    profile = adapter.profile_for(SimpleNamespace(
        user_agent=ua, platform=environment.get('platform') or ('MacIntel' if 'Macintosh' in ua else 'Win32'),
        screen=screen, language=environment.get('language') or 'zh-CN', timezone=environment.get('timezone') or 'Asia/Shanghai',
        hardware_concurrency=environment.get('hardware_concurrency', 8), device_memory=memory,
        **({'device_id': device_id} if device_id is not None else {})))
    request = adapter.build_request(endpoint, profile=profile, **arguments)
    spec = RequestSpec(request['method'], request['url'], request['params'], request['headers'])
    if cookies is None:
        cookies = {cookie.name: cookie.value for cookie in ydl.cookiejar.get_cookies_for_url(spec.url)}
    signed = asyncio.run(NativeSigner(adapter.platform, fill_ms_token=False).sign(
        spec, StaticFingerprint(ua, profile.browser_platform, profile.screen_width, profile.screen_height),
        SigningSession(cookies=cookies, proxy_url=proxy)))
    headers = {**dict(spec.headers), **dict(signed.headers), 'User-Agent': ua}
    with ydl.urlopen(Request(spec.url + '?' + signed.query, headers=headers)) as response:
        body = response.read(4 * 1024 * 1024 + 1)
    if len(body) > 4 * 1024 * 1024:
        raise EngineError('UPSTREAM_CHANGED', 'dtk_response_size')
    return json.loads(body)


def extract(ydl, platform, video_id, ua, cookies, proxy):
    from datetime import UTC, datetime
    from engine import EngineError
    adapter = DOUYIN if platform == 'douyin' else TIKTOK
    try:
        payload = request_json(ydl, adapter, platform + '.content_detail', ua, cookies, proxy,
            **({'aweme_id': video_id} if platform == 'douyin' else {'item_id': video_id}))
        content = adapter.parse_content(payload, fetched_at=datetime.now(UTC))
    except DtkError as error:
        code = {'UPSTREAM_RISK_CONTROL': 'RISK_CONTROL', 'CONTENT_PRIVATE': 'ACCESS_DENIED',
                'NOT_FOUND': 'NOT_FOUND', 'UNSUPPORTED_CONTENT': 'UNSUPPORTED_CONTENT',
                'MEDIA_WITHHELD': 'UNSUPPORTED_CONTENT'}.get(
                    str(error.code), 'UPSTREAM_CHANGED')
        raise EngineError(code, 'dtk') from None
    if content.content_id != video_id or content.is_deleted or content.is_private:
        raise EngineError('NOT_FOUND' if content.is_deleted else 'ACCESS_DENIED' if content.is_private
                          else 'UPSTREAM_CHANGED', 'identity')
    return content


def metadata(content):
    result = dict(platform=str(content.platform), video_id=content.content_id,
                  canonical_url=content.web_url, resolver='dtk', kind=str(content.kind),
                  title=content.title, description=content.title, author=content.author.unique_id or content.author.nickname,
                  duration_ms=content.duration_ms, cover_url=None)
    if content.created_at:
        result['published_at'] = int(content.created_at.timestamp())
    result['author_profile'] = dict(id=content.author.uid, nickname=content.author.nickname,
                                  handle=content.author.unique_id, kind='user')
    bio = normalize_bio(content.author.signature)
    if bio is not None:
        result['author_profile']['bio'] = bio
    raw = content.raw or {}
    result['author_profile'].update(public_details(str(content.platform), raw.get('author'), raw))
    if content.music:
        result['music'] = dict(title=content.music.title, author=content.music.author)
    if str(content.kind) == 'image_album':
        result['images'] = [{k: choice[k] for k in ('width', 'height', 'quality_source')}
                            for choice in image_choices(content)]
    else:
        stream = content.media.video
        result.update(width=stream.width, height=stream.height, filesize=stream.size_bytes,
                      filesize_approx=None,
                      cover_url=(original_scale_cover(content.raw) if str(content.platform) == 'douyin' else None)
                      or (content.media.covers[0].url if content.media.covers else None))
    return result


def video_info(content, ydl=None):
    """Expose only DTK's single-file streams to our existing yt-dlp selector."""
    from urllib.parse import urlsplit
    from engine import EngineError, add_cookies
    formats = []
    for index, stream in enumerate([content.media.video, *content.media.streams]):
        if stream is None or stream.watermark:
            continue
        formats.append(dict(format_id=f'dtk-{index}', url=stream.url, ext='mp4',
                            protocol=urlsplit(stream.url).scheme, vcodec=None, acodec=None,
                            width=stream.width, height=stream.height, filesize=stream.size_bytes,
                            tbr=stream.bitrate / 1000 if stream.bitrate else None))
    if not formats:
        raise EngineError('UNSUPPORTED_CONTENT', 'format')
    details = metadata(content)
    access = getattr(content.media, 'access', None)
    if str(content.platform) == 'tiktok' and access and access.session_bound and ydl is not None:
        cookies = {cookie.name: cookie.value for cookie in ydl.cookiejar.get_cookies_for_url('https://www.tiktok.com/')}
        token = cookies.get('tt_chain_token')
        if not token:
            raise EngineError('ACCESS_DENIED', 'dtk_media_session')
        # Follow upstream BOUND_COOKIES: only this anonymous chain cookie may
        # reach TikTok video subdomains. Login cookies remain host-only, and
        # the existing guard/jar still removes it on redirects outside tiktok.com.
        add_cookies(ydl.cookiejar, {'tt_chain_token': token}, 'tiktok')
    return dict(id=content.content_id, webpage_url=content.web_url, title=content.title,
                http_headers={'Referer': access.referer} if access and access.referer else {},
                timestamp=details.get('published_at'),
                _yingqu_douyin_covers=cover_candidates(content.raw) if str(content.platform) == 'douyin' else [],
                _yingqu_author=details['author_profile'],
                _yingqu_author_avatar=content.author.avatar.url if content.author.avatar else None,
                uploader=content.author.unique_id or content.author.nickname,
                duration=content.duration_ms / 1000 if content.duration_ms else None,
                thumbnail=(original_scale_cover(content.raw) if str(content.platform) == 'douyin' else None)
                or (content.media.covers[0].url if content.media.covers else None),
                extractor='dtk', extractor_key='DTK', formats=formats)
