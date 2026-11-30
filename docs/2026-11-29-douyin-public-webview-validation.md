# 抖音公开视频匿名解析验收

范围：未启用认证时增加隐藏 WebView，保持已有 Cookie、内置登录、DTK、图集、作者批量、下载与备份能力。不提交、推送或发布。

当前代码与契约见[实现说明](douyin-public-webview.md)。验证使用隔离配置，不读取用户真实凭据。

| 验证 | 结果 |
| --- | --- |
| Python 抖音、原有引擎、作者与封面回归 | PASS，147 项 |
| 新增页面观察脚本测试 | PASS，3 项，匹配身份、fetch/XHR、非消费式读取与静音 |
| Rust 匿名路由与队列专项 | PASS，3 项，认证/图集隔离、下载时刷新、不持久化详情、取消 |
| Windows desktop 编译检查 | PASS |
| PyInstaller 打包及隔离握手 | PASS，引擎 0.18.0，yt-dlp 2026.11.23 |
| Python 全量回归 | PASS，599 项 |
| Rust 全量回归 | PASS，616 项通过，32 项忽略 |
| Rust Clippy | PASS，`--features desktop,probe --all-targets -- -D warnings` |
| Windows 隐藏页面真实公开视频解析与下载 | PASS，用户在新版预览手动确认“已成功下载”；不视为自动化验收 |
| Windows 原生取消、并发及销毁 | NOT_RUN；取消和刷新行为已有 Rust mock 回归，尚无原生自动化证据 |
| Windows 隔离下载探针运行 | UNAVAILABLE，自动审批拒绝启动探针，仅返回 `blocked by policy`，未给出具体原因；探针编译通过 |
| Windows 最终编译启动 | PASS，PID 41576，工作区 Debug 预览；已读取原生窗口内容，用户随后完成真实下载 |
| macOS 原生运行 | NOT_RUN，当前为 Windows 环境 |

真实网站风控、私密作品、登录可见作品和验证码不属于匿名成功保证。出现风控会明确失败，不自动绕过验证。浏览器代理支持边界见实现说明。

构建命令：`npm run desktop:build -- --debug --config .local/captae-ui-delivery/tauri.preview.json -- --locked`。该构建包含 TypeScript/Vite 校验和 Windows Rust 编译，没有生成安装包或修改正式安装版。启动文件为 `src-tauri/target/debug/yingqu.exe`，SHA256 为 `75C03A95CEC7BD7141421A355CAD863E513067395B620473129DAC7223EBF23E`。未提交、推送或发布。

日志与任务前备份位于 `.local/anonymous-douyin/`：`pytest.log`、`rust-tests.log`、`clippy.log`、`pyinstaller.log`、`desktop-build.log`、`probe-build.log`。用户的原有未提交改动按任务前字节备份隔离核对，不作为本次新实现重复计入。

## 单视频链接失败专项修复

案例：`https://v.douyin.com/Wga16nlEfx0/`，作品 ID `7703107494583677419`。旧预览在应用界面实际提交后返回 `RISK_CONTROL`，发生在媒体下载前；短链接识别成功，公开页面的同作品详情接口能返回有效视频。对照 Captae 发现本项目缺少隐藏页面的有限重开机制，现补齐最多 3 次读取、明确签名拒绝提前结束和 URL 对象形式的请求识别。没有修改已有登录、Cookie 或代理配置。

新预览中通过原生应用输入同一短链接并点击“开始下载”，任务 `64928efd-ee9b-4020-890b-a5f433a2d82a` 完成，素材库计数增加，仍停留“进行中”。本地 MP4 文件 23,729,360 字节，FFprobe 确认 H.264/AAC、2160×3840、10.127 秒。本次成功没有触发重试；原始失败是否正好由临时签名拒绝引起仍属推断，不能把此次成功当作真实网站的稳定性保证。

| 本次验证 | 结果 |
| --- | --- |
| 页面观察脚本 | PASS，6 项，新增 URL 对象、拒绝提示与有效详情优先、拒绝累计上限 |
| Rust reader | PASS，5 项，含重试成功、次数上限、其他错误立即返回、取消 |
| Rust 匿名路由与队列 | PASS，3 项，保留认证、图集、DTK、刷新和取消规则 |
| 原生回传桥接 | PASS，专用拒绝路径、异常回传、作品 ID 校验 |
| Rust Clippy | PASS，desktop/probe、all-targets、`-D warnings` |
| Windows Debug 编译与启动 | PASS，包含 TypeScript/Vite；PID 23140 |
| Windows 原生同链接下载 | PASS，应用界面提交与本地文件/FFprobe 校验 |
| Windows 原生重试与取消、macOS 原生 | NOT_RUN，重试与取消已有离线回归，本次未模拟原生网络拒绝 |

