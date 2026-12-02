# 通用设置与侧栏更新提醒验证

日期：2026-12-01。

## 本次行为

设置分类新增“通用设置”，提供开机启动、关闭时最小化到托盘和自动检查更新，均即时生效。开机启动通过 Tauri 官方 autostart 插件读写操作系统登记，默认以系统实际状态为准；关闭到托盘默认开启，关闭该选项后沿现有完整关停流程退出。关闭策略及自动检查保存在 SQLite 的独立 general_preferences 表，不改变原有下载与平台设置。保存失败保持原生效值并在设置内显示错误。

自动检查默认关闭。开启后立即检查，每次尝试完成后等待6小时，后台托盘运行仍继续；关闭开关取消正在进行的自动检查并停止定时，退出时中止并等待调度任务。沿用原有固定 GitHub Release 静态更新清单、超时与校验规则，不自动下载或安装。

发现更新后，在左侧栏底部、设置入口上方显示浅色提示，使用现有 Radix 颜色 token、0.5px边框和紧凑文字。侧栏收起后保留查看和关闭图标。提示不使用浮动Toast，不自动消失；点击查看打开原有更新弹窗并消费本次打开请求，提示继续保留。手动关闭后，同一发行版本在本次界面运行中不再提示，新版本可以再次显示。普通Toast沿用原队列与样式。

## 实际验证

| 范围 | 结果 |
| --- | --- |
| 前端类型及生产构建 | PASS，npm run build |
| Rust编译 | PASS，cargo check --locked --manifest-path src-tauri/Cargo.toml --features desktop --bin yingqu |
| Clippy | PASS，cargo clippy --locked --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings |
| 设置回归 | PASS，2项 general_preferences_，默认值、按字段保存、重启持久化、下载设置保持、保存失败及关停后拒绝修改 |
| 调度回归 | PASS，2项 automatic_updates_，未开启无请求、开启立即检查、6小时间隔、停用与重新启用、取消进行中检查；使用暂停时钟，无真实网络请求 |
| 完整Rust库测试 | PASS，667 passed、33 ignored；运行本轮已编译的 yingqu_core 库测试程序，--test-threads=2 |
| 通用设置及新版侧栏提醒浏览器 | PASS，tests/general-settings.browser.js，1440×900、1280×800、1024×680；开关和键盘、保存/读取错误、重试、持久化、提示所在侧栏位置、查看不消失、关闭及同版本去重、新版本、无超时/滑动关闭、侧栏折叠及一次性更新弹窗请求 |
| 原设置页浏览器回归 | PASS，tests/settings-reference.browser.js，三档视口、分类搜索、草稿、键盘和焦点，4组结果，无pageerror |
| 原Toast浏览器回归 | PASS，tests/toast.browser.js，6组结果，三档视口、原通知样式、下载完成动作、设置内通知操作及错误去重 |
| Windows原生 | 隔离配置debug构建并启动成功，读取到独立测试窗口与空工作区；UI操作被用户Escape中止，未继续操作。实际开机登录、自启登记切换、托盘与直接退出交互均NOT_RUN |
| macOS Intel / Apple Silicon | NOT_RUN，本机为Windows |

全目标 cargo test --all-features 构建会同时链接多个大型探针，因资源占用已中止，未记为通过；使用同轮编译完成的库测试程序完成全部700个库用例。已有bundler指令、source map、chunk大小及MSVC链接器提示仍存在，不影响上述成功结果。未使用用户平台凭据，未执行真实下载、系统重启、安装包安装、提交、推送或发布。

截图与日志位于本机忽略目录 .local/general-settings/，preview-sidebar.png 为最终浅色侧栏效果，展示的版本号为测试数据。独立只读交付审查覆盖本轮实现、测试、依赖、文档及调用边界，具体目标摘要与审查结果保存在该目录的 review-target.json、review-result.json。

## 更新提醒留白调整

按后续反馈移除提醒区域查看及关闭按钮的Tooltip，保留可访问名称与键盘入口。使用局部样式覆盖共享按钮的32px固定高度，改为内容自适应、最小56px；上下内边距8px、文字行间距4px、区域上下外间距12px。折叠侧栏保持32px查看入口与24px关闭入口。

本次补充验证通过前端构建和三档视口的既有通用设置浏览器回归；实际检查两行文字上下留白均至少8px、提醒高度至少65px、展开与折叠时悬停/聚焦不显示Tooltip，查看与关闭行为保持。
