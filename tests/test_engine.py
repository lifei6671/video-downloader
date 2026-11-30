import json
from http.cookiejar import CookieJar
from urllib.request import Request

import pytest

import engine
from network import DOMAINS, TargetError, validate_target


@pytest.mark.parametrize('text,platform', [
    ('分享 https://v.douyin.com/abc/ 复制打开', 'douyin'),
    ('https://vt.tiktok.com/abc/', 'tiktok'),
    ('https://www.tiktok.com/@author/video/123?tracking=foo', 'tiktok'),
    ('https://www.douyin.com/video/123', 'douyin'),
    ('https://www.douyin.com/note/123', 'douyin'),
    ('https://www.tiktok.com/@author/photo/123', 'tiktok')])
def test_single_input(text, platform):
    actual, url, short = engine.parse_input(text)
    assert actual == platform
    assert '?' not in url


@pytest.mark.parametrize('url', [
    'https://www.iesdouyin.com/share/video/123456/?region=CN',
    'https://iesdouyin.com/share/video/123456/',
    'https://www.douyin.com/jingxuan?modal_id=123456',
    'https://www.douyin.com/user/fixture-author?modal_id=123456',
    'https://WWW.DOUYIN.COM/video/123456?tracking=x',
])
def test_douyin_selected_video_aliases_are_canonical_and_identified_without_network(url, monkeypatch):
    expected = 'https://www.douyin.com/video/123456'
    assert engine.parse_input(url) == ('douyin', expected, False)
    monkeypatch.setattr(engine, 'YoutubeDL', lambda *a, **kw: pytest.fail('direct identity must not access network'))
    events = []
    engine.operate('identify_input', {'input': url}, lambda kind, **data: events.append((kind, data)))
    assert events[-1][1]['result']['canonical_url'] == expected
    assert events[-1][1]['result']['video_id'] == '123456'


def test_douyin_explicit_paths_win_over_modal_tracking():
    assert engine.parse_input('https://www.douyin.com/note/456?modal_id=123')[1].endswith('/note/456')
    assert engine.parse_input('https://www.douyin.com/video/456?modal_id=123')[1].endswith('/video/456')


@pytest.mark.parametrize('url', [
    'https://www.iesdouyin.com.evil.test/share/video/123456',
    'https://live.douyin.com/123456?modal_id=123456',
    'https://user:secret@www.douyin.com/jingxuan?modal_id=123456',
    'https://www.douyin.com:444/jingxuan?modal_id=123456',
    'https://www.douyin.com/jingxuan?modal_id=abc',
])
def test_douyin_aliases_keep_existing_input_boundaries(url):
    with pytest.raises(engine.EngineError):
        engine.parse_input(url)


@pytest.mark.parametrize('text', [
    '8.20 复制打开抖音，看看【萝卜说剧的作品】口号要致富偷粮库，奇葩匪首自诩智多星 # 警匪片 ... https://v.douyin.com/rgVESAi-rA8/ NWZ:/ N@w.sE :9pm 02/19',
    '视频分析\nhttps://v.douyin.com/rgVESAi-rA8/。\n复制打开抖音',
])
def test_share_copy_extracts_hyphenated_short_link(text):
    assert engine.parse_input(text) == ('douyin', 'https://v.douyin.com/rgVESAi-rA8/', True)


@pytest.mark.parametrize('text', [
    '分享 https://v.douyin.com/a-b/ https://v.douyin.com/c-d/',
    '分享 https://v.douyin.com.attacker.invalid/a-b/',
    '分享 https://v.douyin.com/a-b/extra/',
])
def test_share_copy_still_rejects_multiple_or_invalid_links(text):
    with pytest.raises(engine.EngineError):
        engine.parse_input(text)


@pytest.mark.parametrize('text', ['', 'hello', 'https://example.com/video/123',
    'https://v.douyin.com/a/ https://vt.tiktok.com/b/',
    'https://www.tiktok.com/@user', 'https://www.tiktok.com/@user/live',
    'https://user:password@www.douyin.com/video/123',
    'https://www.douyin.com:444/video/123'])
