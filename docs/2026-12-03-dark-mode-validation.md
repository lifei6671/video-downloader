# 深色模式与主题切换验证

日期：2026-12-03。

通用设置新增“外观 → 主题”，提供“跟随系统 / 浅色 / 深色”，默认跟随系统。保存成功立即切换，失败保留原主题并持续显示错误。跟随系统实时响应系统外观，手动选择覆盖系统外观。重启从 SQLite 恢复模式，启动画面使用可选本机缓存提前应用，数据库读取后以数据库为准。

沿用现有组件和 Radix Colors，覆盖工作区、设置、列表、详情、菜单、弹窗、工具提示、开关与滚动条。固定白色媒体文字、媒体覆盖底色、阴影及深灰 Toast 单独保留，媒体素材不反色。Tauri 启动及保存后同步原生窗口主题。

`general_preferences` 增加带枚举约束的 `theme` 列，旧数据库默认 `system`，保留已有设置。按字段更新不覆盖其他偏好，写入失败不更新内存生效值。无新增依赖。

| 检查 | 实际结果 |
| --- | --- |
| 前端类型与生产构建 | PASS，`npm run build`；保留原有 bundler 指令、source map 和 chunk 大小提示 |
| 主题控制器 | PASS，`node --test tests/theme.test.mjs`；启动缓存、系统实时变化、手动覆盖、重复初始化及缓存写入失败 |
| Rust 设置行为 | PASS，`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib general_preferences_`，2 项；主题保存、重启恢复、按字段更新、其他下载设置保持、失败及关停保护 |
| 旧数据库迁移 | PASS，本轮生成的 `yingqu_core-84843235d6f8ecfc.exe theme_migrates_legacy_preferences_and_rejects_invalid_values --nocapture`，1 项；旧表升级、保留原值、三模式加载、SQL 与 serde 拒绝非法值 |
| Rust 桌面编译与 Clippy | PASS，`cargo clippy --locked --manifest-path src-tauri/Cargo.toml --features desktop,probe --all-targets -- -D warnings` |
| 完整应用浏览器回归 | PASS，`tests/theme.browser.js`；隔离 IPC，1440×900、1280×800、1024×680 深浅两种模式；系统切换、手动覆盖、重新加载、保存失败、键盘、焦点恢复及其他设置更新 |
| 任务与浮层渲染 | PASS，同一浏览器回归检查任务列表、失败提示、下载详情、Portal Dialog 和菜单；无 pageerror，截图人工复核 |
| 文件类型标签对比 | PASS，MP4 / MP3 / WEBM / 图集在深浅两种主题下共 8 项 computed style 对比度断言，均不低于 4.5:1 |
| Windows 原生运行 | PASS；Debug 构建完成，直接启动 `src-tauri/target/debug/yingqu.exe` 并核对进程路径、窗口响应和通用设置的三种主题选项；实际切换深色成功，随后恢复跟随系统。最初曾打开已安装旧版，已更正并确认新编译版本 |
| 合入 v1.17.0 后集成检查 | PASS；重新运行前端构建、主题控制器、设置回归、迁移及 Clippy；macOS 布局脚本和模拟 macOS 外观的主题脚本均通过三档视口检查；发布版本及更新清单相关 14 项 Python 测试通过 |
| macOS Intel / Apple Silicon | NOT_RUN，本机为 Windows |

截图与日志位于忽略目录 `.local/dark-mode-20261203/`，合入 v1.17.0 后的检查日志以 `release-` 开头。浏览器使用合成任务和模拟设置，不替代真实平台下载、实际系统外观变化及 macOS 原生验收。
