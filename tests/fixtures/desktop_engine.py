"""Offline protocol fixture for Rust desktop lifecycle tests, never production."""
import json
import hashlib
import os
import sys
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")

dtk = json.loads((Path(__file__).resolve().parents[2] / "vendor/dtk/manifest.json").read_text())
print(json.dumps(dict(protocol_version=3, type="ready", engine_version="0.18.5", yt_dlp_version="2026.11.23", dtk_version=dtk["upstream_version"], dtk_commit=dtk["upstream_commit"])), flush=True)
request = json.loads(sys.stdin.buffer.readline())
params = request["params"]
source = urlsplit(params.get('input', ''))
platform = 'youtube' if source.hostname == 'www.youtube.com' else 'tiktok' if source.hostname == 'www.tiktok.com' else 'douyin'
def emit(event_type, **data):
    print(json.dumps(dict(protocol_version=3, id=request["id"], type=event_type, **data)), flush=True)
if source.hostname == 'www.bilibili.com' and request['method'] in ('identify_input', 'resolve_video'):
    # No avatar or biography during preview: the download must fill both later.
    result = dict(platform='bilibili', video_id='BV1mMWu6wEwH_p1',
                  canonical_url='https://www.bilibili.com/video/BV1mMWu6wEwH/?p=1', resolver='yt-dlp', kind='video')
    if request['method'] == 'resolve_video':
        result.update(title='Bilibili download-only author', selected_format_id='1'*24,
                      author_profile=dict(id='123',nickname='Bili fixture',kind='user'),
                      formats=[dict(format_id='1'*24,container='mp4',width=1080,height=1920)])
    emit('identified' if request['method'] == 'identify_input' else 'resolved', result=result)
    sys.exit(0)
if source.hostname == 'weixin.qq.com' and request['method'] in ('identify_input', 'resolve_video'):
    result = dict(platform='weixin', video_id='a'*64, canonical_url='https://weixin.qq.com'+source.path,
                  resolver='weixin', kind='video')
    if request['method'] == 'identify_input':
        emit('identified', result=result)
    else:
        preview = params.get('preview_dir')
        avatar = {}
        if preview:
            body = b'\xff\xd8\xfffixture-avatar'
            (Path(preview) / 'author-avatar').write_bytes(body)
            avatar = dict(author_avatar_filename='author-avatar', author_avatar_bytes=len(body))
        emit('resolved', result=result | dict(title='Weixin fixture', selected_format_id='1'*24,
             author_profile={'nickname': 'Fixture', 'kind': 'user'},
             formats=[dict(format_id='1'*24, container='mp4', codec='h264', width=720, height=1280),
                      dict(format_id='2'*24, container='mp4', codec='h265', width=720, height=1280)],
             **avatar))
    sys.exit(0)
if request['method'] == 'identify_douyin_link':
    assert set(params['profile']) <= {'user_agent', 'proxy', 'client_hints'}
    if source.path == '/fixture-block/':
        time.sleep(120)
    if source.path in ('/fixture-work/', '/fixture-work-alias/'):
        canonical = 'https://www.douyin.com/video/123'
        result = dict(kind='work', canonical_url=canonical + ('/' if source.path == '/fixture-work/' else ''))
    else:
        result = dict(kind='author', author_id='fixture-author')
    emit('identified', result=result)
    sys.exit(0)