def test_invalid_input(text):
    with pytest.raises(engine.EngineError):
        engine.parse_input(text)


@pytest.mark.parametrize('profile', [{'cookie':'bad'}, {'cookie':'a=b\r\nX:c'},
    {'proxy':'file:///x'}, {'proxy':'http://127.0.0.1'}, {'proxy':42},
    {'user_agent':''}, {'fingerprint':'windows-chrome'}])
def test_invalid_config(profile):
    with pytest.raises(engine.EngineError, match='CONFIG_INVALID'):
        engine.profile_config(profile)


def test_cookie_scope_and_profile_isolation():
    jar = CookieJar()
    ua, cookies, proxy = engine.profile_config({'cookie':'session=private; token=a=b',
                                               'user_agent':'my browser', 'proxy':None})
    engine.add_cookies(jar, cookies, 'tiktok')
    assert ua == 'my browser' and proxy is None
    for url, present in [('https://www.tiktok.com/', True), ('http://www.tiktok.com/',False),
                         ('https://www.douyin.com/',False),('https://v.tiktokcdn.com/',False)]:
        req = Request(url)
        jar.add_cookie_header(req)
        assert bool(req.get_header('Cookie')) is present
    assert all(c.discard for c in jar)


def test_format_contract():
    audio = dict(protocol='https',ext='mp4',vcodec='none',acodec='aac')
    video = dict(protocol='https',ext='mp4',vcodec='h264',acodec='none')
    combined = dict(protocol='https',ext='mp4',vcodec='h264',acodec='aac')
    assert list(engine.select_format({'formats':[combined, video, audio]})) == [{**combined, '_yingqu_format_id': engine.public_formats({'formats':[combined]})[0]['format_id']}]
    with pytest.raises(engine.EngineError, match='UNSUPPORTED_CONTENT'):
        list(engine.select_format({'formats':[video]}))
    for formats in [[audio,video], [{**combined,'protocol':'m3u8_native'}],
                    [{**combined,'has_drm':True}], [audio]]:
        with pytest.raises(engine.EngineError,match='UNSUPPORTED_CONTENT'):
            list(engine.select_format({'formats':formats}))


def test_album_download_retains_no_retry_contract(monkeypatch, tmp_path):
    from types import SimpleNamespace
    monkeypatch.setattr(engine.dtk_adapter, 'extract', lambda *_: SimpleNamespace(kind='image_album'))
    monkeypatch.setattr(engine.dtk_adapter, 'metadata', lambda *_: dict(platform='douyin',
        video_id='123', kind='image_album', images=[{'quality_source': 'original'}]))
    monkeypatch.setattr(engine.dtk_adapter, 'image_choices', lambda *_: [{}])
    called = []
    def images(ydl, choices, platform, video_id, resolver, stage, emit, *, author_profile=None):
        assert ydl.params['retries'] == 0
        assert ydl.params['continuedl'] is False
        assert (platform, video_id, resolver) == ('douyin', '123', 'dtk')
        assert author_profile is None
        called.append(True)
    monkeypatch.setattr(engine.media_album, 'download_images', images)
    engine.operate('download_video', dict(input='https://www.douyin.com/note/123', staging_dir=str(tmp_path),
        expected=dict(platform='douyin', video_id='123', kind='image_album', image_count=1)), lambda *_a, **_k: None)
    assert called == [True]


@pytest.mark.parametrize('status,code', [(401, 'ACCESS_DENIED'), (403, 'ACCESS_DENIED'),
    (404, 'NOT_FOUND'), (429, 'RISK_CONTROL'), (500, 'NETWORK_ERROR'), (502, 'NETWORK_ERROR'),
    (503, 'NETWORK_ERROR'), (504, 'NETWORK_ERROR')])
