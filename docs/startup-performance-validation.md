# 冷启动优化验证

本记录为移除独立素材库前的历史测量。后续按产品决定剥离旧库及其回填实现，保留数据库与 WebView 并行初始化、作者批量查询和共享封面优化；当前变更与验证见[剥离记录](retired-library-removal-validation.md)。

日期：2026-12-05。基线：`4ad3ba23f728dbee2dfc14e01e3ee905be8e96fe`。本次未提交、推送、发布或替换已安装应用。

## 瓶颈与改动

`Core::open → library::backfill → register_task_file → retain_cover` 会逐条确认已有封面。共享库中的 `asset_resources` 是包含图片 BLOB 的联合视图，`EXISTS` 查询仍会进入该视图及 `cover_blobs`，使历史越多启动越慢。

共享库改为直接查询 `cover_refs` 的 library 归属和 `legacy_asset_resources` 的资源键。独立素材库仍查询原资源表。补存缺失封面、实际读取图片的校验和启动引用完整性检查保留；没有删除历史、图片、文案或跳过资料库回填。

桌面 setup 在创建 WebView 前启动现有后台初始化，使数据库恢复与 WebView 创建并行。`startup_started` 在排入后台任务前设置，防止重复初始化；退出按真实启动状态等待结果，再执行原有 shutdown。页面加载事件继续控制窗口首次显示。

首屏批量作者资料读取先用 SQLite `MATERIALIZED` 投影作者元数据，再关联任务，避免每条任务重复探测含头像 BLOB 的作者记录。本机副本的 2,170 条关联共享 205 位作者，查询由约 103 毫秒降到 8–11 毫秒。头像只投影是否存在，单任务读取继续沿用索引点查。

## 数据与测量边界

- 以本机数据库的 SQLite online backup 为起点，使用独立测试副本：2,235 条任务、2,202 条解析缓存、2,136 个封面 BLOB、2,043 条素材关联，原库约 457 MiB。
- 副本移除平台登录配置，清空提交意图、替换和暂存记录，将任务媒体路径指向隔离目录。原生副本另关闭备份同步、自动更新和托盘保留，使用随机 Telegram 会话标识与合成应用身份，不使用已有账号。
- 每轮从同一测试种子恢复数据库，新建进程。未重启 Windows、未清空操作系统文件缓存；原生 WebView 使用同一隔离资料目录。这里的进程冷启动不能代替电脑重启后的首次启动、安装器验收或其他机器的结果。
- 原生程序使用生产入口的 `p1a-acceptance` 例子、相同 Release 配置和前端资源，独立 identifier 为 `me.disign.yingqu.p1a-startup-20261205`。通过本机 Playwright/CDP 观察真实 WebView2，未 mock IPC。

## Core 探针结果

两版本均为相同配置的 debug 构建，各运行三次。`ready_ms` 包含数据库恢复、`Core::list`、设置读取和任务快照 JSON 序列化，不包含 WebView 和 React。

| 指标，中位数 | 优化前 | 优化后 | 倍率 |
| --- | ---: | ---: | ---: |
| Core 打开 | 17.469 秒 | 0.910 秒 | 19.2 倍 |
| 首批完整任务快照生成 | 18.424 秒 | 1.168 秒 | 15.8 倍 |

每轮任务数均为 2,235，序列化快照大小均为 8,971,537 字节。原始数据见本机忽略目录 `.local/startup-20261205/before.json`、`core-final.json` 及阶段日志，不纳入仓库。Core 数据用于定位恢复与快照生成成本，整应用提升以以下独立原生测量为准。

## Windows 原生测量

起点为创建应用进程；页面内 `MutationObserver` 在下载输入区出现前安装，终点为该输入区可见且可用后再经过两个 animation frame，使用浏览器时钟记录。每轮确认观察器没有晚于输入区挂载、启动占位已移除，随后通过正常窗口关闭触发 shutdown，退出码为 0。早期 Playwright 轮询等待返回包含额外等待，不作为最终绘制时间。

最终控制组在编译与测试全部结束后进行，优化前、后交替启动，每次恢复同一测试种子：

| 轮次 | 优化前 | 最终版本 |
| --- | ---: | ---: |
| 1 | 7.310 秒 | 0.800 秒 |
| 2 | 7.236 秒 | 0.699 秒 |
| 3 | 7.768 秒 | 0.687 秒 |
| 中位数 | 7.310 秒 | 0.699 秒 |

**整应用启动中位数快 10.46 倍，耗时减少约 90.4%。** 素材库回填的阶段中位数为 6,362.468 → 139.407 毫秒。该结论限于以上 Windows、数据规模和进程冷启动条件，不承诺所有机器或每一次启动都达到相同倍率。

原始记录为 `.local/startup-20261205/native-controlled-comparison.json` 与 `controlled-{before,final}-{1,2,3}.log`。对照 / 最终验收 EXE 的 SHA-256 分别为 `6806ff8e2a06041c31c730ca1d330c330a56e9de0041c4da40d284ff23d0044b`、`6d31053afa879bac4d8ddd5d8d7c3c266ab6eb70d4eb28dc7eab69addf028b91`。

对照构建期间曾因源文件恢复保留旧时间戳而复用旧 Core 缓存，该轮数据作废；以强制重建后阶段日志确认素材库回填采用快速查询的产物为准。

## 检查

- `cargo test --locked --manifest-path src-tauri/Cargo.toml --lib -- --test-threads=4`：最终版本 826 passed，33 ignored。覆盖素材迁移、封面保留、启动恢复、取消和退出等现有回归；在线测试按原规则跳过。
- 新增 `shared_cover_presence_does_not_read_resource_bodies`：使资源视图的 body reader 不可用，确认共享封面与旧表封面仍能检查，缺失封面仍可从本地补存。既有独立库封面测试继续通过。
- 新增 `batch_profiles_match_individual_reads_and_refresh_shared_authors`：批量结果与单任务点查的所有字段一致，覆盖空库、共享与不同作者、头像有无、0 / NULL 公开字段及更新后的结果；作者专项 8 项测试通过。
- `cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features desktop,probe --all-targets -- -D warnings`：通过；提前初始化改动后再次通过。
- `npm run build`：通过。保留现有依赖的 use-client、source-map 与大包提示。
- Windows 隔离 Release 构建和正常启动后退出：通过。初始化未完成时的退出已审查等待与回收路径，尚未做该时序的原生故障注入。
- macOS Intel / Apple Silicon、电脑重启后首次启动、真实平台下载和安装包：`NOT_RUN`。

## 复测入口

`YINGQU_STARTUP_TRACE` 存在时输出 Core 各阶段毫秒数；日志只含固定阶段名和耗时，不含用户路径、链接、配置或凭据。

离线探针只接受带标记的可丢弃资料目录。须先准备隔离数据库并清除原媒体路径和恢复意图，不能给日常资料库添加标记来绕过隔离。

```powershell
cargo build --locked --manifest-path src-tauri/Cargo.toml --example startup_probe
# <隔离目录>/startup-probe.txt 的字节内容为 disposable startup profile 加 LF。
$env:YINGQU_STARTUP_TRACE = '1'
src-tauri/target/debug/examples/startup_probe.exe '<隔离目录>'
Remove-Item Env:YINGQU_STARTUP_TRACE
```
