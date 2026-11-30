# 抖音公开视频匿名解析

桌面应用在抖音未启用内置登录或手动 Cookie、引擎为自动或 yt-dlp、输入为单个视频时，使用隐藏的系统 WebView 读取官方页面自己的详情响应，再交给既有 Python DouyinIE 媒体 parser、格式选择和下载器。短链接先由现有引擎确认目标，图集继续走 DTK，作者批量继续要求原有认证。明确选择 DTK 时不切换引擎。启用 Cookie 或登录的任务保持原路径，不因认证失败偷偷改走匿名会话。

视频链接包括 `/video/<id>`、`iesdouyin.com/share/video/<id>` 和带 `modal_id=<id>` 的精选页或个人主页。统一归一化为 `https://www.douyin.com/video/<id>`；选中了视频的个人主页进入单视频下载，普通主页仍走作者功能。明确的 `/note/<id>` 图集不被查询参数改成视频。剪贴板与输入平台提示使用同一识别范围，短链接最终落点也按此归一化。

## 会话与数据

- Windows 使用独立的 `platform-browser/douyin-public/<网络路由摘要>` 访客目录，不读取、清理或修改 `platform-browser/douyin` 登录目录。macOS 使用临时私密 WebView；原有登录窗口不变。
- 页面保持系统 WebView 的原生 UA，不导出 Cookie，也不伪造浏览器签名。读取到的原生 UA 用于同次媒体请求。浏览器产生匿名访客状态，因此“无需登录”并不代表页面没有匿名 Cookie。
- WebView 不可见、不获焦点、静音，不接受新窗口；远端页面没有主窗口的 Tauri capability。初始化脚本只观察官方详情请求，回传时验证作品 ID、视频类型和大小。
- 原始详情及带签名媒体 URL 只在内存和受限 stdin JSONL 中传递，不进入任务事件、SQLite、参数列表或普通日志。封面、作者与公开格式继续经过原有缓存和媒体请求边界。
- 预览和正式下载分别获取详情；已缓存的预览不会用于复用过期媒体地址。原有规格、音频转换、文件校验、不覆盖提交、同步及备份流程保持不变。

## 生命周期与失败

隐藏读取串行执行，每次使用唯一窗口标识，成功、失败、取消和应用退出都会请求销毁。等待读取锁时也能取消。访客目录保留，不在 Windows WebView2 活跃时递归删除会话目录。

单次页面读取最多 25 秒，未得到可用详情返回 `RISK_CONTROL`。仅此类临时失败会重新打开页面，包含首次在内最多 3 次，页面等待合计最多 75 秒（不含排队与短链接解析）。同一作品的详情接口累计 3 次返回不可用响应（签名拒绝、空响应、格式异常或错误状态）时提前结束本次读取；有效详情优先于拒绝提示。接口明确返回作品不可用（成功状态、空详情并带过滤结果）时立即报 `NOT_FOUND`，已识别为图集时返回 `UNSUPPORTED_CONTENT`，不把它们误报为风控并重复打开页面。取消后不再打开新页面，代理不支持、数据异常等其他错误立即返回。不会自动提交登录或处理验证码，也不增加签名算法。

Windows 直连明确禁用系统代理；无认证 HTTP、SOCKS5 代理沿用平台配置。Wry 不传递代理认证信息，因此匿名隐藏解析遇到认证代理或其他代理类型时明确返回 `BROWSER_PROXY_UNSUPPORTED`，不静默改走直连。登录或手动 Cookie 路径仍支持原有代理能力。

引擎版本为 `0.18.1`，协议保持 v3。Rust/Python 握手版本、协议 fixture 和打包引擎必须一起更新。`douyin_web_detail` 为桌面内部参数，不增加公开网络接口。M1 探针没有 WebView，继续保持原有解析方式。

## 与 Captae 的下载差异

同档 CDN 优先于可能被拦截的 `/aweme/v1/play/` 地址，根 Referer、下载前刷新详情、规格身份复核、bytevc2 与水印过滤沿用已有 yt-dlp 适配。实际选择、下载和格式处理在同一 Python 操作中完成，隐藏页面不会直接下载媒体。

以下差异有意保留：已有登录/Cookie 继续使用明确配置的认证路径；匿名访客目录与登录目录隔离。图集、实况照片、作者扫描及批量下载保留本项目原有能力。不会照搬“所有 MP4 均推定带 AAC”或“按码率删除 H.265 规格”的规则；现有逐地址音轨证据校验避免下载无声视频，真实可用的高清规格仍保留。封面继续优先原始比例版本。保存名称仍遵循用户的命名规则，不自动截掉话题或重写标题。

## 来源与开发验证

参考 [Captae](https://github.com/sol1560/Captae) `aa60a59af2c083d2f1b176f7d8ef7e244a255f28` 的隐藏页面架构，独立编写本项目的原生桥接与脚本，未复制 AGPL 源码，不增加签名算法或外部解析服务。

开发探针 `douyin-page-probe` 仅在 `desktop,probe` 功能下构建，使用独立应用标识、临时数据库和默认无凭据配置。它调用相同原生 reader 和完整任务队列，只输出公开状态，不输出原始详情或媒体地址：

```powershell
cargo build --manifest-path src-tauri/Cargo.toml --features desktop,probe --bin douyin-page-probe --locked
src-tauri/target/debug/douyin-page-probe.exe https://www.douyin.com/video/作品ID D:\absolute\isolated-output
```

追加 `--cancel` 可检查解析中的取消。不要用生产数据库或用户登录目录替代探针隔离配置。当前实际验证结果见[验收记录](2026-11-29-douyin-public-webview-validation.md)。