def test_structured_http_cause_beats_unrelated_numbers(status, code):
    import io
    from yt_dlp.networking.common import Response
    from yt_dlp.networking.exceptions import HTTPError
    from yt_dlp.utils import DownloadError, ExtractorError
    http = HTTPError(Response(io.BytesIO(b''), 'https://v.tiktokcdn.com/?private', {}, status=status))
    cause = ExtractorError('path403/404/file429.mp4', cause=http)
    outer = DownloadError('HTTP Error 401: misleading wrapper', (type(cause), cause, None))
    assert engine.error_code(outer) == code
    logger = engine.SafeLogger()
    logger.error('HTTP Error ' + str(status) + ': reason path404')
    assert logger.code == code


@pytest.mark.parametrize('text', ['file403.mp4', 'C:/401/404/429/503/video.mp4',
    'Downloaded 404000 bytes', 'HTTP Error 4030', 'duration=503', 'format 401'])
def test_error_numbers_alone_are_not_http_status(text):
    logger = engine.SafeLogger()
    logger.error(text)
    assert logger.code == 'UPSTREAM_CHANGED'


def test_structured_timeout_incomplete_target_and_merge_causes():
    from yt_dlp.networking.exceptions import TransportError, IncompleteRead
    from yt_dlp.utils import PostProcessingError
    for error, code in [(TransportError(cause=TimeoutError()), 'TIMEOUT'),
        (TransportError(cause=ConnectionResetError()), 'NETWORK_ERROR'),
        (IncompleteRead(10, 20), 'INCOMPLETE_MEDIA'),
        (PostProcessingError('private path'), 'MEDIA_MERGE_FAILED'),
        (engine.TargetError(code='RISK_CONTROL'), 'RISK_CONTROL'),
        (engine.EngineError('FORMAT_UNAVAILABLE'), 'FORMAT_UNAVAILABLE')]:
        assert engine.error_code(error) == code


def test_progress_stream_identity_monotonicity_estimates_and_merge():
    events = []
    progress = engine.DownloadProgress(lambda kind, **data: events.append(data))
    progress.prepare({'requested_formats': [{'format_id': 'v', 'filesize': 100},
                                            {'format_id': 'a', 'filesize_approx': 20}]})
    def update(stream, count, **extra):
        progress(dict(status='downloading', info_dict={'format_id': stream},
            filename='same-file-name', downloaded_bytes=count, speed=10, eta=10, **extra))
    update('v', 50, total_bytes=100)
    assert events[-1]['total_bytes'] is None and events[-1]['total_bytes_estimate'] == 120
    assert events[-1]['eta_seconds'] == 7
    update('v', 40)  # Native retry restarts a file; never subtract or add a second copy.
    update('v', 100)
    update('a', 10, total_bytes=20)
    update('a', 20)
    update('a', 20)
    assert [e['downloaded_bytes'] for e in events] == [50, 50, 100, 110, 120, 120]
    assert events[-1]['total_bytes'] == 120 and events[-1]['total_bytes_estimate'] is None
    progress.postprocess({'postprocessor': 'Merger', 'status': 'started'})
    progress.postprocess({'postprocessor': 'Merger', 'status': 'started'})
    assert events[-1]['phase'] == 'merging' and progress.transferred == 120


@pytest.mark.parametrize('invalid', [None, -1, True, float('nan'), float('inf'), 10**20])
def test_progress_rejects_bad_bytes_and_sanitizes_speed_eta(invalid):
    events = []
    progress = engine.DownloadProgress(lambda kind, **data: events.append(data))
    progress.prepare({'format_id': 'single'})
    progress(dict(status='downloading', downloaded_bytes=0, speed=invalid, eta=invalid,
                  total_bytes=invalid, total_bytes_estimate=invalid))
    assert all(events[-1][key] is None for key in ('speed_bps', 'eta_seconds', 'total_bytes', 'total_bytes_estimate'))
    with pytest.raises(engine.EngineError, match='ENGINE_PROTOCOL_ERROR'):
        progress(dict(status='downloading', downloaded_bytes=invalid))


