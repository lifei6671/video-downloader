# 输入区平台提示验证

日期：2026-11-29。参考用户截图及本地 Captae Composer 的左下角提示结构，使用本项目平台图标与现有颜色、字号和 Tooltip 独立实现；不引入依赖。

## 行为

- 输入区粘贴按钮右侧显示平台图标、平台及作品类型、当前保存规格说明，覆盖现有七个平台。
- 明确的视频链接显示“视频”，抖音 note 显示“图集”，抖音用户链接显示“主页”。不能从短链接确定内容时显示“作品”。
- 最清晰、1080p、720p、保持原格式及 MP3/AAC/FLAC 使用对应提示；已知图集固定提示保留原始文件，主页提示扫描后批量下载。
- 输入为空、不完整、未知站点或含多个链接时隐藏。识别仅用于本地提示，不调用解析或创建任务。
- 下载目录入口保留为图标按钮，设置和下载规格行为保留；长提示省略并用 Tooltip 显示全文，输入框通过 aria-describedby 关联状态提示。
- 切换视频号链接后忽略 Select 发出的无效空值，避免清除原有解析引擎；引擎标签明确来自当前有效值。

## 验证

| 检查 | 结果 |
| --- | --- |
| `node --test tests/share-link-hint.test.mjs` | PASS：3 项，覆盖七个平台、作品类型、规格提示及空/恶意后缀/认证 URL/多链接 |
| `composer-link-hint.browser.js` | PASS：1440×900、1280×800、1024×680；图标、类型、音频切换、目录入口、无自动请求、Tooltip 边界、引擎标签回切 |
| `download-preferences.browser.js` | PASS：三视口，剪贴板、自动入队、规格保存、作者草稿、任务日志回归 |
| `link-input.browser.js` | PASS：三视口，右键编辑、复制剪切粘贴、空剪贴板、键盘及迟到结果隔离 |
| TypeScript/Vite 与 Windows debug desktop 构建 | PASS |
| `git diff --check` | PASS |

Windows 已启动“映取 UI 预览”，PID 75276。可执行文件 `src-tauri/target/debug/yingqu.exe`，SHA256：`396966CEDE298BC8D08909E6CDB9EE30133611FF3FBBC8B8D49E30C6FD3ADB65`。原生进程响应，读取可访问性树确认输入、格式及解析引擎已加载；没有替用户输入真实链接或执行下载，平台提示的完整交互在浏览器合成 IPC 中验证。macOS 原生与真实平台请求 NOT_RUN。

截图与日志位于 `.local/captae-composer-hint/`。既有未提交工作保留，没有提交、推送或发布。
