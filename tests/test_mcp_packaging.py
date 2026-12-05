"""Installation checks must reject incomplete or mismatched shipped files."""
import importlib.util
import json
import re
import shutil
import subprocess
import textwrap
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('check_packaged_mcp', ROOT / 'scripts/check_packaged_mcp.py')
packaging = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packaging)


def test_release_resources_exist_before_packaging():
    resources = json.loads((ROOT / 'src-tauri/tauri.release.conf.json').read_text(encoding='utf-8'))['bundle']['resources']
    engine = '../python-engine/dist/video-engine/'
    assert engine in resources
    # PyInstaller produces the engine directory in the build job. Notice files
    # are source artifacts and must already exist in a clean checkout.
    for source in resources:
        if source != engine:
            assert (ROOT / 'src-tauri' / source).exists(), f'Missing release resource: {source}'


@pytest.mark.parametrize('platform', ['macos-x64', 'macos-arm64'])
def test_macos_release_keeps_app_for_post_bundle_checks(platform):
    workflow = (ROOT / '.github/workflows/release.yml').read_text(encoding='utf-8')
    targets = dict(re.findall(r'platform: (macos-\S+)\s+runner: \S+\s+bundles: (\S+)', workflow))
    assert {'app', 'dmg'} <= set(targets[platform].split(','))


def test_missing_desktop_or_notices_is_not_a_valid_install(tmp_path):
    with pytest.raises(ValueError, match='Missing packaged MCP file'):
        packaging.check_app(tmp_path)


def test_mismatched_notices_are_rejected_before_launch(tmp_path):
    for name in ['yingqu.exe', 'yingqu']:
        (tmp_path / name).write_text('not executable')
    (tmp_path / 'licenses').mkdir()
    (tmp_path / 'licenses/mcp-licenses.txt').write_text('outdated or incomplete notices')
    with pytest.raises(ValueError, match='licenses do not match'):
        packaging.check_app(tmp_path)


def test_nsis_comparison_allows_only_the_expected_main_marker(tmp_path):
    built, installed = tmp_path / 'build', tmp_path / 'installed'
    built.mkdir(); installed.mkdir()
    (built / 'yingqu.exe').write_bytes(b'prefix__TAURI_BUNDLE_TYPE_VAR_UNKsuffix')
    (installed / 'yingqu.exe').write_bytes(b'prefix__TAURI_BUNDLE_TYPE_VAR_NSSsuffix')
    packaging.verify_windows_binaries(installed, built, 'yingqu.exe')
    (installed / 'yingqu.exe').write_bytes(b'prefix__TAURI_BUNDLE_TYPE_VAR_NSSchanged')
    with pytest.raises(ValueError, match='beyond the Tauri NSIS marker'):
        packaging.verify_windows_binaries(installed, built, 'yingqu.exe')


def test_http_mcp_install_does_not_need_a_command_helper(tmp_path):
    for name in ['yingqu.exe', 'yingqu']:
        (tmp_path / name).write_bytes(b'isolated synthetic desktop')
    (tmp_path / 'licenses').mkdir()
    shutil.copy2(ROOT / 'vendor/mcp-licenses.txt', tmp_path / 'licenses/mcp-licenses.txt')
    packaging.check_app(tmp_path)


@pytest.mark.parametrize('workflow,step', [('ci.yml', 'Build desktop release'), ('release.yml', 'Build installer')])
@pytest.mark.parametrize('signing_code', [0, 42])
def test_build_checks_preserve_signing_failures_and_fill_cache(tmp_path, workflow, step, signing_code):
    pwsh = shutil.which('pwsh')
    if not pwsh:
        pytest.skip('PowerShell 7 is required for the CI shell failure-path check')
    lines = (ROOT / '.github/workflows' / workflow).read_text(encoding='utf-8').splitlines()
    start = lines.index(f'      - name: {step}')
    start = next(i + 1 for i in range(start, len(lines)) if lines[i] == '        run: |')
    end = next((i for i in range(start, len(lines)) if lines[i] and not lines[i].startswith('          ')), len(lines))
    commands = textwrap.dedent('\n'.join(lines[start:end]))
    # Exercise the macOS shell branch on this host, substituting only external
    # commands. A signing error must survive a subsequent successful Python check.
    commands = commands.replace('$IsMacOS', '$true').replace('$IsWindows', '$false')
    commands = commands.replace('${{ matrix.bundles }}', 'app,dmg')
    script = tmp_path / 'ci-failure.ps1'
    expected_bundles = 'app,dmg' if workflow == 'release.yml' else 'app'
    script.write_text(f"$global:ExpectedBundles = '{expected_bundles}'\n" + """$ErrorActionPreference = 'Stop'
$global:BuiltDesktop = $false
function npm {
    $bundle = [array]::IndexOf($args, '--bundles')
    if ($bundle -ge 0 -and $args[$bundle + 1] -ne $global:ExpectedBundles) {
        $global:LASTEXITCODE = 38
        return
    }
    $global:BuiltDesktop = $true; $global:LASTEXITCODE = 0
}
function python {
    if ($args[0] -eq 'scripts/update_mcp_licenses.py' -and !$global:BuiltDesktop) {
        $global:LASTEXITCODE = 37
    } else { $global:LASTEXITCODE = 0 }
}
""" + f'function codesign {{ $global:LASTEXITCODE = {signing_code} }}\n'
        + commands + '\nexit $LASTEXITCODE\n', encoding='utf-8-sig')
    result = subprocess.run([pwsh, '-NoProfile', '-File', str(script)], capture_output=True, timeout=15)
    assert result.returncode == signing_code, result.stderr.decode(errors='replace')
