# 运行依赖

2026-10-18 用户授权工具下载，2026-10-23 将语音模型更换为 Fun-ASR-Nano。入口：**系统设置 → 运行依赖**。协议 v3，当前引擎 0.18.5；旧 sidecar 不具备完整能力，必须与应用一起重建分发。

当前内置解析依赖为 yt-dlp `2026.11.23`、DTK `5.1.13`，EJS 保持上游匹配的 `0.8.0`，certifi 保持 `2026.10.23`。本轮验证见[双引擎稳定版升级记录](dual-engine-stable-upgrade-validation.md)。

2026-11-04 同步 yt-dlp 2026.10.26、DTK 5.1.10 及 certifi 2026.10.23，EJS 保持上游匹配的 0.8.0。源码与许可见 [上游说明](../vendor/UPSTREAM.md)。本次本机打包/启动日志位于忽略目录 `.local/local-build/20261104-telegram-transfer/`；用户已停止进一步测试，未重跑真实平台及自动回归。下文保留的验收结果是对应日期的历史证据。

Windows Release 构建完成，打包引擎握手为 `0.14.2 / yt-dlp 2026.10.26`。默认应用标识启动遇到已有备份库 `BACKUP_UNSUPPORTED_SCHEMA`，没有迁移或清空旧数据；另用忽略目录的构建配置生成 `me.disign.yingqu.transfer-preview-20261104`，预先建立空数据目录，避免收养旧 `com.yingqu.desktop` 目录。“映取（本地预览）”窗口已启动，免安装目录为上述构建目录的 `app/`，包含完整引擎及许可证。该预览使用独立账号配置和资料库，不能把它等同于原数据升级验收。

此后按用户要求加入本地 v1/v5 → v6 兼容迁移，已完成原库完整备份、迁移专项及副本核对，并以正常应用标识成功打开原资料库；旧任务及发送证据保留，自动云同步先暂停。当前正常版免安装目录为 `.local/backup-schema-migration/app/`，具体支持范围及原库核对结果见[迁移记录](backup-schema-migration.md)。未恢复传输测试或执行远端格式转换。

每次应用启动自动检查一次；前端应用层持有检查结果、错误与正在进行的依赖操作，切换主菜单或设置分类不重新发起检查。自动检查失败后保留错误，由用户点击“重新检测”重试；安装完成后使用后端返回的重新检测结果。仅保留本次运行状态，不将依赖可用状态持久化到下一次启动。

Telegram 备份视频缺少时长或尺寸时使用本地 FFprobe 探测，随 FFmpeg 一起提供；已有有效属性的视频不需要额外探测。探测只读取原文件，取消时复用同一进程回收链路。

## 下载位置

默认位置仍为 `<应用数据目录>/runtime`。设置页点击“更改”打开原生目录选择器，用户只选择根目录，应用自动创建 `<根目录>/<当前应用标识>/runtime` 并验证可写；Windows 预览版示例为 `D:\Dependencies\me.disign.yingqu.ui-preview\runtime`，正式版使用自己的标识，互不覆盖。

用户已确认：旧依赖留原处继续使用，新下载使用新目录。不搬移、复制或删除原目录。当前目录与此前目录顺序保存在本机 SQLite，重启后保持；切换多次仍能找到更早安装的依赖。系统工具优先，应用工具和有效 CPU/CUDA 模型按当前、旧目录依次查找；原后端选择仍有效，新的显式模型安装将选择写到新目录。检测显示真实使用路径，不能把旧目录工具误称为系统安装。

Rust 统一提供 `runtime_directory` 和可选 `runtime_fallback_directories`，协议仍为 v3。每个安装使用固定的目录快照，暂存、校验、提交和回滚都只在新目录中执行；安装或检测正在运行时拒绝切换目录。选择取消不保存或重新检测；保存失败维持原设置；保存成功后重新检测，若检测失败则保留已保存路径并显示错误，不假装回滚目录。模型及下载可用性仍由实际检查决定。

## 行为与边界

依赖各自使用独立卡片和操作：缺失 FFmpeg 的卡片提供“下载 FFmpeg”，JavaScript 卡片提供“下载 Deno”，模型卡片提供“下载语音模型”；点击只安装该项，进度和取消留在同一卡片，不提供汇总下载按钮。下载、修复和取消按钮与依赖说明共用卡片内容区，不设置独立灰色操作页脚或分隔线。依赖安装仍串行，安装期间其他下载按钮禁用。已可用系统工具不重复安装，模型保留显式修复入口。Telegram 使用内置 grammers，不再提供外部工具路径配置。运行依赖标题、依赖说明、“重新检测”及可更改的下载位置组成固定头部，只有下方卡片列表滚动。卡片滚动容器保留 1px 边框留白、右侧 12px 内容间距，保持 shadcn Card 的外侧 ring 四边完整显示、卡片不贴住滚动条。

