# 下载准备行与扫光效果验收

范围：调整下载任务从解析、自动准备、排队到零字节连接阶段的呈现，保留正式下载、取消、失败、图集、备份、登录和规格选择。未提交、推送或发布。

## 实现

- 准备行显示来源 URL，不再以内部任务 UUID 作为标题；长链接单行省略，Tooltip 保留完整地址。旧详情中的任务 ID 展示也替换为链接。
- 封面尚不可用时，使用对应平台图标的居中占位；平台名称与图标位于次行，避免把未知作者或规格当作已识别结果。
- 阶段文字旁显示一位小数的耗时；按本轮 reading 历史与 download_requested_at 推导，新的请求或重试不会沿用旧预览计时。计时只刷新准备行，页面隐藏时不触发计时重绘。
- 复用项目 Radix Progress 的不确定状态，以中性渐变亮带作1500ms横向扫光，不显示虚构百分比。减少动态效果时静态显示。参考 Captae `parts/index.tsx` 的 ProgressBar 和 `theme.css` 的不确定进度机制，独立实现，没有引入依赖或复制其源码。
- 收到实际下载字节后恢复作品标题、元数据和真实下载进度；取消、失败或离开准备状态后移除扫光和计时，取消动作仍沿用现有确认及核心命令。
- Rust Task 增加兼容旧快照的可选 source_url，只提取已支持的公开分享 URL，不包括外围分享文案和 URL 用户名/密码。补齐已有 TikTok 图集、B站移动域名及 AV 地址的本地识别，保证平台占位一致。Python 引擎与协议不变。

## 验证

| 检查 | 结果 |
| --- | --- |
| Rust 核心与作者流程 | PASS，125 项，2 项原有真实账号测试和1项显式 FFmpeg 集成忽略；包含来源链接持久化、重启、旧快照和凭据 URL 不公开 |
| Rust 本地链接识别 | PASS，已有支持链接与 TikTok 图集/B站 AV 补充 |
| 前端纯逻辑 | PASS，6 项，来源回退、准备状态边界与原有平台提示 |
| 准备行浏览器回归 | PASS，1440×900、1280×800、1024×680；URL、居中平台占位、计时、扫光、减少动态效果、长 Tooltip、排队、传输、重试、失败及确认取消 |
| 规格/记录/剪贴板回归 | PASS，现有 download-preferences 脚本三视口，errors 为空 |
| 素材详情回归 | PASS，现有 inspector-library 脚本三视口与远端播放，errors 为空 |
| Rust Clippy | PASS，desktop/probe、all-targets、`-D warnings` |
| Windows 编译启动 | PASS，TypeScript/Vite 与 Rust Debug 编译成功，原生窗口已加载下载工作区 |

浏览器测试使用合成 IPC 和本地媒体，不访问真实平台、Cookie 或用户剪贴板。原 Captae 逐页脚本仍包含“关闭素材库浮层”的旧断言，本轮遇到该断言后停止；改用已更新为固定右栏的详情回归，不将旧脚本计为通过。没有为此放宽原断言。

证据在 `.local/pending-download/`，包含任务前字节备份、browser.log、unit.log、rust-core.log、rust-links.log、preferences-regression.log、inspector-regression.log、clippy.log 和各视口截图。macOS 原生、实际平台下载中的准备动画为 NOT_RUN；本次不替代此前平台下载验收。

工作区预览 PID `47892`，EXE SHA256 `B8D344DC8411F2A434E5C5C51E5B4F90B59C4AD1BEC551E748748C0F63EC79E8`。本轮只停止并重启工作区预览，正式安装版保留；没有启动真实平台下载或修改账号配置。
