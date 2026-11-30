# 剪贴板提示、保存规格与下载记录验证

日期：2026-11-29。实现参考本机 Captae 的 Composer、剪贴板建议与详情截图，交互独立实现，复用本项目 Radix 菜单、Tauri 剪贴板插件、原有队列及受控 FFmpeg 进程，不引入新依赖或独立转换队列。用户已明确同意本次包含音频与其他格式。

## 实现范围

- 下载页在应用前台且启用开关时监听受支持链接，以平台图标、链接、下载、忽略浮层提示；不自动填入或创建任务。忽略后同一剪贴板链接不重复提示。设置页、其它页面、隐藏或失焦时停止读取。支持作品及抖音作者主页，保留输入框中原有草稿。
- 输入区持久选择 MP4 最清晰、1080p、720p、MP3，以及子菜单 WebM、MKV、原始格式、AAC、FLAC。普通下载自动匹配源并入队；作者批次确认时固定偏好，图集统一使用原始文件。重复/替换确认及高级来源规格入口保留。
- 源选择保留小数帧率和码率排序。限分辨率按短边，不放大源；容器可直接兼容时保持或重封装，需要时编码。音频由已下载源提取，FLAC 不意味着恢复源中已损失的音质。暂存校验、转换进程取消、输出探测、原子文件提交及恢复沿用既有边界。
- 素材库增加音频筛选，同一详情内播放；S3/R2 容器校验和 Telegram 文档上传支持音频，输出标识在同步源字段中往返保留，纯远端音频可在原有按需读取后播放。
- 下载记录为当前任务的真实时间事件，倒序显示并支持复制，持久保留最近 256 条。包括解析、排队、开始传输、首次合并、保存格式处理及终态；失败/取消重新下载后保留原有效素材及本次尝试日志。旧记录没有日志时不伪造。
- 全局偏好修改不影响已创建任务。持久化失败不会提前触发自动下载；输出元数据与文件提交意图原子保存，恢复补记终态并清理 processing。

## 验证证据

| 检查 | 结果 |
| --- | --- |
| `npm run build` / Windows desktop build 内的 TypeScript 与 Vite 构建 | PASS |
| `cargo test --manifest-path src-tauri/Cargo.toml --locked --lib` | PASS：611 passed，0 failed，32 ignored |
| desktop feature 全 targets Clippy，`-D warnings` | PASS |
| `real_output_presets_audio_validation_and_cancellation --ignored` | PASS：真实 FFmpeg/FFprobe，9 规格、音轨/尺寸、无音轨错误、取消及文件校验 |
| `real_audio_output_commits_playable_file_history_and_backup_identity --ignored` | PASS：真实音频输出贯通队列、提交、播放路径、备份标识及重启 |
| 新增回归 | PASS：偏好合并/恢复、自动下载历史、配置失败注入、浮点规格、图集跨偏好去重、合并成功/失败日志、重下取消/失败日志、转换提交断点恢复、音频同步元数据往返与非法字段拒绝 |
| `download-preferences.browser.js` | PASS：1440×900、1280×800、1024×680；剪贴板去重/忽略/开关/草稿、规格保存/子菜单、自动入队、作者放弃/确认、真实历史 UI |
| `audio-material.browser.js` | PASS：音频筛选、本地和 path=null 纯远端音频内联播放、无视频帧不会误回退，关闭清理；浏览器使用合成 WAV，FFmpeg 测试另覆盖实际 MP3/AAC/FLAC |
| 既有 `captae-inspector-library`、`captae-overlay-menu`、`settings-reference` 浏览器脚本 | PASS：三种规定视口，详情、右键、卡片、设置及焦点回归 |
| `git diff --check` | PASS |
| Windows debug 原生构建及启动 | PASS：隔离标识 `me.disign.yingqu.ui-preview`，窗口“映取 UI 预览” |

Windows 可执行文件：`src-tauri/target/debug/yingqu.exe`。本次构建 SHA256：`9071B210D177C4DCEB5D10792BD690053C7C4D6F84195B3D0D6634A2681FE4AF`。启动时可访问性树确认存在主导航、保存格式菜单及“开始下载”；全屏应用影响原生截图，未以该截图宣称原生视觉验收通过。没有操作真实剪贴板或替用户执行平台下载、登录、远端写入。

本次日志、浏览器截图及审查目标位于忽略目录 `.local/captae-download-preferences/`。32 项跳过按各测试的环境/在线条件保留，不等于通过。真实平台各规格下载、真实远端音频上传恢复以及 macOS Intel/Apple Silicon 原生验收均为 NOT_RUN。没有提交、推送或发布；已安装的正式应用及其凭据未改动。


## 剪贴板浮层位置修正

用户反馈浮层被包在输入框内后，改为输入框外侧上方独立定位，与输入框左边缘对齐并保留 10px 间隔。显示、忽略或填入链接时不改变输入框高度与位置。现有 ResizeObserver 同时测量提示的独立锚点，将其真实高度纳入列表、详情和 Toast 避让计算；提示消失时释放空间。空列表的引导图标与标题按浮层真实高度上移，避免被浮层遮挡，收起后复位。

`download-preferences.browser.js` 在 1440×900、1280×800、1024×680 下通过：空列表及底部停靠两种布局，输入框尺寸和位置保持不变，浮层位于输入框外并保持间隔，窗口内边界与避让空间正确，空态标题不重叠且收起后复位，下载、填入、忽略和原有草稿行为保留。`composer-link-hint.browser.js` 三视口回归通过。TypeScript/Vite、Windows debug desktop 构建和差异检查通过；截图与日志位于 `.local/captae-clipboard-outside/`。

新版已启动“映取 UI 预览”，PID 76456，EXE SHA256：`347E81BE66076E0422A1AEA83A03EEB68FE5D2139BDD95BC173329925C756BB5`。原生窗口响应，输入区可访问性树正常；本次未操作真实剪贴板或执行平台下载，浮层几何与交互使用浏览器合成 IPC 验证，macOS 原生 NOT_RUN。没有提交、推送或发布。