本次启动的 `src-tauri/target/debug/yingqu.exe` SHA256：`C7C62EC940C37A65D67812D9EAE97603141FB32A115D0F1F6F3E38C139BA5AE6`。测试及构建日志位于 `.local/douyin-link/`；没有提交、推送、发布或更改正式安装版。

## 抖音流程逐段对照

参考 Captae `aa60a59af2c083d2f1b176f7d8ef7e244a255f28` 的 `douyin.rs`、`webpage.rs`、桌面 `page_reader.rs`、`engine/ytdlp.rs` 和 `queue.rs`，逐段核对链接入口、隐藏页面、格式解析、媒体选择、下载前刷新与文件提交。改动按架构和行为独立实现，没有复制上游源码。

| 环节 | 对照结果与处理 |
| --- | --- |
| 视频链接 | 补齐旧版 `iesdouyin.com/share/video` 分享地址和精选页/个人主页 `modal_id`，统一为标准视频地址 |
| 作者与缓存 | 归一化先于参数清理，选中视频不进入作者扫描，不同 `modal_id` 不共用缓存；普通主页、图集保持原路径 |
| 页面响应 | 同作品 3 次不可用响应提前重开；作品已失效立即 `NOT_FOUND`，实际是图集则 `UNSUPPORTED_CONTENT`；不回传原始拒绝文案 |
| 静音与生命周期 | 保留原生静音、有限重试、串行锁、取消和窗口销毁；补上后续媒体事件取消静音时的处理 |
| 地址、规格和刷新 | 已有同档 CDN 优先、根 Referer、bytevc2/水印过滤、下载前重新获取详情；增加 CDN 与 Referer 的下载回归 |
| 现有能力 | 保留登录/Cookie 隔离、DTK、图集与实况、作者批量、规格及音频转换、封面、命名、文件校验、备份与同步 |

没有照搬上游的推定音轨、按码率删除 H.265 或截短话题标题规则，原因与当前契约见[实现说明](douyin-public-webview.md#与-captae-的下载差异)。引擎更新为 `0.18.1`，协议 v3 不变，握手与测试 fixture 同步更新。

开发过程中新增的作者分流测试发现缓存预处理过早丢弃 `modal_id`；已修复并覆盖“同一主页不同视频不能命中彼此缓存”。修复前完整 Rust 回归结果为 621 项通过、该新增项失败、32 项忽略；修复后对抖音和缓存相关路径重跑专项，旧失败已消除。历史日志保留，不将失败轮次记为通过。

| 本轮最终验证 | 结果 |
| --- | --- |
| Python 全量 | PASS，612 项，含身份、认证隔离、图集、规格与媒体下载回归 |
| Rust 抖音专项 | PASS，28 项；2 项真实账号测试按原规则忽略 |
| Rust 缓存专项 | PASS，9 项，含 modal 视频互不串用缓存 |
| 原生桥接 | PASS，失效作品/图集终态、异常桥接、同作品身份与拒绝回传 |
| 页面脚本与输入提示 | PASS，13 项，含后续静音、永久错误与有界重试、新链接提示 |
| 打包引擎 | PASS，PyInstaller、握手 0.18.1、4 类链接离线识别 |
| Clippy 与 Windows Debug 编译 | PASS，包含 TypeScript/Vite 和 desktop/probe all-targets 检查 |
| Windows 原生下载 | PASS，界面提交精选页 modal 链接，期间自然发生一次页面超时与重试，最终完成 |
| 真实账号重新登录/认证下载、原生取消、macOS 原生 | NOT_RUN；现有认证/取消行为有离线回归，本轮没有使用用户凭据 |

原生测试输入 `https://www.douyin.com/jingxuan?modal_id=7693510493986868901`，任务 `c492d682-ddd7-43a9-9517-284974cf8f3e` 保存为 MP4。文件 37,177,228 字节，FFprobe 确认 H.264/AAC、3840×2160、12.967 秒，保存字节与任务记录一致。窗口保留在“进行中”，已放入素材库；本轮实际覆盖了自然超时后的重试成功，没有模拟验证码或登录。

最终预览 PID `57044`，工作区 EXE SHA256 `DE4BF4327BA3973163061C61C4793F8AFA02D3F012D1B731676E14A9875BF0F6`；内置引擎 EXE SHA256 `68844732AC002EB118BD0E2BF64DEE9A5C382682AA1867B604B09DBF7B192C5A`。证据与任务前备份在 `.local/douyin-flow/`。保留正式安装版、现有任务和账号配置；未提交、推送或发布。
