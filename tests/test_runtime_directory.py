import json
import sys
from pathlib import Path

import pytest

import engine
import local_tools
import nano_cuda
import runtime_dependencies as deps
import transcription as asr
from test_runtime_dependencies import isolated, fixture_downloads


def locations(isolated, monkeypatch):
    current, old = isolated / 'new-app' / 'runtime', isolated / 'old-app' / 'runtime'
    current.mkdir(parents=True)
    old.mkdir(parents=True)
    monkeypatch.setattr(local_tools, 'MANAGED_FALLBACK_DIRS', ())
    deps.configure(str(current), [str(old)])
    return current, old


def cpu_model(root, monkeypatch):
    monkeypatch.setattr(asr, 'FILES', [('model.gguf', 4), ('decoder.gguf', 4), ('vad.gguf', 4)])
    model = root / asr.MODEL_ID
    model.mkdir()
    for name, size in asr.FILES:
        (model / name).write_bytes(b'x' * size)
    (model / 'manifest.json').write_text(json.dumps(asr.MANIFEST))
    return model


def test_old_managed_tools_remain_available_and_system_tools_keep_priority(isolated, monkeypatch):
    current, old = locations(isolated, monkeypatch)
    binary = old / 'ffmpeg' / ('ffmpeg.exe' if sys.platform == 'win32' else 'ffmpeg')
    binary.parent.mkdir()
    binary.write_bytes(b'ffmpeg version 6.1.1\n')
    result = deps.status()
    assert result['directory'] == str(current)
    assert result['tools'][0]['available'] and result['tools'][0]['source'] == 'managed'
    assert result['tools'][0]['path'] == str(binary)
    system = isolated / 'system-ffmpeg'
    system.write_bytes(b'ffmpeg version 6.1.1\n')
    monkeypatch.setattr(local_tools.shutil, 'which', lambda name: str(system) if name == 'ffmpeg' else None)
    assert deps.status()['tools'][0]['path'] == str(system)
    assert deps.status()['tools'][0]['source'] == 'system'
    assert binary.read_bytes() == b'ffmpeg version 6.1.1\n'


def test_new_download_is_committed_under_current_root_without_modifying_old_files(isolated, monkeypatch):
    current, old = locations(isolated, monkeypatch)
    (old / 'keep-model').write_bytes(b'keep original')
    requests = fixture_downloads(monkeypatch, 'javascript')
    stage = current / '.install-fixture'
    stage.mkdir()
    result = deps.install('javascript', stage, lambda *_args, **_kwargs: None)
    suffix = '.exe' if sys.platform == 'win32' else ''
    assert (current / 'javascript' / ('deno' + suffix)).is_file()
    assert result['directory'] == str(current) and result['tools'][1]['source'] == 'managed'
    assert requests and (old / 'keep-model').read_bytes() == b'keep original'
    assert not (old / 'javascript').exists()


def test_cpu_status_and_actual_transcription_use_the_original_model(isolated, monkeypatch):
    current, old = locations(isolated, monkeypatch)
    model = cpu_model(old, monkeypatch)
    source = isolated / 'video.mp4'
    source.write_bytes(b'original video')
    monkeypatch.setattr(asr, 'native_program', lambda: source)
    assert deps.status()['tools'][2]['path'] == str(model)
    assert deps.status()['tools'][2]['available']
    monkeypatch.setattr(local_tools, 'installed_tool', lambda _: 'old-ffmpeg')
    monkeypatch.setattr(asr, 'run_process', lambda *_args, **_kwargs: 0)
    def recognize(audio, directory, stage, emit, backend, device):
        assert directory == model and backend == 'cpu'
        return dict(text='原目录模型仍可使用')
    monkeypatch.setattr(asr, 'recognize', recognize)
    events = []
    engine.operate('transcribe_video', dict(source=str(source), staging_dir=str(isolated),
                   runtime_directory=str(current), runtime_fallback_directories=[str(old)]),
                   lambda kind, **data: events.append((kind, data)))
    assert events[-1] == ('transcribed', dict(text='原目录模型仍可使用'))
    assert all((model / name).stat().st_size == size for name, size in asr.FILES)


def test_cuda_selection_and_model_use_old_root_until_new_selection_is_saved(isolated, monkeypatch):
    current, old = locations(isolated, monkeypatch)
    cpu = cpu_model(old, monkeypatch)
    model = old / 'fun-asr-nano-cuda'
    model.mkdir()
    monkeypatch.setattr(nano_cuda, 'MODEL_SIZE', 4)
    monkeypatch.setattr(nano_cuda, 'VAD_SIZE', 3)
    sizes = {name: 1 for name in nano_cuda.NATIVE_FILES + nano_cuda.CUDA_FILES + ('models-LICENSE', 'NVIDIA-CUDA-LICENSE')}
    sizes.update({nano_cuda.MODEL_FILE: 4, nano_cuda.VAD_FILE: 3})
    for name, size in sizes.items():
        (model / name).write_bytes(b'x' * size)
    (model / 'manifest.json').write_text(json.dumps(dict(nano_cuda.MANIFEST_ID, files=sizes)))
    (old / 'fun-asr-nano-backend.json').write_text('{"variant":"cuda"}')
    program = isolated / 'native'
    program.write_bytes(b'helper')
    monkeypatch.setattr(asr, 'native_program', lambda: program)
    monkeypatch.setattr(asr, 'vad_program', lambda: program)
    monkeypatch.setattr(nano_cuda, 'devices', lambda: pytest.fail('status must not query the GPU'))
    assert nano_cuda.selection_file().parent == current
    assert nano_cuda.selected() == 'cuda' and nano_cuda.directory() == model
    assert deps.status()['tools'][2]['available'] and deps.status()['tools'][2]['path'] == str(model)
    (current / nano_cuda.selection_file().name).write_text('{"variant":"cpu"}')
    assert nano_cuda.selected() == 'cpu'
    assert deps.status()['tools'][2]['path'] == str(cpu)
    assert (old / nano_cuda.selection_file().name).read_text() == '{"variant":"cuda"}'


@pytest.mark.parametrize('fallbacks', ['not-a-list', ['relative/path'], [None], [False]])
def test_fallback_paths_are_checked_at_the_engine_boundary(isolated, fallbacks):
    with pytest.raises(deps.DependencyError, match='ENGINE_PROTOCOL_ERROR'):
        deps.configure(str(isolated), fallbacks)
