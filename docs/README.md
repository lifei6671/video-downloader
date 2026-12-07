# 技术文档

- [周期性 I/O 峰值复核](periodic-io-performance-validation.md)：消息映射临时排序、无变化重放与导入、前台列表失效和文件检查的归因、修复与 Release 对比。

- [Windows Release 空闲实测](native-idle-performance-validation.md)：同一资料库下旧版与优化版的原生前台、最小化、恢复 CPU 和逻辑 I/O 对比，以及剩余周期性峰值。

- [读取路径性能复核](read-path-performance-validation.md)：单任务操作、文案摘要与详情、二进制图片传输、初始状态合并和默认选择算法的隔离测量与验证。

- [空闲备份 I/O 优化](idle-io-optimization-validation.md)：数据库版本检查、隐藏页面停止刷新、队列索引与共享准备，以及隔离性能测量和回归范围。

- [废弃独立素材库剥离](retired-library-removal-validation.md)：移除独立资料和 MCP 入口，保留下载、备份、冷启动优化与历史数据。

- [冷启动优化验证](startup-performance-validation.md)：封面元数据查询、数据库与 WebView 并行初始化、Core 与 Windows 原生计时及验证边界。

- [深色模式与主题切换](2026-12-03-dark-mode-validation.md)：跟随系统、手动选择、重启保存、旧设置迁移、三档窗口与浮层验证。

- [运行依赖自定义下载位置](2026-11-30-runtime-directory-validation.md)：自动创建应用目录、旧依赖复用、选择取消与错误、重启保持及验证范围。

- [关于页留白、下载筛选与素材库独立移除](2026-11-30-library-controls-validation.md)：共用筛选浮层、本机持久隐藏、下载与备份保留、失败反馈及回归验证。

- [设计规范整合与项目表述清理](2026-11-30-design-system-absorption.md)：设计规范 4.0、表面与状态组合规则、独立命名、依赖声明保留及验证范围。

- [下载详情操作与蓝色扫光验证](2026-11-30-download-detail-progress-validation.md)：失败步骤、直接移除、默认展开记录、完成自动收起与保留进度轨道。

- [下载失败提示与账号恢复入口验证](2026-11-30-download-problem-guidance-validation.md)：类型说明、平台账号设置、原任务重试及匿名图集提示。

- [目标格式优先与避免重复编码验证](2026-11-30-target-format-selection-validation.md)：MP4/WebM 源适配、独立音视频流复制、清晰度上限与手动规格保留。

- [详情、重复下载清理与设置通知验证](2026-11-30-detail-duplicate-settings-validation.md)：获赞数量、正文层级、通知边界及视频体积差异。

- [下载准备行与扫光效果验证](2026-11-30-download-preparation-validation.md)：平台封面占位、来源 URL、耗时、正式传输前扫光及状态切换。

- [侧栏参考样式校准](2026-11-29-sidebar-reference-validation.md)：对齐品牌区、导航密度、灰度与图标，保留固定宽度和收起交互。

- [下载完成停留与详情记录调整](2026-11-29-download-completion-inspector-validation.md)：保留当前分类、紧凑记录排版及按启用状态展示当前素材备份历史。

- [抖音公开视频匿名解析](douyin-public-webview.md)：独立隐藏 WebView、原有下载器、会话隔离及代理边界；[Windows 验收](2026-11-29-douyin-public-webview-validation.md)。

- [输入区平台提示验证](2026-11-29-composer-platform-hint-validation.md)：平台图标、作品类型、保存规格说明及三视口回归。

- [剪贴板提示、保存规格与下载记录验证](2026-11-29-clipboard-output-history-validation.md)：自动提示、9 种输出、真实任务日志、音频同步与 Windows 预览。

- [Windows 会话清理验证](2026-11-29-windows-session-cleanup-validation.md)：原生 WebView2 Cookie 删除、异步读取、有限时回读确认及真实隔离目录回归。

- [YouTube 内置登录验证](2026-11-29-youtube-builtin-login-validation.md)：内置/手动认证切换、Google 跳转、会话隔离及 Windows 原生验收边界。

