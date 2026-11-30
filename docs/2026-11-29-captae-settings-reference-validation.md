# 设置参考图重构与页面补齐验证

日期：2026-11-29

本轮以用户提供的两张截图为准：图二决定独立左右分栏，图一决定白色面板、浅灰分组、同行标签与控件、细分隔、白色胶囊按钮和近黑开关。设计规范更新为 [DESIGN.md 3.3](../DESIGN.md#8-页面-c设置)。此记录说明实际实现及检查范围，不代表用户已经认可视觉效果。

## 实现范围

- 设置改为独立面板，左侧搜索与四个分类，右侧只显示当前分类。消除主侧栏、设置侧栏与窄表单叠加的布局。
- 下载目录、并发、命名规则、平台认证、代理、HTTP分块、UA、R2/S3/Telegram及数据库备份、运行依赖统一使用分组设置行。保留所有原有保存、校验、错误与取消操作。
- 命名变量合并为插入菜单，保留选区替换、光标恢复、原生分隔符、真实预览及缓存；完整示例路径由Tooltip提供。
- 关闭再打开保留未保存草稿和选中空间，关闭不隐式保存。保留隐藏时暂停Telegram页面轮询、返回刷新、后台任务继续的既有语义。
- 设置背景使用inert，避免键盘误入被遮住的工作区。支持Tab循环、有效入口焦点返回；原位改名Esc只取消编辑，输入法组合不关闭设置。
- Windows自绘标题栏位于弹层之上；嵌套数据库密码弹窗打开时仍可发送窗口命令，点击标题栏不会把密码弹窗当作外部点击关闭。macOS原生装饰路径未更改。
- 同一交付中的逐页补齐还包括侧栏收起、Ctrl/Cmd+K素材搜索、自然高度详情浮卡、真实来源链接和相关下载记录、素材筛选浮层、播放入口、卡片密度及解析失败文案。

## 浏览器检查

均使用隔离IPC和合成数据，不触发真实平台、账号认证或云存储写入。覆盖1440×900、1280×800、1024×680：

| 检查 | 实际结果 |
| --- | --- |
| 设置参考布局、搜索、草稿、关闭返回、焦点与键盘 | `settings-reference.browser.js` 4组通过 |
| 命名输入、变量菜单、选区、Enter、保存失败和重试 | `filename-settings.browser.js` 4组通过 |
| Windows/macOS路径显示、根路径和内部持久化格式 | `filename-native-separators.browser.js` 12组通过 |
| 预览缓存和异步结果隔离 | `filename-preview-cache.browser.js` 4组通过 |
| 平台认证、Cookie、读取失败和代理保存 | `platform-settings.browser.js` 11组通过 |
| 平台长表单、代理凭据保留及错误路径 | `platform-settings-layout.browser.js` 6组通过 |
| 平台绕过代理、隔离、重载和读取失败 | `platform-bypass-proxy.browser.js` 15组通过 |
| 备份启停、连接错误、默认空间、字段校验、删除确认 | `backup-settings-actions-browser.mjs` 通过 |
| 备份空间改名、F2、Enter、Esc、输入法和草稿 | `backup-space-tabs-browser.mjs` 通过 |
| 关闭、分类导航、隐藏轮询暂停、返回刷新 | `backup-settings-navigation-browser.mjs` 三视口通过 |
| S3及Telegram数据库密码、备份、取消、恢复和嵌套标题按钮 | `database-backup-browser.mjs` 通过 |
| 依赖分项下载、进度、取消、修复、模型版本和未知大小 | `runtime-dependencies.browser.js` 7组通过 |
| 下载/素材详情、来源、筛选、播放、侧栏与设置 | `captae-page-completion.browser.js` 8组通过 |
| 列表/卡片选择和重载记忆 | `task-view-memory.browser.js` 4组通过 |
| 自绘标题栏命令、错误、启动窗口与原生分支 | `windows-titlebar.browser.js` 9组通过 |
| 生产资源严格CSP、通知、内部滚动、键盘 | `settings-layout-browser.mjs` 三视口通过 |

日志与渲染截图位于本机忽略目录 `.local/captae-ui-page-audit/`。最终有效日志使用 `settings-*` 前缀；失败迭代日志保留以区分旧选择器、热更新干扰及实际修复，不作为通过证据。

## 编译与原生窗口

`npm run build` 类型检查与生产构建通过。Windows隔离预览使用：

```powershell
npm run desktop:build -- --debug --config .local/captae-ui-delivery/tauri.preview.json -- --locked
```

构建成功并已启动 `src-tauri/target/debug/yingqu.exe`，窗口“映取 UI 预览”，应用标识 `me.disign.yingqu.ui-preview`。实际观察下载设置、真实命名预览、运行依赖检测，以及关闭后返回工作区并重新打开；保留该窗口供用户查看。未改正式应用标识、正式数据库或凭据，未新增演示记录。

构建保留现有chunk体积、STATIC_VCRUNTIME弃用及proc-macro-error2未来兼容提示，不影响本轮构建成功。此前同一交付的Rust检查见 [整体重构验证](2026-11-29-captae-ui-rebuild-validation.md)，本轮设置修订没有新增Rust或协议改动。

真实下载、真实备份连接、原生数据库恢复、macOS Intel/Apple Silicon、Windows125%/150%专项与安装器：NOT_RUN。未提交、推送或发布。
