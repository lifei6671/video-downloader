# 开发、验证与发布

本文面向开发者，以下命令均在仓库根目录执行。产品介绍与使用流程见[项目首页](../README.md)。

## Windows 开发与测试

需要 Rust/Cargo、uv；在仓库根目录 PowerShell 执行：

```powershell
uv venv --python 3.12 .venv
uv pip sync --python .venv/Scripts/python.exe python-engine/requirements-dev.txt
cargo build --manifest-path src-tauri/Cargo.toml --features probe --bin m1-probe
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --features probe --all-targets -- -D warnings
.venv/Scripts/python.exe -m pytest -q
```

pytest 包含 Rust/Python 进程集成测试，必须先构建探针；测试使用隔离 HTTP fixture，不访问真实平台。运行依赖固定 yt-dlp 2026.11.23 与 DTK 5.1.13 白名单切片，协议 v3，具体版本见锁文件。

## macOS 开发与打包

需要 Xcode Command Line Tools、Rust/Cargo、Node/npm 和 uv；Intel 与 Apple Silicon 必须分别在对应架构的 Mac 上构建 Python 引擎，不混用 Windows 产物或另一架构的 `.venv`。以下命令在仓库根目录的 zsh 执行：

```sh
uv venv --python 3.12 .venv
uv pip sync --python .venv/bin/python python-engine/requirements-dev.txt
uv pip check --python .venv/bin/python
npm ci
cargo build --locked --manifest-path src-tauri/Cargo.toml --features probe --bin m1-probe
cargo test --locked --manifest-path src-tauri/Cargo.toml
.venv/bin/python -m pytest -q
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features desktop,probe --all-targets -- -D warnings
.venv/bin/python scripts/build_asr.py
.venv/bin/python -m PyInstaller --noconfirm --distpath python-engine/dist --workpath python-engine/build python-engine/pyinstaller.spec
.venv/bin/python scripts/check_packaged_engine.py python-engine/dist/video-engine/video-engine
npm run desktop
```

生成包含完整引擎的应用与磁盘映像：

```sh
APPLE_SIGNING_IDENTITY=- npm run tauri -- build --features desktop --config src-tauri/tauri.release.conf.json --bundles app,dmg -- --locked
codesign --verify --deep --strict src-tauri/target/release/bundle/macos/映取.app
.venv/bin/python scripts/check_packaged_engine.py src-tauri/target/release/bundle/macos/映取.app/Contents/Resources/video-engine/video-engine
open src-tauri/target/release/bundle/macos/映取.app
```

应用位于 `src-tauri/target/release/bundle/macos/映取.app`，DMG 位于相邻的 `bundle/dmg/`。`-` 是本地 ad-hoc 签名；按 2026-10-14 用户决定，macOS 不要求 Developer ID、证书或公证，不将这些设置为本次验收阻塞项。本地签名检查不代表下载后的 Gatekeeper 场景已验证。

日常 CI 的两种 macOS 架构均生成 ad-hoc 签名的 `.app`，并执行 `codesign --verify --deep --strict`；Release 另生成 DMG。