- [Toast 样式验证](2026-11-29-toast-validation.md)：深色提示条、右侧操作、下载完成查看入口及底部输入避让，记录验证边界。

- [设置能力恢复与平台账号状态验证](2026-11-29-settings-capabilities-validation.md)：恢复命名快捷按钮和七色预览，平台Tab增加图标与配置状态呼吸点，记录验证边界。

- [素材详情、筛选与原卡片模式验证](2026-11-29-inspector-library-validation.md)：持久详情、原地播放、信息折叠动画、平台/时间筛选及迁移前卡片恢复，记录实际验收。

- [标题栏按钮、详情浮层与菜单验证](2026-11-29-overlay-menu-validation.md)：按最新截图修正图标按钮、Tooltip层级、详情浮层与统一菜单样式，记录浏览器回归、Windows编译启动及原生验收限制。

- [下载与素材库逐页对照验证](2026-11-29-download-library-validation.md)：逐页补齐完成行、详情、规格、素材筛选及键盘操作，保留原能力并构建Windows预览。

- [设置参考图重构与页面补齐验证](2026-11-29-settings-reference-validation.md)：按用户两张参考图重做左右分栏及灰白分组设置，保留功能、键盘与草稿，编译启动Windows预览。

- [整体界面重构验收](2026-11-29-ui-rebuild-validation.md)：用户反馈后的结构重构、参考图对照、保留功能及原生预览。

- [UI 迁移验收](2026-11-29-ui-migration-validation.md)：下载、素材库、详情和设置实施，浏览器矩阵与 Windows 隔离预览边界。

- [设计规范](../DESIGN.md)：后续 UI 开发必须遵守的 映取界面规则、唯一视觉 token、组件与验收规则；设置采用独立左右分栏及浅灰行式分组，保留已有功能。
- [界面设计取舍](2026-11-29-ui-design-rationale.md)：视觉原则、页面适配及实现边界。
- [桌面工作区 UI 迁移方案](2026-11-29-ui-migration-plan.md)：下载与素材库拆分、任务详情与错误、双模式素材浏览及左右分栏设置；已按后续反馈完成整体重构，当前结果见整体重构验收。
- [Telegram 下载](telegram-download.md)：grammers 原始视频下载、共用授权、队列/取消与历史兼容。
- [微信视频号本地下载](weixin-channels-local-download-plan.md)：元宝认证、本地解析、规格和下载；见 [阶段实测记录](weixin-channels-probe-results.md)。
- [Telegram 分片传输验证](telegram-transfer-performance-validation.md)：并行下载/上传、账号预算、协议正确性、连接限制和实测口径。
- [旧云库兼容与恢复](backup-cloud-compatibility-recovery.md)：后台恢复登录、旧 R2/Telegram 读取边界及三条历史任务对账。

