# 抖音 / TikTok / YouTube 轻量桌面下载器技术方案

日期：2026-10-14。当前决策：**yt-dlp + DTK 双解析引擎，共用 yt-dlp 网络及下载器，接入视频与图集 GUI 下载；不恢复旧 wreq/服务端或 Rust 媒体 HTTP 下载链路。**

状态：双引擎与图集按用户新决定正式实现，当前验收见 [双引擎验收](dual-engine-validation.md)，细节见 [接入方案](dtk-dual-engine-plan.md)。以下 M1/M2 阶段描述保留历史：M1 曾统一为 yt-dlp，旧服务引擎与生产依赖已退役；离线测试与双平台源码/打包下载通过；抖音详情请求使用用户批准的最小签名补丁，用户已批准进入 M2；全新无 Python Windows 环境验收移至 M3，仍待验证。详见[当前 M1 验证](m1-validation.md)；[独立试验](ytdlp-validation.md)与[旧 M1 历史](m1-legacy-validation.md)分别保留。

## 1. 产品范围与决策

目标技术栈：**Tauri 2 + React + TypeScript + Rust 应用核心 + Python/yt-dlp + DTK sidecar + SQLite**。界面名称“映取”，视觉与交互以 `DESIGN.md` 为准。

抖音在未启用 Cookie 或内置登录、使用自动或 yt-dlp 引擎时，先由独立匿名隐藏 WebView 读取公开视频详情，再交给 yt-dlp 解析格式与下载；已启用认证、DTK、图集和作者批量沿用原有路径，见[匿名抖音解析](douyin-public-webview.md)。TikTok 默认由 yt-dlp 解析视频、DTK 底层切片解析图集。小红书的单视频和图集使用 yt-dlp 适配。B 站视频使用固定 yt-dlp 提取器，支持单分 P、音视频无转码合并、手动 Cookie 与内置登录后自动保存，见[B 站接入说明](bilibili-integration.md)。表单允许选择适用引擎，失败时保持所选引擎。yt-dlp 承担共用详情/媒体请求及 HTTP 下载；Rust 负责任务管理与文件最终提交。DTK 仅使用已固定的底层切片。
现有工作台与知识库界面已收敛为个人本地素材库，下载后由用户主动收藏。MCP 通过桌面进程的[仅本机 Streamable HTTP](mcp-streamable-http.md)提供检索、文本、视听取样和受控写回，默认关闭，授权由当前桌面开关控制；不再提供命令启动。独立资产、分类文案、来源链、历史迁移和备份恢复仍复用既有库，当前实现与验收见[素材库记录](material-library-validation.md)及[HTTP MCP 记录](mcp-http-validation.md)。以下下载器契约继续作为现有功能基线。

默认视频由 yt-dlp 解析、图集由 DTK 底层切片解析，表单允许明确选择引擎；自动选择按作品类型决定，失败不切换引擎。yt-dlp 承担共用详情/媒体请求及 HTTP 下载；Rust 只管理任务与文件最终提交，不接收签名媒体 URL 发起另一条 HTTP 链路。DTK 不包含上游 UI、服务端、身份池或浏览器服务。

| 能力 | 首版行为 |
| --- | --- |
| 输入 | 统一输入一个作品链接或抖音主页链接，支持长链、短链和包含一条链接的分享文案 |
| 抖音作者 | 每次解析抖音主页后使用 DTK 从第一页扫描，支持重置和按会话内游标继续。扫描结束后选择全量下载或增量下载，视频与图集进入现有队列。见[抖音作者作品方案](douyin-author-download-plan.md)。 |
| 预览 | 标题、作者、封面、时长；可选字段缺失不阻止下载 |
| 平台设置 | 抖音、小红书、B 站、TikTok、YouTube 各自独立 Cookie、User-Agent、可选 HTTP/SOCKS5 代理 |
| 下载 | 实际下载字节、速度；总大小未知时显示不确定进度 |
| 并发 | 同时下载默认 5，可配置 1–10；超出容量进入 FIFO 等待队列 |
| 任务操作 | 取消、手动重试、打开文件夹、移除记录 |
| 删除文件 | 明确的本地文件删除操作，同步移除对应任务与数据库下载记录；单条移除记录保留文件，两者均不二次确认 |
| 持久化 | 重启恢复任务记录与已完成列表，已提交的中断下载按原队列自动重新开始 |
| 分发 | Windows 11 x64 优先，随后 macOS Intel / Apple Silicon；用户无需安装 Python |

不做评论、平台内容搜索、直播、身份池、自动游客身份或通用开放 API。MCP 仅提供上述本机素材访问，不扩展为通用或远程服务。下载不提供暂停、断点续传、退出后后台下载、自动重试或转码。历史列表搜索不等于平台内容搜索。

图集每张优先平台明确提供的原图，缺原图或原图 HTTP 404/410 时使用高清；其他网络、身份、风控错误不降级。保留原响应格式，不转码，实际来源逐张展示。抖音/TikTok 仍选择单文件直接 HTTP(S) 格式。YouTube 由 yt-dlp 解析单视频，支持兼容容器的分离音视频 HTTP(S) 规格，使用本机 FFmpeg stream copy 合并，不转码。仅分段流且无直接下载规格时返回 `UNSUPPORTED_CONTENT`。YouTube 使用本机 Node.js 22+ / Deno 2.3+ 及锁定的 yt-dlp-ejs；FFmpeg 与 JS runtime 不随安装包分发；用户可在系统设置的运行依赖中按需下载到应用专属目录。抖音、小红书、TikTok、YouTube、B 站和微信视频号可在隔离的官方登录小窗建立会话，也可手动保存 Cookie。平台设置只启用一种来源，清除生效凭据后恢复匿名访问。YouTube 登录允许必要的 Google 账号跳转，返回 YouTube 后仅保存该站会话并绑定浏览器身份；手动 Cookie 页保留系统浏览器入口。工具检测和验收见 [YouTube 说明](youtube-validation.md)。

## 2. 当前证据与依赖取舍

### 2.1 已验证与未验证

- 固定基线：`yt-dlp==2026.8.19`，运行时版本为 `2026.08.19`；Python 开发基线 3.12。
- TikTok 作品 `7676209499589446945`：现有 Cookie、Edge 150 UA，SOCKS5 与 HTTP 代理均下载成功；687,985 bytes，1024×576，约 18.85 秒，音视频完整解码通过。
- 以上为迁移前独立试验，脚本现已退役；当前 sidecar 与 Rust 探针结果见 M1 验证记录，双平台和安装包未全部通过。
- 新引擎抖音下载、双平台长短链组合、正式进程取消、重启恢复、打包与 macOS 均须重新验证。旧引擎抖音成功不可替代新引擎验收。

### 2.2 目标依赖

| 项目 | 决策 |
| --- | --- |
| `yt-dlp==2026.8.19` | 视频解析及共用网络、媒体下载器；显式锁定版本 |
| DTK 5.1.3 白名单切片 | 第二解析引擎；图集及可选视频解析，仅复用平台参数、NativeSigner 与 parser |
| pydantic / structlog / httpx | DTK 最小导入闭包必要依赖；精确版本和许可证随锁文件及 sidecar 分发 |
| Python 标准库 | JSONL、CookieJar、输入校验及轻量协议映射 |
| PyInstaller | 开发/构建依赖，打包项目自己的 Python bridge 与 yt-dlp |
| pytest 等现有测试工具 | 按实际保留的测试使用，不混入运行依赖 |
| Rust `tokio`、`serde`、`serde_json`、`anyhow` | 延续现有进程、异步 I/O、消息与错误处理用途 |
| Tauri、SQLite 与系统凭据访问 | 按桌面阶段的实际工程引入，不把拟定选型写成已安装 |