`tauri.macos.conf.json` 自动合并，声明最低 macOS 13.3，以匹配现有 Tailwind 4 的 Safari/WebKit 16.4 要求；13.3 实机兼容性仍待验证。依据：[Tailwind 浏览器要求](https://tailwindcss.com/docs/compatibility)、[WebKit 16.4](https://webkit.org/blog/13966/webkit-features-in-safari-16-4/)。Apple Silicon 本机证据及剩余验收见 [macOS 验证记录](macos-validation.md)。

主窗口在 macOS 使用 Overlay 标题栏并保留系统红黄绿按钮，网页预留40px标题栏及左侧78px按钮区域。窗口创建时注入平台标识，不根据浏览器 UA 判断系统。启动 `npm run dev` 后，在现有 Playwright CLI 的独立会话打开 `http://127.0.0.1:1420/tests/fixtures/background-download.html?scenario=visual-list`，执行 `playwright-cli --session <会话名> run-code --filename tests/macos-window.browser.js`，覆盖三个设计视口、侧栏键盘、Cmd+K、设置、访达菜单、流式播放及启动失败。该用例只模拟 IPC；原生红黄绿按钮、全屏、菜单栏、Dock 和退出需另用独立 identifier 的应用验证，不能使用日常资料库。

开发依赖锁文件包含平台标记：`macholib` 只在 macOS 安装，`pefile` / `pywin32-ctypes` 只在 Windows 安装。更新锁文件使用 `uv pip compile --universal python-engine/requirements-dev.in -o python-engine/requirements-dev.txt`，避免再次生成只适用当前主机的清单。

## 真实下载验证

TikTok 便捷入口默认读取 `tests/TikTok.txt`、Edge 150 UA 和 SOCKS5 `127.0.0.1:3067`：

```powershell
.venv/Scripts/python.exe scripts/run_m1.py
.venv/Scripts/python.exe scripts/run_m1.py --proxy http://127.0.0.1:3067
.venv/Scripts/python.exe scripts/run_m1.py --direct
```

可用 `--url`、`--cookie-file`、`--user-agent`、`--output-dir` 覆盖 TikTok 样本。双平台或抖音验证使用配置文件。将以下内容保存到忽略目录 `.local/probe.json`，替换有效作品链接；抖音使用直连，TikTok 单独配置代理。UA 应与 Cookie 来源一致，但不代表 TLS 浏览器指纹相同。

```json
{
  "inputs": ["https://www.douyin.com/video/作品ID", "https://www.tiktok.com/@作者/video/作品ID"],
  "profiles": {
    "douyin": {"cookie_file": "tests/douyin.txt", "proxy": null},
    "tiktok": {"cookie_file": "tests/TikTok.txt", "proxy": "http://127.0.0.1:3067"}
  },
  "output_dir": ".local/downloads"
}
```

```powershell
.venv/Scripts/python.exe scripts/run_m1.py .local/probe.json
```

匿名与手动 Cookie 的回退 UA 为 Edge 150；可在各 profile 中设置 `user_agent`。内置登录使用会话绑定的原生浏览器信息，见[设备信息](platform-device-identity.md)。`proxy: null` 明确直连，不继承环境代理。没有 Cookie 时省略 `cookie_file`。相对路径按执行时工作目录解释；Cookie 文件是单行 `name=value; name=value`，仅在内存读取，经 stdin 传递，不进入命令参数或日志。`tests/douyin.txt`、`tests/TikTok.txt` 已忽略，其他私有文件放在 `.local/` 或仓库外，不得提交。

探针串行处理输入，每次解析和下载分别启动一个 Python 操作进程。下载重新解析规范链接，核对作品身份后写入任务暂存目录；Rust 验证并提交 `平台_作品ID.mp4/webm`，已有同名文件不覆盖，重复验证使用新输出目录。支持直接 HTTP(S) 单文件视频及图集；图集保存为任务独占目录，按实际格式编号，不转码。直播、分轨、HLS/DASH、转码或断点续传不支持。

`resolved` 表示解析成功，`progress` 表示字节进度，`completed` 表示该文件提交成功。任何输入失败时整体退出码为 1，其他成功文件保留；配置错误为 2。Ctrl+C 取消网络操作、回收进程并清理暂存。独立调用 bridge 时须持续保持 stdin 打开直到进程退出；EOF 会终止操作。M1 不负责异常崩溃后的暂存恢复，桌面任务恢复见 M2 验证记录。

## Windows 引擎打包

```powershell
.venv/Scripts/python.exe -m PyInstaller --noconfirm --distpath python-engine/dist --workpath python-engine/build python-engine/pyinstaller.spec
.venv/Scripts/python.exe scripts/run_m1.py .local/probe.json --probe src-tauri/target/debug/m1-probe.exe --engine python-engine/dist/video-engine/video-engine.exe
```

必须一起分发 `video-engine/` 整个目录，包含 `_internal` 与许可证。运行器仅供开发便利；原生探针可直接启动打包 exe，通过 stdin 接收 JSON（调用方将 `cookie_file` 转换为内存 `cookie`）。当前已验证隔离 PATH 与 cwd 的原生调用，尚未在全新无 Python 虚拟机验证，也不是 Tauri 安装包；macOS 需单独构建与实测。

[旧引擎 M1 记录](m1-legacy-validation.md)和[独立 yt-dlp 试验记录](ytdlp-validation.md)仅供历史参考，旧脚本与引擎已退役。

## M2 桌面开发

先按上文构建 PyInstaller 引擎，然后执行：

```powershell
npm ci
npm run desktop
```

Windows 桌面主程序的 Debug 和 Release 构建均使用 GUI 子系统，启动时不附带命令行窗口；`m1-probe` 保留命令行探针用途。调试诊断可将标准输出和错误重定向到本机日志，预览时正常显示应用窗口。

前端检查：`npm run build`。完整桌面编译：`npm run desktop:build`（不生成安装器）。该命令先使用项目 `.venv` 执行打包引擎检查，对照当前 Rust 的引擎及 yt-dlp 版本；切换分支后若提示 sidecar 版本不匹配，先按本文 PyInstaller 命令重建整个 `python-engine/dist/video-engine/`，再编译桌面程序，不复用其他分支的忽略产物。Rust 桌面门禁：`cargo test --manifest-path src-tauri/Cargo.toml`、`cargo clippy --manifest-path src-tauri/Cargo.toml --features desktop,probe --all-targets -- -D warnings`。

桌面 release 构建必须设置 `YINGQU_TELEGRAM_API_ID`（正 `i32` 整数）和 `YINGQU_TELEGRAM_API_HASH`（32 位 ASCII 十六进制字符串），否则 Rust 构建检查直接失败。`telegram-app.local.json` 仅用于 debug，不会自动用于 release 预览；本机打包需在构建进程环境中显式提供身份，不能把值写入命令行或日志。应用身份的来源与存储约定见 [Telegram 构建配置](telegram-storage-implementation.md#构建与本机应用身份)。`master` 推送的 CI 和 Release 工作流从同名 GitHub Actions Secrets 注入这两个变量。指向 `master` 的 PR 运行相同的三平台离线测试、Rust lint 和打包引擎检查，桌面应用使用无需 Telegram 身份的 debug 构建。缺失 Secrets 会阻止生成可交付应用。


在设置页分别保存两平台 Cookie、User-Agent 与 HTTP/SOCKS5 代理，再粘贴作品链接。Cookie 直接存本机应用数据目录的 SQLite，在设置页多行文本框回显；含密码的代理存系统凭据。下载目录默认为系统下载目录下的 Yingqu，可通过系统目录选择器修改。解析最多同时一个，下载默认同时 5 个、可在设置调整为 1–10 个，超出名额按提交顺序等待；提高上限立即补位，降低不打断已有下载。取消等待进程退出与暂存清理；重启保留记录及已解析预览，解析中/排队/下载中先标记中断，后台服务就绪后把已提交下载的中断任务按原 FIFO 自动重新排队，保留任务 ID、规格和原请求时间，从头重新下载。主动取消、其他业务失败和未提交预览不自动下载。可复用缓存和封面/图集字节保存在 SQLite，命中时不请求详情，下载时仍重新解析；见 [解析缓存](parse-cache-validation.md)。

并发队列、手动重试、移除历史及删除本地作品已实现。按 2026-10-21 用户要求，单条移除记录和本地删除均直接执行、不二次确认；本地删除同时移除下载任务和数据库下载记录。重试复用原任务记录，保留 ID、创建时间、实际 resolver 与所选规格，清空上次进度和错误，以最新设置重新解析并从头下载；解析失败且无作品信息时，若保存了公开来源链接或可校验的来源历史，也可重试原任务；没有可恢复来源时才需重新粘贴。重试绕过解析缓存，使用最新平台配置重新获取作品信息，保留原规格、历史及下载意图。Debug 开发可执行文件依赖仓库内的打包引擎目录；Release 从应用资源目录加载完整引擎。Windows 干净环境与 macOS 验收在 M3 完成。[M2 单任务验证](m2-validation.md) · [并发与队列验证](m2-queue-validation.md) · [重试与历史管理验证](m2-history-validation.md)。

下载作品页从提交解析到当前解析结束期间禁用链接输入、右键编辑、粘贴及重复解析；迟到的剪贴板结果不修改已禁用的输入。预览底部以“后台下载”为主按钮，“立即下载”为次级描边按钮，两者沿用既有后台交接和首页下载流程，不改变 FIFO 队列。下载作品的链接输入框支持右键全选、剪切、复制、粘贴和清空；剪切/复制操作选区，粘贴替换选区或插入光标处，清空移除全部文字。剪贴板失败保留原文，Enter 解析与 Shift+Enter 换行保持可用。浏览器回归使用 `tests/link-input.browser.js` 与隔离的 `tests/fixtures/link-input.html`，不读取真实剪贴板或平台凭据。

下载任务的平台 Tab 行右侧可切换列表和信息流，默认列表，当前会话内保留选择；两种排版共用任务、筛选、搜索、进度和操作。信息流以 3:4 封面卡片组成自适应多列网格，完成徽章在封面左上角、播放在右上角，下载进度在封面中央用圆环和圈内百分比展示，使用 `tests/task-feed.browser.js` 验证切换、状态、键盘与三个设计视口。信息流封面悬停时轻微放大图片；圆环使用半透明底，圆弧与数字按真实目标平滑更新，大小未知或合并时不生成假百分比。封面详情及其他 Dialog/AlertDialog 统一淡入淡出，退出结束再释放遮罩和恢复焦点；减少动态效果时立即切换。下载任务页的标题、搜索框和平台 Tab 栏保持原位，仅 Tab 下方列表滚动；其他页面沿用原来的页面滚动。`tests/task-platforms.browser.js` 通过隔离长列表检查三种窗口尺寸下的滚轮、键盘、Tab 固定位置及筛选行为。

下载任务列表的封面支持右键“保存封面”，通过系统另存为对话框选择位置；无可用封面时禁用，取消不写文件。原样导出缓存或旧版本地封面字节，默认文件名为 `平台_作品ID.cover.实际图片扩展名`，不转码或重新请求平台；图集导出当前显示的第一张图片。保存操作不改变任务、封面缓存或原下载文件。浏览器回归为 `tests/cover-save.browser.js` 与隔离的 `tests/fixtures/cover-save.html`。

本地封面与图集图片的 Tauri 读取命令在后台阻塞线程执行；封面 Core 全局锁在取出文件路径后释放，文件读取不占用窗口主线程。封面和图集另存为沿用相同读取方式，取消仍不写文件。回归使用 `cargo test --locked --manifest-path src-tauri/Cargo.toml --lib cover_export_preserves_cached_legacy_and_album_bytes_and_real_format -- --test-threads=1`，并单独复验原生已完成列表和保存对话框。

同一右键菜单提供“复制封面”：通过浏览器解码已加载图片，保留原始像素尺寸，将 RGBA 图片经现有原生剪贴板插件写入系统剪贴板；不复制 URL 或文件路径，不新增解码依赖。无图时禁用，复制或保存进行时禁用重复操作，失败显示提示。单击封面（或键盘 Enter/Space）通过现有 Dialog 展示大图，复用同一图片 URL，保持比例并限制在窗口内；可通过关闭按钮、遮罩或 Esc 关闭并恢复焦点。图集使用首图。浏览器回归见 `tests/cover-copy-preview.browser.js`；原生 RGBA 参数校验测试在 `desktop.rs`，不读写系统剪贴板。

“查看图集”弹窗按当前图片实际比例自适应宽高，尺寸缺失时在解码后修正；切换图片同步调整，原有首页舞台高度保留。启动 `npm run dev`，用现有 Playwright CLI 打开 `tests/fixtures/background-download.html?scenario=visual-album-sizing` 并执行 `tests/album-sizing.browser.js`，覆盖三个设计视口下的横图、竖图、方图、长图、未知尺寸、圆点键盘操作、重复选择与关闭焦点恢复。

`tests/album-wheel.browser.js` 在同一隔离入口验证滚轮方向、图集首尾边界、圆点与宽高同步、右侧详情独立滚动、慢加载淡化、淡化途中反向滚动、横向滚动及修饰键、关闭清理和实况切换释放。普通图集仅拦截媒体区的纵向滚轮，像素滚动累计 80px 才触发，同一手势间隔短于 420ms 时只翻一张。该脚本通过 `scenario=visual-media-wheel` 验证普通视频滚轮不切换作品、普通图集手动翻页停在首末张，以及关闭后恢复焦点。浏览器验证使用模拟 IPC，原生 Tauri 与打包需分别验收。实况项的原始 MP4 通过同一受控 asset 文件协议播放，`tests/album-live.browser.js` 使用 `scenario=visual-album-live` 验证实况/静态混合展示、静音循环、切换/关闭释放、失败可见和迟到结果隔离，并检查普通图集的自动翻页、手动翻页和循环回到首张。

`tests/stream-playback.browser.js` 通过下载任务右键菜单打开“流式播放”，验证三个设计视口和宽窗口下的 16:9 与 90% 边界，以及视频、图集和备份视频切换时的尺寸与焦点。还验证右侧详情更新、本机视频预载与缓冲复用、远端按需读取、视频循环、图集自动翻页和淡化循环、关闭后释放预载源、媒体与详情同步滑动、接缝像素及工具栏最大化与还原。跨作品切换只在流式播放中触发，累计 48px 的有效像素滚动触发，忽略小于 4px 的抖动。切换从目标播放或图片就绪时开始过渡，结束后停留 700ms。加载时合并滚轮输入，加载失败后可继续切换，关闭弹窗后忽略迟到结果。新视频播放后，即使动画结束事件缺失，也会结束过渡并恢复滚轮输入。

预览浮层内也可右键图片“另存为…”或“复制封面”，复用相同保存和剪贴板路径；复制时读取当前浮层图片的原尺寸像素。浮层按图片宽高收缩，长标题不撑宽，保留关闭控件所需的最小宽度，并在窗口内等比缩放。菜单可用 Shift+F10 打开，Esc 先关闭菜单，再关闭浮层。尺寸及浮层菜单回归见 `tests/cover-preview-fit.browser.js`。

新下载的抖音、TikTok、YouTube 视频仍获取平台可用的最高分辨率封面，与 Telegram 一样经校验后只存现有 SQLite 封面缓存；下载目录只保存视频，不再生成同名 `.cover.jpg/png/webp`。列表沿用受控封面读取命令并支持重启和提交恢复。封面获取或缓存更新失败不影响视频完成，已有预览封面仍可显示。删除本地视频同时删除对应任务、下载记录和提交证据；移除最后一个同身份任务或预览时，同事务清空封面 BLOB，保留解析元数据、别名及本地文件。旧版封面文件保持原样，不自动迁移、删除或联网补处理；图集原图保存方式不变。行尾的复制原链接、本地删除不再收进二级菜单，和播放、文件夹、列表移除一样使用图标及 Tooltip，本地删除默认红色。`tests/task-actions.browser.js` 覆盖三视口、键盘、无确认、复制、失败、pending 和迟到事件；Rust 历史/封面测试覆盖文件删除、数据库记录清理、失败后重试和重启。批量清理历史保留确认，但只清理当前平台 Tab（全部 Tab 覆盖所有平台），不受搜索条件影响；无元数据的 Telegram 任务按链接归类，后端继续保护进行中的任务与独立解析缓存。单条删除不再聚焦顶部搜索框。成功删除/清理的可见项向上淡出并折叠占位，下方条目平滑上移；失败保留行，减少动态效果时立即移除。动画回归入口为 `tests/task-removal-motion.browser.js`。取消任务及重复下载的确认保持现有行为。

## 通知样式与原生 CSP

Sonner 的 `sonner/dist/styles.css` 通过 `src/style.css` 编入正式 CSS。原生 Tauri CSP 会拒绝其运行时注入的 `<style>`；不能只依赖浏览器开发预览，否则 Toast 会失去固定定位并挤开应用外壳。不要为此放宽 CSP。

`src/lib/style-nonce.ts` 从 Tauri 已加 nonce 的启动样式读取当前文档 nonce，使用现有 `get-nonce` 配置 `react-style-singleton`，并传给 Radix Select.Viewport。这样 Dialog、AlertDialog、Sheet、DropdownMenu、ContextMenu 的滚动锁及 Select 的滚动条规则均在原 CSP 下生效。`get-nonce` 沿用锁文件已有的 1.0.1，声明为直接依赖；不生成固定 nonce，不关闭 CSP。审计与原生验证见 [CSP 组件验证](csp-component-validation.md)。

组件测试使用独立入口和输出目录，不随正常桌面程序构建：

```powershell
node --input-type=module -e "import {build} from 'vite'; await build({configFile:'vite.config.ts',build:{outDir:'.local/csp-audit/dist',rollupOptions:{input:'tests/fixtures/csp-components.html'}}});"
npm exec vite -- preview --host 127.0.0.1 --port 1427 --strictPort --outDir .local/csp-audit/dist
# 另一终端打开测试页面后执行：
playwright-cli --session csp-components open http://127.0.0.1:1427/tests/fixtures/csp-components.html
playwright-cli --session csp-components run-code --filename tests/csp-components-browser.mjs
```

`tests/settings-layout-browser.mjs` 在生产预览中设置拒绝内联样式的 CSP，模拟读取备份凭据失败后出现通知，验证远端备份选中时从其他页面返回、三种视口、键盘及长表单滚动。执行：`playwright-cli --session settings-layout run-code --filename tests/settings-layout-browser.mjs`。原生程序仍需单独验证通知位置。

`cargo test --manifest-path src-tauri/Cargo.toml settings_enable -- --test-threads=1` 验证网络写入已接收但不返回时启停仍完成、请求取消、探针超时、凭据/清理记录保留、连接中完成下载的空间关联和停用防止迟到连接重新启用。

`tests/backup-settings-actions-browser.mjs` 使用隔离 IPC 覆盖启停、后台连接中仍可停用、错误重试/成功状态刷新且不覆盖草稿、停用后停止本机轮询、默认空间启用门槛、不迁移历史视频、必填星号与字段错误、三视口按钮过渡及减少动态效果、引用删除确认/取消/失败重试、确认前新引用保护和空配置直接删除。Rust `cargo test --manifest-path src-tauri/Cargo.toml settings_actions -- --test-threads=1` 验证启停持久化、队列断点、配置引用、凭据清理、本机视频和未同步文案保留，以及同目标显式重连。

`tests/backup-space-tabs-browser.mjs` 对生产预览验证空间 Tab、新建后增加 Tab、草稿保留、后续保存不切换默认、显式切换及失败保持原默认、三视口键盘、Tab 名称 Tooltip 及无升级弹窗；同时逐项比较与平台账号 Tab 的字号、内边距、颜色及高度。名称覆盖双击/F2 原位编辑、Enter/失焦只保存一次、Esc 取消、输入法选字不提交、失败保留输入并重试、跨 Tab 保存与凭据草稿隔离，以及重新打开后的持久化；只有新建表单显示独立名称输入框。`tests/backup-first-default-browser.mjs` 另验证 Telegram / S3 分别作为首个配置时自动成为默认、保留全局启停、后续配置不替换默认，以及账号按钮的“切换其他账号”文案。`tests/csp-components-browser.mjs` 在严格 CSP 下验证原位输入框的定位、字号和高度。后端相关回归为 `cargo test --manifest-path src-tauri/Cargo.toml p3_ -- --test-threads=1`；设置页提交 `activate=false`，通过目标信息保存空间身份。`cargo test --manifest-path src-tauri/Cargo.toml single_protocol -- --test-threads=1` 验证保存/启用直接使用已有凭据、原身份与媒体保留、中断恢复，以及连接测试不改写库。名称通过随备份 schema v1 首次创建的本机 `backup_space_names` 表持久化，不为旧表补结构或回填数据。

## 界面构建版本

Logo 区域和关于页版本号在 Vite 构建时注入，优先级为 `APP_VERSION` → GitHub Actions 标签事件的 `GITHUB_REF_NAME`（`GITHUB_REF_TYPE=tag`）→ `package.json` 的 version。标签如 `v1.2.3` 显示为 `1.2.3`，支持预发布版本。普通分支构建不显示分支名。

标签发布 workflow 在临时 CI checkout 中将 `package.json`、npm 锁文件、Cargo 清单/锁文件及 Tauri 配置同步到标签版本，并设置 `APP_VERSION`；不会提交这些版本变更。已构建产物不会随 Release 名称变化。

应用内容区默认禁用浏览器右键菜单；作品链接输入框提供上述编辑菜单。Logo 区域为静态展示，无按钮悬停效果。

## GitHub Actions 标签发布

[Release 工作流](../.github/workflows/release.yml) 监听 `v*` 标签推送，并严格校验正式版本 `vMAJOR.MINOR.PATCH`（例如 `v1.3.0`；暂不接受预发布或任意名称标签）。每次发布在 `docs/releases/<tag>.md` 中编写面向用户的 Markdown 更新说明，与代码和工作流一起提交，再使用该文件创建附注标签并推送：

```powershell
git tag -a v1.3.0 --cleanup=verbatim -F docs/releases/v1.3.0.md
git push --atomic origin master v1.3.0
```

工作流分别在 Windows x64、macOS Intel、macOS Apple Silicon 原生 runner 上安装 Node 24、Python 3.12 和 Rust stable，执行锁文件安装、离线测试、PyInstaller onedir 打包、隔离 cwd/PATH 的引擎启动检查，以及 Tauri 前端/桌面安装器构建。安装包包含整个 `video-engine/` 目录；Release 使用应用资源路径，不依赖构建机源码位置。命令行探针 `m1-probe` 仅在开发和 CI 测试时通过 Cargo 的 `probe` feature 构建，桌面打包使用 `desktop` feature。Windows 安装结束时删除目标安装目录中旧版遗留的 `m1-probe.exe`。

三个构建全部成功后，使用仓库自带 `GITHUB_TOKEN` 创建草稿、上传 Windows NSIS `.exe`、两种 macOS `.dmg` 和静态更新清单 `update.json`，随后公开 Release。创建时通过 `--notes-from-tag` 将附注标签中的 Markdown 原样作为 Release 正文，软件“检查更新”从清单读取同一份 Markdown 正文；不再自动生成仅含提交记录的说明。务必使用附注标签，轻量标签会退回到提交信息。构建失败不发布；已有同名 Release 不覆盖。若上传中断留下草稿，先检查并删除该草稿，再重跑失败的发布 job。Actions artifacts 保留 14 天。仓库/组织策略须允许该 workflow 的 `contents: write`，无需新增发布 Token。

`scripts/generate_update_manifest.py <tag> <安装包目录>` 在发布 job 中、安装包重命名完成后生成 `update.json`。脚本要求该版本的三平台安装包各一份、文件非空且不超过 1 GiB，读取 `docs/releases/<tag>.md`，从实际文件计算大小与 SHA-256，不依赖 GitHub API 元数据。客户端读取 `/releases/latest/download/update.json`；下载前读取已选 tag 的同名清单，保留版本、域名、大小、摘要和取消校验。 本次运行中已检查的更新按发行 tag 保留，手动或自动检查发现 B 不会使提醒或已打开弹窗中的 A 失去下载资格；同 tag 的新检查替换该 tag 的信息。未检查过的 tag 仍返回 `UPDATE_CHECK_REQUIRED`，重启后仍须重新检查。旧版客户端仍可通过既有 API 获取新 Release。首次按新流程发布前，旧 Release 没有清单，预览会显示“更新信息暂不可用”，并保留发行页入口；不回退到匿名 API。GitHub 静态下载仍需网络可达，403 与 429 分别展示拒绝访问和请求过于频繁。

三个构建 job 在打包后、上传前分别为 Windows `.exe`、macOS Intel `.dmg` 和 macOS Apple Silicon `.dmg` 生成 SLSA 构建证明。证明由 GitHub 保存，任一平台签发失败都会阻止发布。发布时重命名不改变文件摘要。下载后可用 `gh attestation verify <安装包路径> --repo lifei6671/video-downloader --signer-workflow lifei6671/video-downloader/.github/workflows/release.yml --source-ref refs/tags/<发布标签>` 验证文件与发布工作流和标签的关联。

发布 job 必须先通过 `actions/checkout` 检出代码和标签（`fetch-depth: 0`），`--notes-from-tag` 需要本地附注标签，只有远端标签会报错。修改工作流不会改变已触发运行所使用的定义；若三个构建均成功、仅发布步骤失败，可核对原运行的 commit/tag 后，使用该运行的三份安装包和原标签说明恢复发布，不移动已有标签或替换构建来源。

上传 Release 前按构建平台重命名安装包，版本号取自标签。例如 Windows x64 为 `Yingqu-windows-x64-setup-1.10.1.exe`，macOS Intel 为 `Yingqu-darwin-x64-1.10.1.dmg`，macOS Apple Silicon 为 `Yingqu-darwin-aarch64-1.10.1.dmg`。每个平台须提供一个安装包。应用内更新优先匹配新格式，也能识别历史 Release 的下划线格式。只识别旧格式的已安装版本可以通过「前往发行页面」下载新版。

当前未配置 Windows 代码签名；macOS 按用户决定采用 ad-hoc，不要求 Developer ID / 证书或公证。自动构建和离线启动检查不代表安装验收：全新无 Python Windows、Intel macOS 与旧系统仍待验证；Apple Silicon 本机安装启动及双平台 GUI 下载 / 重启证据见 [macOS 验证记录](macos-validation.md)。首次标签 CI 运行结果需单独确认。

## 持续集成

[CI 工作流](../.github/workflows/ci.yml) 在推送到 `master` 时自动触发，在 Windows x64、macOS Intel / Apple Silicon 上运行离线 Python/Rust 测试、Rust Clippy、打包引擎启动检查，以及前端类型检查和桌面 Release 编译（不生成安装器、不发布 Release）。同一分支的新推送会取消仍在运行的旧 CI。CI 不使用真实 Cookie 或执行平台在线下载；实际 GitHub runner 结果以 Actions 为准。

## 更新安装包缓存

更新版本一致性回归：`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib update_download::tests -- --test-threads=1` 覆盖自动提醒 A 后手动检查到 B、弹窗展示 A 时自动检查到 B，以及未经检查的版本拒绝、取消和完整性校验；`updates::tests` 继续验证发行清单。两个 A/B 场景只运行隔离状态与下载准入，不访问真实发行服务。

安装包缓存在应用数据目录的 `updates/`。应用启动及更新包校验、保存成功后自动清理，只保留缓存中语义版本最高的一份。相同版本优先保留当前刚下载的文件，启动时则按文件修改时间选择。清理仅匹配本应用生成的 `UUID-<安装包文件名>` 普通文件，同时识别新旧安装包命名。不递归清理目录、不跟随符号链接、不删除其他文件或进行中的 `.part`。下载失败或取消时保留之前的完整包；如已存在更高版本缓存，不提供被清理的较低版本安装包，提示重新检查更新。Windows 文件被占用时记录诊断，继续清理其他旧包，下次启动或下载成功后再尝试。

## 系统托盘与单实例

默认关闭主窗口会隐藏到系统托盘或 macOS 菜单栏，已开始的解析和下载继续运行；关闭通用设置中的后台运行选项后，关闭窗口会正常退出。Windows 左键点击托盘图标直接恢复主窗口，macOS 左键打开菜单，通过“显示窗口”恢复；两平台“退出映取”均先停止队列、取消并等待引擎进程回收，再退出。重复启动应用会显示、还原并聚焦已有窗口，不再打开第二个应用实例。macOS 点击 Dock 图标也会恢复窗口，通用设置使用“登录时启动”和“关闭窗口后保持后台运行”文案；这里的单实例指桌面应用，WebView 和下载引擎仍可拥有自己的辅助进程。

## 解析模块同步与补丁升级

应用标识为 `me.disign.yingqu`。首次启动在新数据目录尚不存在时，将原 `com.yingqu.desktop` 数据目录迁移到新目录，保留 Cookie、设置、历史和提交意图；已有新目录时不合并或覆盖。系统代理密码沿用原 Keychain/Credential Manager 服务命名空间，保证原凭据引用继续可用。macOS 数据库为 `~/Library/Application Support/me.disign.yingqu/yingqu.sqlite`。

固定版本离线校验及重建（PowerShell 使用 `.venv/Scripts/python.exe`）：

```sh
.venv/bin/python scripts/update_dtk_vendor.py --check
.venv/bin/python scripts/update_dtk_vendor.py
# 可改为读取已有上游 checkout 的 git blobs，不改变该 checkout：
.venv/bin/python scripts/update_dtk_vendor.py --source /path/to/upstream
```

若新版本引入当前白名单缺失的源码，先审核导入与实际调用边界，再用 `--update --include-file <上游相对路径>` 显式补入；可重复指定。脚本先核验现有切片，所有新增源码仍须通过路径、补丁与依赖审计，成功后才整体替换。Windows 应用补丁时强制 LF，生成哈希与干净检出一致。

审核新的完整提交 SHA 后同步：

```sh
.venv/bin/python scripts/update_dtk_vendor.py --ref <完整40位SHA> --update
```

同步脚本只读取 manifest 的白名单，不自动增加服务文件。先检查当前 vendor 未被手改，再从原始 git 内容重建 staging、校验/应用独立补丁、审计导入和语法；失败保留已安装源码与 manifest。版本号、原始及安装后文件 hash、补丁 hash、生成 revision 一起更新。

`vendor/dtk/` 的源码及补丁通过 `.gitattributes` 固定为 LF，避免 Windows checkout 的 CRLF 转换改变校验字节；检查器使用 UTF-8 和正斜杠清单路径。已有工作区若仍为 CRLF，应先确认没有本地修改，再重新检出该目录，不要重算 manifest 哈希来接受换行差异。

补丁冲突时先在临时上游副本检查包初始化变化，修改 `vendor/dtk/patches/desktop-imports.patch`；禁止修改 `upstream/` 已安装源码。签名和 parser 算法不改。审核补丁后使用相同 `--ref <SHA> --update` 重新生成，并检查 diff。若导入闭包增加，应明确审核 manifest 白名单、运行依赖及许可证；脚本不会自动引入未审核模块。依赖变化时生成两个跨平台锁文件并同步环境：

```sh
uv pip compile --universal python-engine/requirements.in -o python-engine/requirements.txt
uv pip compile --universal python-engine/requirements-dev.in -o python-engine/requirements-dev.txt
uv pip sync --python .venv/bin/python python-engine/requirements-dev.txt
uv pip check --python .venv/bin/python
.venv/bin/python scripts/update_dtk_vendor.py --check
cargo build --locked --manifest-path src-tauri/Cargo.toml --features probe --bin m1-probe
.venv/bin/python -m pytest -q
cargo test --locked --manifest-path src-tauri/Cargo.toml -- --test-threads=1
cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features desktop --all-targets -- -D warnings
npm run build
```

握手核对 manifest 的 DTK commit/version。源码变更后必须重新生成 sidecar，再构建完整应用。离线升级回归包括新版本同步、补丁冲突、未知服务依赖、本地修改保护、原图优先及 404/410 降级、网络/身份错误不降级、多文件校验和恢复。离线通过后，用有效视频与图集分别执行双平台真实冒烟，并在 Windows、macOS arm64、macOS Intel 各自验收安装包；不得用手工 fixture 或旧引擎结果替代。此次结果见 [双引擎验收](dual-engine-validation.md)。

## 启动首屏验证

`index.html` 提供启动提示，入口脚本在页面加载后动态导入主界面。原生窗口显示后，Rust 在后台初始化本地核心。设置和任务快照均就绪后展示首屏。修改启动路径后，先执行 `npm run build`，再运行 `npm exec vite -- preview --host 127.0.0.1 --port 1421 --strictPort`，使用已安装的 Playwright CLI 执行 `tests/startup-paint-browser.mjs`。脚本使用模拟 IPC，验证主脚本、设置、任务快照延迟及读取失败时的界面，覆盖 1440×900、1280×800、1024×680，并验证更新说明按需加载及 GFM 表格。

原生桌面另验启动提示先于首屏出现，数据库较慢或初始化失败时仍能关闭和恢复窗口。启动期间的重复打开恢复原窗口，托盘退出等待已启动的数据库初始化结束后退出。

2026-10-30 验证：类型检查、前端构建及上述浏览器回归通过。首屏 JS 从 778,688 bytes 降至 620,248 bytes，Markdown 独立块为 159,081 bytes；这是构建体积对比，不是启动耗时测量。Windows 原生冷启动耗时及 WebView 初始化阶段：`NOT_RUN`，浏览器模拟结果不能代替原生验收。

## 运行依赖管理

入口为系统设置 → 运行依赖。缺失时由用户点击下载 FFmpeg/FFprobe、Deno 或 Fun-ASR-Nano 模型（CPU / Windows CUDA）到应用数据目录 runtime，已有系统工具优先。修改 Python 依赖模块后必须重建 PyInstaller 引擎；协议 v3、引擎 0.12.0。检查、下载、取消和平台验收见 [运行依赖说明](runtime-dependencies.md)。

## Fun-ASR-Nano 原生运行时

按[集成说明](fun-asr-nano.md)固定源码和 GGUF 权重。Windows / macOS 均构建 `llama-funasr-cli` 与 `llama-funasr-vad`。Windows 可按需安装 audio.cpp CUDA，详见 [CUDA 集成](cuda-acceleration.md)；macOS 保留 CPU。没有 Python ML 环境，旧 SenseVoice CUDA 包不参与运行。

```powershell
.venv/Scripts/python.exe scripts/build_asr.py
.venv/Scripts/python.exe -m PyInstaller --noconfirm --distpath python-engine/dist --workpath python-engine/build python-engine/pyinstaller.spec
.venv/Scripts/python.exe scripts/check_packaged_engine.py python-engine/dist/video-engine/video-engine.exe
.venv/Scripts/python.exe scripts/verify_transcription.py --download-models --engine python-engine/dist/video-engine/video-engine.exe
```

CMake 不在 PATH 时使用 `--cmake <绝对路径>`。构建沿用 `.local/sensevoice-build/` 的固定源码缓存，产物在忽略目录 `python-engine/asr/`；会移除该生成目录中的旧 SenseVoice helper，保留新程序、来源、许可及冒烟音频，模型不进安装包。Windows 静态 CRT、保守 CPU 指令基线及 UTF-8 manifest，macOS ad-hoc 签名。

验证入口使用 `.local/nano-verification/runtime/`，不读取平台凭据或更改用户安装。`--download-models` 下载三份约 1.2 GiB 权重，SHA-256 校验后执行真实加载/推理；短视频使用 Matroska 与 PCM16 无损音轨，避免 AAC 二次编码改变参考样本。`--long-seconds 600` 可单独测试合成长期音频，不替代自然视频准确率验证。

前端检查 `npm run build`。浏览器 IPC 隔离回归为 `tests/nano-cuda.browser.js`、`tests/transcription.browser.js`、`tests/transcription-model.browser.js`、`tests/transcript-overflow.browser.js` 与 `tests/runtime-dependencies.browser.js`，覆盖模型名称、旧 CPU/CUDA 结果、下载取消、长文本和三个视口。真实 Tauri 单独验证，不以 mock 替代。完整记录见[集成与验收](fun-asr-nano.md)。

## 多设备云端同步

提供商配置、空间切换、连接初始化与隔离在线用例见[多设备同步维护](multi-device-sync-operations.md)。本轮实际结果见[验证记录](r2-sync-validation.md)，R2、通用 S3、浏览器和原生结果分别记录。

删除记录清理回归：`cargo test --manifest-path src-tauri/Cargo.toml retention_ -- --test-threads=1`。使用两个独立数据库、设备ID、本地目录和Memory对象库验证单视频墓碑、历史删除操作隔离、活动记录保护，以及保留本机未同步文案后重新上传。`cargo test --manifest-path src-tauri/Cargo.toml content_type_tests -- --test-threads=1` 使用localhost HTTP fixture直接观察AWS SDK的普通PUT、文件PUT、分片创建Content-Type以及条件删除If-Match请求头；不访问真实云端。MKV使用IANA注册的`video/matroska`（[RFC 9559](https://www.rfc-editor.org/rfc/rfc9559.html#section-27.18)）。浏览器 Tab 用例同时验证旧清理选项已移除、草稿与空间隔离和保存；多设备浏览器验证保留本机视频可以显式重新上传。


### 个人备份浅层目录验证

新媒体统一使用`media/<asset_id>/<kind>-<SHA256>.<ext>`，视频、封面和文案共用目录；删除后重新上传的修订标识只进入文件名。当前不承诺多设备同时上传与上传断点续传，大文件仍流式分片，每次重试从第1片开始。历史引用按原键读取、恢复和删除，不做生产数据批量迁移。

`cargo test --locked --manifest-path src-tauri/Cargo.toml flat_ -- --test-threads=1`覆盖同目录布局、相同文案复用、历史深层对象恢复/删除、发布失败保留旧封面和文案、未知CreateMultipart结果、整次重试重传第1片和取消清理。`retention_`继续验证删除与重新上传、旧删除任务、墓碑清理及本机未同步内容保护。在线`p6_real_r2_v2_multipart_restart`改验重启从第1片重传，仍默认ignored，不能读取生产配置运行。实际结果见[验证记录](r2-sync-validation.md)。

### 下载分类与范围清理

`tests/download-tab-details.browser.js` 使用模拟 IPC，在三种规定视口验证六个下载 Tab 的独立选择、未选择隐藏、关闭及 Escape、右键不选中、任务和同步状态变化、移除及素材库固定右栏。

下载页的同步分类复用当前备份空间的同步投影，不更改下载任务状态或创建远端伪任务。`clear_download_history` 必须接收 `taskIds` 与终态 `status`（completed / failed / canceled），并可附平台条件；Rust 在现有锁与删除事务中取交集，重新校验活跃任务及文案提取等排除条件。未提供记录集合的旧 IPC 调用拒绝执行；空集合不清理任何记录。界面在打开确认框时保存当前分类、搜索、平台和时间条件对应的记录 ID，确认不扩大范围。清理失败保留列表与确认框，成功按返回 ID 移除。

### 图集成员与同步阶段记录

单条任务删除只在锁内读取目标任务的状态；取消后仅在需要保留已完成原任务时补齐该任务的作者信息与文件可用性，不调用全量任务展示列表。仍沿用取消回收、终态检查及数据库事务，不跳过实际仍占用资源的工作。`task_action_tests` 同时验证取消替换下载时原文件与展示信息保留，以及大量历史下移除已取消任务；耗时仅作为隔离测试观测，不以固定时间阈值限制 CI。

卡片封面双击稳定性回归使用 `tests/card-cover-stability.browser.js`，在三种视口和普通/减少动态效果下，逐帧观察本地与远端视频、图集的封面节点、图片加载状态、位置和底色，验证两次按压不引入位移、背景闪变或重新加载，弹窗入口及原悬停缩放保留。

`discard_download_task` 等待取消与资源回收后移除本地下载任务；替换下载恢复出的原完成记录不删除。`local_album_members` 返回仍在本地的原始成员索引，`save_album_image` 和 `delete_album_image` 使用同一索引定位。单张删除包含对应 Live Photo 视频，只删除经过清单校验的本地成员，保留下载记录、云端清单、远端文件及用户附加文件。任务在 `local_removed_images` 记录主动移除的成员，完整恢复时清空，不把主动移除误判为整本缺失。图集重下载仍可沿现有“释放本机空间”后“下载到本机”的整本恢复流程进行。

作者批量媒体与普通任务共享 `max_downloads` 槽位；扫描保持互斥，详情入口串行，首个有效媒体进度释放详情入口后，下一详情至少等待 3.5 秒。失败和取消也释放入口，身份失效或限流先暂停批次再放行调度。回归为 `author_concurrency_` Rust 测试及既有作者扫描测试。

`tests/backup-history.test.mjs` 与 `tests/backup-history.browser.js` 验证阶段合并、历史等待文案、真实错误标红、重试回退与折叠键盘操作；浏览器采用三个规定视口和模拟 IPC，不操作 Telegram。

`backup_operation_events` 保存状态、阶段与错误变化，按空间和素材查询；传输进度不逐采样写历史，每次实际传输开始仅记录一次。重试保留前次错误并记录新尝试。旧操作仅回填当前状态快照，不补造历史。专项回归：`cargo test --manifest-path src-tauri/Cargo.toml --locked --features desktop,probe --lib task_action_tests -- --test-threads=1`；浏览器使用 `tests/media-actions.browser.js` 与显式模拟 IPC 的 fixture，覆盖三个规定视口，不操作用户媒体。
