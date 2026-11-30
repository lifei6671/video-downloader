# Windows 会话清理验证

## 问题与结果

此前 Windows 通过 Tauri/Wry 读取 Cookie 后再删除。Cookie 类型的域名访问会去掉前导点，重建删除对象时可能把 `.google.com` 与 `google.com` 混为一类；实际 WebView2 按名称、原域名和路径匹配，旧路径可能留下父域认证 Cookie。

本次参照 Captae 的原生处理思路，为本项目独立接入 WebView2 API：

- Windows 会话读取和清理通过所属 UI 线程发起 `GetCookies`，以原生完成回调交回结果；不在 UI 线程同步等待或运行嵌套消息泵。
- 清理先按现有站点范围及认证标记选中原生 Cookie，再将原始对象传给 `DeleteCookie`；保留父域前导点、主机域和每条原路径。清理只读取名称和域，不读取 Cookie 值。
- 原生删除调用返回后，浏览器服务的变更可能尚未全部可见。清理会有限时回读名称和域，确认目标消失后才成功；整次操作最多等待 10 秒。超时、读取/删除失败或窗口销毁明确返回错误，应用已保存的会话仅在原生清理成功后更新。
- YouTube 仍清理自身及 Google SSO；其他平台重新登录仍只清认证标记并保留设备 Cookie；完整“清除会话”仍清该站 Cookie。手动 Cookie、LocalStorage、其他站点及其他平台浏览器目录不清除。
- macOS/Linux 保留原实现；未新增前端接口、设置字段或数据库迁移。

直接依赖仅引用锁文件原有的 `webview2-com 0.39.1` 与 `windows 0.62.2`，限定 Windows/desktop 可选使用；没有升级或新增解析到的包。来源与许可证说明见 [上游说明](../vendor/UPSTREAM.md#windows-登录-cookie-原生处理)。

## 实际验证

真实 WebView2 测试使用 `tempfile` 创建全新目录、隐藏的 `about:blank` 窗口和合成 Cookie，没有初始化应用核心、读取真实账号数据或访问第三方登录页。

| 检查 | 结果 |
| --- | --- |
| 旧路径复现 | PASSED，合成父域 Cookie 经旧 Tauri 删除后仍存在，日志记录布尔结果，不含凭据值 |
| 原生清理 | PASSED，YouTube/Google 父域、主机域、子域及不同路径的同名 Cookie 均清除 |
| 保留范围 | PASSED，其他站点、相似但不同的域名、另一个独立浏览器目录未改变 |
| 重新登录与完整清理 | PASSED，B 站认证标记在父域/主机/子域均清除；认证清理保留设备 Cookie，完整清理再移除设备 Cookie |
| 幂等、失败与重开 | PASSED，重复清理不影响无关 Cookie；销毁后的读取与清理均失败；重新打开相同目录后，已删除的持久 Cookie 不恢复，无关持久 Cookie 保留 |
| Cookie 读取与登录识别 | PASSED，原生 Secure/HttpOnly/有效期保留，YouTube 标记由已有完成判定识别，Google/B站 Cookie 不导出到 YouTube 请求 |
| Rust 桌面登录测试 | PASSED，包含上述真实原生用例，共 9 项通过，0 项忽略 |
| Clippy | PASSED，`desktop` 全 targets，`-D warnings` |
| Windows Debug 构建与启动 | PASSED，TypeScript / Vite 和 Windows Debug 原生构建通过；已重新启动独立预览，原生可访问性树确认主界面已加载 |
| macOS Intel / Apple Silicon、Linux 原生 | NOT_RUN，本次没有这些系统的实际运行环境 |
| 真实用户会话退出/重新登录 | NOT_RUN，本次不清除用户已有登录，清理行为由真实 WebView2 的合成隔离目录验证 |

合成 Cookie 用未来一小时的有效期检验跨窗口重开的持久化；不以应当随浏览器生命周期结束的会话 Cookie 来断言持久化。

## 回归命令

普通离线登录用例默认跳过需要本机 GUI/WebView2 的原生测试。本次在 Windows 明确执行全部登录用例：

```powershell
cargo test --manifest-path src-tauri/Cargo.toml --locked --features desktop --bin yingqu platform_login -- --include-ignored --nocapture --test-threads=1
cargo clippy --manifest-path src-tauri/Cargo.toml --locked --features desktop --all-targets -- -D warnings
npm run desktop:build -- --debug --config .local/captae-ui-delivery/tauri.preview.json -- --locked
```

单独执行原生回归：

```powershell
cargo test --manifest-path src-tauri/Cargo.toml --locked --features desktop --bin yingqu native_cookie_cleanup_preserves_scope_and_survives_reopen -- --ignored --nocapture --test-threads=1
```

原生操作依据：[Microsoft CookieManager](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2cookiemanager)、[WebView2 线程模型](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/threading-model)。不使用全局 `DeleteAllCookies`，不删除浏览器目录。保留用户原有工作区修改，不提交、推送或发布。


## 本地交付

独立预览为 `src-tauri/target/debug/yingqu.exe`，应用标识 `me.disign.yingqu.ui-preview`，窗口名“映取 UI 预览”。没有调用真实用户的“清除会话”或重新登录操作。测试浏览器目录与预览数据、正式应用数据均分离，现有手动 Cookie 和已保存登录沿用原存储。

当前环境的窗口前台激活未成功，截图也未能可靠显示目标窗口；没有继续发送界面输入。实际启动以进程路径及原生可访问性树为证据，本次清理行为以已执行的真实 WebView2 隔离回归为证据。
