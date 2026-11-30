# Captae 整体界面重构验收

日期：2026-11-29

后续设置参考图修订及逐页补齐以 [最新验证记录](2026-11-29-captae-settings-reference-validation.md) 和 DESIGN.md 3.3 为准，下文保留此前阶段证据。

本轮依据用户对上一轮“仅换皮”的否定反馈，按 Captae 的实际下载、素材库、空态、设置截图重构页面。上一轮功能 PASS 不代表视觉达到目标。`DESIGN.md` 已修订为 3.1，后续按新结构执行。

## 本轮实际变化

- 重建应用外壳：244/220/204px 分级侧栏，下载和素材库为主导航，进行中任务带真实状态，设置与关于软件置底。
- 下载分类并入顶栏，搜索、平台筛选和历史操作保持单行；取消原来的多层工具栏。下载行采用 120×68 封面、标题/来源、规格/进度及右上操作。
- 输入改为 42px 正文加紧凑操作行：粘贴、目录、引擎、圆形解析按钮。有任务时浮在底部，空态居中且不留空详情栏。
- 右侧详情浮卡对齐主区顶端，使用预览、作者/来源、操作和折叠分区。保留实际解析阶段、规格的容器/编码/帧率/码率、Cookie 警告、原声、图集缩略图、下载记录和备份状态。
- 素材库按参考使用封面优先的卡片及来源/格式/时间信息，保留列表、卡片、平台、搜索、同步筛选、分页与重复定位，增加全部/视频/图集类型切换。
- 设置保留左右分栏，将并发滑块改为行内数量选择器；保存、失败回滚、持续错误、禁用和 Spinner 沿用原接口。
- Windows 去除系统装饰，改为32px自绘标题栏，包含拖动区域、双击最大化及最小化/最大化/还原/关闭按钮；启动、失败与工作区使用同一窗口框架。macOS 保留原生装饰。
- 保留作者主页、全量/增量批次、取消与恢复、播放/图集、文案、封面、R2/S3/Telegram 备份同步及原权限边界。转换、AI 助手、插件未实现。

## 参考对照与验证

实际查看 Captae 的 `screenshots/downloads.png`、`library.jpg`、`settings.png`、`empty.png`，按 2x 截图换算逻辑尺寸。浏览器截图覆盖 1440×900、1280×800、1024×680，以及空下载页；检查侧栏比例、分类对齐、详情上沿、列表间隙、长标题、浮动输入、图集 contain、设置行及横向溢出。

本机截图、构建和回归日志保存在 Git 忽略目录 `.local/captae-ui-rebuild/`。浏览器均使用模拟 IPC 和本地合成媒体，不接触真实平台、凭据或用户文件。

已通过：`captae-layout.browser.js` 4组、`captae-retained-features.browser.js` 6组、`workspace-migration.browser.js` 5组、`workspace-integration.browser.js` 4组、`background-download.browser.js` 13组、`link-input.browser.js` 6组、`transcription.browser.js` 5组、`clear-history.browser.js` 6组、`task-view-memory.browser.js` 4组、`author-profile.browser.js` 13组、作者批次3视口、备份删除12组合、备份设置导航3视口。严格 CSP 设置布局3视口通过，单元测试4项通过。

前端 TypeScript/Vite 生产构建及 Windows Tauri debug 构建成功。独立复核额外实测并发选择器的失败回滚与成功保存，修复了图集裁切、长标题操作遮挡、解析子阶段遗漏、批次恢复被输入框遮挡及解析请求直接失败后列表末尾遮挡。输入区高度使用 ResizeObserver 实测预留，错误保持紧凑且持续可见。

新增 `windows-titlebar.browser.js` 9项、3视口通过：窗口命令、外部resize后状态、键盘还原、错误通知、启动/失败窗口按钮，以及无Windows标记时继续使用原生装饰。最终框架变更后重跑布局4组、保留功能6组及严格CSP设置3视口，均通过。`cargo clippy --features desktop,probe --all-targets -- -D warnings` 通过。`cargo fmt --check` 检出仓库原有多文件格式差异，未为本次标题栏改动格式化无关代码；本次Rust新增代码符合rustfmt布局。

`cargo test --locked -j 1` 完整通过：618通过、0失败、33按既有条件忽略；未运行受忽略保护的在线平台、真实备份及原生媒体专项。`cargo doc --locked --no-deps` 通过。具体日志为 `.local/captae-ui-rebuild/titlebar-rust-tests-serial.log` 与 `titlebar-rust-doc.log`。

## 原生预览与边界

继续使用独立标识 `me.disign.yingqu.ui-preview`，窗口“映取 UI 预览”。在该隔离库为空时放入8条明确标注“界面示例”的本地记录，封面与媒体来自本仓库已有测试资源。未修改正式数据库、凭据或正式标识。原生预览中的状态由核心加载和恢复决定，没有模拟下载速度或虚构运行进度。

已实际观察 Windows 新版下载列表、任务详情浮卡与本地封面加载；预览窗口保留给用户操作。原生素材播放专项未运行。真实平台网络、真实备份服务、macOS Intel/Apple Silicon、安装器发布：NOT_RUN。未提交、推送或发布。

最终Windows原生预览已确认无系统标题栏，自绘按钮可最大化/还原、最小化，标题栏双击可最大化/还原。关闭后窗口从可见清单消失，原进程保持运行；再次启动通过单实例恢复同一窗口。拖动命令通过浏览器IPC验证，原生自动拖动未获得位移证据，不计入原生通过项。重启前保存的链接草稿已恢复，没有自动提交。独立审查覆盖36项冻结文件，Gate为PASSED，无遗留P0/P1；用户最终视觉认可仍以实际查看为准。