该 yt-dlp 基线的包元数据没有必选第三方 Python 依赖；`default`、`curl-cffi` 等为可选 extras。首轮沿用已成功的最小包，不默认安装全部 extras。某平台确需额外网络依赖时，必须由复现证据决定并同步锁定、许可证和打包验收。[官方依赖声明](https://github.com/yt-dlp/yt-dlp/blob/2026.08.19/pyproject.toml)

以下依赖与资产已从 M1 实现退役，相关引用与失效测试同步删除：

| 旧资产 | 迁移处理 |
| --- | --- |
| `vendor/dtk/`、旧 manifest、初始化补丁 | 删除，取消固定旧上游提交和 vendoring 工作流 |
| `pydantic`、`structlog`、`wreq`、`httpx` 及其仅由旧引擎引入的传递依赖 | 从 Python 输入清单移除并重新生成运行/开发锁文件 |
| 旧 `engine.py` 的签名、parser、指纹模拟与 transport 编排 | 替换为 yt-dlp 适配；不保留兼容 wrapper |
| Rust `reqwest` 及旧下载专属依赖/feature | 删除旧媒体 HTTP 调用后移除；保留仍被文件或测试使用的依赖 |
| `src-tauri/src/downloader.rs` 的 HTTP 流式下载实现 | 移除；任务调度、文件校验与最终提交归 Rust 核心 |
| `src-tauri/media-domains.json` 的 dtk 生成来源 | 取消旧生成链；必要的双平台目标约束依据 yt-dlp 实际请求与验收重新确认 |
| 旧 X-Bogus/A-Bogus golden、dtk parser replay 与专属 fixtures | 删除已失效测试；用 yt-dlp 适配契约与离线下载 fixture 替代 |
| `vendor/UPSTREAM.md` 中旧引擎说明 | 实际删除旧 vendor 时退役，改为记录 yt-dlp 版本、许可证与打包依赖 |

迁移只更新项目虚拟环境，不卸载用户全局环境或删除已有下载文件。`DESIGN.md`、`docs/ui` 与真实历史验收记录不因引擎迁移而改写。

## 3. 架构与职责

```mermaid
flowchart TD
    UI[React / TypeScript] -->|Tauri commands| Core[Rust 应用核心]
    Core -->|任务快照与进度| UI
    Core <-->|stdin / stdout JSON Lines v3| Engine[Python bridge + yt-dlp + DTK]
    Engine --> Platform[抖音 / TikTok 详情与短链]
    Engine --> CDN[媒体 CDN]
    Engine --> Stage[任务独占暂存文件]
    Core -->|校验与不覆盖提交| Stage
    Core --> DB[(SQLite)]
    Core --> Secrets[系统安全存储]
```

| 层 | 职责 | 边界 |
| --- | --- | --- |
| React | 输入、预览、设置、任务与历史 | 不访问详情接口、不启动进程、不提交媒体 URL 或任意文件路径 |
| Rust | 任务唯一状态源、队列、配置快照、进程生命周期、取消、进度归并、文件最终提交、数据库与凭据 | 不计算签名、不下载媒体、不另建平台提取器 |
| Python bridge | 单链接识别、配置选择、调用选定解析引擎、结果及错误映射、脱敏事件 | 不维护业务队列、不写 SQLite，只使用 Rust 提交的当前认证快照 |
| yt-dlp | 短链展开、平台提取、详情与媒体网络请求、流式保存暂存视频或图集 | 只启用支持的平台与媒体类型；DTK 仅用于单作品解析 |
| SQLite | 任务、路径、元数据、设置与 Cookie | 用户批准 Cookie 直接保存；不保存代理密码或签名 API/媒体地址；小红书仅在本机保留重新解析所需的分享链接参数 |

解析使用任务创建时的平台配置快照。用户提交视频下载时更新该平台的认证方式和凭据，排队和运行时沿用提交时的选择。bridge 只使用对应平台配置，凭据经 stdin 进入专属子进程内存。内置登录 Cookie 沿用平台允许的 HTTPS 作用域，手动 Cookie 沿用平台域范围。内置会话把浏览器真实 UA、Client Hints 和可获取的环境信息一起绑定；手动 UA 编辑不改写内置身份，详见[设备信息](platform-device-identity.md)。

## 4. yt-dlp 适配方式

采用 Python `YoutubeDL` 嵌入方式，由项目自己的 bridge 暴露固定协议；不解析面向人的 CLI 日志，不把裸 yt-dlp 命令行开放给前端。使用内存 CookieJar、自定义 logger 与 `progress_hooks`。[官方嵌入说明](https://github.com/yt-dlp/yt-dlp#embedding-yt-dlp)

- 预览阶段调用 `extract_info(..., download=False)`，只返回白名单展示字段、作品身份与规范链接；不返回原始 info dict、媒体 URL 或 headers。
- 用户点击下载、取得槽位后，通过规范作品链接重新提取并下载。下载前校验平台与作品 ID 和预览一致；不复用预览时的过期媒体地址，也不增加本地媒体 URL TTL 缓存。
- 仅选择符合第 1 节限制的格式，不使用会触发分轨合并的默认格式选择。提取器、格式选择与禁止后处理要在真实 yt-dlp 层验证，不能只断言配置字典。
- 禁用下载续传、自动网络重试、playlist、额外字幕落盘、info JSON、yt-dlp 自身磁盘缓存、插件及用户全局配置加载；保存一个视频文件及最高可用分辨率封面。Cookie 不导出临时 Netscape 文件。
- `progress_hooks` 只映射下载字节、已知总字节与速度。估计总大小不作为准确百分比的分母，缺失字段为 null。hook 的 `finished` 不等于业务完成。
- 官方 logger 的调试文本不输出；警告与错误仅经脱敏、限长后作为可选诊断传递，错误映射稳定错误码，无法可靠区分原因时保留通用失败，不猜测 Cookie 失效或风控。
- 不承诺 User-Agent 等于 TLS 浏览器指纹。废弃旧 wreq 的 `windows-chrome` 指纹预设和匹配规则；首版保存 UA，未验证的 impersonation 能力不进入配置契约。现有设计素材若出现指纹相关内容，实施时记录此技术边界，不改写素材掩盖差异。

## 5. 协议与进程生命周期

当前为 **协议 v3**，引擎 0.18.5。Rust 与 sidecar 同步升级，不兼容旧 v1/v2，不增加旧协议 fallback。DTK 版本及 commit 以 vendor manifest 为准。

### 5.1 进程模型

每次解析或下载操作使用一个独占 sidecar 进程，一次操作结束即退出。预览解析最多同时执行一个；下载进程数量由 Rust 下载槽位限制为 1–10（默认 5）。这是取消与并发隔离边界，不维护常驻多请求引擎或额外进程池。

Rust 保存句柄并持续读取 stdout/stderr。UTF-8 JSONL，一行一条消息并及时 flush；stdout 仅协议，stderr 仅脱敏诊断。当前 M1 启动上限 15 秒、单次解析含启动总上限 80 秒；读取协议无进展上限 65 秒，终端后退出上限 5 秒。下载不以固定短总时限截断长视频，yt-dlp 使用 socket timeout；超时会终止并回收操作进程。

取消、解析超时、协议损坏或应用退出：Rust 终止对应进程，等待退出后再清理任务暂存文件；不能仅标记 UI。Windows 验证父进程异常退出时子进程回收，macOS 分别验证对应机制。stdin EOF 需能结束正在处理操作的 sidecar，而非仅在同步 yt-dlp 调用返回后才检测；实现时用进程回收机制与 EOF 监测验证，不因选用同步 API 放弃取消契约。关闭网络任务后才释放槽位。

### 5.2 消息契约

| 消息 | 字段与约定 |
| --- | --- |
| `ready` | `protocol_version=3`、`engine_version`、`yt_dlp_version`、`dtk_version`、`dtk_commit`；Rust 校验与分发版本一致 |
| `identify_input` 请求/`identified` | 识别平台、作品 ID、规范链接、类型和实际 resolver；长链接纯本地识别，短链只经 GuardedRH 展开，不请求详情或媒体 |
| `identify_douyin_link` 请求/`identified` | 区分抖音主页和作品。主页返回作者 ID，作品返回已验证的规范链接。短链通过 GuardedRH 展开，已缓存的作品短链沿用 SQLite 预览。 |
| `resolve_video` 请求 | `id`、单条 `input`、`resolver`（auto/yt-dlp/dtk）、可选 Rust 专属 `preview_dir`、两平台配置快照；凭据只经 stdin |
| `download_video` 请求 | `id`、规范作品链接、预期 platform/video_id/kind/image_count、实际 resolver、原任务配置快照、Rust 创建的专属 staging 目录 |
| `resolved` | 同一 `id`、platform、video_id、canonical_url、title、author、可选 `author_profile`、cover_url、duration_ms、width、height、filesize、filesize_approx、kind/resolver、images（尺寸/来源/本地相对预览名）、music（title/author）。可选字段可空。作者资料字段及头像暂存方式见 [作者资料](author-profile.md) |
| `progress` | 同一 `id`、downloaded_bytes、total_bytes、speed_bps、completed_items/total_items；不包含上游原始 dict |
| `download_finished` | 同一 `id`、平台/作品身份、staging 内相对文件名、实际字节数与容器。图集返回 files 清单（每文件 bytes/hash/尺寸/来源）。抖音、TikTok 和 B 站普通下载可附带 `author_profile`，包含作者 ID 与已校验回包提供的简介或公开资料。B 站下载可携带 `author-avatar` 暂存图片，Rust 仅在返回作者 UID 与当前视频作者一致时保存。该事件不含媒体 URL，仅表示引擎文件写入结束 |
| `error` | 同一 `id`、稳定 code、message（保持错误码）、stage；可选 diagnostic 为脱敏原始诊断，最多4096字符，禁止认证字段、Cookie值、代理密码及自由文本URL；仍为协议v3 |

请求和响应均包含 `protocol_version`。每个操作最多一个终端结果：身份识别以 `identified` 结束、解析以 `resolved` 结束、下载以 `download_finished` 结束，或以 `error` 结束。成功还必须伴随正常进程退出；EOF、超限、错 ID、错版本、重复终端消息、非零退出或缺失结果都明确失败。单条消息上限 1 MiB。

作者资料与 SQLite 头像缓存按 [作者资料契约](author-profile.md) 实现；扩展字段保持协议 v3，引擎升级为 0.13.0。头像为可选资源，不影响作品解析或下载成功。

`download_finished` 之后 Rust 校验路径确实位于所分配暂存目录，视频拒绝目录，图集核对专属 album 目录与全文件清单；两者均拒绝符号链接/重解析跳转及非预期文件，再执行第 7 节文件提交。这个消息不直接映射为 UI 的 completed。

错误码：`INVALID_INPUT`、`UNSUPPORTED_PLATFORM`、`UNSUPPORTED_CONTENT`、`CONFIG_INVALID`、`ACCESS_DENIED`、`NOT_FOUND`、`RISK_CONTROL`、`NETWORK_ERROR`、`UPSTREAM_CHANGED`、`ENGINE_UNAVAILABLE`、`ENGINE_PROTOCOL_ERROR`、`TIMEOUT`、`IO_ERROR`、`INTERRUPTED`。只有可验证证据才细分登录、删除或风控；403 不自动解释为过期或 Cookie 无效。

YouTube 请求被重定向至 `https://www.google.com/sorry/index` 或 `/sorry/` 人机验证页时，仍拒绝请求该地址，并返回 `RISK_CONTROL`，不误报为分享链接无效。此分类不扩大网络域名白名单，也不代表 Cookie 已失效。

## 6. UI 命令与状态同步

流程：设置 → 粘贴链接 → 解析 → 确认规格 → 下载 → 文件与记录提交 → 素材库。主导航为下载、素材库、设置和关于软件，视觉与交互遵循 [DESIGN.md 3.7](../DESIGN.md)。

下载统一承接解析、待下载、排队、下载中与历史任务，按进行中、已完成、失败、已取消分类；失败记录同时展示在进行中和失败，计数与筛选使用相同归属规则，底层任务仍保持 failed 状态，不额外创建任务或自动重试。单一“下载”动作调用原 `start_download`，核心确认后清理对应输入，任务保留在下载工作区；后续解析不取消已交接任务。侧栏以下载、素材库为主入口，中部显示真实进行中任务，设置和关于软件位于底部。分类、搜索、筛选与视图控制并入同一顶栏；底部输入为空态居中、有任务时浮动的紧凑输入。详情在选中记录后作为非模态浮层打开，不预选首项或占用列表宽度；浮层位于顶栏下方，下载页按实际输入区高度避让底部输入。列表详情位于右侧，卡片详情按选中卡片两侧可用空间自动选择左侧或右侧，避免覆盖选中卡片。所有视口保持同一交互，关闭图标或普通Escape收起，外部焦点/点击和列表筛选保留所选详情，支持连续选择；以可折叠分区展示规格、实际解析子阶段、下载流程和持续错误。任务状态变化不自动切换当前分类；失败任务保留在进行中列表，成功完成按既有规则收起下载详情。

素材库仅投影 `download_requested` 的已完成记录，以及没有对应完成记录的有效备份素材；不修改 Rust 任务或新建第二套素材存储。重下载进行中的替换任务不隐藏原备份素材。本机文件缺失仍保留素材记录，远端素材保留恢复、播放、文案及备份菜单。两类工作区分别保留平台、搜索、选择和滚动，素材库继续保留列表/卡片偏好及渐进加载，卡片恢复迁移前的3:4封面和固定信息区；详情内视频复用原播放会话原地播放，弹窗/流式切换时停止原地会话；从下载详情跳转素材库时清除目标侧筛选并定位实际记录，包括首批 30 条之后的记录。

两页平台标签均为全部、抖音、小红书、微信视频号、TikTok、YouTube、B 站、Telegram。平台与搜索取交集，仅影响展示；FIFO 等待位置按全队列计算。尚无元数据的 Telegram 任务按已有链接归类，其他未知平台保留在全部。清理历史仍按当前平台执行，搜索不改变清理范围；清理或移除共享完成记录会同时影响下载和素材库，保留本地媒体文件。

点击作者昵称打开本地作者主页。主页读取已保存的作者资料，复用列表和卡片展示已提交的本地作品记录，按平台和作者 ID 匹配，旧记录按账号名回退，纯解析预览不计入作品记录。返回恢复原页筛选及焦点。详见 [作者资料](author-profile.md)。

| Tauri 命令 | 行为 |
| --- | --- |
| `resolve_download_link` | 识别统一入口的分享文本，返回单作品解析任务或抖音主页扫描记录。每次解析主页自动从第一页扫描 |
| `resolve_video` | 输入分享文本及 resolver，创建 task_id，异步解析并发出快照 |
| `open_project_page` | 接收 source / issues / releases / license / credits，以及 credit-ytdlp / credit-dtk / credit-tauri / credit-react / credit-shadcn / credit-lucide 固定标识，后六项打开对应组件 GitHub 仓库；仅 releases 可附 release_tag（经正式 SemVer 标签校验），打开本项目对应 Release 详情页；失败返回 OPEN_LINK_FAILED，不接受任意 URL |
| `check_for_updates` | 无前端参数；Rust 以实际应用版本请求本项目 GitHub 最新正式 Release，返回 current_version、latest_version、release_tag、has_update、release_notes、published_at；15 秒总超时，网络、限流、无正式版及异常响应均明确失败，不伪报已是最新 |
| `get_task_image` | 接收 task_id/index，从 Rust 所拥有预览或已完成清单读取图片字节 |
| `start_download` | 仅接收 task_id，使用 Rust 保存的作品身份和任务配置排队 |
| `cancel_task` | 取消等待或终止对应子进程，资源释放后进入终态 |
| `retry_task` | 失败/取消任务复用原 ID 与创建时间，清空进度和错误后重新解析与从零下载；无作品身份时要求重输 |
| `list_tasks` | 状态筛选、分页，返回权威快照 |
| `get_settings` / `save_settings` | 非敏感设置和凭据配置状态；替换/清除 Cookie 必须明确操作 |
| `select_download_directory` | 系统目录选择与可用性校验 |
| `reveal_download` | 从记录定位文件，缺失则提示 |
| `play_download` | 只接收任务 ID，从 Rust 已完成视频记录获取本地普通文件路径，调用系统默认播放器 |
| `remove_history` | 仅移除终态记录 |
| `clear_download_history` | 接收可选 platform（null 为全部；否则仅允许 douyin/tiktok/youtube/telegram）；Rust 按当前平台选取已提交下载且不再被进程/下载清理占用的 completed / failed / canceled 记录，在单个 SQLite 事务中批量移除，返回实际移除的任务 ID 列表；不删除文件 |
| `delete_local_file` | 直接删除本地作品后移除任务与数据库下载记录；图集仅删除任务清单文件，保留用户额外文件；文件操作失败保留记录，数据库失败保留记录供重试 |

事件 `task_updated` 返回完整展示快照：task_id、递增 revision、状态、预览、字节/速度、脱敏错误及完成路径。约 250 ms 合并进度，终态立即通知。前端先监听再读快照，按 revision 合并；重挂载重新查询。未完成最高显示 99%，文件与数据库提交后才显示 100%。

YouTube 下载速度由 Rust 按实际累计传输字节约每 1 秒采样，覆盖 HTTP 分块及音视频流切换，不直接展示会重置或缺失的上游瞬时速度；首个采样窗口内显示未知，后续窗口沿用最近一次实测值，进入合并阶段清空。剩余时间按相同速度和剩余传输字节计算；其他平台及约 250 ms 的字节/进度刷新保持不变。进入合并阶段表示所选音视频流已经下载完毕，界面仅显示合并状态与已下载字节，不再显示下载进度条、下载速度或预计下载剩余时间；合并、文件校验和最终提交成功后才标记任务完成。

Cookie 在设置页通过 get_profile_cookie 专用命令明文回显到多行输入框。空输入保存即清空；未完成读取时禁止保存。公开作品解析成功只证明该请求成功，不证明登录态有效。预览清晰度显示所选下载格式的 width × height；大小优先使用实际完成字节、下载响应总大小、所选格式的 filesize，再使用标“约”的 filesize_approx，缺失时显示未知。预览估算不写入下载进度。未知清晰度、大小与速度明确显示未知；失败原因持续可见。

## 7. 状态、文件与持久化

### 7.1 任务状态

`parsing → ready → queued → downloading → completed`。解析/下载可转 failed，解析、预览、排队和下载均可取消。失败/取消且保留作品身份的任务可由用户手动重试回到 parsing；终态不被迟到事件覆盖。

Rust 是唯一状态所有者。降低并发限制不打断已开始的下载，仅约束后续调度。队列获得槽位后由保存的 resolver 重新提取作品。取消与完成串行裁决：完成已提交则保持 completed；取消先接受则不得再发布成功。重试在同一记录上递增 revision，保留 ID、创建时间、实际 resolver 与所选规格，使用重试时的最新设置快照；重新解析成功后加入 FIFO 队尾。仍占用旧操作资源的任务拒绝重试，避免旧 worker 清理新尝试。

### 7.2 文件提交

1. Rust 在选定下载目录下排他创建任务独占暂存目录，确保与最终文件同卷。yt-dlp 只能写入该目录，使用固定安全模板和自身 `.part`；不以标题作为未经处理的路径。
2. yt-dlp 流式下载，关闭续传与覆盖；下载结束完成其暂存目录内的重命名并关闭文件。失败或取消后由 Rust 在进程退出后清理本任务明确拥有的残留文件，不递归清理用户下载目录。
3. Rust 收到成功结果并确认进程正常退出后，核对作品身份、路径、非空文件、允许的容器与基本文件特征、实际大小；已知总大小必须匹配。HTML/JSON 错误页、截断或校验失败不能进入 completed。传输状态与 Content-Length 校验由 yt-dlp 负责并通过错误回传，Rust 不重发媒体请求。
4. Rust 根据下载提交时的命名规则快照生成相对路径（默认 `{platform}/{user_name}-{content}`），保留真实容器扩展名；图集命名其独占目录。规则及变量契约见 [DESIGN.md 下载设置](../DESIGN.md#82-下载设置)。重名时选择 ` (1)` 等递增序号，并在移动前持久记录目标路径、暂存路径和最终字节数，以**不覆盖**语义提交。每次尝试选择可用名称；选择后若有外部并发占用则明确失败，不能使用会覆盖目标的 rename。
5. 最终文件提交成功、SQLite completed 事务提交后才对外报告完成。数据库失败时保持可恢复的中断状态，不声称下载完成。

FFmpeg 全量解码是验收手段，不作为产品运行依赖。首版重试始终重新提取并写新暂存文件，不拼接遗留 `.part`，不接受前端自定义输出模板。

### 7.3 数据与恢复

| 表 | 字段 |
| --- | --- |
| `download_tasks` | id、platform（解析前可空）、source_url、video_id、title、author、status、revision、downloaded_bytes、total_bytes、staging_path、target_path、final_size_bytes、error_code、脱敏 error_message、created_at、updated_at、completed_at |
| `platform_settings` | platform、user_agent、非敏感代理设置、credential_ref、updated_at |
| `app_settings` | 下载目录、max_downloads（默认 5，允许 1–10） |

SQLite 位于应用数据目录，由 Rust 独占写入；Python 不访问。进度在内存维护并节流保存，状态转换持久化。source_url 为可重新提取的作品链接，任务表不保存完整分享文案、原始 info dict、Cookie、代理密码或签名媒体 URL。Cookie 单独保存在平台设置表。

Cookie 按 2026-10-13 用户决定直接存 SQLite 的平台设置表，普通设置接口仅返回配置状态；设置编辑器通过专用命令读取已保存值。代理密码经系统安全存储保护，数据库只存引用；安全存储失败明确报错，不降级明文。通用设置的 `close_to_tray` 默认 true，开启时关闭主窗口隐藏到托盘并继续当前任务，关闭时通过既有退出流程停止并回收任务；托盘“退出映取”和系统退出请求停止所有网络任务并等待引擎回收；重启保留有完整缓存的 ready 预览；退出停止和重启后的遗留 parsing/queued/downloading 标为 failed/INTERRUPTED，后台服务就绪后自动将已提交的中断任务按原 FIFO 重新排队，保留任务 ID、规格、请求时间和已明确确认的同规格重复下载意图，从头重新下载，不提供跨启动断点续传；主动取消、其他业务失败和未提交预览不自动下载；仅显式用户取消写入 canceled，退出停止不复用用户取消动作，已经校验提交的完成文件仍保持 completed。解析缓存仅保存元数据与预览字节，下载仍重新提取，具体见 [缓存契约](parse-cache-validation.md)。

文件移动与数据库事务不原子：对已记录提交意图的任务，启动时核对最终文件存在且大小匹配、暂存文件已消失，证据完整才补记 completed。无法证明时保留中断，不误删最终视频。已完成文件被外部删除时保留历史记录并提示缺失。

## 8. 网络和凭据边界

- 自有输入边界接受受支持平台的单作品链接和抖音作者主页。短链由 bridge 经受控网络展开。通用站点、其他平台主页、合集、直播、搜索和 playlist 路径禁用。
- 代理按平台设置；显式直连不继承环境代理。每个平台持久化 `bypass_proxy`（默认 false），开启时任务快照的有效代理为 null，跳过代理凭据读取，但保留已保存的代理地址及凭据引用；关闭后恢复原代理。旧设置迁移默认关闭，保存请求省略此字段时保留原值。HTTP/SOCKS5 与绕过代理都覆盖解析与媒体下载，设置修改不改变已有任务快照。该开关由用户在 TUN／透明代理接管网络时手动启用，不检测系统 TUN 状态。Telegram 沿用共享平台网络配置，修改有效代理时通过既有网络切换流程回收下载与备份连接，重新连接使用新配置；账号绑定和代理凭据不变。
- Cookie 仅发送到其所属平台的 HTTPS 域，跨域重定向不能携带不适用的 Cookie/Authorization。日志和前端事件不包含代理密码、Cookie、媒体 URL 或自由文本异常。
- 媒体目标与重定向边界仍是迁移验收要求；按当前用户 TUN 决策，DNS 解析后的 IP 不作公网属性判断。移除旧 Rust HTTP 层后，检查必须覆盖 yt-dlp 的实际网络调用，不能仅保留 Rust 侧一个不再被使用的 URL 校验器。
- 固定提取器列表不等于完整网络目标校验。新实现须对实际提取/媒体目标和重定向验证域边界；按当前用户 TUN 决策，直连只解析一次并使用系统返回的地址，不按 IP 公网属性拒绝；平台域名/协议/端口及重定向校验继续保留。若固定 yt-dlp 版本没有满足边界的接入点，M1 明确阻塞，先形成最小适配方案，不静默取消已有检查。
- 用户配置的本地代理可以在 localhost；作品和媒体 URL 仍受平台域名白名单限制。DNS 返回私有地址可由系统 TUN 路由，不能据此断定 URL 非法。远端 DNS 代理下无法证明代理实际连接 IP，此限制单独记录。
- 不开放任意 shell、yt-dlp 参数、外部下载器或运行时插件；不引入监听端口、FastAPI、数据库服务、身份池或浏览器辅助服务。

## 9. 目录和打包

沿用现有工程目录；迁移后的核心布局为：

```text
python-engine/
  bridge.py               # 协议 v3 与单操作生命周期
  engine.py               # 引擎选择、yt-dlp 适配、Cookie 与事件映射
  dtk_adapter.py          # DTK 解析与图集保存，复用 GuardedRH/HttpFD
  requirements.in         # yt-dlp 与 DTK 最小依赖固定基线
  requirements.txt        # 生成锁文件
  requirements-dev.in
  requirements-dev.txt
  pyinstaller.spec
src-tauri/src/
  python_bridge.rs        # 引擎进程、协议、退出与取消
  main.rs                 # M1 探针；桌面阶段按现有结构接入命令
  lib.rs                  # 任务与文件提交；按实际复杂度分文件
scripts/
  run_m1.py                # 统一探针入口
  update_dtk_vendor.py    # 固定源码同步、补丁与导入边界校验
```

新 `vendor/dtk` 仅保存固定底层白名单及独立初始化补丁，不包含旧服务架构；不保留第二套 Rust HTTP 媒体下载器。测试目录保留有效协议、文件和任务行为用例，替换旧引擎专属测试。新来源清单记录 yt-dlp 版本、包哈希、Unlicense 与实际依赖许可证；删除旧代码时核对剩余资产，仍来自旧上游的文件继续保留适用声明。

分发项目自己的 Python/yt-dlp bridge，不是直接把官方 CLI 当作 JSONL sidecar。使用 PyInstaller onedir，检查 yt-dlp 的动态提取器与 hook 收集，随包保留完整依赖目录。打包在各目标系统/架构分别完成；用户无需安装 Python、uv 或 yt-dlp。

当前以 Tauri `bundle.resources` 目录映射分发整个 `video-engine/` onedir，通过 Rust 启动该目录内的引擎，不使用 `externalBin` 命名机制，不能只复制 exe。[Tauri 官方 sidecar 文档](https://v2.tauri.app/develop/sidecar/)

Windows 验证 WebView2、无终端窗口、非管理员、中文/空格路径与父进程退出；macOS 分别验证两种架构与嵌套 ad-hoc 签名；按用户决定不要求 Developer ID、证书或公证。通过安装包更新固定引擎版本，不做运行时自更新。源码成功不代表打包成功。

## 10. M1 历史迁移步骤与当前验收

### M1：替换旧引擎并验证核心链路

1. 用 yt-dlp 替换 engine 适配，实现预览/下载与协议 v2；Rust bridge 同步升级，改为管理独占操作进程及文件提交。
2. 删除第 2.2 节旧依赖、旧 HTTP 下载实现和失效测试；重新生成依赖锁、来源清单与 PyInstaller 配置。保留有价值的输入、文件、协议、取消用例，迁移到新实现。
3. 先串行验证双平台长短链预览与真实保存、文件解码、设置隔离、取消回收、敏感数据脱敏及网络边界。不得以 mock 或旧引擎结果替代。
4. 完成 Windows 打包 bridge 的原生探针验收；用户批准将全新未安装 Python 环境验收移至 M3，保留待验证状态。

退出条件：上述新链路全部有实际证据，旧引擎没有生产调用方、运行/构建依赖和兼容回退。缺少作品、凭据或网络条件时标为 NOT_RUN/UNAVAILABLE；旧 M1 状态不自动转 PASS。

### M2：桌面闭环

实现 Tauri/React、配置与凭据、队列、SQLite、预览/取消/手动重试、历史和二次确认删除。默认并发 3、上限 5；取消一个任务不影响其他任务；取消后无继续写入；重启历史有效；未知总大小展示正确；删除记录与文件操作分离。

### M3：安装分发

分别验证 Windows 11 x64、macOS Intel、macOS Apple Silicon 安装包，含进程回收、凭据、双平台真实下载、重启及签名。未运行的平台不得以其他平台成功替代。macOS 声明最低系统版本 13.3，匹配现有 Tailwind 4 的 WebKit 要求；Apple Silicon 本机构建、双平台 GUI 下载和正常重启恢复见 [macOS 验证记录](macos-validation.md)，不替代 Intel、旧系统及其他未执行场景。按 2026-10-14 用户决定，macOS 采用本地 ad-hoc，不要求 Developer ID、证书或公证。

### 最小验证矩阵

| 范围 | 关键用例与证据 |
| --- | --- |
| 输入/提取 | 双平台长短链、分享文本、多链接、主页/playlist/直播拒绝，图集类型识别，缺字段、删除/私密/网络失败分类 |
| yt-dlp 适配 | 真实提取器注册、格式限制、Cookie 域隔离、代理快照；不加载外部配置、插件或额外输出 |
| Bridge v2 | 分片、多行、错版本/ID、超限、坏 JSON、非零退出、EOF、重复/缺失终端事件 |
| 下载与文件 | 已知/未知长度、错误页面、截断、磁盘满、目录逃逸、同名不覆盖；hook finished 不提前完成 |
| 生命周期 | 解析超时、阻塞网络取消、stdin EOF、父进程异常退出、并发任务互不干扰 |
| 恢复/持久化 | 移动前后崩溃、数据库失败、重启、文件外部删除，重试从零 |
| 网络边界 | 平台后缀伪装、跨域重定向、非平台地址、TUN DNS 与一次解析连接、HTTP/SOCKS5 及远端解析限制 |
| 打包 | 三目标分别实测，无 Python、中文路径、签名与引擎动态模块齐全 |

当前命令见 [README](../README.md)，验收证据见 [M1 验证](m1-validation.md)。M1 代码替换、离线测试与 Windows 打包已执行；抖音直连和 TikTok 代理下载均通过，全新无 Python Windows 环境未验证。M2 第一张卡的单任务数据库恢复已验证，见 [M2 验证记录](m2-validation.md)。并发调度验收见 [M2 队列验证](m2-queue-validation.md)；完整安装包测试尚未执行，M3 已配置标签触发的三平台构建/Release 工作流，实际 CI 与安装验收仍待执行。

## 11. 后续升级

升级固定 yt-dlp 版本时核对两平台提取器、网络层、格式/进度 hook、依赖与许可证变化；刷新锁文件与来源清单，运行适配/bridge/文件离线回归及双平台在线冒烟，再做对应安装包验收。任一引擎失败不自动切换另一引擎；用户可回退到上一已验收的完整应用发布版本。

不沿用旧“签名模块替换”和 vendor 补丁回放流程。原工期包含 Rust HTTP 与旧上游裁剪，已不适用；按实际打包、网络边界和桌面工作量重新估算。

## 12. 权威来源

- [yt-dlp 官方项目](https://github.com/yt-dlp/yt-dlp)与[固定基线](https://github.com/yt-dlp/yt-dlp/tree/2026.08.19)：引擎、嵌入方式及选项语义。
- [固定版本依赖清单](https://github.com/yt-dlp/yt-dlp/blob/2026.08.19/pyproject.toml)：依赖与许可证。
- [本地真实下载记录](ytdlp-validation.md)：当前已验证能力；不替代后续安装验收。
- [DESIGN.md](../DESIGN.md)：产品视觉及已确认交互。
- [原始讨论](https://chatgpt.com/c/6acd9008-aba8-83e8-87bd-1e0d5e4630ba)与[旧 M1 记录](m1-legacy-validation.md)：历史来源；本次用户决定覆盖其旧引擎选择。

### 抖音详情请求补丁（2026-10-13 用户批准）

官方固定版本的 DouyinIE 仅发送 aweme_id，当前接口拒绝缺少 UIFID 和 x-secsdk-web-signature 的请求。自有 `python-engine/douyin.py` 仅补齐该详情端点参数，UIFID 来自授权 Cookie，不生成身份；沿用上游 parser 与 yt-dlp 下载器，不恢复旧依赖，不增加双引擎 fallback。实际响应使用的 `365yg.com` CDN 加入抖音域范围，继续执行每跳目标校验及直连 DNS 固定。来源、更新与移除条件见 [UPSTREAM](../vendor/UPSTREAM.md)，实测见 [M1 验证](m1-validation.md)。

### M2 第一张任务卡落地

用户批准先做单任务桌面闭环：Tauri 2 + React/TypeScript + shadcn/ui 亮色界面、分平台 Cookie/UA/代理、SQLite 任务记录、真实预览/下载/取消、重启记录恢复。本卡按当时默认并发 2、上限 3 的首版契约规划下一卡；当前默认值与上限见上文并发契约；本卡不显示并发、队列、重试、移除或文件删除按钮。

当前数据库实现采用 `download_tasks(id,snapshot)` 保存白名单展示快照，`commit_intents` 保存文件提交意图，`task_staging` 保存本应用独占暂存路径，`platform_settings` 保存平台手动 UA、Cookie、可空 `login_device` 设备绑定、去凭据代理与系统凭据引用，`app_settings` 保存目录。Cover URL 仅在内存展示，不持久化短期 token。任务创建时复制两平台配置；下载使用该快照。与上文首版拟定列模型职责一致，并发阶段按实际查询需要扩展，不维护两套任务状态。

展示快照的可选 `source_resolver` 保存任务创建时已校验的解析方式，旧快照缺省为自动解析；作者批量等专用任务仍走原有恢复路径。可选 `source_url` 在创建任务时从已支持的公开分享链接中提取，用于元数据尚未返回时显示 URL 与平台占位；不包含分享文案、URL 用户名或密码，也不存储媒体签名地址。作者批量任务使用已有标准作品地址。旧快照缺少字段时默认为空，界面回退到已知来源链接或通用待解析状态，内部任务 ID 只作为状态标识，不再作为用户可见标题。准备阶段耗时由现有 reading 历史时间和 download_requested_at 推导，不增加新的任务状态或虚构下载进度。

M2 开发可执行文件从仓库 `python-engine/dist/video-engine/` 启动既有打包引擎，无生产 Python 源码 fallback；Release 已通过 `tauri.release.conf.json` 将整个引擎目录映射到应用资源目录，GitHub Actions 按正式版本标签同步版本并构建三平台安装包；全新无 Python Windows 与两种 macOS 验收仍待完成。详情见 `m2-validation.md`。

### M2 第二张任务卡落地

Rust 使用每任务配置快照与独立取消/完成信号，下载槽位在引擎退出和清理结束后释放；FIFO 按提交顺序号选取，每次锁内预留槽位，解析独立且最多一个。`set_max_downloads(value)` 命令只接受 1–10，`get_settings` 返回 `max_downloads`；旧 app_settings 自动增加该列，默认 5；已有 1–3 或 1–5 约束在事务内扩展至 1–10，并保留目录、命名规则及已保存的并发数量。任务快照增加 queued 状态与 queue_order，前端按 Rust 序号显示等待位置。降低上限保留已运行进程；退出先关闭调度，再取消并等待所有任务。详见 [本卡验收](m2-queue-validation.md)。

进行中、失败和已取消下载视图按 `download_requested_at` 升序排列，同毫秒按 `queue_order`、任务插入序号确定顺序；旧记录回退到创建时间。已完成按 `completed_at` 降序排列，同秒按任务插入序号降序确定顺序；缺少完成时间时回退到创建时间。普通素材库保持既有排序。同步发现按 `backup_space_assets.rowid` 顺序创建上传操作，历史下载先按完成时间、任务插入序号登记；已存在的操作保留其位置。两个上传 worker 在同一数据库锁内按持久化的 `created_at,rowid` 顺序领取到期任务，保留删除优先、清理依赖及重试等待规则。显示接口将已有投影的 `sequence` 暴露为可选 `queue_order`，前端以同一顺序合并本地和远端同步行，进度不参与排序。并发仍为 2，不承诺完成顺序。

### M2 第三张任务卡落地

失败/取消且有作品身份的任务支持 `retry_task`：从 Rust 保存的 canonical_url 重新解析，复用原任务 ID 和创建时间并自动进入既有 FIFO 队尾，使用最新配置快照，不沿用部分文件。接受重试时清空旧进度、错误、完成路径和时间，清理该任务遗留暂存；旧提交意图删除与新解析快照在同一 SQLite 事务中提交，失败保留原任务状态。解析失败仍保留原作品身份以便再次重试。无作品信息但有公开 `source_url` 或历史 `link_added` 中可校验分享链接的失败/取消记录，也通过同一命令重新解析，保留原 `download_requested`、输出规格、任务 ID、创建时间和历史，读取最新平台配置。解析方式使用保存的 `source_resolver`，旧快照缺省自动解析；没有可恢复来源的记录仍需重新粘贴链接。列表和数据库都只保留这一条任务记录。

2026-10-25 用户覆盖：首页主动取消尚未提交下载的解析或已解析预览时，保留现有确认步骤；Rust 取消成功后清空当前预览、原输入和页面错误，聚焦链接输入框，回到“粘贴链接开始解析”。等待取消期间新输入的内容保留；失败则保留预览、输入及错误提示。首页以已确认的取消结果隐藏该预览，避免迟到事件或较早的 ready 预览重新占用结果区；下次解析可正常显示新预览。不删除任务记录或独立解析缓存，不取消其他任务。本条仅覆盖未提交预览的首页取消展示，任务列表及已提交排队/下载的取消、重试语义保持不变。

`remove_history` 仅删除终态记录和提交证据，不删除视频；`task_removed` 事件通知前端，已移除 ID 屏蔽迟到更新及旧快照。`delete_local_file` 直接执行，只删除记录中的本地普通文件（图集仅删除任务清单图片）；不存在视为已删除。文件操作成功后复用 `remove_history_records` 事务删除下载记录、提交证据和无剩余引用的封面 BLOB，提交后移除内存任务并发送 `task_removed`。文件操作失败保留记录；数据库失败也保留记录、返回错误，允许以文件已缺失状态重试清理。文件系统与 SQLite 不构成原子事务，数据库失败不会恢复已经删除的文件。单条 `remove_history` 与本地删除均无 UI 二次确认。仍有进程或下载清理占用时拒绝历史操作。验收见 [M2 历史验证](m2-history-validation.md)。

下载任务行的播放视频、打开文件夹和从列表移除改为图标按钮与 Tooltip，并保留可访问名称和键盘操作；移除放在文件夹后，不再出现在二级菜单。仅完成且本地文件存在的视频提供播放；图集不播放，文件缺失不提供播放/文件夹，终态仍可移除。播放先由前端 HTML `<video>` 在现有 Dialog 内执行；`prepare_video_playback(task_id)` 复用 `Core.playback_path` 核验已完成视频和普通文件，只将该文件动态加入 Tauri asset scope，并经 `convertFileSrc` 获取媒体 URL；初始静态 scope 为空，CSP 的 media-src 限定应用和 asset 来源。原生协议提供 Range 读取，媒体不走整文件 IPC/Blob，不引入解码库、转码或新监听服务。关闭立即暂停、解除源，失效任务和迟到结果不重启播放。内置播放位置作为界面偏好存于本机 WebView localStorage，按任务 ID 分项，路径及完成时间匹配时恢复；每约 5 秒及暂停/拖动/关闭/页面隐藏时保存，播放结束或回到起点清除。任务移除同步清理，复用已移除 ID 集合阻止退出生命周期写回。该位置不改变任务/下载状态、不修改视频、不参与外部播放器进度。内置失败或只解出音频时，每个会话最多自动调用一次外部入口；自动播放策略限制保留原生播放按钮，外部失败可手动重试。`play_download` 作为外部入口保留，不接受前端路径或 URL，Rust 根据任务 ID 核验已完成视频身份和实际普通文件（拒绝目录、符号链接），再通过现有 opener 的 `open_path(..., None)` 交给系统默认应用；不指定或安装播放器，不修改媒体或记录。启动失败明确提示，缺失文件沿用已有错误；图集查看保持；复制链接与本地删除改为直接显示的图标按钮，后者默认红色，均有 Tooltip、可访问名称和键盘支持。本地删除与单条列表移除均不二次确认（2026-10-21 用户覆盖）。

下载任务页搜索框前新增“清理历史”图标和 Tooltip，经 shadcn/ui 确认弹窗后调用 `clear_download_history`。范围为当前平台 Tab 可清理的下载历史（全部 Tab 传 null），Rust 校验平台白名单并按元数据 platform 或无元数据的 Telegram 链接归类；不接受前端任务 ID 或搜索条件；未提交的解析/预览、进行中、排队及仍占用资源的记录保留。Rust 单条/批量记录删除复用同一事务实现，批量失败整体回滚，提交后才移除内存记录并发送逐条 `task_removed`。视频封面以本次删除集合以外的所有同身份任务/预览判断引用，无剩余引用时清空 BLOB，保留解析元数据与别名；任何视频、封面或图集文件都不删除。前端同时使用返回的 ID 列表登记移除标记并更新列表，屏蔽迟到事件/快照；处理中禁用重复确认，失败保留重试，成功提示实际移除数并恢复清理按钮或列表焦点，不再跳到搜索框。权威任务与 tombstone 在成功 Removed 事件或命令回执时立即更新；仅保留已渲染行的展示快照，使用原生 Web Animations API 在 220ms 内淡出上移并将行占位高度和间距收至零，随后丢弃快照。等时间戳行保留稳定顺序，重复事件不重复动画；离开页面/筛选导致行卸载时取消并清理，减少动态效果时直接移除。

### 解析记录、下载提交与素材投影

任务快照的 `download_requested` 继续作为是否提交下载的权威标记，用户下载或手动重试时由核心置 true。下载工作区展示解析/预览及其失败或取消，也展示已提交的下载；素材库只接纳已提交且完成的任务和独立备份素材。该页面重组不修改历史迁移、数据库或引擎协议。旧记录根据已有排队序号、下载字节、文件路径及 queued/downloading/completed 状态恢复提交标记，零字节失败记录仍不猜测为完成素材。

### 本地封面

引擎从重新提取的 thumbnails 按最大像素数（缺失尺寸时优先原始封面，再按上游偏好/排序）选封面，经同一 GuardedRH/代理/凭据/超时通道下载，最大 10 MiB，接受 JPEG/PNG/WebP。暂存 cover.part 后改名 cover，download_finished 可选返回 cover_filename/cover_bytes/cover_error。Rust 核验路径、大小和格式标识，以不覆盖方式保存 `<视频stem>.cover.<图片扩展名>`，SQLite 快照记录 cover_path/cover_error。封面失败不推翻视频成功，UI 提示封面未保存。通过任务 ID 读取本地封面，前端 Blob URL 在卸载时释放，重启后仍可展示。旧历史不自动补封面；删除视频保留封面供历史使用，移除记录不删文件。

抖音封面实测位于 p81-sign.douyinpic.com；仅将 douyinpic.com 加入抖音图片目标范围，仍校验每跳重定向的域名/协议/端口及平台隔离，DNS 返回 IP 交由系统/TUN 路由。

### 重复视频确认

以 platform + video_id 判断重复作品，不比较媒体类型、来源规格、编码、画质或输出预设，旧记录缺少预设也不会漏判。候选包含文件仍存在的已完成记录，以及已提交的解析、排队和下载任务。解析预览成功时提醒，展示“已存在的规格”和“本次下载规格”，只提供“覆盖”“取消”。已完成提示“该作品已下载”，覆盖必须绑定当前预览规格与原任务 ID；没有明确覆盖目标时，即使 confirm_duplicate=true 也不能另建重复文件。进行中提示“该作品正在下载”，禁用覆盖并保留取消本次请求，不中断原任务，不允许重复入队。Rust 在同一队列锁下再次复核。重试自动解析后发现重复时停在 ready，不自动入队。覆盖消费预览并沿用原任务 ID 和历史位置，保留原路径及视频文件主名，容器改变时使用实际扩展名；新媒体校验通过后暂存原文件再提交替换，图集目录含额外文件时拒绝替换。SQLite 同时提交新完成记录和替换状态，失败或取消恢复原完成记录，中断启动时回滚未提交的替换。已有远端备份仍指向原内容。取消只清除本次未下载预览。所有已完成副本均已缺失时可直接重新下载，消费新预览并复用同平台、作品 ID 的缺失完成记录，保留原任务 ID、插入序号及历史。手动提交、缓存命中和异步解析后自动入队均执行该复用；新文件按当前目录与命名规则不覆盖提交，不搬动或删除旧目录中的残留文件。完成时更新同一记录的完成时间并分离原备份资产，原远端内容保持不变；失败、取消或未提交中断沿用替换快照恢复原缺失记录。移除历史后不另建隐含去重库。

原确认流程的原生 TikTok 验证覆盖自动提醒、拒绝未确认、取消后焦点恢复，以及当时的另存行为。本机证据 `.local/duplicate-native-results.json`、`.local/duplicate-dialog.png`。

### 系统托盘与单实例

使用 Tauri 原生 TrayIcon/Menu，提供“显示窗口”和“退出映取”；左键图标恢复窗口。单实例采用首个注册的 `tauri-plugin-single-instance` 插件，第二次启动不进入业务初始化，通知已有实例显示、取消最小化并聚焦主窗口。退出复用 `Core::shutdown`，重入退出只发起一次清理；关闭窗口按通用设置选择隐藏到托盘或完整退出，应用真正退出后不继续后台下载。macOS Reopen 恢复现有窗口。

Windows 在 `WebviewWindowBuilder` 中按平台关闭系统装饰并注入自绘标题栏标记；前端 `DesktopFrame` 在初始化、失败和工作区阶段提供同一标题栏。拖动、最小化、最大化/还原及关闭调用现有 Tauri 窗口 API，最大化图标跟随窗口 resize 后的实际状态；关闭触发 `CloseRequested`，按通用设置选择隐藏或完整退出。窗口权限仅开放这些操作及状态读取，限定 main 窗口。macOS 不执行该分支，继续使用配置中的原生装饰。


## 2026-10-14 图集与应用标识

图集占一个现有下载槽位，按顺序下载；未知总量显示不确定进度，并展示实际字节和完成张数。全部文件通过类型、大小和 SHA-256 校验，在 commit_intents 保存完整清单后，以不覆盖的原子目录移动发布为 `平台_作品ID_本次下载UUID/001.<实际格式>`，数据库提交后才标 completed。恢复提交意图必须验证全部文件及 hash；正常重启从保存清单读取本地图集，未完成任务仍按中断处理，不自动续传。预览使用 Rust 专属临时目录和字节读取命令，签名图片地址不进入数据库或前端。

抖音和小红书实况照片同时保留静态图 `001.<实际图片格式>` 和伴随片段 `001.mp4`。抖音读取 DTK `AlbumImage.video`，小红书读取单张照片的 `livePhoto` 标记和 H.264 片段，App 短链响应可带 `WEB_LIVEPHOTO_19` 描述。片段不转码，作品级背景音乐不作为实况视频。图集下载结果的每项可带 `video: { filename, bytes, sha256 }`；无片段的旧清单仍有效。每项进度在静态图及其片段均成功后计为完成，总字节包含两者；每个文件沿用 32 MiB 上限。Rust 在发布目录前校验全部原图和片段，并将完整清单写入提交意图与下载记录；缺失或损坏的片段阻止提交或恢复。文件缺失检测和本地删除覆盖片段，删除仍保留用户自行加入的文件。解析预览继续展示静态图；完成后的图集查看器按清单中的伴随 MP4 静音循环播放实况，使用现有 Tauri asset 协议及 Range 读取，不将视频整文件经 IPC 或 Blob 传递。`prepare_video_playback` 可选 `image_index` 只接收图集序号，Rust 按已完成任务及清单核验普通文件后单独授权；普通视频调用保持原样。切换图片、关闭弹窗时暂停并移除源，迟到结果不恢复播放；源文件不可读或媒体无法播放时持续显示错误，普通图片仍原样展示。原始 MP4 也可在下载目录内使用播放器打开。引擎版本 0.14.3 使后续解析缓存按新修订获取，已有下载不自动补抓。

应用唯一标识改为 `me.disign.yingqu`。新目录不存在且旧数据库存在时迁移整个原数据目录，已有新目录不合并或覆盖。系统代理密码保留原凭据服务命名空间以维持既有引用。上游同步、补丁升级、生产切片、质量选择和具体命令见 [双引擎方案](dtk-dual-engine-plan.md)、[开发文档](development.md#解析模块同步与补丁升级)及 [UPSTREAM](../vendor/UPSTREAM.md)；在线 GUI、安装包和平台边界见 [双引擎验收](dual-engine-validation.md)。


## 2026-10-14 可复用解析缓存

新增 parse_cache、parse_cache_images、parse_cache_aliases，分别保存白名单元数据/封面 BLOB、图集预览 BLOB 和规范化的已验证链接别名。键为平台 + 作品 ID + 实际 resolver，记录引擎/yt-dlp/DTK commit revision；升级后旧 revision 不命中。旧记录只在首次建立缓存时迁移，优先已有本地素材的记录；缺少旧图集素材时首次重新解析补全，不冒充预览恢复。

Rust 在成功解析后事务保存完整图片及元数据，再清理操作暂存，发布 ready。新建预览的已知链接先查 SQLite，命中不启动 sidecar；未知链接且有缓存时调用 identify_input 取得身份，再查缓存。失败/取消任务的手动重试同时绕过上述两处缓存，使用本次重试时最新的平台配置重新获取作品信息，成功后更新原有解析缓存；不清空其他任务或整个缓存。待下载预览正常退出和重启仍为 ready，首页恢复规范链接及预览；重新启动后的下载使用当前设置快照。下载不接受或复用缓存媒体 URL，仍由同一 resolver 重新解析并核对身份、类型和图集张数。缓存与历史记录独立，移除历史或删除下载文件不隐式删除缓存。验收与边界见 [解析缓存](parse-cache-validation.md)。

冷启动恢复已完成视频的 `cover_cached` 标记时，仅查询 `cover_refs` 中的缓存引用，不读取封面 BLOB；复用启动事务中的引用完整性检查。素材库回填检查已有封面时同样只读 `cover_refs` 与 `legacy_asset_resources` 的归属键，避免通过 `asset_resources` 联合视图间接读取图片 BLOB；独立素材库继续查询其原有资源表。图片内容读取、大小及格式校验仍在实际请求封面或补存缺失封面时完成，避免历史记录越多启动时读取的图片字节越多。桌面 setup 在构建 WebView 前启动后台数据库初始化，使两者并行；页面加载事件只负责显示窗口。退出根据独立的 `startup_started` 状态等待初始化结果，再回收 Core，不以页面是否已加载代替后端启动状态。保留既有缓存、错误反馈及中断文件恢复流程。计时入口和验证边界见[冷启动优化验证](startup-performance-validation.md)。

首页解析通过任务更新事件发布可选的 `resolve_progress`，包含当前阶段和已执行阶段。Rust 在检查链接、检查缓存、启动引擎、读取缓存结果和提交解析结果等实际边界更新阶段；Telegram 由原生流程报告连接账号、获取作品信息和加载预览。引擎 0.14.4 在 JSON Lines v3 的 `identify_input` 和 `resolve_video` 中按需接受布尔参数 `report_resolve_progress`，发送仅含阶段标识的 `resolve_progress` 事件；Rust 校验请求 ID、协议、阶段白名单和顺序。中间更新只进入带修订号的任务快照，终态随任务持久化；取消后停止推进，成功才标记完成。事件不含平台配置、凭据和媒体地址。

单链接解析可返回 `published_at`（Unix 秒）或 `published_date`（来源日期，`YYYY-MM-DD`）。yt-dlp 优先采用发布字段，再回退到上传字段；同组字段优先采用时间戳。DTK 使用作品创建时间，小红书使用已读取的详情 `time`（Unix 毫秒）。这些字段随解析缓存和任务快照保存；旧缓存可继续复用，字段缺失时预览省略发布时间。


## 视频规格选择

成功的视频解析返回 `formats` 白名单（稳定 format_id、container、codec、可空 audio_codec、width/height、filesize/filesize_approx、fps、tbr）及 `selected_format_id`，不含 URL、请求头或签名。分轨合并沿用平台专项流程，输出格式处理见“下载输出偏好与事件记录”。候选过滤水印、DRM 和 bytevc2，相同规格的 CDN 镜像合并；原格式按真实像素、帧率、码率排序，指定输出格式时按后文的目标适配规则选择。

React 使用现有 shadcn/ui ToggleGroup 选择规格，通过 `choose_video_format(task_id,format_id)` 更新 ready 任务。Rust 只接受该任务已解析候选中的 ID，更新预览的尺寸和大小并保存快照；排队/下载后不能改规格。缓存仍保存默认选择的完整候选，任务选择单独保留，恢复时重新应用该选择。重试也保留选择。

取得槽位后的下载请求携带同一 resolver、规范身份与稳定 `format_id`；Python 重新提取并严格匹配，已失效则 `FORMAT_UNAVAILABLE`，不改选其他大小。下载终端回传所选 ID 和新提取尺寸；Rust 核验 ID 后提交，完成记录保存实际字节数。引擎 0.5.0 更新使旧缓存版本失效；旧成功记录与文件保留。

抖音详情补充完整 Web 参数，并按每个播放地址填入真实尺寸，解决旧请求仅取 720p 和上游 `4k` URL-key 缺尺寸问题。具体来源及移除条件见 [上游记录](../vendor/UPSTREAM.md)，验收见 [视频规格](video-format-validation.md)。

2026-10-19 用户批准：抖音 yt-dlp 路径按每个实际 URL 的 `bit_rate[].format`、`video_extra` 音轨信息、独立音轨与原声地址补充类型归一化，纠正上游对 DASH 默认标 AAC 的行为。候选只保留有明确音轨证据的 MP4 一体规格；分离视频、纯音频及未知/冲突类型不进入下载列表。顶层 `video.format` 不用于给所有地址统一分类；不新增抖音分轨合并或纯音频下载。原声/音乐元数据不代表视频文件内含音轨。引擎 0.7.2、协议仍为 v3，重建 sidecar 并通过现有 revision 淘汰旧缓存，保留已完成记录和文件。下载重新执行同一分类及严格规格匹配，旧无声规格 ID 返回 `FORMAT_UNAVAILABLE`。生产解析不额外读取媒体头，轨道抽查仅用于验收。

### Telegram SDK 下载

Telegram 原始视频通过 Rust grammers 直接读取消息与媒体，默认与存储备份共用 SDK 账号；“登录其他账号”只切换当前用途，本机分别保存下载和备份的会话引用，系统凭据继续承载授权。每个解析/下载操作使用独立 sender pool，避免单任务取消影响其他下载和备份；继续复用全局下载槽位、FIFO、暂存/不覆盖提交、完成记录、封面抽取与缓存。协议、历史兼容与验证边界见 [Telegram 下载](telegram-download.md)。

平台账号中的 Telegram 提供共用扫码、2FA、恢复登录和退出入口。运行依赖不再检测或配置 tdl，不再启动本地 HTTP 服务或伪终端。旧 tdl 会话不迁移、不删除，旧任务重试转到 grammers。

### 关于页手动检查更新

通用设置新增 `general_preferences` 单行表，保存 `close_to_tray`（默认 true）、`auto_update`（默认 false）和 `theme`（`system / light / dark`，默认 `system`），旧数据库自动建表并补充带枚举约束的 `theme` 列，保留已有值；不改变已有目录、并发、平台与下载偏好。`get_settings` 返回 `general`，`set_general_preferences` 支持按字段更新，持久化成功后才更新生效状态并通知调度器。主题保存成功后同步 Tauri 原生外观；前端统一映射 Radix 深浅色 token，跟随系统时监听 `prefers-color-scheme` 实时变化，手动选择保持覆盖。SQLite 是主题设置权威，`localStorage` 仅缓存模式供启动画面提前应用。开机启动使用 [Tauri 官方 autostart 插件](https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/autostart)，许可证 MIT / Apache-2.0，复用与当前 Tauri 2 配套的系统集成，不自研注册表或 LaunchAgent 写入；通过专用 Rust 命令读取、启用和禁用操作系统登记，不在 SQLite 重复保存状态。Windows 登记当前可执行文件，在用户登录时启动；macOS 使用 LaunchAgent。

启用自动检查后，Rust 后台立即沿用同一 `UpdateDownloads::check` 检查，完成每次尝试后等待6小时。隐藏到托盘不影响调度；禁用时取消尚未完成的自动检查并停止定时，退出时中止并等待调度任务。自动失败记录诊断，继续等待原间隔，不自动重试或安装。`update_available` 事件发送新版本结果，`get_available_update` 提供最近发现的快照；前端先订阅再读取快照，避免界面启动期间丢失结果，并按发行标签在本次界面运行内去重。通知嵌入左侧栏底部、设置入口上方，采用与侧栏适配的浅色提示，不使用浮动Toast；侧栏收起保留查看和关闭图标。点击查看复用关于页更新弹窗，并消费本次打开请求，避免离开后再次进入关于页时重开旧弹窗；提醒本身只有手动关闭才移除。手动检查和安装包校验链路保持。

Rust 使用 reqwest（系统 TLS 与系统代理支持）读取固定静态清单 `https://github.com/lifei6671/video-downloader/releases/latest/download/update.json`，不调用 GitHub REST API，不使用平台 Cookie、代理凭据或下载引擎，不请求镜像或重试。清单协议 `schema_version=1`，保存正式版本标签、Markdown 说明、生成时间及三平台安装包的名称、大小、固定下载地址和 SHA-256。清单与安装包共用已有的 HTTPS GitHub / Release CDN 重定向边界；读取超时仍为 15 秒。404 表示更新信息暂不可用，403 表示拒绝访问，只有 429 提示请求过于频繁；缺少或不支持的清单协议、无效内容均明确失败。semver 比较正式版本，排除草稿与预发布；版本以 Tauri package_info 为准。检查过程仅在按钮内显示动画和进行中文案，不增加页面提示；无需更新使用顶部居中 Sonner Toast，检查失败在页面持续显示。前端发现更新后打开 shadcn/ui Dialog，通过 react-markdown 与 remark-gfm 渲染可滚动的更新说明，支持标题、列表、加粗、代码、引用、表格及只读任务列表；跳过原始 HTML，图片仅保留替代文字。仅 HTTP/HTTPS 链接可通过已有 Tauri opener 在系统默认浏览器打开，opener capability 同样限定这两种协议，失败在弹窗显示；其他链接只显示文字。关闭后恢复检查按钮焦点。

### 用户触发的更新安装包下载

`updates.rs` 从同一 Release 静态清单的附件记录中按版本与系统架构精确匹配 `Yingqu-windows-x64-setup-{version}.exe`、`Yingqu-darwin-x64-{version}.dmg` 或 `Yingqu-darwin-aarch64-{version}.dmg`。仅当对应新文件名缺席时，才查找同平台的历史下划线命名。选中的附件必须唯一，且具备该仓库该 tag 的 HTTPS 下载地址、uploaded 状态、正数且不超过 1 GiB 的大小及完整 SHA-256。没有可验证的安装包时，保留具体发行页入口。

`update_download.rs` 是更新下载状态权威，与媒体任务队列隔离。`start_update_download(release_tag)` 只接受实际检查到的新版本；下载前重新读取该 tag 的 `releases/download/<tag>/update.json` 并核对标签，避免最新版本变化影响已选版本；此步骤同样不调用 GitHub REST API。更新下载单槽位，采用应用 updates 目录下独占 `.part` 文件、流式保存和增量 SHA-256，验证大小与摘要、刷新文件后才以不覆盖方式提交。初始地址固定于本仓库，重定向仅允许 HTTPS 的 GitHub 与官方 Release CDN；连接超时 15 秒、读取等待 30 秒、整体上限 15 分钟，不增加重试或镜像。

`get_update_download` 返回当前快照，`update_download` 事件携带单调 revision，前端忽略迟到旧事件或快照。取消命令按下载 ID 作用于当前操作，取消传播至 HTTP future，临时文件随操作回收；提交与取消在同一状态锁下决定终态。关停先禁止新请求，取消并等待更新下载回收，再完成应用既有退出流程。关闭弹窗或切换页面不取消下载，返回关于页可恢复状态；应用重启不恢复下载。

`open_update_installer(download_id)` 不接受前端文件路径，仅打开本次运行已完成下载的后端文件，再次核验文件类型、大小与 SHA-256。Windows 将已验证的当前用户 NSIS EXE 直接作为独立进程启动，避开异步线程上的 ShellExecuteEx/COM。安装器接收空标准输入输出，不传入静默安装参数，用户在简体中文向导中继续安装。启动成功后，旧版沿用托盘退出流程，停止后台任务、回收子进程并退出。校验或启动失败时，应用继续运行并显示错误，用户可以重新下载。macOS 通过系统打开 DMG，继续保留当前应用进程。安装包命名和签名方式见 [GitHub Actions 标签发布](development.md#github-actions-标签发布)。

### 设置二级分类

系统设置采用左侧下载设置、平台账号、运行依赖菜单及右侧操作区。平台账号沿用既有字段和保存命令；运行依赖新增检查、下载、取消命令，具体见 [运行依赖](runtime-dependencies.md)。平台账号通过顶部 shadcn/ui Tabs 每次展示一个平台，Cookie、网络代理、User-Agent 在同一个表单内统一保存。TabsContent forceMount 保持各平台表单挂载，通过 inactive 状态隐藏非当前平台，避免草稿丢失或隐藏控件参与键盘导航。切换分类和平台均保留未保存输入。save_profile 每次传当前平台的完整 user_agent、已读取的 Cookie 和代理修改；未修改代理传 null，选择直连传空字符串；Cookie 未读取成功时传 null 保留原值，其编辑与清除禁用，其他配置仍可保存。保存提示绑定发起保存的平台，隐藏平台的输入不被提交或清空。下载目录和并发值仍使用原有即时保存命令。

下载中的 Telegram 解析与其他下载分别使用独立 SDK 请求；解析不占下载槽位，下载继续按全局 FIFO 和 1–10 槽位调度。旧未解析队列项保留规范链接、顺序和取消/重试行为，取得槽位后直接用 SDK 解析。详见 [Telegram 下载](telegram-download.md)。

### 统一下载入口

下载列表、详情与作者作品中的下载动作使用同一队列交接语义。成功提交后清理该次解析对应的输入，保持后续新输入；失败或取消重复确认时保留输入和重试入口。完成记录竞争仍刷新权威快照并要求重复确认，确认后沿用原任务与替换契约。旧“后台下载/立即下载”双按钮已合并，不改变核心 FIFO 调度、并发或文件提交。

浏览器回归入口为 `tests/fixtures/background-download.html` 和 `tests/background-download.browser.js`，模拟 IPC 验证单一入口、排队、失败保留、提交锁定、迟到事件、重复替换与完成竞争。页面分类、跨页定位和详情恢复另由 `tests/workspace-migration.browser.js`、`tests/workspace-integration.browser.js` 覆盖。模拟验证不代表真实平台网络、安装包或 macOS 验收。

### yt-dlp 媒体处理专项（2026-10-21）

视频下载判重使用平台、作品 ID、kind 与 selected_format_id；仅其他成功记录且实际文件存在才提示。不同规格可分别下载。图集与 Telegram 按作品匹配。规格未知的历史视频按作品提示，确认后可另存；视频原位替换要求规格 ID 一致。Rust 在现有锁内检查，前端在规格切换及拒绝后重新判断。

引擎 0.7.5、协议 v3 增加可选进度 total_bytes_estimate、eta_seconds，Task 旧快照默认 None。精确总量与估算量分离，估算显示“约”且不参加最终完整性校验；YouTube 按实际流身份维护单调传输计数，合并结果字节仍独立校验。自动音轨使用上游偏好与作品语言，不依赖系统语言或列表顺序；缺少所选流明确失败。单流稳定 ID 保留，合并 ID 包含两流与实际音轨，缓存继续由已有 engine revision 隔离，旧合并选择不猜测迁移。

视频 HTTP 原生 retries=1、等待 1 秒，图集/提取器/分片保持零重试；身份、规格、认证、限流错误不自动重试。“系统设置 → 平台账号 → YouTube”提供 HTTP 分块模式：继承上游默认、关闭、自定义 1–1024 整数 MiB。旧设置默认继承，不等于无分块；用户显式选择覆盖已选流的提取器默认值。可空字节数存入 platform_settings.http_chunk_size，并使用既有任务配置快照；已经解析/排队/下载的任务不变。未携带新字段的旧探针仍支持环境变量 YINGQU_HTTP_CHUNK_SIZE=0/10485760，YouTube 显式配置（含继承）优先。不新增下载器或队列机制。实现、兼容说明与实际验证见 [专项验证](ytdlp-processing-validation.md) 和 [YouTube 设置](youtube-validation.md#youtube-分块设置2026-10-21)。

### 代理回显与设置滚动（2026-10-21）

平台账号编辑器通过 get_profile_proxy 专用命令读取完整已保存代理（含系统凭据存储中的认证地址），输入框在保存后、切换平台及重开设置时回显。普通设置仍只含无账号密码的地址；数据库与任务事件不新增代理密码。代理未改提交 null，直连明确提交空值；读取中或失败时禁止编辑代理，其他字段可以保存且保留旧代理。复用既有凭据存储和配置快照，不新增持久化或认证方式。

设置分类标题与平台 Tab 固定在操作区顶部，当前平台表单独立滚动，左侧分类导航保持可见；下载设置和运行依赖也仅滚动分类内容。保留既有隐藏面板、未保存草稿、方向键和焦点行为。验证入口和边界见 [YouTube 设置验证](youtube-validation.md#代理回显与设置顶部固定2026-10-21)。

### Fun-ASR-Nano 单视频文案（2026-10-23）

按用户新要求，语音模型更换为 Fun-ASR-Nano：固定 F16 音频编码器、Q8_0 Qwen3-0.6B 解码器与 FSMN-VAD；官方 C++ CPU helper 随 sidecar 分发，模型约 1.2 GiB，由用户点击后下载到 `runtime/fun-asr-nano/`。Windows 提供 audio.cpp CUDA 与独立 FSMN-VAD 可选加速，macOS 保留 CPU，不沿用旧 SenseVoice CUDA 文件或选择，不要求用户安装 Python、PyTorch 或 CUDA Toolkit。

协议 v3，引擎 0.12.0。`tool=fun-asr-nano` 提供 `variant=cpu|cuda`（省略为 CPU），仅 Windows x64 提供 CUDA；其他工具不接受 variant。CPU 与 CUDA 是同一依赖的版本，分别安装、验证后保存选择；[CUDA 契约](cuda-acceleration.md) 定义独立分段、显卡检测、固定下载、复用与回滚。模型三文件固定长度/SHA-256，全部校验与真实离线冒烟通过后整目录提交；修复失败回滚旧 Nano。取消/退出回收整棵进程树，模型安装与转录互斥。

保留原单任务转录、关闭弹窗继续、取消、失败/空语音保留旧文案、原视频不变、完整 TXT 导出与数据库恢复契约。新结果保存 `model_name=Fun-ASR-Nano`、固定模型修订和 pipeline；旧记录缺少 model_name 时显示 SenseVoiceSmall 与其原后端，不自动重算，不删除旧模型或结果。新模型来源、资源、超时及验收见[集成说明](fun-asr-nano.md)。

2026-10-25：引擎 0.14.0、协议 v3，转录进度增加 `loading_model`、`completed_segments` / `total_segments`。加载阶段仅显示加载状态；识别阶段按真实完成片段比例展示进度，计数经 Rust 校验后存于当前操作快照。CPU helper 与 sidecar 必须重建，模型和推理算法不变。正文改为只读 Textarea，支持全选和复制快捷键；运行中进度更新不反复读取正文。细节见 [Nano 集成说明](fun-asr-nano.md)。

### 本地备份库兼容迁移

本分支数据库变更合并为 master 现有结构之上的一次升级，统一记录为 `backup_schema.version=1`。启动在任何结构写入前保存 SQLite 原生完整快照，在一个事务中完成设置约束、资产与同步表、Telegram 账号和索引、操作投影、捕获表及全部索引和触发器；外键检查通过后才写入版本标记。失败全部回滚，原任务、设置、缓存、文案和凭据引用保留。已具备最终结构的开发版 v9 仅归并版本标记，不重放中间迁移；不兼容的开发版结构和未知版本明确拒绝。支持范围与验证见[数据库单次升级](backup-schema-migration.md)。


### 下载输出偏好与事件记录

桌面 `resolve_download_link` 接受可选 `outputPreset`、`startDownload`，普通下载提交时固定输出意图并自动入队；未传参数的旧调用保持原始流程。`download_preferences` 独立单行表持久化全局规格和剪贴板开关。旧任务缺少规格时按 `original` 读取，偏好修改不会影响已创建任务；重试保留任务规格及已选来源 ID；解析收尾在没有显式来源 ID 时才执行预设自动匹配，显式来源不可用时返回 FORMAT_UNAVAILABLE，不静默换源。

输出支持 MP4 最清晰/1080p/720p、WebM、MKV、原始格式、MP3/AAC/FLAC。Rust 从既有公开格式列表匹配源：先限定目标清晰度上限，在范围内先比较短边分辨率，再依次比较视频编码兼容性、音频编码兼容性、容器、帧率和码率。同分辨率下 MP4 优先 H.264/AAC，WebM 优先 VP8/VP9/AV1 与 Opus/Vorbis；MKV 保留最高质量策略，原始格式不覆盖引擎选择。目标上限内无源时先选择最近的较大源，再比较兼容性并缩小；未知尺寸不用于满足清晰度上限。不得用较低分辨率的兼容编码替换更高分辨率的源；高分辨率源不兼容目标编码时交给现有输出处理流程转换，保持目标分辨率。旧候选缺少 audio_codec 时保持未知，交由实际文件探测确认。先完成原有引擎下载与暂存校验，再由受控 FFprobe 探测实际编码。同容器且全部兼容时保留原文件字节；换容器时重封装，兼容的视频与音频分别直接复制，仅转换不兼容的流，缩放只重编码视频。AAC/MP3/FLAC 与源音轨编码相同时直接提取，不重复编码。音频目标的源匹配不因视频尺寸未知而降低匹配音轨的优先级。核验结果后沿用文件提交与备份关联。音频输出提交时只强制清空宽高；输出未提供 duration_ms 时保留解析时长，有有效输出时长时使用输出值，并同步到任务、素材与备份元数据。音频当前从下载的媒体提取，不承诺仅传输音轨。缺少依赖、无音轨、编码失败明确失败；取消回收进程并删除本次暂存。作者批次的视频在确认入队时固定当前偏好；图集继续保留原始文件，不新增独立转换队列。

`output_preset` 固定在任务上，视频元数据额外保存 `output_container`、`output_audio`；文件提交意图与输出元数据原子保存，崩溃恢复保留实际输出标识并清理处理状态。音频共用既有素材身份、播放和文案入口，S3/R2 接受对应容器；Telegram 按原始文档发送，不填写视频属性。同步保持这些输出元数据。

每任务 `history` 保存真实状态事件（时间为 Unix 毫秒），只记录首次开始、已验证来源、状态切换、合并及保存格式处理，不逐条记录下载进度。保留最近 256 条，重试延续当前记录；持久化与状态提交共用事务，恢复补记真实终态。来源为已验证作品链接，不记录粘贴全文、Cookie、认证数据、签名媒体地址或原始外部错误正文。

`read_clipboard_link` 只允许主窗口且由原生可见/焦点状态约束，返回受支持链接或空结果；前端仅下载页启用、文档可见且有焦点时轮询。识别本地完成，不访问平台、不自动创建任务。

### 下载失败与账号恢复提示

下载失败在列表行使用持久提示块展示原因、可执行说明及复制/重试；移除等待及失败返回时保留错误区域和行高，成功后才退出。移除旧历史不因无效预览身份而失败；此类身份没有合法解析缓存，跳过封面缓存释放，合法缓存的数据库错误仍回滚移除事务；详情不重复提示块，在对应失败步骤内显示原因和恢复说明，主操作区提供账号设置、重试和移除记录图标，下载记录默认展开并将错误摘要标红。引擎可选 diagnostic 在同一状态发布事务内追加 raw_error 历史，灰色展示原文并保留换行；Display/API错误码保持稳定。重试保留原历史并追加本轮诊断，回滚旧下载也保留失败尝试诊断；旧记录没有原文时不伪造。仅所选下载成功完成的事件自动收起下载详情，不切换页面或分类、不影响素材库固定详情；已完成记录可手动重新打开。正式传输前保留原进度轨道与指示，独立叠加半透明蓝色扫光，出现实际字节后恢复真实进度。适用时打开该平台的账号设置，不自动登录或保存认证。匿名抖音页面确实识别到非空图片数组时返回 `DOUYIN_ALBUM_AUTH_REQUIRED`，提示登录抖音或配置 Cookie 后使用自动解析；普通 `UNSUPPORTED_CONTENT` 不推断成图集，也不保证认证后可用。私有报告地址只接受既有无 query/fragment 的固定原因路径，新 `album` 原因不参加风控重试，不导出原始详情或身份数据。受保护媒体、未知平台及网络/文件错误分别说明，不用浏览器或插件作为下载兜底。

未解析失败任务存在可恢复来源时，重试调用现有 `retry_task`，复用任务 ID、历史、后端输入和最新配置；请求失败保留原错误，错误修订只在重试被接受后抑制。旧任务无可恢复来源时维持原重新输入流程。未获得视频元数据的详情仅展示平台占位、来源标题、恢复提示、已确认的读取失败及历史，不展示无依据的保存格式和文件属性。


### 下载输入与失败阶段展示

下载输入先在本地识别已支持的作品/作者链接。非空但不支持或不完整时禁用提交按钮，Enter 提示错误并保留原输入、任务和预览。Rust 的 resolve_download_link 在操作作者草稿、网络请求或任务入库前校验已有 clipboard_links 分类；旧 resolve_video IPC 也使用同一校验。内部解析与重试仍保留原引擎、账号和恢复契约，不用输入框校验阻断既有任务重试。

任务创建时记录 started、公开来源 link_added 和 reading，使首次解析失败也保留可查来源；同任务后续不会重复添加来源事件。详情完整展示后续流程，当前阶段从最近一次 reading 之后的实际历史、状态与 ResolveProgress 推导。旧记录无法证明失败阶段时显示未记录，不以旧视频数据或上一轮处理事件推断本轮成功。错误历史消息使用 error 颜色，不将诊断原文或凭据添加到记录。

### 素材库独立移除

素材库的“从素材库移除”只改变当前设备的库视图，不复用下载历史清理或备份删除。Rust 在现有 SQLite 初始化事务中建立 `library_hidden_records(record_key TEXT PRIMARY KEY)`，`library_hidden_records` 命令读取标记，`set_library_record_hidden(key, hidden)` 校验已完成下载或已存在素材后增删标记；数据库错误继续按现有机制传播。React 在启动时与任务快照并行读取，命令成功后更新可见集合，失败不提前移除条目。

本机下载使用 `task:<id>`，远端独立项使用 `asset:<id>`。库查询先用全部已完成任务建立资产去重集合，再排除被隐藏的下载，避免同一素材立即以远端条目重新出现。此标记不改变任务状态、下载记录、文件、封面、文案、备份元数据、空间成员或同步操作，也不随素材同步传播到其他设备。新下载使用新任务记录，正常进入素材库；下载页显式“在素材库查看”会取消该下载的隐藏标记并定位。

下载筛选复用素材库组件，提供平台图标、当前分类下的实际数量和自然日时间筛选；下载提交字段为毫秒，进入共用秒级日期筛选前显式换算；素材库完成时间与下载提交/创建时间分别取真实字段，不混用发布时间。

### 运行依赖自定义下载位置

当前引擎 `0.18.5`，协议 v3。`select_runtime_directory` 使用原生目录选择，取消返回空值；成功时 Rust 校验根目录、追加当前应用标识和 `runtime`、创建目录并验证可写。预览版追加 `me.disign.yingqu.ui-preview/runtime`，正式版保持独立命名空间。

`runtime_directory_preferences` 在现有初始化事务中建立，持久化当前目录和旧目录列表。新设置先提交 SQLite，再更新 Core 内存快照；数据库错误不改变正在使用的设置。依赖检测/安装占用 `dependency_cancel` 时禁止切换。目录不搬移、不删除，旧工具、CPU/CUDA 模型及后端选择继续可用。

Rust/Python 的媒体操作、原生 FFmpeg/FFprobe 与语音转录共用目录顺序。内部 JSONL 参数继续传 `runtime_directory`，另带可选的 `runtime_fallback_directories`；Python 在入口校验目录类型和绝对路径，缺失列表时沿用旧的单目录契约。安装与 Rust 回滚只使用当前主目录，旧目录只参与读取；模型选择优先当前目录已有选择，否则读取旧目录选择。位置选择不触碰 Cookie、平台代理、正式数据或系统 PATH。

整库换机恢复时，依赖目录属于目标设备本机设置：恢复事务清除备份中的源设备路径，并写入目标设备当前的目录及旧目录列表。旧备份没有该设置表时先初始化；不因源设备是另一操作系统或另一应用标识而把无效路径带入启动流程。

### 可追溯文案时间（WB-302）

转录输入按媒体 PTS 零点生成 PCM16：保留 copyts，使用 aresample 的 first_pts=0 填补延迟 / 裁去负时间，不减掉容器起点。引擎 0.18.5 / 协议 v3 增加固定时间文件描述符，CPU SRT 和 CUDA VAD 提供语音段范围；Rust 校验后绑定文档 / 文件 / Source / 操作并事务保存。schema v4 和备份 writer v2、reader v1/v2 已接入，旧文案无时间，未增加同步 UI 或逐字对齐。Windows 与两种 macOS 边界见 [段落契约](transcript-segments.md)及对应实施记录。


### 片段收藏与范围播放（WB-303）

schema v5 的收藏固定文件 ID / Source 及可选文案 ID / version / 原句，不产生裁剪文件。四项 Tauri 命令复用 Core，HTML 视频播放器根据实际 seek 落点和动态 duration / seekable 检查完整范围，不能用转录长度替代可播放范围。备份 writer v3 / reader v1、v2、v3 保留绑定；历史源在恢复及再次备份时保持共同身份。Windows / macOS 边界、界面和错误语义见[片段契约](asset-clips.md)。同步阅读、关键帧及 MCP 片段能力仍按后续任务交付。

## WB-304 关键帧资源

当前 engine 0.17.0 / JSONL v3，Core 使用现有 worker / PythonBridge 管理 `extract_keyframes`，Tauri 启动命令异步执行，退出和取消等待实际进程树回收。schema v6 保存 Source 绑定的 PNG BLOB 和可追溯采样时间；逻辑包 v4 保留图片，兼容读取 v1～v4。界面提供当前位置取帧、片段 3 / 5 / 9 帧采样、预览 / 删除及来源状态。细节见[关键帧契约](asset-keyframes.md)，Windows 证据见[第二十二批记录](workbench-knowledge-base-validation.md#第二十二批wb-304-关键帧提取与资源管理)；两种 macOS 继续待验收。

## WB-305 视频与文案同步阅读

前端通过现有文档 timing 与播放器本地事件实现段落跳转、当前段跟随、自动滚动开关、局部键盘和连续段落选取；片段预填后调用现有 Core 服务保存。文件 ID / Source 不匹配时禁用同步但保留全文，语音段精度不变。没有后端、协议、模型、schema 或备份格式变化。细节见[同步阅读契约](transcript-sync-reading.md)，Windows 验证见[第二十三批](workbench-knowledge-base-validation.md#第二十三批wb-305-视频与文案同步阅读)；两种 macOS 继续待办。

## WB-306 结构化文案与制作观察

schema v7 以 `note_analyses` 关联原笔记，保留六字段文案拆解、四维度制作观察、原片段 / 图片引用及人工修订标识；正文投影与结构在同一事务提交。创建来源 / 模型不可改，AI 手动录入有明确界面，声音不能仅据图片。逻辑包 writer v5、reader v1～v5，迁移前一致性备份及恢复图校验沿用现有服务。两个 Tauri 命令通过 Core notes 事件接入，MCP 仍只读，engine / JSONL 不变。Windows 验收和 macOS 待办见[拆解契约](structured-analysis.md)及[第二十四批](workbench-knowledge-base-validation.md#第二十四批wb-306-结构化文案和制作手法拆解)。

### 跨视频对比工作区（WB-307）

知识库多选 2～4 个资产进入对照，原文首段 / 六字段结构 / 片段 / 制作拆解按资产隔离，空维度显示未知。比较笔记的每条结论固定来源 pin 和内容快照，保存时 Rust 校验身份与修订，旧记录仅修订结论而不改变来源。schema v8 / 逻辑包 v6 的兼容、恢复和 MCP 只读投影见[比较契约](video-comparison.md)，实际验证见工作台实施记录。

### 研究专题（WB-308）

研究专题在现有知识库组合视频 / 片段 / 笔记的引用，不复制或接管来源；成员增删 / 全排列排序和修订在单一 SQLite 事务保存。缺失 / 归档仍可见，移除仅解除关系。WB-308 交付时 schema v9 / writer v7 / reader v1～v7 的领域、桌面命令、迁移和恢复边界见[专题契约](research-topics.md)，此前各批 schema / 包版本属于历史交付时契约。

### 自己的选题与草稿（WB-309）

自己的标题、观点和正文独立存储，参考仅关联视频 / 片段 / 研究专题，不改写或复制来源；保存与引用同事务 CAS 提交。工作台、三类灵感入口和来源返回沿用现有导航保护及播放器。当前 schema v11 / writer v9 / reader v1～v9，详见[选题契约](ideas-and-drafts.md)。WB-310 已接入[六项受控 MCP 写入](mcp-write-tools.md)，独立授权默认关闭，保留 AI 来源及精确引用；引擎与 JSONL 协议不变。

### WB-311 MCP 转录控制

已接入 start_transcription / get_operation / cancel_operation，复用单转录 worker、当前文件操作摘要和实际进程回收；开始 / 取消受独立写权限控制，get只读。启动立即返回ID、取消running+cancel_requested表示仍在回收，断连 / 请求超时不取消后台工作。当前schema11 / writer9 / engine0.17.0 / JSONL v3不变，范围及Windows与macOS边界见[转录长操作](mcp-transcription-operations.md)。
