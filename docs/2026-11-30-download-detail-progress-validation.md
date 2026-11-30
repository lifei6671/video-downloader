# 下载详情操作与蓝色扫光验证

## 本次调整

- 下载失败详情移除重复的灰色错误卡片；失败原因和账号恢复说明保留在当前失败步骤下，其余未执行步骤继续显示。旧记录缺少阶段历史时，在“失败阶段未记录”下保留失败原因与恢复提示，不虚构失败步骤。
- 顶部保留适用的平台账号设置、重试、复制来源及更多操作；终态任务直接显示移除图标，调用既有移除下载记录能力，不删除本地媒体文件。传输中不提供该移除入口。
- 下载记录首次展开，支持折叠、复制；错误正文使用既有错误色，时间仍为浅灰。
- 所选下载成功完成时收起下载详情，并保留退出动画；不切页、不切分类。手动查看已完成记录仍可展开，失败和取消不收起，其他下载完成不影响当前详情。素材库固定右栏不受此状态影响。
- 对照本地 Captae 的 `apps/desktop/src/parts/index.tsx` 中 `ProgressBar` 及 `apps/desktop/src/theme.css` 中 `.cp-progress` / `cp-sheen`：沿用 4px 灰色轨道、1500ms 横向渐变扫光及末尾停顿的行为。本项目用独立装饰层叠加 Radix blue-9 半透明蓝色扫光，保留原进度指示；未知进度不编造百分比，有实际字节后恢复真实进度。减少动态效果时静态显示。不引入依赖、不复制上游源码。

## 验证结果

- PASSED：`npm run build`，TypeScript 和 Vite。
- PASSED：`tests/detail-progress.browser.js`，1440×900、1280×800、1024×680；重复卡片移除、直接移除仅调用记录移除、账号页定位、旧失败记录无历史时原因保留、默认展开与复制、完成事件收起、手动重开已完成记录、无关任务完成及素材库选择保留、快速完成不重新弹出详情。
- PASSED：`tests/pending-download.browser.js`，三种尺寸；平台占位、耗时、蓝色扫光与原轨道并存、减少动态效果、首次实际字节切到50%真实进度、重试/失败/取消及计时器释放。
- PASSED：`tests/failure-detail.browser.js`，三种尺寸；完整失败步骤、当前轮失败位置、错误日志标红、输入校验与横向边界。
- PASSED：`tests/task-problem.browser.js`，三种尺寸；账号设置入口、同任务重试、失败持续可见，没有自动登录或浏览器下载兜底。
- PASSED：`tests/account-retry.browser.js`，手动 Cookie 和内置登录两种模拟路径；设置返回后重试原任务。
- PASSED：`npm run desktop:build -- --debug --config .local/captae-ui-delivery/tauri.preview.json -- --locked`，引擎检查、前端及 Windows Rust Debug 构建。保留既有构建警告。
- PASSED：启动 Windows 原生预览（独立标识 `me.disign.yingqu.ui-preview`）。在真实 WebView 窗口打开已有失败记录，确认无重复错误卡片、主操作区移除图标、完整步骤及默认展开的错误记录。预览保持运行，正式安装版未替换。
- PASSED：`git diff --check`。已有未提交修改均保留。
- NOT_RUN：真实平台下载、真实登录或 Cookie 修改、真实移除记录及 macOS；任务事件与认证重试的自动回归使用模拟 IPC，无需操作用户媒体或凭据。

未提交、未推送、未更新 PR、未发布。构建日志、浏览器结果、截图与预览进程信息位于 `.local/detail-progress/`。