if request['method'] == 'scan_author_posts':
    author = 'fixture-author'
    video = dict(video_id='501', kind='video', title='Video', author='Fixture', author_id=author, published_at=1)
    album = dict(video_id='601', kind='image_album', title='Album', author='Fixture', author_id=author, published_at=2)
    if params['input'] == 'concurrent':
        emit('author_scan_page', author_id=author, page=1,
             items=[{**video, 'video_id': str(8151 + index), 'published_at': 5 - index} for index in range(5)],
             skipped=0, has_more=False, next_cursor=None)
        emit('author_scan_finished', result={'pages': 1})
        sys.exit(0)
    if params['input'].startswith('finish-after-last:'):
        gate = Path(params['input'].split(':', 1)[1])
        emit('author_scan_page', author_id=author, page=1, items=[video, album], skipped=0,
             has_more=False, next_cursor=None)
        while not gate.is_file():
            time.sleep(0.01)
        emit('author_scan_finished', result={'pages': int(gate.read_text())})
        sys.exit(0)
    if params.get('cursor'):
        assert (params['cursor'], params['completed_pages']) == ('20', 1)
        emit('author_scan_page', author_id=author, page=2, items=[video, {**album, 'video_id': '602'}],
             skipped=1, has_more=False, next_cursor=None)
        emit('author_scan_finished', result={'pages': 2})
        sys.exit(0)
    items = [video, album]
    if params['input'] == 'full':
        items = [album]
    elif params['input'] == 'new-video':
        items.append({**video, 'video_id': '502', 'published_at': 0})
    elif params['input'] == 'new-album':
        items.append({**album, 'video_id': '602', 'published_at': 0})
    emit('author_scan_page', author_id=author, page=1, items=items, skipped=0,
         has_more=True, next_cursor='20')
    if params['input'] == 'partial':
        emit('error', error={'code': 'ACCESS_DENIED', 'stage': 'author_list'})
        sys.exit(1)
    if params['input'] == 'stop-after-first':
        time.sleep(120)
    emit('author_scan_page', author_id=author, page=2, items=[video], skipped=0,
         has_more=False, next_cursor=None)
    emit('author_scan_finished', result={'pages': 2})
    sys.exit(0)
if request['method'] in ('check_dependencies', 'install_dependency'):
    assert set(params).issubset({'runtime_directory', 'runtime_fallback_directories', 'tool', 'staging_dir', 'variant'})
    assert Path(params['runtime_directory']).is_absolute()
    if request['method'] == 'install_dependency':
        assert Path(params['staging_dir']).parent == Path(params['runtime_directory'])
        (Path(params['staging_dir']) / 'partial').write_bytes(b'partial download')
        emit('dependency_progress', tool=params['tool'], phase='downloading', downloaded_bytes=10, total_bytes=20)
        if params['tool'] == 'javascript':
            time.sleep(120)
        emit('dependency_progress', tool=params['tool'], phase='installing', downloaded_bytes=20, total_bytes=20)
        mode_file = Path(params['runtime_directory']).parent / 'dependency-commit-mode'
        if params['tool'] == 'fun-asr-nano' and mode_file.is_file():
            stage, root = Path(params['staging_dir']), Path(params['runtime_directory'])
            name = 'fun-asr-nano-cuda' if params.get('variant') == 'cuda' else 'fun-asr-nano'
            prepared = stage / 'prepared'; prepared.mkdir()
            (prepared / 'new-model').write_bytes(b'new')
            previous = stage / 'previous'; previous.mkdir()
            if (root / name).exists(): (root / name).rename(previous / name)
            if mode_file.read_text() == 'between-renames':
                mode_file.with_name('dependency-commit-started').write_text('ready')
                time.sleep(120)
            prepared.rename(root / name)
            (root / 'fun-asr-nano-backend.json').write_text(json.dumps(dict(variant=params.get('variant'))))
            mode_file.with_name('dependency-commit-started').write_text('ready')
            time.sleep(120)
    emit('dependencies', result=dict(platform='fixture', directory=params['runtime_directory'], fallback_directories=params.get('runtime_fallback_directories',[]), tools=[]))
    sys.exit(0)
