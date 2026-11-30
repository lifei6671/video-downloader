# YouTube 内置登录验证

## 本次实现

YouTube 平台账号改为与其他网页平台相同的“内置登录 / 手动 Cookie”。已有手动配置仍按原模式启用；没有认证配置时默认展示内置登录。手动页保留“打开 YouTube 登录”的系统浏览器入口，外部入口不会自动导入 Cookie。

- 原生登录直接使用 Captae 对应的 Google 官方 ServiceLogin 入口，回跳目标为 YouTube；使用按平台隔离的浏览器环境和系统 WebView 真实身份，不伪造 UA。
- HTTPS 导航仅放行 `www.youtube.com`、`youtube.com`、`accounts.youtube.com`、`accounts.google.com`、`gds.google.com`、`consent.youtube.com`、`consent.google.com`。这些仅为登录窗口的导航范围，不扩大引擎下载白名单。
- 登录必须回到 YouTube，并存在未过期且路径匹配的 `SAPISID` 或 `__Secure-3PAPISID`；仅导出 YouTube 域 Cookie。Cookie 和浏览器身份通过已有事务一起保存，下载沿用现有任务快照和 yt-dlp。
- 重新登录和清除会话时清理该 YouTube 浏览器环境中的 Google/YouTube Cookie；保留手动 Cookie 和 LocalStorage。取消或失败不会覆盖应用已保存的会话或身份。
- 清除手动 Cookie 后停留在手动编辑页，保留正在操作的面板上下文。

## 实际验证

| 检查 | 结果 |
| --- | --- |
| Rust `platform_login` 桌面测试 | PASSED，8 项，含导航来源、回跳完成条件、登录标记、有效期/路径、Google 导出排除和清理范围 |
| Rust `login_identity_is_atomic_persistent_isolated_and_separate_from_manual_cookie` | PASSED，包含 YouTube 的六平台绑定、认证切换、重启、事务失败保留及手动 UA 隔离 |
| Python `tests/test_browser_identity.py` | PASSED，15 项；以两种合成 YouTube 标记调用实际固定版本 yt-dlp 授权方法，验证 Google/CDN 不携带 Cookie |
| `tests/youtube-login.browser.js` | PASSED，1440×900 / 1280×800 / 1024×680，登录、取消、切换、清除失败保留、独立手动 Cookie、外部入口和默认面板 |
| `tests/device-identity.browser.js` | PASSED，三个视口，六平台身份绑定和清除、手动 UA 独立、外部入口不猜测身份 |
| `tests/platform-settings.browser.js` | PASSED，11 项，原 YouTube 手动 Cookie/代理/重启/失败保留等流程 |
| `tests/platform-account-indicators.browser.js` | PASSED，三个视口，平台图标、配置状态、保存/清除、键盘、减少动态效果 |
| `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features desktop --all-targets -- -D warnings` | PASSED |
| Windows Debug 原生构建 | PASSED，`npm run desktop:build -- --debug --config .local/captae-ui-delivery/tauri.preview.json -- --locked`，包含 TypeScript / Vite；保留已有构建警告 |
| 原生设置与登录窗口 | PASSED，实际预览版打开“设置 → 平台账号 → YouTube → 内置登录”，点击后创建“登录 YouTube”原生窗口，关闭窗口后解除等待并保留匿名状态 |
| Google 登录页面加载 | PASSED，更换为官方 ServiceLogin 入口后，用户实际完成密码输入并到达两步验证页面；此前初始 YouTube 入口曾返回 `ERR_CONNECTION_CLOSED`，不再据此判断当前 Google 流程 |
| 真实账号登录 | PASSED，用户本人手动输入密码并在手机确认；补齐 gds 来源后用户确认“已登录成功并自动关闭”，原生域名日志依次经过 gds.google.com、accounts.google.com、accounts.youtube.com、www.youtube.com；代理未调整 |
| 登录后媒体下载 | NOT_RUN，本次没有代用户执行真实媒体下载；离线测试仍以合成会话验证传递和 yt-dlp 识别 |
| macOS Intel / Apple Silicon 原生流程 | NOT_RUN |

## 本地预览

已重新启动 `src-tauri/target/debug/yingqu.exe`，窗口名“映取 UI 预览”，使用 `me.disign.yingqu.ui-preview` 独立应用数据。原正式安装版保持运行，不修改其配置。预览停留在 YouTube 账号设置页，用户完成登录后登录窗口已自动关闭。

本次没有提交、推送或发布，也没有调整本机代理设置。Google 可能按环境要求额外验证或拒绝内嵌浏览器，此时保留手动 Cookie 路径。规则见 [平台设备信息](platform-device-identity.md) 和 [YouTube 说明](youtube-validation.md)。


## 手机确认后页面停滞的修复

用户输入密码并在手机确认后，桌面仍停在 Google 两步验证页；此前也曾在“更快登录”页取消系统验证后停滞。仅凭通行密钥提示不足以归因。

通过 Debug 版仅含协议、域名和放行结果的导航诊断，实际复现到 `scheme=https host=gds.google.com allowed=false`。应用此前没有放行 Google 的该后续跳转，因此页面没有完成导航。本次仅为 YouTube 登录增加精确的 `https://gds.google.com` 来源；HTTP、非默认端口、相似恶意域名仍拒绝。该来源不能作为登录完成来源，也不进入 Cookie 导出范围。

修复后用户本人实测登录成功，登录窗口自动关闭。Rust 8 项登录测试、Clippy 和 Windows Debug 编译通过。Debug 导航诊断不记录完整 URL、查询参数、Cookie、密码或验证码。完整原生登录结果单独记录，不以域名测试代替。

导航修复时另记录的 Windows 父域 Cookie 清理风险，已在后续授权任务中使用原生 WebView2 对象删除及有限时回读确认修复；真实隔离目录合成 Cookie 的清理、保留及重开回归已通过，见 [Windows 会话清理验证](2026-11-29-windows-session-cleanup-validation.md)。它与实测的 gds 导航拒绝是两个独立问题。
