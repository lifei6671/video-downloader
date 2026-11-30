import type { Profile, Task } from '../api';
import { taskSourceUrl } from './download-identity.ts';
import { shareLinkHint } from './share-link-hint.ts';

const accountPlatforms = new Set(['douyin', 'tiktok', 'youtube', 'bilibili', 'xiaohongshu', 'weixin']);
const authErrors = new Set(['ACCESS_DENIED', 'RISK_CONTROL', 'BROWSER_COOKIES_UNAVAILABLE',
  'PLATFORM_LOGIN_REQUIRED', 'AUTHOR_LOGIN_REQUIRED', 'WEIXIN_LOGIN_REQUIRED', 'WEIXIN_COOKIE_EXPIRED',
  'BROWSER_PROXY_UNSUPPORTED', 'DOUYIN_ALBUM_AUTH_REQUIRED']);

export function taskPlatform(task: Task) {
  return task.video?.platform || shareLinkHint(taskSourceUrl(task), task.output_preset ?? 'original')?.platform
    || (task.error?.startsWith('WEIXIN_') ? 'weixin' : task.error === 'AUTHOR_LOGIN_REQUIRED'
      || task.error === 'DOUYIN_ALBUM_AUTH_REQUIRED' ? 'douyin' : '');
}

export interface TaskProblem {
  title: string;
  hint?: string;
  accountPlatform?: string;
  accountLabel?: string;
}

/** Only confirmed media/access failures offer account recovery; no browser/plugin fallback. */
export function taskProblem(task: Task, profiles: Profile[], fallback: string): TaskProblem | null {
  if (task.status !== 'failed' || !task.error) return null;
  const platform = taskPlatform(task), profile = profiles.find(item => item.platform === platform);
  const account = profile && accountPlatforms.has(platform) ? platform : undefined;
  const active = profile?.account_auth === 'login' ? profile.login_configured
    : profile?.account_auth === 'manual' ? profile.cookie_configured : false;
  if (['INVALID_INPUT', 'UNSUPPORTED_PLATFORM'].includes(task.error)) {
    return { title: '暂不支持此链接', hint: '请使用支持平台的作品分享链接。' };
  }
  if (task.error === 'WEIXIN_MEDIA_PROTECTED') {
    return { title: '此作品暂不支持下载', hint: '当前无法保存为可播放的文件。' };
  }
  if (task.error === 'DOUYIN_ALBUM_AUTH_REQUIRED') {
    return { title: '匿名方式暂不支持此图集', hint: active ? '可使用自动解析重试；若仍失败，可重新登录或更新 Cookie。' : '请登录抖音或设置 Cookie，再使用自动解析重试。',
      accountPlatform: account, accountLabel: active ? '账号设置' : '登录或设置 Cookie' };
  }
  if (task.error === 'UNSUPPORTED_CONTENT') {
    return { title: '当前方式暂无法解析此作品', hint: account
      ? ['douyin','tiktok','xiaohongshu'].includes(platform) ? '可尝试登录或更新 Cookie；图集请使用自动解析。'
        : '可尝试登录或更新 Cookie 后重试。' : '当前内容类型或解析方式暂不受支持。',
      accountPlatform: account, accountLabel: active ? '账号设置' : '登录或设置 Cookie' };
  }
  if (authErrors.has(task.error)) {
    return { title: task.error === 'RISK_CONTROL' ? '平台暂时限制了访问'
      : task.error === 'BROWSER_PROXY_UNSUPPORTED' ? '匿名解析无法使用当前代理' : '需要更新平台访问权限',
      hint: account ? active ? '可尝试重新登录或更新 Cookie，然后重试。' : '可登录账号或设置 Cookie 后重试。'
        : '请检查账号或网络设置后重试。', accountPlatform: account, accountLabel: active ? '账号设置' : '登录或设置 Cookie' };
  }
  return { title: fallback };
}

export function taskProblemCopy(task: Task, problem: TaskProblem) {
  return [problem.title, problem.hint, taskSourceUrl(task)].filter(Boolean).join('\n');
}