if request['method'] == 'get_audio_excerpt':
    import subprocess
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'python-engine'))
    from local_tools import installed_tool
    stage = Path(params['staging_dir'])
    child = subprocess.Popen([installed_tool('ffmpeg'), '-nostdin', '-v', 'error', '-re', '-f', 'lavfi', '-i', 'sine=duration=120', '-f', 'null', '-'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000 if sys.platform == 'win32' else 0)
    (stage / 'partial').write_bytes(b'partial')
    (Path(params['runtime_directory']).parent / 'audio-started.json').write_text(json.dumps(dict(engine=os.getpid(), child=child.pid, stage=str(stage))))
    time.sleep(120)
if request['method'] == 'extract_keyframes':
    import base64
    import subprocess
    stage = Path(params['staging_dir'])
    mode = Path(params['source']).stem
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC')
    if mode.startswith('hold'):
        sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'python-engine'))
        from local_tools import installed_tool
        ffmpeg = installed_tool('ffmpeg')
        command = ([ffmpeg, '-nostdin', '-v', 'error', '-re', '-f', 'lavfi', '-i', 'color=c=black:s=16x16:r=1', '-t', '120', '-f', 'null', '-'] if ffmpeg else [sys.executable, '-c', 'import time;time.sleep(120)'])
        child = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000 if sys.platform == 'win32' else 0)
        (stage / 'partial').write_bytes(b'partial')
        (Path(params['runtime_directory']).parent / 'keyframes-started.json').write_text(json.dumps(dict(engine=os.getpid(), child=child.pid, ffmpeg=bool(ffmpeg), stage=str(stage))))
        time.sleep(120)
    if mode.startswith('changed'): Path(params['source']).write_bytes(b'changed source')
    frames=[]
    for i, position in enumerate(params['positions_ms']):
        name=f'frame-{i:03}.png';(stage/name).write_bytes(png)
        frames.append(dict(filename=name,requested_ms=position,pts=position,time_base_num=1,time_base_den=1000,width=1,height=1,black=False,bytes=len(png)))
        emit('keyframe_progress', completed=i+1, total=len(params['positions_ms']))
    if mode.startswith('bad-frame'): frames[-1]['time_base_den']=0
    if mode.startswith('fail-frame'): emit('error',error=dict(code='KEYFRAME_FAILED'));sys.exit(1)
    emit('keyframes_extracted',frames=frames);sys.exit(0)
if request['method'] == 'probe_local_video':
    assert set(params) == {'source', 'staging_dir', 'runtime_directory', 'runtime_fallback_directories'}
    assert all(Path(path).is_absolute() for path in params['runtime_fallback_directories'])
    mode = Path(params['source']).stem
    if mode.startswith('hold'):
        (Path(params['runtime_directory']).parent / 'probe-started').write_text(str(os.getpid()))
        time.sleep(120)
    if mode.startswith('invalid'):
        emit('error', error={'code': 'LOCAL_VIDEO_INVALID'}); sys.exit(1)
    if mode.startswith('changed'):
        Path(params['source']).write_bytes(b'changed file')
    emit('local_video_probed', width=1280, height=720, duration_ms=3000)
    sys.exit(0)