- 检测复用 `python-engine/local_tools.py`，实际执行版本命令。FFmpeg 必须可执行；YouTube 的 JavaScript 运行时要求 Deno 2.3+ 或 Node.js 22+，满足其一即可。无法执行、低版本或过期链接按不可用处理。
- 当前进程 PATH、注册表 PATH、常见工具安装目录的发现保持原样；系统候选后依次补充当前下载目录与保留的旧目录中的 `ffmpeg`、`javascript`。检测、解析、下载、原生媒体处理及语音转录使用同一组目录。
- 用户点击缺失项才下载：FFmpeg/FFprobe 6.1.1、Deno 2.9.7。Windows x64、macOS Intel、macOS Apple Silicon 各有固定下载产物；其他系统/架构可检测已有工具，但不猜测下载包。
- 使用固定 HTTPS 来源、固定大小与 SHA-256，逐跳限制 GitHub 及其 Release/源码域名；不提供镜像、远程脚本、shell 安装器、管理员提权或任意 URL。使用系统代理，不携带平台 Cookie/代理快照。
- 下载到 Rust 创建的专属暂存目录；真实字节进度经 JSONL/Tauri Channel 返回。每文件先检查大小与 SHA-256，再解压：gzip 有输出上限，zip 只读取固定可执行文件，不整体释放归档路径。
- 保留上游 LICENSE、FFmpeg 构建说明及 SOURCE.txt。实际运行版本通过后才提交专属目录，完成后重新检测。macOS 对二进制执行本地 ad-hoc 签名；不安装全局包、不改变 PATH、不覆盖系统工具。
- 依赖操作串行，复用 Rust Core worker 生命周期和 PythonBridge 进程组/Windows Job。取消或退出应用会终止并回收整棵进程树，再清理暂存目录；失败可重试。网络读取 15 秒、单次下载最多 300 秒、整次安装最多 600 秒；不提高媒体网络超时。
- 内置 Python、yt-dlp、DTK 和 CPU ASR 程序继续随软件发布。按需下载仅提供列出的工具和模型，不替换内置 CPU 程序。

## Fun-ASR-Nano 模型

模型卡片在说明旁持续展示“模型大小”，下载前、下载中和已安装状态均保留。数值取自所选版本的 `variant_model_bytes`，兼容未提供该字段时的 `download_bytes`（包含 VAD），按 GiB 四舍五入至一位小数；未返回有效大小时显示“未知”。

运行依赖页原有 FFmpeg、JavaScript、tdl 顺序保留，最后显示一张语音模型卡。`tool=fun-asr-nano` 对应固定 F16 编码器、Q8_0 解码器与 FSMN-VAD GGUF，合计 1275804800 bytes（约 1.2 GiB）；生产 URL、revision、大小、SHA-256 见 `python-engine/runtime_assets.py` 和[集成方案](fun-asr-nano.md)。Windows x64 同卡提供 CPU/CUDA 选择，macOS 保留 CPU。CUDA 模型约 1.0 GiB，首次另需程序和 CUDA DLL；详细切换、复用、显卡适配与回滚见 [CUDA 集成](cuda-acceleration.md)。不安装 PyTorch/FunASR Python 包。

CPU 模型安装在 `<当前依赖目录>/fun-asr-nano/`，CUDA 在 `<当前依赖目录>/fun-asr-nano-cuda/`，仍为一项依赖。检测核对 manifest、文件存在性及大小；模型首次下载或“重新下载模型”修复时流式校验完整 SHA-256，再用内置短语音执行真实离线加载/推理，写入 manifest、SOURCE.txt、Apache-2.0 LICENSE 后整体提交。下载/校验/冒烟失败保留原安装，不将半成品标为可用；同尺寸损坏可以通过重新下载修复。

模型请求只允许固定 HTTPS 主机 `huggingface.co` 和本次实际重定向的 `us.aws.cdn.hf.co`；GitHub 工具下载边界保持独立。读取超时 15 秒，单文件下载最多 30 分钟，Rust 整次模型安装最多 45 分钟，冒烟期间持续心跳。FFmpeg/Deno 原有超时不变。取消、退出与暂存恢复复用同一 Core/PythonBridge 生命周期；模型安装与转录互斥，防止处理中替换模型。

下载模型不会自动提取视频文案，仍须用户点击“开始提取”。已有完整模型可离线识别；视频音频提取依赖现有 FFmpeg，缺失时单独点击下载。模型真实下载、中文路径和 Windows 推理验证见[Nano 集成与验证](fun-asr-nano.md)。

## 来源

