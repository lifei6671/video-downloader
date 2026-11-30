# Captae UI 迁移验收记录

日期：2026-11-29

状态：上一轮仅通过功能检查，用户视觉验收未通过。此记录保留历史验证事实，不作为 Captae 界面重构完成依据；以 [整体重构验收](2026-11-29-captae-ui-rebuild-validation.md) 为准。

范围：按 [迁移方案](2026-11-29-captae-ui-migration-plan.md) 和 [DESIGN.md 3.0](../DESIGN.md) 实施下载、素材库、详情和设置界面。未修改 Rust、Python、持久化 schema、队列调度、凭据存储或依赖。

## 已实现

- 下载统一解析与下载记录，提供进行中、已完成、失败、已取消分类、单一下载入口、底部链接输入、规格与流程详情、持续错误和恢复操作。
- 素材库投影已完成下载与独立远端素材，保留列表/卡片、平台、搜索、同步筛选、渐进加载及跨页定位。
- 保留作者主页及批量下载、视频/图集、流式播放、封面操作、文案、R2/S3/Telegram 备份同步入口和原命令边界。
- 设置保留下载、平台账号、远端备份、运行依赖左右分栏，使用中性 Radix Gray 表面、近黑主按钮、蓝色进度与焦点、三档字号和 0.5px 样式边框。
- 窄屏详情使用 Sheet；保留键盘、Tooltip、焦点恢复及减少动态效果支持。
- 移除/清理完成记录仍会同时影响下载和素材库，媒体文件保留；不提供独立于素材库的历史清理假语义。

## 验证结果

浏览器检查均使用隔离 IPC fixture 和合成媒体，不操作真实平台、凭据或用户文件。

| 检查 | 结果 | 覆盖 |
| --- | --- | --- |
| `npm run build` | PASS | TypeScript 与 Vite 生产构建 |
| `node --experimental-strip-types --test tests/workspace-views.test.mjs tests/task-state.test.mjs` | PASS，4 项 | 分类、取消中、素材投影、去重及状态 |
| `tests/workspace-migration.browser.js` | PASS，5 组 | 1440×900、1280×800、1024×680，分类、详情、错误、Sheet、独立搜索、卡片、单次下载、完成定位及取消重试 |
| `tests/workspace-integration.browser.js` | PASS，4 组 | 第 30 条之后的定位与同一素材重复定位、下载流式播放独立筛选、远端素材详情播放、无元数据微信视频号错误恢复 |
| `tests/background-download.browser.js` | PASS，13 组 | 五类媒体入口、排队、失败保留、提交锁定、迟到事件、重复替换和完成竞争 |
| `tests/link-input.browser.js` | PASS，6 组 | 三视口剪贴板、键盘、失败保留及隐藏页面迟到结果 |
| `tests/task-view-memory.browser.js` | PASS，4 组 | 视图偏好、切页/重载、首帧与存储失败反馈 |
| `tests/author-profile.browser.js` | PASS，13 组 | 六类作者资料、三视口、本地头像、搜索、作者主页、返回与最后作品移除焦点 |
| `tests/transcription.browser.js` | PASS，5 组 | 三视口提取、复制/导出、取消、旧事件隔离、模型按需下载和缺失源文件 |
| `tests/clear-history.browser.js` | PASS，6 组 | 三视口确认、失败、迟到事件、处理中重复防护及焦点恢复 |
| `tests/settings-layout-browser.mjs` | PASS，3 个视口 | 生产构建在严格 CSP 下的通知、内滚动、路由切换和键盘 |
| `tests/author-download-modes.browser.js` | PASS，3 个视口 | 全量/增量、停止/继续/重置、失败重试、保留新输入及部分结果确认 |
| `tests/backup-delete-flow-browser.mjs` | PASS，12 个组合 | 三视口、列表/卡片、本机任务/远端素材，真实焦点、原行保持、删除阶段、失败重试、迟到快照及权限边界 |
| `tests/backup-settings-navigation-browser.mjs` | PASS，3 个视口 | 设置草稿、账号/节点保持、隐藏轮询停止、返回刷新和键盘 |

## Windows 原生预览

执行 `npm run desktop:build -- --debug -- --locked` 成功；随后使用本机忽略目录中的额外配置，以独立标识 `me.disign.yingqu.ui-preview` 构建并启动“映取 UI 预览”。应用数据位于 `%APPDATA%/me.disign.yingqu.ui-preview`，不复用正式版数据库，也未修改仓库正式标识或安装配置。预先建立空目录以避免触发旧版目录迁移。

已通过实际 Windows WebView2 窗口检查下载页、空素材库和设置分栏，设置预览由原生命令返回。隔离预览库为空；有任务、错误、卡片和媒体等状态以浏览器 fixture 验证。预览窗口保留供用户查看。

构建保留现有 Vite 分包大小和上游依赖未来兼容性提示，不阻止构建。未生成安装器，未执行提交、推送或发布。

## 验收边界

- Windows 原生启动和上述页面视觉：PASS。
- 真实平台解析/下载、真实备份网络、系统文件选择/播放器、托盘及重启恢复：NOT_RUN，本次不由浏览器模拟结果推断。
- macOS Intel、macOS Apple Silicon、安装包验收：NOT_RUN。
- 转换、AI 助手和浏览器插件：不在本期范围。

交付复核修复了长期删除订阅捕获旧页面、同一素材再次跳转不滚动、隐藏页面迟到剪贴板写入等集成问题。最终检查包含引用路径、新建文件空白及 `git diff --check`。独立只读复核通过，25 个冻结文件的 SHA256 均匹配，覆盖完整，P0/P1 无遗留。

本地构建日志、模拟回归日志和三视口截图位于被 Git 忽略的 `.local/captae-ui-delivery/`。脚本保存在 `tests/`，可以复验；本机证据不作为跨平台保证。