@pytest.mark.parametrize('url', ['http://127.0.0.1/v','https://eviltiktokcdn.com/v',
    'https://tiktokcdn.com.evil.org/v','https://u:p@tiktokcdn.com/v',
    'https://tiktokcdn.com:444/v','file:///secret'])
def test_target_rejection(url):
    with pytest.raises(TargetError):
        validate_target(url, 'tiktok')


def test_domains_are_platform_specific():
    validate_target('https://v1.douyinvod.com/v','douyin')
    with pytest.raises(TargetError):
        validate_target('https://v1.douyinvod.com/v','tiktok')


def test_metadata_never_exposes_media_url():
    value = engine.metadata({'id':'123','webpage_url':'https://www.tiktok.com/@u/video/123',
        'url':'https://cdn.invalid/?secret=private','http_headers':{'Cookie':'private'},
        'formats':[{'url':'private'}], 'title':'title'},'tiktok')
    assert 'private' not in json.dumps(value)
    assert value['duration_ms'] is None


def test_metadata_rejects_playlist_and_identity():
    for info in [{'_type':'playlist'}, {'id':'123','is_live':True},
                 {'id':'123','webpage_url':'https://www.tiktok.com/@u/video/456'}]:
        with pytest.raises(engine.EngineError):
            engine.metadata(info,'tiktok')


def test_metadata_uses_selected_format_dimensions_and_size():
    value = engine.metadata({'id': '123', 'webpage_url': 'https://www.tiktok.com/@u/video/123',
        'width': 1280, 'height': 720, 'filesize': 44144781, 'filesize_approx': 44000000.4,
        'formats': [{'width': 1920, 'height': 1080, 'filesize': 99999999}]}, 'tiktok')
    assert {key: value[key] for key in ('width', 'height', 'filesize', 'filesize_approx')} == {
        'width': 1280, 'height': 720, 'filesize': 44144781, 'filesize_approx': 44000000}


@pytest.mark.parametrize('invalid', [None, True, False, 0, -1, '720', float('nan'), float('inf')])
def test_metadata_keeps_unknown_format_fields_unknown(invalid):
    value = engine.metadata({'id': '123', 'webpage_url': 'https://www.tiktok.com/@u/video/123',
        **dict.fromkeys(('width', 'height', 'filesize', 'filesize_approx'), invalid)}, 'tiktok')
    assert all(value[key] is None for key in ('width', 'height', 'filesize', 'filesize_approx'))


def test_metadata_does_not_round_exact_size_or_dimensions():
    value = engine.metadata({'id': '123', 'webpage_url': 'https://www.tiktok.com/@u/video/123',
        'width': 720.5, 'height': 1280.5, 'filesize': 1000.5}, 'tiktok')
    assert all(value[key] is None for key in ('width', 'height', 'filesize'))


def test_pinned_versions_and_no_service_modules():
    import sys
    engine.check_version()
    from pathlib import Path
    manifest = json.loads((Path(__file__).resolve().parents[1] / 'vendor/dtk/manifest.json').read_text())
    assert engine.dtk_adapter.VERSION == manifest['upstream_version']
    assert engine.dtk_adapter.COMMIT == manifest['upstream_commit']
    assert not any(name.startswith(('wreq', 'fastapi', 'sqlalchemy', 'redis', 'dtk.api', 'dtk.worker', 'dtk.identity', 'dtk.scheduler', 'dtk.signing.rpc')) for name in sys.modules)


def test_cover_prefers_highest_resolution_and_downloads_to_stage(tmp_path):
    import io
    body = b'\x89PNG\r\n\x1a\nfixture'
    info = {'thumbnails': [{'url': 'https://p.byteimg.com/small', 'width': 100, 'height': 100},
                           {'url': 'https://p.byteimg.com/large', 'width': 1080, 'height': 1920}]}
    class Ydl:
        def urlopen(self, url):
            assert url == 'https://p.byteimg.com/large'
            return io.BytesIO(body)
    assert engine.download_cover(Ydl(), info, tmp_path) == {'cover_filename': 'cover', 'cover_bytes': len(body)}
    assert (tmp_path / 'cover').read_bytes() == body
    assert not (tmp_path / 'cover.part').exists()