交互流程参考 [Downvid runtime.ts](https://github.com/Downvid/downvid/blob/46a18d10649dc5329ed69fe502d5349703ca8c66/electron/utils/runtime.ts) 与依赖页；核对版本 commit `46a18d10649dc5329ed69fe502d5349703ca8c66`、MIT。未复制其代码或引入 Go sidecar、aria2、镜像及独立 yt-dlp 升级。

实际资产及许可见 [vendor/UPSTREAM.md](../vendor/UPSTREAM.md) 的“运行依赖下载”。当前版本/hash 由生产 `runtime_assets.py` 固定，升级需同步核对各架构产物、许可和执行验证。

## 验证

- Python：新依赖单元测试和既有 YouTube 测试，覆盖托管发现、Node 替代、hash/长度失败、版本失败、许可、重定向与隔离；离线测试不替代真实下载。
- Rust：依赖检查/安装进度、互斥、取消、退出回收与暂存清理；原桌面核心回归。
- Windows 在线：生产下载代码在隔离工作目录中模拟系统工具缺失，真实下载两类工具、核对 pinned SHA-256、解压、执行 FFmpeg/FFprobe/Deno 并经媒体使用的发现函数命中。用户系统安装和应用配置不改动。
- Windows PyInstaller：重建引擎并验证握手/依赖检测；浏览器 IPC fixture 与真实 Tauri 检测分开记录。
- macOS 自动下载/签名/执行：本机 Windows 无法实测，`NOT_RUN`。全新无 Python 系统验收仍属于 M3。

2026-10-23 UI 回归：`tests/runtime-dependencies.browser.js` 在 1440×900、1280×800、1024×680 检查固定标题/说明/重新检测、卡片与滚动条的 12px 间距、四张独立卡片的 ring 留白、内容完整性和键盘逐项下载；headed 模式另实际点击原生上下箭头验证双向滚动；同时覆盖进度归属、串行禁用、模型修复取消与不支持安装，共 5 组场景通过。既有 `tests/tdl-picker.browser.js` 的 11 组场景通过。前端类型/生产构建通过；fixture 不执行真实依赖下载。

## 旧安装保留

原 `runtime/sensevoice/`、`runtime/sensevoice-cuda/` 与 `sensevoice-backend.json` 保留，不自动删除，也不参与新模型可用性判断或后端选择。旧模型不能满足 Nano 依赖，用户需单独下载 Nano；旧文案可继续查看、复制和导出，新提取使用成功安装并选定的 Nano CPU 或 Windows CUDA 版。旧 SenseVoice CUDA 验证见[历史记录](sensevoice-transcription-validation.md)。


## 本地预览的跨分支引擎错配修复

2026-10-30 本地预览出现 `ENGINE_PROTOCOL_ERROR`，原因是当前 Rust 要求 `0.14.0`，而忽略目录中的已打包 sidecar 来自其他分支，为 `0.17.0`。依赖检测在握手阶段被拒绝，UI因此只保留独立检测的tdl卡片；不是系统工具或已下载模型丢失。

修改 `scripts/check_packaged_engine.py` 对照 Rust 的 `ENGINE_VERSION` 和 `YTDLP_VERSION`，新增 `scripts/check-desktop-engine.mjs` 与 `package.json` 的 `predesktop:build`，复用项目 `.venv` 和既有资源检查。Windows/macOS分别选择对应解释器和引擎路径，失败阻止后续桌面构建。未修改运行期版本约束来容忍错误产物。

验证：

- 原 `0.17.0` 产物执行 `npm run predesktop:build` 退出1，明确报告预期 `0.14.0`，见 `.local/runtime-engine-stale-check.log`。
- `.venv/Scripts/python.exe -m PyInstaller --noconfirm --distpath python-engine/dist --workpath python-engine/build python-engine/pyinstaller.spec` 退出0，见 `.local/runtime-engine-rebuild.log`。
- 重建后 `npm run predesktop:build` 退出0，见 `.local/runtime-engine-preflight.log`；整个新引擎目录复制到 `src-tauri/target/release/video-engine/`，旧生成目录保留于 `.local/runtime-engine-previous-0.17.0/`，未改动用户数据目录。
- `.venv/Scripts/python.exe scripts/check_packaged_engine.py src-tauri/target/release/video-engine/video-engine.exe` 通过，版本 `0.14.0`、yt-dlp `2026.08.19`。
- 对release资源中的真实exe发送 `check_dependencies`，使用临时空runtime目录，退出0，返回ffmpeg、javascript、fun-asr-nano三项合法结果。证据 `.local/runtime-engine-detection.json`；空目录中模型未安装属于预期，不代表用户真实模型状态。
- 独立 CHILD_AGENT 代码审查PASSED，无未解决P0/P1/P2。未操作用户桌面；当前原生页面缓存的失败由用户点击“重新检测”刷新。本次Windows修复不替代macOS和安装包验收。

整库换机恢复时，依赖目录属于目标设备本机设置：恢复事务清除备份中的源设备路径，并写入目标设备当前的目录及旧目录列表。旧备份没有该设置表时先初始化；不因源设备是另一操作系统或另一应用标识而把无效路径带入启动流程。