- [开发、验证与发布](development.md)：源码运行、测试、引擎打包、CI 与标签发布。
- [CSP 组件验证](csp-component-validation.md)：动态样式、浮层滚动锁、SVG 与远端备份初始化通知的审计及回归。
- [R2 多设备双向同步改造方案](r2-multi-device-sync-plan.md)：下一阶段目标，所有设备平等读写、冲突合并、删除传播与视频懒加载；尚未实施。
- [R2 多设备同步实施任务](r2-multi-device-sync-implementation.md)：P1–P6 顺序、改造范围、测试与阶段验收要求；仅规划。
- [Telegram 存储技术方案](telegram-storage-plan.md)：grammers 直接接入 Rust；应用身份、独立会话、私有频道、事件确认与按需恢复边界。T1–T3 已验证 Windows 合成媒体、新库重建和按需恢复；T4 已接入安全删除、重新上传和本机释放，真实复验、打包与各平台验收边界见 [实施记录](telegram-storage-implementation.md)。
- [视频 S3 备份与按需恢复方案](s3-video-backup-plan.md)：当前单主写版本的设计与实现基线，后续改造以多设备同步方案为准。
- [S3 备份实施任务](s3-backup-implementation.md)：现有单主写版本 M1–M6 数据、恢复与删除契约。
- [S3 备份验收记录](s3-backup-validation.md)：离线、浏览器、原生与真实 R2 分开记录。
- [S3 备份运维与接管](s3-backup-operations.md)：凭据、删除恢复、手动主设备迁移与专用测试。
- [B 站视频下载](bilibili-integration.md)：BV/短链、分 P 身份、音视频合并、Cookie 与内置登录及真实样例验证。
- [登录与下载设备信息](platform-device-identity.md)：原生浏览器身份绑定、平台独立存储、第一方 Client Hints 和手动 Cookie 边界。
- [图集备份与恢复](album-backup.md)：原图、Live Photo 配套视频、Telegram 独立原文件、S3/R2 归档及验收边界。
- [数据库单次升级](backup-schema-migration.md)：以 master 为基线一次升级到本分支最终结构、完整备份、事务回滚和开发库归并边界。
- [备份网络与列表性能验证](backup-network-performance-validation.md)：媒体超时、分片重试、Telegram 发布与连接恢复、轻量操作投影和本地测量。
- [单视频文案提取](fun-asr-nano.md)：Fun-ASR-Nano CPU / Windows CUDA、模型按需下载、旧结果保留与导出契约。
- [文案提取验证](nano-cuda-validation.md)：Nano Windows 真实模型、Tauri、回归与跨平台验收边界。
- [macOS 验证记录](macos-validation.md)：Apple Silicon 安装包、双平台 GUI 下载及正常重启恢复，以及 Intel / 旧系统验收边界。
- [解析缓存验收](parse-cache-validation.md)：SQLite 元数据/图片缓存、链接别名、重启预览及下载重新解析。
- [双引擎稳定版升级记录](dual-engine-stable-upgrade-validation.md)：yt-dlp 2026.11.23 / DTK 5.1.13 的适配与本机验收。
- [双引擎与图集验收](dual-engine-validation.md)：正式 macOS GUI、文件校验、重启及平台验收边界。
- [DTK 双解析引擎方案与试验](dtk-dual-engine-plan.md)：正式底层切片、导入补丁、图集任务契约和上游升级流程。
- [抖音作者作品批量下载技术方案](douyin-author-download-plan.md)：登录 Cookie、作者作品分页、下载队列接入与上游并发证据。

- [技术方案](tauri-desktop-technical-plan.md)：双引擎架构、协议、阶段与验收标准。
- [设置与封面验收](m2-cover-settings-validation.md)：Cookie 多行回显、等高设置卡、并发下拉与本地封面。
- [M2 重试与历史管理验收](m2-history-validation.md)：新任务重试、仅移除记录、二次确认删除文件。
- [M2 并发与队列验收](m2-queue-validation.md)：默认 2、可设 1–3、FIFO 调度与取消隔离。
- [M2 第一张卡验收](m2-validation.md)：shadcn/ui 亮色桌面、SQLite、双平台真实单任务闭环。
- [当前 M1 验证](m1-validation.md)：迁移、测试、双平台真实结果及未通过项。
- [旧 M1 历史记录](m1-legacy-validation.md)：旧引擎结果，不计入当前验收。
- [独立 yt-dlp 试验记录](ytdlp-validation.md)：迁移前的 TikTok 下载证据。

用户已批准进入 M2，已完成单任务闭环、并发等待队列及重试/历史管理；全新无 Python Windows 验收移至 M3、仍待验证。启动和构建见[开发文档](development.md)。

- [视频规格选择与抖音 4K 验收](video-format-validation.md)
- [TikTok 视频规格选择在线验收](tiktok-video-format-validation.md)

- [Fun-ASR-Nano Windows CUDA](cuda-acceleration.md)：独立 VAD、版本选择与下载边界；[本轮验证](nano-cuda-validation.md)。

- [多设备同步使用与维护](multi-device-sync-operations.md)：空间、冲突、删除、v1 升级与隔离验证；[本轮记录](r2-sync-validation.md)。

- [失败详情与输入校验验收](2026-11-30-failure-detail-input-validation.md)

- [通用设置与侧栏更新提醒验证](2026-12-01-general-settings-validation.md)
