"""Bounded, credential-free upstream diagnostics for a single download operation."""
import re
from urllib.parse import unquote, urlsplit

MAX_DIAGNOSTIC = 4096
_ANSI = re.compile(r'\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))')
_URL = re.compile(r'(?i)\b(?:https?|socks[45]h?|ftp)://[^\s<>"\']+')
_PRIVATE_FIELD = re.compile(r'(?i)\b(?:cookie|set-cookie|authorization|proxy-authorization|password|passwd|secret|token|access[_-]?token|refresh[_-]?token|api[_-]?key|signature|session(?:_?id)?|csrf|xsrf|credential)\b[\s"\']*[:=]')


def _secrets(params):
    profiles = params.get('profiles', {}) if isinstance(params, dict) else {}
    for profile in profiles.values() if isinstance(profiles, dict) else ():
        if not isinstance(profile, dict):
            continue
        cookie = profile.get('cookie')
        if isinstance(cookie, str) and cookie:
            yield cookie
            for line in cookie.splitlines():
                if '\t' in line:
                    yield line.rsplit('\t', 1)[-1]
                else:
                    for pair in line.split(';'):
                        if '=' in pair:
                            yield pair.split('=', 1)[1].strip()
        proxy = profile.get('proxy')
        if isinstance(proxy, str):
            try:
                parsed = urlsplit(proxy)
                for value in (parsed.username, parsed.password):
                    if value:
                        yield unquote(value)
            except ValueError:
                pass


def sanitize_diagnostic(text, params=None):
    if not isinstance(text, str):
        return None
    text = _ANSI.sub('', text)
    lines = []
    for line in text.splitlines():
        line = ''.join(c for c in line if c == '\t' or c.isprintable())
        if _PRIVATE_FIELD.search(line):
            line = '[认证信息已隐藏]'
        else:
            # The validated public source is already a separate history entry.
            # Free-text URLs can contain signed paths as well as query secrets.
            line = _URL.sub('[链接已隐藏]', line)
        lines.append(line)
    text = '\n'.join(lines)
    # Identify URLs/headers before replacing secrets: a credential such as "https"
    # or "Authorization" must not alter the syntax used to recognize them.
    for secret in sorted({value for value in _secrets(params) if value}, key=len, reverse=True):
        text = text.replace(secret, '[已隐藏]')
    return text.strip()[:MAX_DIAGNOSTIC] or None


def exception_diagnostic(error, params=None):
    diagnostic = getattr(error, 'diagnostic', None)
    cause = error.__cause__ or error.__context__
    if cause is not None:
        text = str(cause)
        if text and text != str(error) and text not in (diagnostic or ''):
            diagnostic = '\n'.join(filter(None, (diagnostic, text)))
    return sanitize_diagnostic(diagnostic, params)