if request['method'] == 'transcribe_video':
    assert set(params) == {'source', 'staging_dir', 'runtime_directory', 'runtime_fallback_directories'}
    assert all(Path(path).is_absolute() for path in params['runtime_fallback_directories'])
    stage = Path(params['staging_dir'])
    mode = Path(params['source']).stem
    backend = 'cuda' if mode.startswith('cuda') else 'cpu'
    if backend == 'cuda': emit('transcription_progress', phase='segmenting', duration_seconds=3, backend=backend)
    emit('transcription_progress', phase='loading_model', duration_seconds=3, backend=backend)
    emit('transcription_progress', phase='recognizing', duration_seconds=3, backend=backend, completed_segments=1, total_segments=2)
    if mode.startswith('bad-progress-'):
        bad = {'backwards': (0, 2), 'total': (1, 3), 'overflow': (3, 2), 'missing': (None, 2), 'type': (True, 2)}[mode.removeprefix('bad-progress-')]
        emit('transcription_progress', phase='recognizing', duration_seconds=3, backend=backend,
             completed_segments=bad[0], total_segments=bad[1])
    if mode.startswith('hold'):
        if mode.startswith('hold-mcp'):
            import subprocess
            child = subprocess.Popen([sys.executable, '-c', 'import time;time.sleep(120)'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000 if sys.platform == 'win32' else 0)
            (stage / 'partial').write_bytes(b'partial')
            marker = Path(params['runtime_directory']).parent / 'mcp-transcription-started.json'
            temporary = marker.with_suffix('.tmp')
            temporary.write_text(json.dumps(dict(engine=os.getpid(), child=child.pid, stage=str(stage))), encoding='utf-8')
            temporary.replace(marker)
        time.sleep(120)
    if mode.startswith('fail'):
        emit('error', error={'code':'TRANSCRIPTION_FAILED'}); sys.exit(1)
    emit('transcription_progress', phase='recognizing', duration_seconds=3, backend=backend, completed_segments=2, total_segments=2)
    text = '' if mode.startswith('silent') else '欢迎体验。\nEnglish text.'
    (stage / 'transcript.txt').write_text(text, encoding='utf-8', newline='\n')
    timing = dict(schema_version=1, time_base='media_zero', timing_source='fsmn_vad', precision='vad_segment',
                  sample_rate=16000, frames=48000, vad_revision='6840bae4c5c92ee8c04faaf4db23dd0105098d7f',
                  segments=[] if not text else [dict(start_ms=0,end_ms=400,text='欢迎体验。'),dict(start_ms=600,end_ms=1000,text='English text.')])
    if mode.startswith('timing-'):
        flaw = mode.removeprefix('timing-')
        if flaw == 'overlap': timing['segments'][1]['start_ms'] = 300
        if flaw == 'version': timing['schema_version'] = 99
        if flaw == 'text': timing['segments'][0]['text'] = 'wrong'
        if flaw == 'duration': timing['frames'] = 1
    body = json.dumps(timing,ensure_ascii=False).encode()
    (stage / 'transcript-segments.json').write_bytes(body)
    descriptor = dict(filename='transcript-segments.json', bytes=len(body))
    if mode == 'timing-path': descriptor['filename'] = '../transcript-segments.json'
    if mode == 'timing-size': descriptor['bytes'] += 1
    emit('transcribed', filename='transcript.txt', bytes=len(text.encode()), no_speech=not text, duration_seconds=3, backend=backend, timing=descriptor)
    sys.exit(0)
if request['method'] == 'probe_video':
    assert set(params) == {'runtime_directory', 'source'}
    assert Path(params['source']).is_file()
    (Path(params['runtime_directory']).parent / 'metadata-probed').write_text('ready')
    emit('video_metadata', width=1920, height=1080, duration_ms=2500)
    sys.exit(0)
if request['method'] == 'extract_cover':
    assert set(params) == {'runtime_directory', 'staging_dir', 'filename'}
    stage = Path(params['staging_dir'])
    assert (stage / params['filename']).is_file()
    root = stage.parent.parent.parent
    mode = (root / 'cover-mode').read_text() if (root / 'cover-mode').exists() else 'success'
    (root / 'cover-started').write_text(str(os.getpid()))
    if mode == 'block':
        time.sleep(120)
    if mode == 'failure':
        emit('cover_extracted', cover_error='COVER_UNAVAILABLE')
    else:
        body = b'\x89PNG\r\n\x1a\nfixture'
        (stage / 'cover').write_bytes(body)
        emit('cover_extracted', cover_filename='cover', cover_bytes=len(body))
    sys.exit(0)
if request['method'] in ('identify_input', 'resolve_video') and source.path in ('/fixture-account-retry/', '/video/8091'):
    profile = params['profiles']['douyin']
    authenticated = profile.get('cookie') == 'sessionid=fixture-retry-current'
    result = dict(platform='douyin', video_id='8091', canonical_url='https://www.douyin.com/video/8091',
                  resolver='dtk' if params['resolver']=='dtk' else 'yt-dlp', kind='video')
    if request['method'] == 'identify_input':
        emit('identified', result=result)
    elif source.path == '/fixture-account-retry/' and not authenticated:
        emit('error', error={'code':'ACCESS_DENIED'})
    else:
        result.update(title='Authenticated fixture' if authenticated else 'Anonymous fixture',
                      duration_ms=1000, width=1080, height=1920, selected_format_id='1'*24,
                      formats=[dict(format_id='1'*24, container='mp4', codec='h264', width=1080, height=1920),
                               dict(format_id='2'*24, container='mp4', codec='h264', width=720, height=1280)])
        emit('resolved', result=result)
    sys.exit(0)
if request["method"] == "identify_input" and source.path == '/fixture-retry-permission/':
    emit('identified',result=dict(platform='douyin',video_id='123',canonical_url='https://www.douyin.com/video/123',kind='video',resolver='dtk' if params['resolver']=='dtk' else 'yt-dlp'))
    sys.exit(0)
if request["method"] == "identify_input":
    path=urlsplit(params["input"]).path
    album="/note/" in path
    video_id=path.rstrip("/").split("/")[-1]
    if platform == 'youtube': video_id=parse_qs(source.query)['v'][0]
    if path.startswith("/share"): video_id="601" if "album" in path else "123"
    canonical = params['input'] if platform != 'douyin' else f"https://www.douyin.com/{'note' if album or video_id=='601' else 'video'}/{video_id}"
    emit("identified",result=dict(platform=platform,video_id=video_id,canonical_url=canonical,kind="image_album" if album or video_id=='601' else "video",resolver="dtk" if album or video_id=='601' or params.get("resolver")=="dtk" else "yt-dlp"))
    sys.exit(0)
if request["method"] == "resolve_video" and source.path == '/fixture-retry-permission/':
    agent = params['profiles']['douyin']['user_agent']
    if agent != 'retry-permission-granted':
        emit('error', error={'code':'ACCESS_DENIED'})
    else:
        emit('resolved', result=dict(platform='douyin', video_id='123',
            canonical_url='https://www.douyin.com/video/123', resolver='dtk' if params['resolver']=='dtk' else 'yt-dlp',
            kind='video',title='Retried fixture',duration_ms=1000,width=720,height=1280,selected_format_id='1'*24,
            formats=[dict(format_id='1'*24,container='mp4',codec='h264',width=720,height=1280)],
            fixture_user_agent=agent,fixture_resolver=params['resolver']))
    sys.exit(0)
if request["method"] == "resolve_video" and source.path.endswith('/991001'):
    emit('error', error={'code':'ACCESS_DENIED','diagnostic':'WARNING: extractor fallback\nERROR: HTTP Error 403: Forbidden'})
    sys.exit(1)
if request["method"] == "resolve_video":
    if params.get('report_resolve_progress'):
        emit('resolve_progress', phase='loading_configuration')
        mode = params['input']
        if mode == 'progress-unknown': emit('resolve_progress', phase='invented_phase')
        if mode == 'progress-core-phase': emit('resolve_progress', phase='completed')
        if mode == 'progress-duplicate': emit('resolve_progress', phase='loading_configuration')
        emit('resolve_progress', phase='fetching_metadata')
        if mode == 'progress-backwards': emit('resolve_progress', phase='loading_configuration')
    if params["input"] == "invalid":
        emit("error", error={"code": "INVALID_INPUT"})
    elif params["input"] in ("block", "progress-block"):
        time.sleep(120)
    elif params["input"] == "album" or "/note/601" in params["input"]:
        if params.get('report_resolve_progress'):
            emit('resolve_progress', phase='selecting_formats')
            if params.get('preview_dir'): emit('resolve_progress', phase='loading_preview')
        images=[]
        for index, ext in enumerate(("jpeg", "webp"), 1):
            body=b"\xff\xd8\xfffixture" if ext=="jpeg" else b"RIFF\x10\x00\x00\x00WEBPfixture"
            name=f"preview-{index:03d}.{ext}"
            if params.get("preview_dir"): (Path(params["preview_dir"])/name).write_bytes(body)
            images.append(dict(width=100,height=200,quality_source="high_definition",preview_filename=name))
        emit("resolved", result=dict(platform="douyin",video_id="601",canonical_url="https://www.douyin.com/note/601",kind="image_album",resolver="dtk",title="离线图集",images=images))
    else:
        if params.get('report_resolve_progress'): emit('resolve_progress', phase='selecting_formats')
        video_id = params["input"].split(":", 1)[1] if params["input"].startswith("hold:") else "999" if params["input"] == "slow" else "123"
        if params["input"].startswith("https://www.douyin.com/video/"):
            video_id = params["input"].rstrip("/").rsplit("/", 1)[1]
        elif platform == 'tiktok': video_id=source.path.rsplit('/',1)[1]
        elif platform == 'youtube': video_id=parse_qs(source.query)['v'][0]
        cover={}
        if params.get("preview_dir"):
            if params.get('report_resolve_progress'): emit('resolve_progress', phase='loading_preview')
            image=b"\x89PNG\r\n\x1a\nfixture"
            (Path(params["preview_dir"])/"cover").write_bytes(image)
            cover=dict(cover_filename="cover",cover_bytes=len(image))
            if params.get('report_resolve_progress'): emit('resolve_progress', phase='loading_author')
            (Path(params['preview_dir'])/'author-avatar').write_bytes(image)
            cover.update(author_avatar_filename='author-avatar',author_avatar_bytes=len(image))
        formats=[dict(format_id="1"*24,container="mp4",width=1080,height=1920,filesize=40),
                 dict(format_id="2"*24,container="mp4",width=720,height=1280,filesize=20)]
        if video_id == '8611':
            formats=[dict(format_id='a'*24,container='mp4',codec='h265',audio_codec='aac',width=2160,height=3840,filesize=6000),
                     dict(format_id='b'*24,container='mp4',codec='h264',audio_codec='aac',width=1080,height=1920,filesize=8000)]
            if (Path(params['runtime_directory']).parent / 'manual-source-unavailable').exists():
                formats=formats[1:]
        emit("resolved", result=dict(platform=platform, video_id=video_id,
            canonical_url=params['input'] if platform != 'douyin' else "https://www.douyin.com/video/" + video_id,
            title="离线生命周期验证", author="fixture", author_profile=dict(id='fixture-author',nickname='作者昵称',handle='fixture',kind='user'), duration_ms=1000, resolver=params.get("resolver") if params.get("resolver") in ("dtk","yt-dlp") else "yt-dlp",kind="video", width=formats[0]['width'], height=formats[0]['height'], selected_format_id=formats[0]['format_id'],
            formats=formats, **cover))
else:
    stage = Path(params["staging_dir"])
    video_id = params["expected"]["video_id"]
    fixture_root = Path(params['runtime_directory']).parent
    if video_id == '991002' or video_id == '991003' and (fixture_root / 'raw-error-replacement').exists():
        emit('progress', downloaded_bytes=7, total_bytes=None, speed_bps=None)
        emit('error', error={'code':'NETWORK_ERROR','diagnostic':'ERROR: connection closed before media completed'})
        sys.exit(1)
    if video_id == '8091' and params['profiles']['douyin'].get('cookie') != 'sessionid=fixture-retry-current':
        emit('error', error={'code':'ACCESS_DENIED'})
        sys.exit(0)
    batch_author = params['expected'].get('author_id')
    if batch_author and video_id.startswith('815'):
        root = stage.parent.parent.parent
        (root / ('detail-started-' + video_id)).write_text(str(time.monotonic()))
        while not (root / ('release-detail-' + video_id)).exists():
            time.sleep(.01)
        if (root / ('fail-detail-' + video_id)).exists():
            emit('error', error={'code': 'AUTHOR_API_LIMIT'})
            sys.exit(0)
        (root / ('detail-finished-' + video_id)).write_text(str(time.monotonic()))
    replacement = b"replacement" if batch_author and any(
        (parent / "author-replacement-fixture").is_file() for parent in stage.parents
    ) else b""
    metadata = dict(platform='douyin', video_id=video_id, kind=params['expected']['kind'],
                    canonical_url=params['input'], resolver='dtk',
                    author_profile=dict(id=batch_author), title='Batch fixture') if batch_author else None
    avatar = {}
    if batch_author and params.get('fetch_author_avatar'):
        body = b"\x89PNG\r\n\x1a\nbatch-author-fixture"
        (stage / "author-avatar").write_bytes(body)
        (stage.parent.parent.parent / f"avatar-requested-{video_id}").touch()
        avatar = dict(author_avatar_filename='author-avatar', author_avatar_bytes=len(body))
    if params["expected"].get("kind") == "image_album":
        album=stage/"album"; album.mkdir()
        static = (stage.parent.parent.parent / "album-static").is_file()
        files=[];total=0
        for index, ext in enumerate(("jpeg", "webp"), 1):
            body=(b"\xff\xd8\xfffixture" if ext=="jpeg" else b"RIFF\x10\x00\x00\x00WEBPfixture") + replacement
            name=f"{index:03d}.{ext}"; (album/name).write_bytes(body);total+=len(body)
            files.append(dict(filename=name,bytes=len(body),sha256=hashlib.sha256(body).hexdigest(),width=100,height=200,quality_source="high_definition"))
            if index == 1 and not static:
                clip = b"\0\0\0\x18ftypmp42live-fixture"
                (album / "001.mp4").write_bytes(clip)
                files[-1]['video'] = dict(filename="001.mp4", bytes=len(clip), sha256=hashlib.sha256(clip).hexdigest())
                total += len(clip)
            emit("progress",downloaded_bytes=total,total_bytes=None,speed_bps=None,completed_items=index,total_items=2)
        emit("progress",downloaded_bytes=total,total_bytes=total,speed_bps=None,completed_items=2,total_items=2)
        if metadata is not None:
            metadata['images'] = files
        emit("download_finished",platform="douyin",video_id=video_id,kind="image_album",resolver="dtk",files=files,bytes=total,
             **({'metadata': metadata} if metadata is not None else {}), **avatar)
        sys.exit(0)
    if video_id.startswith(("8", "7")):
        root = stage.parent.parent.parent if stage.name == "media" else stage.parent.parent
        (root / ("started-" + video_id)).write_text(json.dumps(params["profiles"]))
        (stage / "video.mp4.part").write_bytes(b"partial")
        emit("progress", downloaded_bytes=7, total_bytes=None, speed_bps=None)
        while not (root / ("release-" + video_id)).exists():
            time.sleep(.01)
        if video_id.startswith("7"):
            emit("error", error={"code": "NETWORK_ERROR"})
            sys.exit(0)
        (stage / "video.mp4.part").unlink()
    if video_id in ('mergelog001','mergebad001'):
        emit('progress',phase='merging',downloaded_bytes=0,total_bytes=None,speed_bps=None)
        if video_id == 'mergebad001':
            emit('error',error={'code':'NETWORK_ERROR'})
            sys.exit(0)
    if video_id == "999":
        with (stage / "video.mp4.part").open("wb") as out:
            for i in range(500):
                out.write(b"x" * 1024)
                out.flush()
                emit("progress", downloaded_bytes=(i + 1)*1024, total_bytes=None, speed_bps=None)
                time.sleep(.03)
    else:
        body = b"\x00\x00\x00\x18ftypmp42fixture" + replacement
        output_fixture = stage.parent.parent.parent / 'output-fixture.mp4'
        if output_fixture.is_file():
            body = output_fixture.read_bytes()
        (stage / "video.mp4").write_bytes(body)
        emit("progress", downloaded_bytes=len(body), total_bytes=len(body), speed_bps=None)
        cover = {}
        if video_id in ("456", "fixture0001") or (batch_author and video_id == "501"):
            image = b"\x89PNG\r\n\x1a\ndownloaded-fixture"
            (stage / "cover").write_bytes(image)
            cover = dict(cover_filename="cover", cover_bytes=len(image))
        format_id = params.get("format_id")
        if metadata is not None:
            format_id = '1' * 24
            metadata['selected_format_id'] = format_id
        if params['expected']['platform'] == 'bilibili':
            mode_file = stage.parent.parent.parent / 'bilibili-author-mode'
            mode = mode_file.read_text() if mode_file.exists() else 'matching'
            body_avatar = b'\x89PNG\r\n\x1a\nBili download avatar'
            (stage / 'author-avatar').write_bytes(body_avatar)
            profile = {'id':'999' if mode == 'wrong-author' else '123'}
            if mode != 'avatar-only': profile['bio'] = '下载取得的B站简介'
            avatar = dict(author_avatar_filename='author-avatar', author_avatar_bytes=len(body_avatar),
                          author_profile=profile)
        emit("download_finished", platform=params['expected']['platform'], video_id=video_id,
            filename="video.mp4", container="mp4", bytes=len(body), format_id=format_id,
            **({'metadata': metadata} if metadata is not None else {}),
            **({'transferred_bytes':len(body)} if params['expected']['platform'] in ('youtube','bilibili') else {}),
            width=720 if params.get("format_id")=="2"*24 else 1080,height=1280 if params.get("format_id")=="2"*24 else 1920, **cover, **avatar)