@pytest.mark.parametrize('body', [b'<html>not an image</html>', b'\xff\xd8\xff' + b'x' * (10 * 1024 * 1024)], ids=['html', 'oversized'])
def test_cover_rejects_invalid_or_oversized_content(tmp_path, body):
    import io
    class Ydl:
        def urlopen(self, url):
            return io.BytesIO(body)
    assert engine.download_cover(Ydl(), {'thumbnail': 'https://p.byteimg.com/x'}, tmp_path) == {'cover_error': 'COVER_UNAVAILABLE'}
    assert not list(tmp_path.iterdir())


def test_cover_failure_does_not_fail_video(tmp_path):
    class Ydl:
        def urlopen(self, url):
            raise engine.TargetError('blocked')
    assert engine.download_cover(Ydl(), {'thumbnail': 'https://invalid/x'}, tmp_path) == {'cover_error': 'COVER_UNAVAILABLE'}


def test_cover_prefers_original_when_upstream_omits_dimensions():
    assert engine.cover_url({'thumbnails': [
        {'id': 'origin_cover', 'url': 'https://p.byteimg.com/original'},
        {'id': 'cover', 'url': 'https://p.byteimg.com/preview'},
    ]}) == 'https://p.byteimg.com/original'


def test_original_scale_cover_beats_resolution_and_is_downloaded(tmp_path):
    import io
    url = 'https://p.douyinpic.com/designed'
    body = b'\xff\xd8\xfffixture'
    info = {'thumbnails': [
        {'id': 'cover_original_scale', 'url': url, 'width': 360, 'height': 479},
        {'id': 'origin_cover', 'url': 'https://p.douyinpic.com/origin',
         'width': 1920, 'height': 1080, 'preference': 10},
    ]}
    class Ydl:
        def urlopen(self, selected):
            assert selected == url
            return io.BytesIO(body)
    assert engine.download_cover(Ydl(), info, tmp_path) == {
        'cover_filename': 'cover', 'cover_bytes': len(body)}
    assert (tmp_path / 'cover').read_bytes() == body


@pytest.mark.parametrize('url,resolver,kind,actual', [
    ('https://www.douyin.com/video/123','auto','video','yt-dlp'),
    ('https://www.douyin.com/note/601','auto','image_album','dtk'),
    ('https://www.tiktok.com/@user/photo/602','auto','image_album','dtk'),
    ('https://www.tiktok.com/@user/video/603','dtk','video','dtk'),
])
def test_identification_does_not_fetch_details_or_media(monkeypatch,url,resolver,kind,actual):
    import engine
    def forbidden(*args, **kwargs):
        raise AssertionError('identification must not request details/media')
    monkeypatch.setattr(engine.YoutubeDL,'extract_info',forbidden)
    monkeypatch.setattr(engine.YoutubeDL,'urlopen',forbidden)
    monkeypatch.setattr(engine.dtk_adapter,'extract',forbidden)
    events=[]
    engine.operate('identify_input',{'input':url,'resolver':resolver},
        lambda event_type,**fields:events.append((event_type,fields)))
    assert len(events)==1 and events[0][0]=='identified'
    result=events[0][1]['result']
    assert result['kind']==kind and result['resolver']==actual
    assert result['video_id']==url.rsplit('/',1)[1]


def test_metadata_keeps_full_public_description_separate_from_title():
    description = '完整正文 ' + '#话题 ' * 40
    value = engine.metadata({'id': '123', 'webpage_url': 'https://www.douyin.com/video/123',
                             'title': '简短标题', 'description': description}, 'douyin')
    assert value['title'] == '简短标题'
    assert value['description'] == description
