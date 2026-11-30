import json

import pytest
from yt_dlp import YoutubeDL
from yt_dlp.utils import DownloadError

import bridge
import engine
from diagnostics import exception_diagnostic, sanitize_diagnostic


def test_diagnostics_retain_useful_error_text_and_remove_credentials_and_signed_urls():
    params = {'profiles': {'douyin': {'cookie': 'session=fixture-cookie-value; token=other-cookie-value',
                                    'proxy': 'http://user:fixture-proxy-pass@proxy.invalid:8080'}}}
    raw = ('\x1b[31mWARNING: extractor fallback\x1b[0m\n'
           'ERROR: Unsupported URL: https://cdn.invalid/private/path?sig=fixture-signature\n'
           'Cookie: session=fixture-cookie-value\n'
           "headers={'Authorization': 'Bearer fixture-bearer'}\n"
           '{"token":"fixture-token"}\n'
           'plain fixture-cookie-value other-cookie-value fixture-proxy-pass\n'
           'HTTP Error 403: Forbidden\x00\x90')
    text = sanitize_diagnostic(raw, params)
    assert 'WARNING: extractor fallback' in text
    assert 'HTTP Error 403: Forbidden' in text
    assert 'ERROR: Unsupported URL:' in text
    for secret in ('fixture-cookie-value', 'other-cookie-value', 'fixture-proxy-pass',
                   'fixture-signature', 'fixture-bearer', 'fixture-token', 'cdn.invalid', '\x00', '\x90', '\x1b'):
        assert secret not in text
    assert sanitize_diagnostic(text, params) == text
    assert len(sanitize_diagnostic('长' * 10000)) == 4096


def test_netscape_cookie_values_are_redacted_even_outside_header_lines():
    params = {'profiles': {'youtube': {'cookie': '.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tfixture-netscape-secret'}}}
    assert 'fixture-netscape-secret' not in sanitize_diagnostic('failed: fixture-netscape-secret', params)


@pytest.mark.parametrize('profile', [
    {'proxy': 'http://https:fixture-proxy-pass@proxy.invalid:8080'},
    {'cookie': 'session=https'}, {'cookie': 'session=Authorization'}, {'cookie': 'session=Cookie'},
])
def test_secret_values_cannot_disable_url_or_header_redaction(profile):
    raw = ('HTTP Error 403: https://cdn.invalid/private/signedpath?sig=fixture-signed-secret\n'
           'Authorization: Bearer fixture-new-bearer\nCookie: new_session=fixture-new-cookie')
    value = sanitize_diagnostic(raw, {'profiles': {'youtube': profile}})
    assert 'HTTP Error 403' in value
    for sensitive in ('cdn.invalid', 'signedpath', 'fixture-signed-secret', 'fixture-new-bearer', 'fixture-new-cookie'):
        assert sensitive not in value


def test_control_cleanup_precedes_sensitive_syntax_detection():
    raw = 'HTTP Error 403: http\x00s://cdn.invalid/private?sig=fixture-signature\nAuthoriz\x90ation: Bearer fixture-bearer'
    value = sanitize_diagnostic(raw)
    assert 'HTTP Error 403' in value
    assert 'cdn.invalid' not in value and 'fixture-signature' not in value and 'fixture-bearer' not in value


@pytest.mark.parametrize('method', ['resolve_video', 'download_video'])
def test_real_engine_exception_keeps_logger_warnings_and_original_error(monkeypatch, tmp_path, method):
    def extract(self, *args, **kwargs):
        self.params['logger'].warning('extractor fallback')
        self.params['logger'].error('HTTP Error 403: Forbidden https://cdn.invalid/private?sig=hidden')
        raise DownloadError('ERROR: HTTP Error 403: Forbidden')

    monkeypatch.setattr(YoutubeDL, 'extract_info', extract)
    params = dict(input='https://www.tiktok.com/@fixture/video/123', profiles={})
    if method == 'download_video':
        params.update(staging_dir=str(tmp_path), expected=dict(platform='tiktok', video_id='123'), format_id='original')
    with pytest.raises(engine.EngineError) as caught:
        engine.operate(method, params, lambda *args, **kwargs: None)
    error = caught.value
    assert error.code == 'ACCESS_DENIED'
    text = exception_diagnostic(error, params)
    assert 'extractor fallback' in text and 'HTTP Error 403: Forbidden' in text
    assert 'cdn.invalid' not in text and 'sig=hidden' not in text


def test_bridge_terminal_error_has_optional_sanitized_diagnostic(monkeypatch):
    class Input:
        buffer = None

        def readline(self, *args):
            return json.dumps(dict(protocol_version=3, id='fixture', method='resolve_video',
                                   params={'profiles': {'douyin': {'cookie': 'session=fixture-secret'}}})).encode() + b'\n'

    source = Input()
    source.buffer = source
    messages = []
    monkeypatch.setattr(bridge.sys, 'stdin', source)
    monkeypatch.setattr(bridge, 'check_version', lambda: None)
    monkeypatch.setattr(bridge.threading.Thread, 'start', lambda self: None)
    monkeypatch.setattr(bridge, 'emit', messages.append)

    def fail(*args):
        raise engine.EngineError('ACCESS_DENIED', 'yt_dlp', 'ERROR: denied fixture-secret https://cdn.invalid/signed')

    monkeypatch.setattr(bridge, 'operate', fail)
    assert bridge.main() == 1
    value = messages[-1]['error']
    assert value['code'] == value['message'] == 'ACCESS_DENIED'
    assert value['stage'] == 'yt_dlp' and 'ERROR: denied' in value['diagnostic']
    assert 'fixture-secret' not in value['diagnostic'] and 'cdn.invalid' not in value['diagnostic']


def test_logger_bounds_history_and_drops_debug_payloads():
    logger = engine.SafeLogger()
    logger.debug('debug-private-payload')
    for i in range(20):
        logger.warning(f'warning {i}')
    assert len(logger.messages) == 8 and 'debug-private-payload' not in logger.diagnostic
    assert len(logger.diagnostic) <= 4096
