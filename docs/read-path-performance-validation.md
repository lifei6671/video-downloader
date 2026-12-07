# 读取路径性能复核

2026-12-07，Windows 本机。延续空闲 I/O 优化后深入检查交互读取路径；保留上一轮所有未提交改动，没有提交、推送、发布或替换安装应用。

## 已确认问题与修复

### 单条操作放大为全库读取

封面导出、部分重试、提交下载后的返回值、文件定位和开始文案提取曾调用 `Core::list()`。该函数复制全部任务、投影作者资料，并检查全部已完成任务的本机文件；文件检查期间一直持有 Core 主状态锁。数千条历史会放大一次单条操作，并使进度更新、取消等操作等待文件系统访问。

新增 `Core::task(id)`，只投影目标任务并检查其文件；替换上述单条路径中的全量调用。仅判断任务是否存在的文案入口直接检查内存。全量列表先在锁内取得任务与作者快照，随后在锁外检查文件，保持文件缺失标记的展示语义。

### 文案正文复制与重复查询

`Snapshot::summary()` 曾先克隆整个结果，再把 `result` 置空。结果可含多 MiB 文案，列表和识别进度都会执行该路径。摘要现在只复制元数据字段，保留 `has_result`、序号、状态、阶段、错误与后端信息。

文案列表曾先读取 ID，再逐条查询并反序列化完整正文；内存已有运行中或未保存结果时，`Option::or(load(...)?)` 仍会立即执行持久化读取。现在一次查询返回移除 `result` 后的摘要，运行中内存状态优先于未保存状态，未保存状态优先于数据库；详情只在没有内存结果时按需读取正文。文件源检查在主状态锁之外执行。列表与详情读取复用已有固定只读连接，不新增数据库连接或缓存。

同步文案读取、头像读取和文件定位命令存在 UI 线程阻塞路径。对应读取已移至阻塞线程池，文案复制、导出读取及导出文件写入也移入该池，保留剪贴板错误、保存取消和文件保护逻辑。

### 图片 IPC 与前端初始化

任务封面、图集图片与作者头像曾把 `Vec<u8>` 序列化成 JSON 数字数组。现在复用已有远端封面采用的 `tauri::ipc::Response` 二进制返回方式，TypeScript 接收 `ArrayBuffer`，现有 `Uint8Array`、Blob URL、图片缓存和失效机制继续使用。未扩大文件访问权限或改为任意路径读取。

初始文案列表曾逐条调用状态更新，每条都展开复制已有字典；现在一次复制并批量合并，仍排除已删除 ID，并保留订阅中收到的更高序号。

每次 App 渲染的默认素材选择曾排序全部任务、构造临时数组后只取一条。现在单次扫描，保留本地视频优先、远端视频回退、同时间原顺序以及纯图集/音频库回退规则，不修改输入数组。

## 隔离性能测量

Rust 使用临时目录、已有离线引擎 fixture、5,001 条内存任务及本机临时媒体文件。没有连接平台、读取真实凭据或操作用户媒体。`read_performance_probe` 为手动忽略测试，可显式用 `--ignored --nocapture` 运行；不以耗时阈值限制 CI。

| 场景 | 优化前 | 优化后 |
| --- | ---: | ---: |
| 5,001 条任务下封面导出，20 次中位数 | 194.483 ms | 0.028 ms |
| 含 8 MiB 已保存正文的摘要，100 次总耗时 | 136.172 ms | 0.025 ms |
| 5,000 条任务默认选择，200 次总耗时中位数，Node.js 24.19.0 | 79.82 ms | 2.93 ms |

单条封面导出减少约 99.99%，摘要生成减少约 99.98%，默认选择计算减少约 96.3%。这些数字仅对应上述隔离读路径和本机条件，不代表全应用或用户操作端到端提速。

另以 1 MiB、循环 0–255 的字节样本比较负载表示：原始字节为 1,048,576 字节，JSON 数字数组为 3,743,745 字节。它说明取消数字数组的负载收益，不是原生 IPC 延迟测试。

## 验证与边界

| 检查 | 结果 |
| --- | --- |
| 核心回归 `desktop_core::tests` | PASS：132 passed、0 failed、2 ignored，包含新增单任务与文案优先级测试 |
| 备份回归 `backup::` | PASS：343 passed、0 failed、23 ignored |
| `node --test tests/workspace-views.test.mjs` | PASS：13 项，含稳定顺序、回退和输入不变的对照测试 |
| `npm run build` | PASS |
| Clippy `desktop,probe --all-targets -- -D warnings` | PASS，包含最终文案复制/导出命令 |
| `tests/transcription.browser.js` | PASS：三个规定视口的生命周期、复制/导出、过期事件、取消，以及模型按需加载、缺失源保留正文 |
| `tests/binary-image-reads.browser.mjs` | PASS：三个规定视口，PNG/JPEG/WebP、图集、头像、复用、失效、读取合并与错误回退 |
| `tests/transcript-initial-load.browser.mjs` | PASS：三个规定视口，3,002 条延迟初始摘要不会覆盖较新的订阅事件 |
| `npm run desktop:build -- --debug -- --locked` | PASS，最终产物 `src-tauri/target/debug/yingqu.exe`；未启动或替换安装应用 |
| Windows Release 整体 CPU/I/O、原生最小化和恢复 | 后续实测 PASS，见[实测记录](native-idle-performance-validation.md)，仍有周期性 I/O 峰值 |
| 原生 IPC 单次延迟 | NOT_RUN |
| macOS、安装包、真实在线平台 | NOT_RUN |

探索中运行的历史封面脚本没有计为通过：`task-image-cache.browser.js` 仍假设返回页面会重新挂载并重试失败图片；当前保留页面 DOM。`cover-save.browser.js`、`cover-copy-preview.browser.js` 仍使用旧封面菜单/卡片定位。没有修改或弱化这些历史脚本；本轮使用新的二进制图片回归验证当前组件的相关行为。对应失败输出原样保留。

本机证据：`.local/deep-performance-20261207/` 下的 `probe-before.log`、`probe-after.log`、`metrics.json`、`image-payload.json`、构建、Clippy、Rust 与浏览器日志。起始工作区快照保存在同目录 `baseline/`，用于区分上一轮交付与本轮增量。

## 交付审查

独立审查模式 `CHILD_AGENT`，策略 `FULL_SCOPE`，Gate `PASSED`，覆盖 `COMPLETE`，状态 `FRESH`；无 P0/P1/P2 发现。冻结的 11 个可执行目标标识为 `08cdc2d1566491574a080f62a7e7cad5f2763dc8f0ceb834834602054b7ea5dd`，清单、起始文件哈希和完整增量分别位于本机证据目录的 `review-target.json`、`baseline/`、`review.diff`。三份文档作为上下文单独核对；上一轮工作完整保留。
