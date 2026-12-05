---
version: "4.3"
name: "映取"
description: "映取的中性灰工作区、深浅主题、内容层级与局部轻玻璃规范，后续 UI 开发必须遵守。"
theme: system
palette:
  white: "#ffffff"
  media-backdrop: "#202020"
  shadow-a3: "#0000000f"
  shadow-a4: "#00000017"
  shadow-a6: "#00000026"
  gray-1: "#fcfcfc"
  gray-2: "#f9f9f9"
  gray-3: "#f0f0f0"
  gray-4: "#e8e8e8"
  gray-5: "#e0e0e0"
  gray-6: "#d9d9d9"
  gray-7: "#cecece"
  gray-8: "#bbbbbb"
  gray-9: "#8d8d8d"
  gray-10: "#838383"
  gray-11: "#646464"
  gray-12: "#202020"
  gray-a3: "#0000000f"
  gray-a4: "#00000017"
  gray-a6: "#00000026"
  gray-a9: "#00000072"
  blue-3: "#e6f4fe"
  blue-7: "#8ec8f6"
  blue-9: "#0090ff"
  blue-10: "#0588f0"
  blue-11: "#0d74ce"
  blue-12: "#113264"
  jade-3: "#e6f7ed"
  jade-9: "#29a383"
  jade-11: "#208368"
  jade-12: "#1d3b31"
  amber-3: "#fff7c2"
  amber-9: "#ffc53d"
  amber-11: "#ab6400"
  amber-12: "#4f3422"
  red-3: "#feebec"
  red-4: "#ffdbdc"
  red-11: "#ce2c31"
  red-12: "#641723"
  slate-3: "#f0f0f3"
  slate-12: "#1c2024"
  indigo-3: "#edf2fe"
  indigo-12: "#1f2d5c"
  violet-3: "#f4f0fe"
  violet-12: "#2f265f"
  cyan-3: "#def7f9"
  cyan-12: "#0d3c48"
  orange-3: "#ffefd6"
  orange-12: "#582d1d"
palette-dark:
  gray-1: "#111111"
  gray-2: "#191919"
  gray-3: "#222222"
  gray-4: "#2a2a2a"
  gray-5: "#313131"
  gray-6: "#3a3a3a"
  gray-7: "#484848"
  gray-8: "#606060"
  gray-9: "#6e6e6e"
  gray-10: "#7b7b7b"
  gray-11: "#b4b4b4"
  gray-12: "#eeeeee"
  gray-a3: "#ffffff12"
  gray-a4: "#ffffff1b"
  gray-a6: "#ffffff2c"
  gray-a9: "#ffffff64"
  blue-3: "#0d2847"
  blue-7: "#205d9e"
  blue-9: "#0090ff"
  blue-10: "#3b9eff"
  blue-11: "#70b8ff"
  blue-12: "#c2e6ff"
  jade-3: "#0f2e22"
  jade-9: "#29a383"
  jade-11: "#1fd8a4"
  jade-12: "#adf0d4"
  amber-3: "#302008"
  amber-9: "#ffc53d"
  amber-11: "#ffca16"
  amber-12: "#ffe7b3"
  red-3: "#3b1219"
  red-4: "#500f1c"
  red-11: "#ff9592"
  red-12: "#ffd1d9"
  slate-3: "#212225"
  slate-12: "#edeef0"
  indigo-3: "#182449"
  indigo-12: "#d6e1ff"
  violet-3: "#291f43"
  violet-12: "#e2ddfe"
  cyan-3: "#082c36"
  cyan-12: "#b6ecf7"
  orange-3: "#331e0b"
  orange-12: "#ffe0c2"
colors-dark:
  switch-thumb: "{palette.gray-12}"
  background: "{palette.gray-1}"
  surface: "{palette.gray-2}"
  surface-raised: "{palette.gray-3}"
  surface-input: "{palette.gray-2}"
  sidebar: "{palette.gray-2}"
  accent-text-hover: "{palette.blue-11}"
  accent-text-on-control: "{palette.blue-11}"
  backdrop: "color-mix(in srgb, {palette.media-backdrop} 70%, transparent)"
colors:
  switch-thumb: "{palette.white}"
  background: "{palette.gray-2}"
  download-list-background: "color-mix(in srgb, {palette.gray-3} 60%, {colors.surface})"
  sidebar: "color-mix(in srgb, {palette.gray-3} 38%, {palette.gray-4})"
  sidebar-hover: "color-mix(in srgb, {palette.gray-a3} 76%, transparent)"
  sidebar-selected: "color-mix(in srgb, {palette.gray-a4} 72%, transparent)"
  surface: "{palette.white}"
  surface-raised: "{palette.white}"
  surface-input: "{palette.gray-1}"
  surface-subtle: "{palette.gray-2}"
  surface-control: "{palette.gray-3}"
  task-problem-selected-background: "{palette.gray-5}"
  settings-group: "color-mix(in srgb, {palette.gray-3} 80%, {colors.surface})"
  surface-hover: "{palette.gray-4}"
  surface-pressed: "{palette.gray-5}"
  surface-selected: "{palette.gray-5}"
  primary: "{palette.gray-12}"
  primary-hover: "color-mix(in srgb, {palette.gray-12} 88%, {palette.gray-11})"
  primary-pressed: "{palette.gray-12}"
  on-primary: "{palette.gray-1}"
  primary-text: "{palette.blue-11}"
  accent: "{palette.blue-9}"
  accent-text: "{palette.blue-11}"
  accent-text-hover: "{palette.blue-12}"
  accent-text-on-control: "{palette.blue-12}"
  primary-tint: "{palette.blue-3}"
  on-surface: "{palette.gray-12}"
  on-surface-secondary: "{palette.gray-11}"
  on-surface-muted: "{palette.gray-11}"
  on-selected: "{palette.gray-12}"
  on-disabled: "{palette.gray-9}"
  border: "{palette.gray-6}"
  border-input: "{palette.gray-7}"
  border-strong: "{palette.gray-8}"
  focus-ring: "{palette.blue-11}"
  success: "{palette.jade-11}"
  success-bg: "{palette.jade-3}"
  success-text: "{palette.jade-12}"
  warning: "{palette.amber-11}"
  warning-bg: "{palette.amber-3}"
  warning-text: "{palette.amber-12}"
  error: "{palette.red-11}"
  error-bg: "{palette.red-3}"
  error-hover: "{palette.red-4}"
  error-text: "{palette.red-12}"
  info-bg: "{palette.blue-3}"
  info-text: "{palette.blue-12}"
  progress-track: "{palette.gray-4}"
  progress-value: "{palette.blue-9}"
  progress-glass-background: "color-mix(in srgb, {colors.surface-raised} 78%, transparent)"
  progress-delete-glass-background: "color-mix(in srgb, {colors.surface-raised} 50%, transparent)"
  glass: "color-mix(in srgb, {colors.surface-raised} 68%, transparent)"
  glass-main: "color-mix(in srgb, {colors.background} 74%, transparent)"
  glass-strong: "color-mix(in srgb, {colors.surface-raised} 82%, transparent)"
  glass-edge: "color-mix(in srgb, {colors.surface-raised} 95%, transparent)"
  toast-bg: "color-mix(in srgb, {palette.media-backdrop} 82%, transparent)"
  toast-description: "color-mix(in srgb, {palette.white} 60%, transparent)"
  toast-edge: "color-mix(in srgb, {palette.white} 14%, transparent)"
  toast-action-bg: "color-mix(in srgb, {palette.white} 14%, transparent)"
  toast-action-hover: "color-mix(in srgb, {palette.white} 24%, transparent)"
  media-placeholder: "{palette.gray-3}"
  scrollbar-thumb: "{palette.gray-7}"
  scrollbar-thumb-hover: "{palette.gray-12}"
  backdrop: "color-mix(in srgb, {palette.gray-9} 50%, transparent)"
typography:
  font-family: '"Alibaba PuHuiTi 3.0", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
  font-mono: 'ui-monospace, "SFMono-Regular", Consolas, monospace'
  title-page: { fontSize: 16px, fontWeight: 600, lineHeight: 24px }
  title-empty: { fontSize: 20px, fontWeight: 600, lineHeight: 28px }
  title-section: { fontSize: 14px, fontWeight: 600, lineHeight: 20px }
  title-card: { fontSize: 14px, fontWeight: 600, lineHeight: 20px }
  body: { fontSize: 14px, fontWeight: 400, lineHeight: 22px }
  body-emphasis: { fontSize: 14px, fontWeight: 600, lineHeight: 22px }
  label: { fontSize: 14px, fontWeight: 500, lineHeight: 20px }
  button: { fontSize: 12px, fontWeight: 500, lineHeight: 18px }
  caption: { fontSize: 12px, fontWeight: 400, lineHeight: 18px }
  telemetry: { fontSize: 12px, fontWeight: 500, lineHeight: 18px }
spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 20px
  xl: 24px
  xxl: 32px
  section: 32px
  sidebar-width: 244px
  sidebar-compact-width: 56px
  sidebar-brand-height: 48px
  sidebar-nav-height: 30px
  settings-dialog-width: 1120px
  settings-dialog-height: 840px
  settings-dialog-windows-height: 820px
  settings-dialog-header-height: 64px
  settings-navigation-width: 232px
  settings-navigation-narrow-width: 208px
  settings-row-height: 68px
  settings-row-padding: 14px
  settings-row-gap: 24px
  windows-titlebar-height: 32px
  macos-titlebar-height: 40px
  macos-traffic-lights-position: { x: 14px, y: 22px }
  macos-traffic-lights-reserved-width: 78px
  windows-caption-button-width: 46px
  content-padding: 24px
  content-padding-compact: 16px
  content-max: none
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  2xl: 20px
  card: 14px
  full: 9999px
borders:
  width: 0.5px
  focus-width: 2px
  focus-offset: 2px
materials:
  glass-blur: 24px
  glass-saturate: 1.8
  shadow-card: "0 1px 2px {palette.shadow-a3}"
  shadow-float: "0 4px 12px -2px {palette.shadow-a3}, 0 18px 44px -16px {palette.shadow-a6}"
  shadow-toast: "inset 0 .5px 0 {colors.toast-edge}, 0 12px 30px -10px color-mix(in srgb, {palette.media-backdrop} 40%, transparent)"
  shadow-menu: "0 8px 24px {palette.shadow-a3}, 0 2px 6px {palette.shadow-a4}"
  shadow-task-menu: "0 12px 32px {palette.shadow-a3}, 0 4px 12px {palette.shadow-a4}"
  shadow-selected-row: "0 4px 14px -6px {palette.shadow-a6}, 0 1px 3px {palette.shadow-a3}"
  shadow-dialog: "0 24px 70px -16px {palette.shadow-a6}, 0 8px 20px -8px {palette.shadow-a4}"
motion:
  duration: 250ms
  easing: ease-out
  removal-duration: 220ms
  detail-swap-duration: 120ms
  detail-transition-duration: 250ms
components:
  app-shell: { brandHeight: 64px, brandIconSize: 28px, headerMinHeight: 60px, headerPaddingBlock: 8px, workspaceInset: 8px, workspaceRounded: "{rounded.lg}" }
  segmented: { height: 32px, padding: 4px, rounded: "{rounded.md}", selectedBackground: "{colors.surface}", selectedText: "{colors.on-surface}" }
  workspace-detail: { width: 344px, width-medium: 316px, viewportGap: 12px, libraryGap: 8px, padding: 10px, rounded: "{rounded.xl}", coverRatio: "16 / 9", sectionGap: 16px, actionSize: 32px, actionIconSize: 18px, actionStroke: 1.75, coverActionSize: 36px }
  download-row: { minHeight: 88px, coverWidth: 120px, coverHeight: 68px, gap: 14px, padding: 10px, rowGap: 8px, pendingIconSize: 24px, pendingBarHeight: 4px, pendingSweepDuration: 1500ms, rounded: "{rounded.card}" }
  workspace-filter: { width: 224px, padding: 12px, gap: 12px, sourceMinHeight: 40px, platformIconSize: 18px, rounded: "{rounded.2xl}" }
  download-composer: { inputHeight: 42px, padding: 12px, gap: 8px, bottomInset: 16px, listGap: 16px, rounded: "{rounded.2xl}" }
  settings-group: { rounded: 14px, paddingInline: 16px, background: "{colors.settings-group}" }
  settings-control: { minHeight: 34px, rounded: 10px, background: "{colors.surface}", borderWidth: "{borders.width}" }
  settings-switch: { width: 34px, height: 20px, thumbSize: 16px, thumbColor: "{colors.switch-thumb}", thumbColorChecked: "{colors.on-primary}", padding: 2px, backgroundChecked: "{colors.primary}", backgroundUnchecked: "{palette.gray-6}" }
  slider: { height: 32px, verticalMinHeight: 160px, trackHeight: 8px, thumbSize: 20px, rounded: "{rounded.full}" }
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button}"
    rounded: "{rounded.full}"
    height: 32px
    paddingInline: "{spacing.sm}"
  button-secondary:
    backgroundColor: "{colors.surface-control}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    height: 32px
  button-ghost:
    backgroundColor: transparent
    textColor: "{colors.on-surface-secondary}"
    rounded: "{rounded.md}"
    height: 32px
  button-small: { height: 28px, rounded: "{rounded.sm}" }
  button-icon: { width: 32px, height: 32px, iconSize: 16px }
  button-multiline: { minHeight: 56px, padding: "{spacing.xs}" }
  input-default:
    height: 32px
    backgroundColor: "{colors.surface-input}"
    textColor: "{colors.on-surface}"
    borderColor: "{colors.border-input}"
    rounded: "{rounded.md}"
  input-compact: { height: 28px }
  share-input: { rows: 2, height: 42px, lineHeight: 20px, padding: "{spacing.xs}" }
  card: { rounded: "{rounded.lg}", padding: "{spacing.md}" }
  task-list: { rounded: 0px, rowGap: 4px, backgroundColor: "{colors.surface}", hoverBackgroundColor: "{colors.surface-subtle}" }
  task-feed: { minColumnWidth: 260px, columnGap: 16px, rowGap: 20px, coverRatio: "3 / 4", titleLines: 1, padding: 0px, infoHeight: 92px, infoPaddingInline: 4px, rounded: "{rounded.md}", mediaRounded: "{rounded.md}", actionSize: 32px, feedbackHeight: 18px }
  filename-variables: { columns: 4, gap: 8px, buttonHeight: 48px, previewLineHeight: 28px }
  platform-account-tab: { iconSize: 16px, statusDotSize: 6px, statusPeriod: 1800ms, minOpacity: 0.45 }
  navigation: { height: 40px, rounded: "{rounded.md}", iconSize: 16px }
  chip-neutral: { height: 24px, rounded: "{rounded.full}" }
  preview: { rounded: "{rounded.md}", formatsMaxHeight: 196px, formatMinHeight: 56px }
  task-toolbar: { minHeight: 56px, statusHeight: 32px, platformHeight: 40px, searchWidth: 240px, gap: 12px }
  task-row:
    minHeight: 80px
    coverSize: 56px
    statusWidth: 88px
    actionWidth: 80px
    gap: "{spacing.sm}"
    paddingBlock: "{spacing.xs}"
    paddingInline: "{spacing.md}"
    rounded: "{rounded.md}"
  progress: { height: 4px, rounded: "{rounded.full}", circularSize: 64px, circularTrackWidth: 4px }
  task-problem: { padding: 10px, gap: 10px, rounded: "{rounded.lg}", iconSize: 16px, controlSize: 28px, actionHeight: 30px, actionRounded: "{rounded.full}" }
  task-menu: { minWidth: 224px, maxWidth: 320px, itemHeight: 34px, padding: 6px, rounded: "{rounded.2xl}", itemRounded: 9px, iconSize: 18px }
  sidebar-toggle: { width: 28px, height: 24px, rounded: "{rounded.sm}" }
  tooltip-layer: { zIndex: 80, windowsTopInset: 40px }
  menu-layer: { zIndex: 70, windowsTopInset: 40px }
  menu: { minWidth: 192px, itemHeight: 32px, padding: "{spacing.xxs}", rounded: "{rounded.xl}" }
  dialog: { width: 480px, maxHeight: 85dvh, viewportGap: 16px, padding: "{spacing.lg}", rounded: "{rounded.2xl}" }
  toast: { width: 356px, viewportOffset: 24px, settingsOffset: 20px, settingsInlineInset: 24px, minHeight: 36px, paddingBlock: 8px, paddingInline: 14px, paddingEnd: 8px, gap: 10px, rounded: "{rounded.lg}", titleLineHeight: 20px, descriptionLineHeight: 18px, blur: 20px, saturate: 1.6, actionHeight: 26px, actionRounded: "{rounded.md}", closeSize: 24px, closeInset: 8px, titleLines: 1, descriptionLines: 1, loadingIconSize: 16px }
  transcript-dialog: { width: 720px, maxHeight: 85dvh }
  update-dialog: { width: 640px, maxHeight: 85dvh }
  task-media-dialog: { fallbackWidth: 920px, fallbackHeight: 520px, viewportInset: 96px, frameWidth: 2px, minHeight: 300px, minPaneWidth: 168px, detailsWidth: "clamp(260px, 26vw, 320px)", minVideoWidth: 280px, minVideoHeight: 160px, dotSize: 6px, dotHitSize: 24px, dotFooterHeight: 38px, albumTransitionDuration: 180ms }
  stream-playback-dialog: { viewportWidth: 90vw, viewportHeight: 90dvh, aspect: "16 / 9", detailsWidth: "clamp(296px, 40%, 460px)" }
  cover-dialog: { maxWidth: 90vw, maxHeight: 90dvh }
  avatar: { size: 32px, compactSize: 24px }
  album-thumbnail: { width: 40px, height: 48px }
  settings: { navigationWidth: 184px, navigationWidth-compact: 160px, gap: "{spacing.xl}", groupRounded: "{rounded.card}", groupPaddingInline: 16px, rowMinHeight: 56px, rowPaddingBlock: 12px, rowGap: 8px }
  about: { maxWidth: 1040px }
  scrollbar: { size: 6px, contentGap: 12px, aboutOuterGap: 4px }
---

# 映取桌面客户端设计规范

> 版本 4.2，2026-11-30。本规范定义映取桌面客户端的视觉与交互语言。基准视口 1440 × 900，验证范围另记。布局、信息优先级、交互与状态反馈共同构成设计，不能只更换配色。
>
> 顶部 YAML 是唯一视觉 token 来源，正文规定用途与组件行为。[设计取舍](docs/2026-11-29-ui-design-rationale.md)说明原则与页面适配，[UI 迁移方案](docs/2026-11-29-ui-migration-plan.md)保留初期规划。当前行为以本规范、专项契约和源码为准，旧原型及历史验收不作为回退目标。
> 本文件是前端实现与后续维护的唯一视觉规范，包含应用页面的布局、组件规格、媒体交互和有效业务规则。顶部 YAML 定义唯一视觉令牌，正文解释用途；数值如有冲突，先修正文档再实施。本版已应用到 React/shadcn 界面，下载器调整见 [验证记录](docs/task-ui-v4-validation.md)，知识库进度见第 12 节，上一版记录见 [视觉重构验证记录](docs/visual-redesign-validation.md)。

当前主导航为“下载、已下载、素材库”，设置通过独立弹窗打开。“已下载”保留本机下载与同步资产列表；“素材库”用于显式收藏的学习素材、笔记和创作工作。两者分别保留筛选、选中项及详情状态。

## 1. 设计方向与执行规则

### 1.1 必须呈现的风格

采用统一的**中性灰白工作区、近黑主动作、局部轻玻璃、封面优先、主从详情与行式设置**。视觉焦点是用户的真实作品，不是彩色控件或装饰背景。文中的白色、浅灰和近黑描述对应浅色模式；深色模式按 YAML 的 `palette-dark` 与 `colors-dark` 映射，保持同一布局、层级和交互。

1. 不透明灰侧栏包围浅灰内嵌工作区，白色内容卡片与详情区只通过留白、细线及轻投影分层。
2. 主动作使用近黑实底；蓝色只表示链接、焦点、进度及控件的选择标记。导航选中与普通列表选择使用中性描边，不把整行染蓝。
3. 顶栏、底部输入和悬浮菜单可使用轻玻璃；列表、卡片、详情正文和设置表单必须不透明。
4. 标题与作者保持清晰，技术参数降低一级。状态用小图标和短句，不在标题旁或封面角落堆彩色状态徽标。
5. 下载是过程工作区；素材库是成果浏览区。两者采用相同详情骨架，不复制成两套任务数据。
6. 只呈现可工作的能力，所有动作有反馈；长错误、缺失资源、未知数值和只在远端的素材均需有明确表现。

### 1.2 产品范围与实现边界

使用映取品牌、shadcn/ui、Radix、Lucide、现有本地字体及 12/14/16/20px 字号体系。优先复用已安装的组件与资源；视觉调整不自动引入字体、组件库、动效库或新业务能力。第三方依赖所需的许可与来源声明完整保留。

Windows 使用应用自绘的 32px 标题栏，背景与侧栏一致，不显示系统标题栏。左侧提供28×24px侧栏图标按钮及拖动区域，背景与悬停只覆盖按钮，不铺满标题栏左角，双击切换最大化；右侧使用 46×32px 的最小化、最大化/还原及关闭按钮，支持键盘、可见焦点与 Tooltip。关闭沿用隐藏到托盘，启动和启动失败界面同样保留窗口操作。macOS 使用 40px 融合标题栏，保留系统装饰与原生红黄绿按钮，不绘制替代按钮；原生按钮距左14px、在栏内垂直居中，网页左侧预留78px，之后放置侧栏折叠按钮与拖动区域，双击缩放窗口。两平台页面可用高度扣除各自标题栏；设置、流式播放、菜单与 Tooltip 同步避让，启动和失败页也保留窗口操作。

保留当前七个平台、作者批量下载与主页、图集及 Live Photo、视频播放、文案提取、远端备份同步、运行依赖和更新能力。本次明确授权下载时的容器处理及 MP3/AAC/FLAC 音频输出；独立转换任务、剪辑、字幕制作、AI 助手、浏览器插件、自动分类、直播和暂停续传仍不由视觉参考自动引入。后端能力范围以当前源码和专项技术契约为准。

### 1.3 后续开发必须遵守

- 开始 UI 任务前读本文件相关章节；新组件先复用 `src/components/ui/`，保持统一的基础组件、焦点与键盘语义。
- 样式从 YAML 经 `src/style.css` 的语义变量集中映射；页面不能另写色板、阴影、圆角、字号和断点。
- 原有业务语义保留，因迁移明确改变的页面归属按本版执行。不能为了统一外观改动取消、删除、凭据隔离和文件提交保障。
- 发现 YAML 与正文不一致，先修订规范后实施；不在文件末尾追加另一套覆盖规则。未实现页面可以分阶段迁移，交付时说明具体范围。
- 第 11 节的阻断项是验收条件。旧截图、旧 CSS 和旧验收不能证明新实现符合本版。
不新增平台内容搜索、作者批量采集、播放列表、直播、转码、暂停、断点续传、账号注册、付费套餐、云同步、开放 API。MCP 仅提供本机已收录素材访问，权限见素材库及 MCP 专项契约。作者昵称进入的是本地记录搜索；视频优先在应用内播放，不支持时调用系统默认播放器。

## 2. 设计 token 与组件语言

### 2.1 颜色角色

所有界面色来自 YAML 的 Radix Colors light sRGB 色阶及其透明混合。gray 提供中性底，blue 是唯一交互强调色，jade/amber/red 只表达成功、等待/注意、失败/危险。色值核对 [Radix 源码](https://github.com/radix-ui/colors/blob/main/src/light.ts)，阶次用途遵循 [官方说明](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale)。

| 用途 | token | 使用规则 |
| --- | --- | --- |
| 主背景 / 侧栏 | `background` / `sidebar` | gray-2 / gray-3与gray-4混合，均不透明，不加米黄或蓝灰染色 |
| 卡片 / 详情正文 | `surface` / `surface-raised` | 白色，内容不做磨砂 |
| 设置凹面 / 分段底 | `surface-control` | gray-3，不用彩色大底块 |
| 悬停 / 按下 / 选中 | `surface-hover` / `surface-pressed` / `surface-selected` | 灰阶状态反馈；导航使用中性凹面，素材卡片悬停使用 surface-hover，选中使用更深的 surface-selected |
| 主按钮 | `primary` / `on-primary` | gray-12 / gray-1，近黑胶囊，不用蓝色实心主按钮 |
| 链接 | `accent-text` / `accent-text-hover` | blue-11 / blue-12；不能用亮蓝承载大段正文 |
| 下载进度 / 选择标记 | `progress-value` / `accent` | blue-9；与形状和文字共同表达 |
| 焦点 | `focus-ring` | blue-11，独立 2px 轮廓，不能被选中态替代 |
| 标题 / 正文 / 辅助 | `on-surface` / `on-surface-secondary` | gray-12 / gray-11，不为低权重正文降低到不可读灰阶 |
| 分隔 / 输入边界 / 强边界 | `border` / `border-input` / `border-strong` | gray-6 / 7 / 8，宽度 0.5px |
| 成功 / 注意 / 失败图标 | `success` / `warning` / `error` | jade-11 / amber-11 / red-11，仅小图标，不铺大底 |
| 状态文字 | `success-text` / `warning-text` / `error-text` | 对应第12阶；浅灰状态行上的小号文字不能沿用对比不足的第11阶 |
| 弹窗遮罩 | `backdrop` | gray-9 50% 透明混合，保持中性灰，不做黑幕或背景染色 |

普通正文及按钮文字在实际背景上至少 4.5:1；承载文字的状态凹面使用对应第 12 阶文字并复核对比。blue-11 链接只用于白色/gray-2 等已核对背景；较深控件底使用 `accent-text-on-control` 的 blue-12。玻璃后方内容不可控时，文字区域使用足够实色衬底，不能用透明混合承诺固定对比。状态底色 token 仅供确需单独识别的内联提示，不作为整卡、整行或整个设置分组底色。禁用态必须保留可理解的控件边界和名称。

媒体像素、品牌图标、二维码不重新着色。应用来源标签使用中性文字，不为每个平台添加不同强调色。文件命名预览恢复七种Radix变量高亮：platform为jade、user_name为amber、user_id为slate、link_id为indigo、content为violet、current_time为cyan、quality为orange；统一使用第3阶背景和第12阶文字，普通文本不着色，Tooltip保留变量标识。这些颜色仅区分命名变量，不扩展到页面装饰。

### 2.2 排版、间距与形状

| 层级 | 大小 | 用途 |
| --- | --- | --- |
| 页面 | 16px / 600 | 顶栏标题，行高 24px |
| 空态 | 20px / 600 | 空下载标题，行高 28px；侧栏品牌采用 16px |
| 内容 | 14px / 400、500、600 | 正文、标签、任务和素材标题、分区标题，行高按 YAML |
| 辅助 | 12px / 400、500 | 元数据、数值、按钮、Tooltip、必要说明，行高 18px |

继续使用本地阿里巴巴普惠体 3.0 与系统字体回退；不加载远程字体、不用衬线和斜体。标题通过字重和间距建立层级，禁止为每种状态新增字号。进度、速度、时长、计数使用 `tabular-nums`，不滚动或跳动数字。

间距只用 4/8/12/16/20/24/32px；组件存在明确测量值时使用对应专用 token。对齐以标题基线、封面边缘、输入边缘和操作中心为基准，禁止用随意负 margin 修补所有行。长标题最多两行，详情保留全文；不把作者/错误挤成无法理解的碎片。

| 元素 | 圆角用途 |
| --- | --- |
| 普通小控件 / 输入 | 8px，紧凑控件可 6px |
| 主区面板 / 设置分组 | 12px |
| 下载条目 / 素材卡片 | 14px |
| 右侧详情 / 菜单 | 16px |
| 底部输入外壳 / Dialog | 20px |
| 主要动作 | 胶囊；不把所有次级按钮都做成圆形 |
| M2 单任务、并发、历史管理 | 保留队列、重试、取消和文件操作，见第 5、6 节；不再把已实现操作当作未来按钮 |
| 紧凑密度、固定 9:16 小封面 | 改为本版大媒体舞台与 80px 连续任务行，所有源图保持自然比例 |
| 行尾全部平铺、取消更多菜单 | 由本次要求覆盖为高频直达和整行右键菜单，执行条件与副作用不变 |
| ToggleGroup 并发选择 | 当前使用 Select，默认 2、可设 1–3；不恢复旧控件要求 |
| 双平台文案、独立已完成导航 | 导航按第 3.1 节；已完成仍在下载任务内，平台范围见 1.2 |
| 本地封面与视频同目录保存 | 新封面只存现有 SQLite 缓存；显式保存封面仍可用，见第 7 节 |
| 历史二次确认删除 | 单条移除与本地文件删除均直接执行；取消、重复下载及批量清理保留各自确认 |
| 黑色滚动条悬停、旧阴影与多档字号 | 统一使用本版 Radix、材质与三档字号令牌 |

嵌套圆角按外圆角减内边距计算并落到已有 token，例如素材卡片 14px 配 6px 内边距与 8px 媒体圆角。所有结构线 0.5px，禁止边框与默认 ring 重复叠线；图标统一 Lucide，普通 16px、1.75–2px 笔画，备份图标保留第 12 节专用尺寸。

### 2.3 材质、阴影与动效

| 区域 | 必须使用的材质 |
| --- | --- |
| 侧栏、工作区底 | 实色 sidebar / background |
| 下载行、素材卡片、右侧详情、设置、正文 | 不透明 surface；设置凹面用 surface-control |
| 内容从下方滚过的顶栏 | glass-main，可用 24px blur / 1.8 saturate |
| 底部输入、悬浮菜单/下拉 | glass-strong；0.5px 亮边，受控轻投影 |
| Tooltip、Dialog 正文 | 实色，优先保证文字清晰；Tooltip 用深色 gray-12；Toast按6.3使用深色半透明材质 |
| 窗口外壳 | Windows 自绘不透明标题栏，macOS 保留原生装饰；不使用透明窗口或仿系统红黄绿按钮 |

Tooltip 通过 Portal 显示，沿用统一层级和窗口碰撞检测；两平台标题栏均预留顶部避让。长文本按可用宽度换行，整体高度不得超过可用区域。正文从顶部开始，在内部独立滚动，开头与末尾均可读取；外层保留箭头，不用外层裁切代替正文滚动。短提示保持单行，键盘聚焦与鼠标悬停使用同一套边界规则。

同一个浮层只有一层 blur；不得为列表每项或每个按钮生成模糊层，不给 `backdrop-filter`、阴影或滤镜做动画。系统要求减少透明度或渲染环境不支持时，直接用相应实色，保持尺寸、焦点和信息层级。不以无法验证的玻璃效果作为布局正确的前提。

普通表单和列表无阴影；下载/素材卡片只可用 `shadow-card`，右侧详情可用 `shadow-float`，菜单及 Dialog 使用各自 token。卡片不悬浮抬升、不按压缩小、不用彩色左线或发光描边。

切页、筛选、键盘选中、数字和进度默认即时。鼠标切换详情最多 120ms 透明度，键盘直接切换；必要浮层显隐采用 250ms ease-out。成功删除仍可用现有 220ms 收起，失败不退场；减少动态效果时直接呈现最终布局。真实Spinner可运行，平台账号配置状态点按8.3采用呼吸反馈；仅正式下载前的准备进度允许按4.1展示扫光；禁止其它常驻装饰循环、扫光和呼吸。动画只解释状态变化，不延迟动作或掩盖布局问题。

### 2.4 CSS 语义映射

| CSS 变量 | YAML 来源 |
| --- | --- |
| `--background` / `--foreground` | `colors.background` / `colors.on-surface` |
| `--card` / `--card-foreground` | `colors.surface` / `colors.on-surface` |
| `--popover` / `--popover-foreground` | `colors.surface-raised` / `colors.on-surface` |
| `--primary` / `--primary-foreground` | `colors.primary` / `colors.on-primary`，仅主按钮等近黑动作 |
| `--primary-text` / `--link` | `colors.accent-text`，蓝色可读链接 |
| `--accent` / `--accent-foreground` | `colors.surface-selected` / `colors.on-surface`，保留 shadcn 中性选中语义 |
| `--interaction-accent` | `colors.accent`，与 shadcn 的 `--accent` 区分 |
| `--secondary` / `--secondary-foreground` | `colors.surface-control` / `colors.on-surface` |
| `--muted` / `--muted-foreground` | `colors.surface-control` / `colors.on-surface-muted` |
| `--border` / `--input` / `--ring` | `colors.border` / `colors.border-input` / `colors.focus-ring` |
| `--success` / `--warning` / `--destructive` | `colors.success` / `colors.warning` / `colors.error` |
| `--progress-track` / `--progress-value` | `colors.progress-track` / `colors.progress-value`，不能继续指向近黑 primary |
| `--glass` / `--glass-main` / `--glass-strong` | 同名 `colors` token |
| `--sidebar` / `--sidebar-foreground` / `--sidebar-accent` | `colors.sidebar` / `colors.on-surface` / `colors.surface-selected` |

其他状态底、媒体占位、遮罩和滚动条同名映射；字体、半径、尺寸及断点集中映射至对应 YAML 项。`@theme inline` 仍只连接语义变量。将旧 indigo/slate 体系迁为 gray/blue 时检查链接、进度和备份图标，禁止全局把 `--primary` 改黑后让所有进度也变黑。

### 2.5 表面、内容与动作的组合规则

同一页面先用区域留白和对齐区分导航、内容与操作，再使用表面、细线和必要投影补充层级。表面承担明确角色，不能为每段内容增加卡片外壳。已有圆角、边界和阴影必须取自 YAML，不另定局部数值。

| 场景 | 组合规则 |
| --- | --- |
| 普通内容 | 不透明底、正文与辅助文字层级；同组内容保持共同基线，不叠加装饰性渐变 |
| 悬停、选中、焦点 | 悬停提供即时反馈，选中使用稳定灰阶底与边界，键盘焦点独立可见；三者不能互相替代 |
| 选中且失败 | 保留行选中边界与投影；内嵌错误区使用 `task-problem-selected-background`，仍可分辨内外两层 |
| 进行中 | 显示真实阶段与已知进度；准备扫光叠加在原轨道上，不用动画伪造完成比例 |
| 失败与恢复 | 原因与可行操作相邻且持续可见；步骤标明失败位置及未执行环节，错误记录使用错误文字色 |
| 短暂反馈 | Toast只确认结果或提供即时入口，长内容截断；完整错误保留在原任务，不能由Toast代替 |

每个操作区只有一个视觉主动作，其余按使用频率采用中性次级或图标按钮。危险动作使用明确名称和可访问提示，不通过红色大底与正常流程争夺注意力。对可恢复失败给出与实际原因匹配的入口，不承诺登录必能修复所有失败。

封面与正文来自真实作品；未知封面显示平台关联的中性占位，未知值如实表达，不用演示数据或装饰图代替。标题、正文、作者与技术属性各司其职：标题建立识别，正文使用较小灰字，平台与格式降低权重，长内部 ID 不进入主要阅读路径。

新增或调整页面时，必须检查长标题、空态、加载、失败、选中与焦点并存、仅远端资源和窄窗口。切换页面、筛选、视图及详情不应丢失输入、滚动和已确认选择。需要玻璃材质时同时验证实色回退；浏览器结果不能代替原生窗口与各操作系统的验收。

## 3. 外壳与响应式

### 3.1 导航与区域

下载、已下载与素材库位于侧栏上部，设置和关于软件固定在底部。中部显示真实正在解析、排队和下载的任务；点击任务切至下载并定位。侧栏品牌、搜索入口、导航计数、运行中任务构成完整层级，不保留旧页面的扁平菜单。无 AI、插件、预设、上手清单占位。侧栏内边距为顶部6px、右侧10px、底部10px、左侧12px；品牌区高48px，内部按顶部2px、水平8px、底部14px留白，品牌文字16px/700。导航行高30px、行间1px，左右9px内边距，16px细线图标与文字间隔10px；默认文字400，选中500，选中和悬停采用sidebar专属浅中性token，状态即时反馈。品牌返回下载，Ctrl/Cmd+K 定位已下载搜索。侧栏展开宽度固定244px，不随视口断点缩窄；用户可主动收起至56px。外层宽度以250ms ease-out过渡，内部内容保持244px，通过裁切呈现，避免挤压文字；中途反向切换从当前宽度继续，减少动态效果时立即切换。图标模式保留可访问名称、Tooltip、导航及进行中任务入口。

主区是浅灰内嵌面板，边距 8px、圆角 12px、0.5px 边界；Windows 自绘标题栏下的主区顶部不再重复留 8px。顶栏高 60px：下载分类直接跟随标题，素材类型分段直接跟随已下载标题和总数，搜索、平台筛选、视图及同步操作在右侧。不得再把分类、平台、列表工具拆成三层横条。

下载详情是选中记录后打开的非模态浮层，默认不选中首条、不占用列表或顶栏宽度。下载分类分别保存所选记录；切换 Tab 只显示该分类主动选中的详情，未选择时不展示。关闭或 Escape 清除当前分类选择；任务移出分类或被移除时清除对应选择，不自动选中其他记录。浮层位于顶栏下方，距内容区顶部及侧边12px，白底、细边界、圆角16px和轻投影；随内容自然收缩，长内容在卡内滚动。下载浮层必须为底部输入及其错误提示让出实际高度。右上角提供32px正圆毛玻璃关闭按钮，点击关闭或普通Escape收起；菜单和模态弹窗先处理自己的Escape，输入法组合态的Escape只取消候选。展开、收起采用250ms ease-out淡入淡出，减少动态效果时立即切换。

已下载详情固定在内容区右栏，独立占用宽度，不覆盖列表或卡片，不使用浮层投影、关闭按钮或左右换位；Escape不收起右栏。列表与详情分别滚动，列表滚动条与右栏分隔线之间保留 `libraryGap` 留白。首次进入默认展示按完成时间排序的最新视频；只有图片或音频时回退到最新素材，远端独立记录缺少下载时间时沿用已有顺序，不编造时间。用户选择后跨筛选、模式和页面切换保留；选中项移除后重新选择有效素材。空库右栏显示空状态。

右键及Shift+F10只打开目标菜单，不改变选中记录；左键或Enter/Space选择记录。点击空白、工具栏、搜索和切换焦点均保留所选详情，筛选只改变列表结果。下载浮层关闭时保留已转移到外部控件的焦点；退出动画期间禁用指针、键盘和辅助技术访问，快速重新选中可中断收起。

### 3.2 三个视口

| 应用内容视口 | 1440 × 900 | 1280 × 800 | 1024 × 680 |
| --- | --- | --- | --- |
| 应用侧栏 | 244px | 244px | 244px |
| 列表边距 | 22px | 22px | 22px |
| 下载详情浮层 / 已下载固定右栏 | 344px | 316px | 316px |
| 素材卡片 | 约3列 | 约2列 | 真实剩余宽度自适应 |
| 设置面板分类栏 | 232px | 232px | 208px |

窄视口下载仍使用非模态详情浮层，已下载保留固定右栏；侧栏保留文字导航。素材卡片保持最小260px宽、横向16px和纵向20px间距，按扣除详情右栏后的真实可用宽度计算，不硬塞固定列数。

右键与更多菜单复用同一Radix基础控件：glass-strong半透明底，24px模糊，0.5px灰边界、20px圆角、shadow-task-menu；内边距6px，行高至少34px、圆角9px，18px灰色细线图标。通过0.5px分隔线组织文件定位、链接、媒体/备份与移除操作；真正删除才使用危险色。菜单层级70，高于Windows标题栏60，顶部按标题栏高度加8px避让（Windows 40px、macOS 48px），其余边缘至少8px；长菜单在可用高度内滚动。保留方向键、Enter、Escape和右键/Shift+F10。

### 3.3 滚动和焦点

- 下载/已下载的工具栏固定，列表和详情各自一个滚动区。底部输入浮在列表上，列表底部必须预留实际输入区高度加 16px；最后一条和焦点不能被遮挡。
- 设置分类与右侧分类头固定，只有表单内容滚动。长平台/空间 Tabs 允许自身横向滚动，页面不横向溢出。
- Sheet 和 Dialog 的头部及操作固定，只滚动正文；Escape 关闭，焦点回到所选项，入口消失时回相邻可见项或列表。
- 默认滚动条 6px，普通 gray-7、悬停 gray-12；原生行为和触控板手势保留。内容与滚动条保持 12px，焦点轮廓留空间。

## 4. 页面 A：下载

### 4.1 分类与信息层级

下载分类为“进行中、已完成、失败、已取消、同步中、同步失败”。进行中、失败和已取消列表按提交下载的先后从上到下排列，同一批次按队列序号排序，后提交的追加在下方；重试重新入队后按本次提交位置排列。已完成按实际完成时间倒序，最近完成的在上方，同一时间按任务插入序号倒序稳定排列；旧记录缺少完成时间时回退到创建时间。同步分类和素材库的同步筛选按持久化的同步入队时间、序号排列，进度刷新、状态更新和重启不改变已有任务的相对顺序。同步分类是当前备份空间内已完成下载的附加视图：待上传、传输、自动重试和待确认归入同步中，阻断错误归入同步失败；保留原下载状态及已完成记录，不生成任务副本，不纳入没有下载记录的远端独立素材。列表状态、计数、搜索、平台与时间筛选共用同一条件，保留原有同步重试和取消入口。窄窗口的分类条移到工具栏第二行，按钮不压缩或遮挡。

清理按钮仅移除当前分类及当前搜索、平台、时间筛选范围内可移除的下载记录。确认时展示分类和数量，提交打开确认框时的明确记录集合；空集合不可退回全量清理。进行中只清理其中的失败记录，活跃下载和预览保留；清理不删除本地文件或云端备份。

下载工具栏复用素材库的筛选浮层、灰阶状态、平台图标及计数排版，不再使用简单平台下拉。平台数量应用当前状态分类、搜索与时间条件，排除平台自身条件；包含未挂载的有效记录，不计已移除项。时间按下载提交时间（没有时用任务创建时间）及本地自然日筛选，选项与素材库一致；不显示素材同步复选框。平台和时间可重置，搜索保持原有清空入口，键盘与窗口碰撞规则沿用共享组件。


上述下载分类中，失败记录同时出现在“进行中”和“失败”，两处使用同一任务及真实失败状态，不自动重试或清理。其余终态按原分类展示；平台筛选与搜索独立。进行中包括解析、待确认、排队、下载和失败记录；侧栏活动数量不计单纯 ready 预览。下载完成、失败或取消不自动切换当前页面及分类；所选下载成功完成时自动收起下载详情，失败或取消保留详情。素材库固定右栏不受影响，已完成记录仍可手动打开详情；只有用户切换分类、显式定位或点击通知操作时才导航。全局队列位置不随筛选变化。计数以符合筛选的全部记录计算，不以已挂载条数计算。

下载行采用独立白色横向条目：120 × 68px垂直居中封面、弹性信息、右侧操作；内边距10px、列间距14px、条目间距8px、圆角14px，最小高88px，错误和规格可自然增高。第一层为14px/600单行标题，全文由Tooltip及详情保留；第二层为12px作者、平台和规格；第三层为状态、实际字节与下载时间。已完成行右下提供“在文件夹中显示”，右上只留更多操作；播放、文案、封面与备份仍在既有菜单中。已知时长或图集数量放在封面右下，未知不编造。未选中使用gray-5的0.5px边界且无阴影；选中使用gray-8边界、gray-3底和shadow-selected-row，与浮层关联，禁止标题旁状态Badge、整行饱和色和渐变。

正式传输前的解析、自动准备、排队和零字节连接阶段使用同一准备行：标题显示来源 URL，不显示内部任务 UUID；长链接单行省略，Tooltip 保留完整 URL。封面尚不可用时使用 surface-control 占位，居中显示对应平台图标，次行仅保留平台名称和图标。阶段文字旁显示一位小数的秒数，按本轮解析/下载请求时间计时，重试重新计时，不能沿用早先预览的耗时。下方使用4px不确定进度条。准备进度保留灰色轨道及原有进度指示，独立叠加 Radix blue-9 的半透明渐变扫光，不替换或隐藏进度条、不编造百分比。扫光使用既有1500ms周期，约前75%横向移动、末尾停顿；减少动态效果时静态展示。出现真实下载字节后切回作品标题、正常元数据与实际进度；失败、取消和退出准备状态后移除扫光和计时。手动解析后尚未提交下载的 ready 状态保留原有下载入口。准备阶段的取消沿用既有取消动作，不把取消按钮伪装成暂停功能。

下载列表底色使用download-list-background，以比顶栏更深的中性灰区分白色条目。清理历史图标按实际绘制边界校正SVG视口，保持图形在正圆按钮内居中。

### 4.2 输入与提交

应用启动时链接输入框保持为空，不把历史预览链接回填为输入草稿；历史已解析任务仍保留，可从原任务的下载入口继续提交。当前会话用户输入及显式粘贴、剪贴板提示填入继续按原行为处理。进行中列表的待下载动作采用与取消、删除相同的正圆纯图标按钮，保留可访问名称、Tooltip 与下载反馈。

底部输入区使用 20px 圆角、12px 内边距及 glass-strong，复用 `ShareLinkInput` 的 42px 文本区；动作行放置粘贴、目录、保存规格、现有引擎选择和下载按钮。Enter 开始下载、Shift+Enter 换行、输入法 Enter 不提交。前台所有页面每800ms检查剪贴板；仅识别受支持链接，不保存原始剪贴板内容，设置关闭监听后立即停止。下载页识别结果仍在输入框外侧上方呈现平台图标、链接、下载和忽略，与输入框左边缘对齐、间隔10px，不扩大或移动输入框。列表、下载详情和Toast避让包含浮层高度。非下载页使用带“下载”操作的Toast，点击后进入下载并使用完整链接创建任务，不覆盖输入草稿。两种提示共享候选与去重状态；下载页不重复弹Toast，切页时待处理候选切换呈现方式。相同链接忽略后不反复提示。提示15秒自动收起，下载页浮层悬停、聚焦、窗口失焦时暂停；Toast沿用Sonner定时与交互暂停。

输入框识别到受支持平台链接后，在粘贴按钮右侧显示平台图标、平台及作品类型和当前保存规格提示，复用中性文字及 12px 字号，不加卡片背景或边框。短链接在解析前使用“作品”，不猜测视频或图集；作者主页说明批量扫描，已知图集说明保留原始文件，音频及限清晰度提示随保存规格更新。空输入不展示。非空但未知、未完成或多链接时，显示中性灰色“链接不完整或暂不支持”及 warning 图标，禁用下载按钮；Enter 仍进入校验并提示错误，保留输入和当前任务，不创建/取消任何任务。前端识别是提交的前置条件，Rust 创建入口独立校验受支持链接；作者主页、分享文案、已支持的短链接继续可用。本地识别不触发网络解析或下载；长提示省略并用 Tooltip 补全，输入框通过描述关联该提示。识别后下载目录入口保留为图标按钮。

解析时锁定输入、粘贴和重复提交，错误保留输入。点击下载后解析作品、按提交时规格偏好自动选源并入队；保留封面、标题、作者、大小、目录及必要警告，重复作品仅按平台和作品 ID 判断，展示已有与本次规格，只提供覆盖和取消；覆盖沿用原记录，进行中的作品禁止重复入队。不使用自动倒计时，不展示暂停、调序或立即插队按钮。

原后台/立即下载收敛成一个“下载”主动作，继续沿用 FIFO，成功接受后可继续输入下一条。完成事件只更新对应任务，不清空新输入、不强制切页。保持重复/替换确认，失败/取消时保留或恢复原有效记录；具体身份与文件行为沿用 `download-identity` 和迁移方案。

作者主页链接沿用现有扫描、停止、继续/重置、全量/增量及批次恢复。只保留一个近黑推荐主动作，其他动作用中性次级或文本按钮；通过动作名称区分全量与增量，不沿用紫/绿/蓝/琥珀多色实心按钮。

### 4.3 任务详情

完成任务的“在素材库查看”位于预览下方主操作区，与文件夹定位及更多菜单同排；窄详情允许次要按钮文本省略并由Tooltip提供完整含义，不把多组图标挤成两排。来源文本打开系统浏览器，复制链接保留在更多菜单并反馈成功。完成文件分区为“已保存为”，未完成为“会保存为”：左侧使用40×50px纸张形文件图标、0.5px边界、浅白灰渐变及轻投影；左下角是12px等宽格式色标，图标提供格式可访问名称，不叠加线框视频符号。格式色标按现有Radix视频、网页容器、音频和图集色系区分。右侧首行14px/600格式，第二行12px路径和大小，长路径省略并由Tooltip提供完整值，大小保持可见；不用中点分隔。“下载记录”默认展开，展示当前任务持久化的真实事件日志，按时间倒序显示时分秒及事件，标题附数量与靠右独立复制按钮。记录使用12px常规正文、1.55行高、无额外行距、8px上下及10px左右内边距；时间列58px，使用等宽字体与较浅中性色，正文使用次要文字色，保留长链接和路径换行。显示和复制共用原生路径前缀的展示转换，实际文件路径不变。没有日志的旧任务显示“暂无下载记录”，不按同作品的其他任务编造次数或历史。通用元数据位于“信息”，作者及ID继续保留。解析失败与已提交下载失败分别显示“解析失败”和“下载失败”。

详情的“备份与同步”仅在当前空间已配置、启用且全局同步开启时显示；未连接完成时隐藏。下载任务和远端素材共用该区块，保留当前反馈与重试能力，并展示当前空间、当前素材已有的操作历史，按真实操作发起时间倒序排列，并展示该操作当前结果；缺少时间如实显示未知。历史读取已有持久记录，不补造阶段事件，不混入其他空间或素材；完整日期通过Tooltip标明“发起于”。关闭功能只隐藏展示，不清理已有历史。

详情为不透明白色面板、16px 圆角、12px 内边距与 `shadow-float`。从上到下：16:9 封面预览、完整标题与作者、状态允许的操作、当前步骤、规格/文件信息、持续错误。分节间距 16px，标题14px/600；可折叠非核心信息，错误和恢复动作不可默认折叠。

“信息”中的来源、格式、分辨率、时长、大小、下载时间、发布时间和位置共用12px/20px属性网格。分辨率显示实际宽 × 高；音频不显示分辨率。发布时间位于网格内，已知时间保留秒，日期采用与下载时间一致的年月日格式；只有日期时不补造时分秒，缺失或无效时不生成行。旧预览/媒体说明仍使用原有发布时间呈现。“位置”显示去除原生前缀的所在文件夹，不附视频文件名；图集保留自身目录。目录可换行，完整文件目标由Tooltip补充。点击或Enter通过任务/素材ID在原生文件管理器中定位原始文件；不能把展示目录当作文件操作参数，也不因文件已移动或仅在远端而自动恢复下载。缺文件禁用操作，尚未保存和仅远端分别保留明确状态。

步骤始终展示读取作品信息、选择下载规格、等待下载、下载文件、整理下载文件、放进素材库的完整流程。以实际 `ResolveProgress`、任务状态及最近一次 reading 之后的历史判断当前阶段；保留的上一轮元数据、合并/处理记录不能证明本轮已成功。已完成步骤使用勾选，失败当前步骤使用 warning 叹号、正常文字与灰色原因，后续未开始步骤灰显；取消和正在取消保持独立反馈。格式与目标目录在已知时展示，未知媒体属性不补造。旧任务缺少失败阶段证据时明确说明阶段未记录，不猜测发生于下载或整理阶段。下载记录按真实时间倒序，只有 failed 记录的消息使用 error 红色，时间仍为灰色；复制内容保留原错误文案。新任务在开始解析前记录已验证来源链接；不为旧任务补造过去事件。

完成节点使用近黑图标和文字，当前节点使用蓝色。失败和取消保留完整流程，当前阶段以本轮状态和历史为准；缺少历史时，已产生下载字节可证明进入传输，其余无法确认的阶段不猜测；`canceling`优先显示“正在取消”，回收确认后才显示“已取消”。Telegram排队且无作品信息时从“等待解析”开始，信息与规格不能提前勾选。

### 4.4 规格与进度

规格使用现有真实格式列表及稳定 ID，14px 主要尺寸、12px 编码/大小；选择用单选标记与必要蓝色弱强调，长列表最高 196px 后滚动。未知尺寸、总量和速度保持未知，估计大小明确标“约”；下载重新提取后规格失效明确失败，不自动降级。

输入区的“保存成”菜单持久化 MP4 最清晰、1080p、720p、MP3；“其他格式”子菜单提供 WebM 最清晰、MKV 最清晰、保持原来的格式、AAC、FLAC。自动匹配源规格，在清晰度上限内先选择最高分辨率，再比较目标编码、容器兼容性、帧率和码率；同分辨率下 MP4 优先 H.264/AAC，WebM 优先兼容的视频编码与 Opus/Vorbis，MKV 与原格式保留各自质量策略。不得为避免转码而自动降低分辨率。按短边限制清晰度并保留纵向比例，不放大小尺寸内容；用户不再逐条选择源格式。来源规格仍可在待下载详情的折叠区查看与调整。主列表不铺开格式按钮。作者批次的视频在确认入队时固定当前偏好；图集保留原始文件。

线性进度4px，使用 `progress-value` 蓝色。只有核心完成文件及数据库提交才100%，其他最多99%。合并时显示阶段和已接收字节；处理保存格式时显示 Spinner 及“正在处理保存格式”，两者均不继续显示下载百分比、速度或下载 ETA。取消期间显示正在取消，核心确认资源回收后才进入已取消分类。

## 5. 页面 B：已下载

列表和卡片标题均单行省略，保留全文Tooltip。卡片时间使用今天、昨天或月日的紧凑格式，Tooltip及详情仍保留完整下载时间。来源链接放在详情“信息”的来源行，不在标题与信息区重复展示。平台筛选在浮层中直接单选，选中即时更新结果，不再嵌套一层下拉框；同步筛选、重置、Esc关闭及焦点返回继续保留。

筛选后标题计数显示“匹配数 / 总数 项”。搜索、平台、类型或同步条件导致空结果时提供“清除筛选和搜索”，恢复后焦点回搜索；真正空库提供“去下载”，聚焦链接输入。Ctrl/Cmd+F查找当前下载或素材页，Ctrl/Cmd+K进入素材搜索；设置及媒体弹窗打开时不跳出当前弹层。

列表上下键移动，卡片左右键及按实际列数的上下键移动并选中相邻项；本地、远端、右键菜单关闭后的行焦点遵循同一规则。嵌套按钮、输入与菜单保留自己的方向键行为，不冒充系统文件操作或增加多选/转换功能。

右侧预览为可播放的本地与远端视频提供左下圆形播放入口，采用半透明毛玻璃；点击后直接在同一预览区播放，保留原会话的进度、按需读取和错误反馈。详情操作区的图标按钮为32px正圆，封面播放为36px正圆；时长仅在已知时显示。保留封面查看/导出、原文件操作、文案和备份入口。卡片恢复迁移前的右上播放、左上完成/同步状态、标题、作者与规格时间信息。

本地与远端卡片在平台名称前复用筛选区的中性平台图标，图标与名称同行居中对齐；不替换或隐藏原有本机/云端状态。

素材卡片的封面和标题均选择该素材并更新固定右栏详情，不自动播放。封面右上角的播放按钮继续执行播放，右键只打开菜单。列表封面及作者主页的原有媒体入口保持各自行为。

素材筛选汇总平台、时间和同步状态，平台使用中性单色品牌图标并显示实际项数；不新增运行依赖。平台计数先应用搜索、素材类型、时间和同步条件，再排除平台自身条件形成可选项计数。只显示有数据或当前已选的平台。时间选项为任何时间、今天、近7天、近30天，按本地自然日及已知下载完成时间判断；远端没有可确认时间时只在任何时间展示，不用发布时间或当前时间代填。支持重置、Esc关闭筛选及焦点返回。

已完成且本地文件缺失的下载记录，在右键和更多菜单提供“重新下载”；仅在有可恢复作品来源时显示。点击后回到下载页，优先使用该作品的规范链接，沿用当前保存格式重新解析并入队，复用该作品缺失副本的原任务 ID 和历史位置；成功后更新原记录及完成时间，不另增一条已完成任务。新文件使用当前下载目录，保留旧目录中的剩余文件和原有云端备份；失败或取消恢复原缺失记录。解析、粘贴、作者扫描及该记录操作进行中禁用重复提交；失败沿用下载页的持续错误反馈。文件仍存在、任务未完成或没有作品来源时不显示该入口。

已下载行与卡片的右键及更多菜单提供“从已下载移除”，仅持久化本机的已下载可见性，不删除下载记录、本地文件、封面、文案或远端备份，不影响原有同步。成功后更新列表、数量和右侧选择，失败时保留原项并给出错误反馈。下载页仍能查看同一记录；显式点击“在已下载查看”会重新加入并定位。新的下载记录正常进入已下载，不被旧记录的隐藏标记排除。不要把这个入口接到“从下载列表移除”或文件删除命令。

### 5.1 数据边界与工具栏

仅展示已完成下载及现有空间同步素材，保留只在远端、本机缺失、上传/恢复中及冲突的真实状态。失败/取消下载不进入已下载；重下载进行中不能抹掉先前成功版本。优先按 `asset_id` 合并本机与远端，无资产 ID 的旧记录按任务 ID 保留，不按标题猜测去重。

工具栏为标题与数量、搜索、平台/时间/同步筛选和列表/卡片切换；平台控件选中为中性底。保留音频筛选以展示新音频输出，不加入网页、标签或独立转换筛选。保留 `yingqu.task-view` 的 `list/feed` 偏好，两种视图共用数据、操作和选中项。切页保留筛选、分页和滚动，继续使用有界渐进加载。

### 5.2 卡片与列表

| 模式 | 必须遵守的结构 |
| --- | --- |
| 卡片 | 保留迁移前结构：3:4竖封面，最小260px，横向16px/纵向20px间距；固定92px信息区、单行标题、作者/平台、规格/大小/时间和反馈，封面保留原状态及右上动作，封面8px圆角、无6px外内边距 |
| 列表 | 56×56px封面、弹性信息、88px必要状态、80px高频操作，12px列间距；常规最小80px，异常可扩高。表面实色，无每行大阴影，hover/选择用中性灰 |

封面缩略图允许 `object-fit: cover` 裁切，预览/播放必须 `contain` 完整显示。卡片右下时长或图片数使用中性可读覆盖层，不与同步图标或动作叠放；无封面使用等尺寸占位，不显示假播放标记。

单击卡片封面、条目空白或标题选中并更新右侧详情；双击卡片封面或详情预览，视频打开播放弹窗，图集打开图集弹窗。详情封面播放按钮保留原地播放；打开弹窗时停止原地播放。行内作者和其他按钮不冒泡为播放。保留迁移前仅封面图片的轻微悬停缩放及减少动态效果支持，不缩放或抬升整张卡片。卡片封面不继承通用按钮的按压位移及悬停底色切换；双击打开媒体弹窗时，封面节点、图片源及位置保持稳定。

### 5.3 素材详情与操作

沿用下载详情的白色骨架：预览、标题/作者、主要操作、素材信息、文案与备份。只展示已有字段，缺值不联网补装饰。视频详情仅保留封面上的可见播放按钮，操作区不重复提供播放按钮。详情内原地播放、图集和流式播放复用现有媒体会话，不在每张卡里挂播放器；切换详情、离开页面、下载浮层收起、失效/删除或打开弹窗播放器均停止并清除原地视频源，避免两个会话同时播放；文案复用已有 Dialog，不复制一套编辑器。

播放/查看图集为高频入口；封面、作者、文案、文件夹、链接及备份操作保留。信息分区使用250ms ease-out高度过渡，退出时立即不可交互，展开中的实际内容增长不受固定测量高度裁切；减少动态效果时立即展开或收起。素材详情的图集、链接、文件夹、文案及移除、删除图标采用相同正圆尺寸、边框、图标线宽与悬停效果；移除已下载与删除为独立直达操作。备份成功标记位于预览左上角，使用半透明毛玻璃，不占操作行。次要能力保留在右键菜单中，支持 Shift+F10 和菜单键。

只有已下载且当前可用的视频能播放/新提取文案。已有文案即使文件缺失也能查看；远端恢复、在线播放、释放空间及删除遵守现有权限。无法播放的素材不显示可用播放状态。

图集详情的大图与缩略图共用图片右键菜单，“另存为”和“删除”均作用于右键目标图片；删除仅移除本地当前图片及对应实况视频，不改写云端图集清单，最后一张删除后保留下载记录。剩余图片按原始成员索引读取，不重命名其他文件。

备份与同步按实际操作记录展示选择渠道、读取本地文件、传输、发布及完成等阶段。步骤区只展示最新操作，同一阶段合并为最新状态，重试回到前一阶段时后续阶段不标记完成；完整历史保留失败、重试、取消记录。真实失败动作与错误文字标红；Telegram 限流和账号冷却使用中性等待状态，当前步骤说明自动继续，历史记录写明当时的等待要求，不把旧秒数呈现为实时倒计时。隐藏原“已备份至”概述。旧数据只有状态快照时明确标注历史状态，不推测未记录的步骤。

### 5.4 清理与删除

素材详情的“删除本地视频／图集／副本”只作用于本机文件。当前空间成员复用“释放本机空间”的可用条件与远端完整性校验，未备份或仍有未同步修改时不可删除；保留云端副本及下载记录。普通本地素材沿用本地删除。云端删除仅通过独立的“从当前同步库删除”入口执行，视频与图集使用同一语义。

图集大图、缩略图及查看弹窗中的单张删除遵守同一保护：当前启用空间的成员在后端验证远端完整副本和未同步修改，等待备份或等待重试时禁用删除；另存为继续可用。普通本地图集、停用空间及非当前空间成员保留本地单张删除能力，不改变云端清单。

下载记录与已下载可以独立隐藏。下载进行中及已取消的行尾不展示更多菜单，保留右键操作并直接展示删除图标；进行中删除先停止工作并等待资源释放，再移除任务，不留已取消副本。替换下载取消恢复的原文件与已完成记录保留。已取消的重试图标沿用其他任务的正圆操作样式。已下载移除只改变已下载展示，下载记录和本地文件保留；清理下载记录的范围遵循下载分类与筛选规则。

“移除记录”“删除本地视频/图集”“释放本机空间”“从当前同步库删除”分别保留原执行条件、确认规则、权限和失败反馈，不改成“移到废纸篓”。单条移除及现有本地删除不因换外观新增确认；取消、批量清理及远端删除遵守已有流程。删除成功才收起，失败保持原项和可读错误。选中项消失后聚焦相邻项或列表，不跳搜索框。

## 6. 状态、错误与反馈

### 6.1 状态表达

不扩展持久 `Task.status`；取消中、合并中、缺文件及同步是附加维度。

| 核心数据 | 归属 | 表现 |
| --- | --- | --- |
| parsing | 下载/进行中 | 当前解析步骤、小型Spinner、取消 |
| ready | 下载/进行中 | 待下载、真实预览与规格、下载主动作 |
| queued | 下载/进行中 | 等待中与全局队列位置，不显示下载速度 |
| downloading | 下载/进行中 | 实测进度；合并时替换为阶段文字 |
| completed | 下载/已完成及已下载 | 最终结果及实际文件能力 |
| failed | 下载/失败 | 小红色图标、错误短句及下一步动作 |
| canceled | 下载/已取消 | 中性图标与已取消，提供适用的重试/移除 |
| canceling | 下载/原分类 | 正在取消、入口禁用，等待核心确认 |
| file_missing | 已下载/完成结果 | 文件已移动或删除，收回失效文件动作 |
| backup operation | 已下载 | 独立同步短句和图标，不覆盖下载最终结果 |

状态放在信息区底部的中性浅凹面或反馈行，小图标加12px文字，下一步动作靠右。禁止标题旁彩色Badge、卡片大面积语义底、以纯色点替代状态文字。下载完成与备份完成分开表达；等待重试、重连和清理均按当前真实阶段显示。

### 6.2 错误表达

任务行保留错误摘要，详情持续展示完整脱敏原因和可行的下一步。错误不能只存在 Tooltip 或 Toast。表单错误紧邻字段并用 `aria-invalid`、说明关联；操作失败保留输入、旧有效结果和重试机会。

复用 `errorText()`。只有明确认证证据才提供对应平台登录；网络错误可手动重试，依赖错误定位运行依赖，写入错误定位下载目录。一般403不推断Cookie过期，未知原因不编造作品被删除、磁盘已满或自动断点恢复。

详情标题使用 14px 半粗文字，正文独立置于其下，使用 12px 次级灰色文字并保留换行。抖音标题隐藏尾部话题和提及，正文保留完整原文；不修改存储标题与文件命名。旧记录沿用已有文案，不虚构缺失正文。详情图标使用 18px、1.75 线宽的中性灰轮廓，保留圆形按钮和原有操作。

### 6.3 Toast、加载与键盘

Toast复用Sonner的队列、定时、更新、滑动关闭及动效，默认底部居中，宽356px、边缘24px，下载页按实际底部输入区高度向上避让。使用unstyled深色提示条：中性深灰82%半透明底、20px模糊与1.6饱和度、0.5px浅边界和12px圆角；标题14px白字，说明12px白色60%透明度，右侧操作按钮为半透明灰底、最小26px高、8px圆角。普通及成功/错误/警告/信息通知不显示前置图标，加载中保留16px Spinner。保留24px关闭入口，置于右上角外侧8px，仅悬停或键盘聚焦时显示，始终支持键盘关闭。标题和说明各保留一行，超长部分使用省略号，不在Toast内滚动；完整文本与操作数据保留，操作按钮始终可见。减少透明度时改为不透明灰底，减少动态效果时停用过渡。下载完成显示“查看”，定位同一素材并在固定右栏展示详情。只反馈一次，历史恢复不重播成功/错误，通知不挤动页面。设置打开时，同一通知队列挂载到设置弹窗内部，底部留 20px、左右各至少 24px；关闭设置时移回主界面，保持通知剩余时长与操作，不遮挡弹窗边框。

输入、按钮、菜单覆盖默认/hover/selected/focus-visible/disabled/busy。Spinner与动作名对应真实请求，重复提交禁用，快请求不闪烁布局。Skeleton不带虚构作者、大小和百分比。

任务资源等待复用原客户端控制：等待中只占用当前操作，保留取消等待，重复点击合并，任务版本变化或退出停止等待。重试时隐藏上次错误，新的失败才恢复新错误，不把等待当失败Toast反复提示。

键盘顺序按导航、工具栏、内容及操作排列。Tabs支持方向键，菜单支持方向键/Enter/Space/Escape。图标按钮必须有可访问名称和Tooltip；Tooltip用Radix碰撞避让、最大可用宽高及必要滚动，层级80高于Windows标题栏60，标题栏顶部避让为Windows 40px、macOS 48px，不溢出窗口，不使用原生title。模态Dialog限定焦点；详情浮层不限定焦点，关闭返回有效入口。保留复制粘贴、文本选择和触控板正常滚动。整个应用（含启动页、侧栏、列表、详情、设置和 Portal 弹层）禁用滚动边界的弹性回弹与滚动串联；统一使用 `overscroll-behavior: none`，不拦截正常滚轮、触控板或键盘滚动。

## 7. 媒体、封面与作者资料

### 7.1 封面读取、预览、保存和复制

下载详情与素材条目共用 `VideoCover` 的行为；视频封面来自平台，Telegram 新下载原始视频通过现有 FFmpeg 从前 30 秒抽取非近黑 JPEG，失败保留占位。抖音以原有封面为基准，只有实际尺寸更大、静态且画面高度一致的候选才替换，保留原始图片字节；候选不可用或无法确认时沿用基准，详见 vendor/UPSTREAM.md。缺少封面不影响视频成功，不补处理历史记录。图集以实际图片预览，沿用 `GalleryImage` 的受控读取。

新下载视频封面字节只存现有 SQLite 缓存，不自动放入视频目录；旧同目录封面保持原样。优先读取已有本地/数据库字节；前端使用现有受控 API 与 Blob URL，共享进行中的读取和已加载图片，页面切换与筛选不重复读取。缓存按任务及图片来源标识，来源或缓存时间变化后重新加载；普通进度修订不清空封面。保留最多 128 张、64 MiB 未使用的近期图片，仍显示的图片不提前回收；淘汰或任务移除并结束退出动画后释放 Blob URL，失败读取不永久缓存。不要为媒体舞台另建远程图片代理或下载逻辑。

下载详情点击可用封面打开“封面预览”Dialog，最大 90vw × 90dvh，自然比例，清晰图可键盘聚焦。素材库点击封面打开左媒体、右详情的任务弹窗。任务缩略图和可用的封面大图右键菜单保留“保存封面/另存为…”和“复制封面”。媒体播放或图集浏览时，右侧详情提供同一组封面操作。无图片、加载失败或保存/复制中按原条件禁用，图像可用性变化时关闭下载详情的失效预览；任务详情弹窗保持可用，封面不可用时展示占位。保留系统保存对话框、取消不报成功及失败反馈。

保存封面是用户显式导出图片，与自动缓存不同；复制使用已有像素读取及原生剪贴板接口，不改变下载。图集原图依旧按整套独立目录保存、全套校验与不覆盖提交后才完成。移除最后一个同作品任务/预览时，按现有同事务引用规则清空封面/头像 BLOB，保留解析文字元数据与别名；不删除旧旁路文件。



### 7.2 作者与频道

使用已有 `AuthorInfo`、shadcn Avatar 与 `author_profile`：显示真实昵称/账号名和缓存头像，缺头像回退首字符或中性占位；旧记录可用 `author`，不自动联网补全。详情与任务行优先显示真实昵称，其次为账号名或旧记录中的 author，不将内部作者 ID 当成昵称，也不在详情展示长 ID。缺少可用名称时显示“作者未知”，Telegram 沿用频道名称回退。头像沿用 compact 尺寸，长名称省略并提供全文。作者主页的获赞数量与粉丝数统一按万、千万、亿展示，未知值省略，真实零值保留。

抖音、TikTok、YouTube、小红书保留各自已确认的作者 ID/handle 语义，昵称不统一添加 `@`。Telegram 优先显示 SDK 确认的频道名称，保留稳定频道 ID 作为搜索身份并在任务详情和频道主页展示；历史资料缺失时显示已有名称或公开用户名，否则为“Telegram 频道”，不以 ID 代替名称，不猜个人发帖者或频道头像。昵称只有在可匹配身份时作为本地作者主页入口，详见 [作者资料契约](docs/author-profile.md)；头像失败不影响作品解析/下载。



### 7.3 图集、缓存和流式浏览

- 图集任务详情沿用完整比例预览、可操作缩略图、当前序号、原图/高清来源和已知尺寸。任务详情的圆点覆盖在媒体舞台底部，单项省略圆点。圆点支持点击和键盘，活动项可见。图片按实际比例完整显示。使用圆点或滚轮切换普通图片时，下一张加载完成后淡出上一张。开启减少动态效果时直接切换。实况项播放清单中的原始视频，默认静音循环并保留原生控件。切换或关闭立即暂停并解除源，读取或播放失败保持可见。图片原图优先、高清次选，仅原图候选缺失或 HTTP 404/410 时使用高清。网络、身份或风控错误继续按现有错误处理，保留原格式。
- 普通图集打开后以约 3 秒间隔自动翻页，末张回到首张。媒体区纵向滚轮仍可手动翻页，每次连续手势移动一张，首末张停在当前图集。普通视频播放停在当前视频。横向滚动与缩放手势保留，右侧滚轮滚动详情。
- `cache_hit` 仅表示解析缓存，不表示已下载；元数据和图片缓存不等于可复用媒体地址。恢复沿用当前核心和开发文档，已提交中断任务按既有队列恢复，不能在 UI 中另建自动重试；显式取消仍为 canceled。

- 作者头像、昵称、ID 和频道语义见第 7 节；Cookie 自动读取警告与封面错误不能覆盖真正的任务状态。

素材库与作者主页中，可播放或查看的作品右键菜单提供“流式播放”。弹窗在窗口宽、高各 90% 的范围内取最大的 16:9 尺寸。左侧是媒体舞台，右侧详情随作品更新并可独立滚动，宽度按 YAML 限制。视频循环播放，图集以约 3 秒间隔淡入淡出并循环，手动滚轮和圆点继续可用。媒体区纵向滚轮沿当前筛选顺序切换作品，跳过不可播放或查看的条目，到列表首尾时停留。图集先逐张翻阅，在末张继续下滚或首张继续上滚时切换作品。下滚进入图集时从首张开始，上滚进入时从末张开始。视频和图片等比完整显示。切换前预载下一条本机视频，远端备份在选中后读取。加载、切图与跨作品切换共用同一个弹窗尺寸。跨作品切换时，上一页保留画面和详情，下一页就绪后，两页的媒体与详情作为整体沿同一方向滑动。加载、过渡和随后短暂停留期间合并滚轮输入，开启减少动态效果时就绪后直接替换画面。弹窗底色按媒体区和详情区固定分开，各自与滑动内容的底色一致。右上角的封面操作、最大化和关闭等大对齐。最大化填满应用内容区，可还原固定 16:9 尺寸。关闭后焦点回到发起播放的列表项。

### 7.4 媒体 Dialog 与播放生命周期

封面、播放视频和查看图集打开同一个任务详情 Dialog。左侧为媒体舞台，右侧依次显示作者头像、作品标题、发布时间和任务信息，详情独立滚动。普通播放和流式播放均在右侧显示发布时间，有具体时间时按本机时区显示到秒，只有日期时保留日期，缺少数据时省略。弹窗每侧预留至少 48px，右侧详情宽度随视口保持在 260–320px。解码后，左侧舞台按当前媒体比例确定尺寸。窗口能容纳原始宽高、详情和控件时，画面以原尺寸显示。空间不足时按可用宽高等比例缩小。极小媒体居中，舞台和详情按 YAML 保留必要的控件空间。图集在打开时以全组最宽和最高的尺寸确定固定舞台，空间不足时等比缩小，切换或淡化保持两栏尺寸。缺失尺寸的旧记录先读取图片再展示，无法测量时使用备用尺寸。封面详情沿用备用尺寸。点可播放的视频封面或播放按钮，均打开同一弹窗并自动播放。可恢复副本沿用同一播放流程，在弹窗中加载后自动播放。暂停时可点击媒体中央的播放按钮或使用原生控制栏。待下载或不可播放的任务显示可用封面或占位。没有对应下载任务的备份记录也使用左媒体、右详情的布局，显示备份保留的作品信息。播放使用 HTML `<video>`，支持播放/暂停、拖动进度、音量及浏览器提供的全屏控制。初始读取及缓冲显示加载反馈，关闭时立即暂停并解除媒体源，退出动画仍沿用 Dialog。内置播放器按任务及本地路径、完成时间在本机保存播放位置，每约 5 秒节流保存，暂停、拖动完成、关闭、页面隐藏或退出页面时立即保存；再次打开或重启后在元数据加载后继续上次位置，播完或回到起点清除进度。路径或完成时间变化、无效或超出实际时长的记录不用于恢复。移除任务或删除本地文件时同时清理该任务进度，关闭后的清理不得将其写回；外部播放器进度不接管。保存失败仅提示一次且不影响当前播放。关闭后焦点回到原入口。入口消失时回到当前页面的列表或输入框。已完成的视频有本地文件或可恢复副本时可播放。图集沿用图集浏览。

本地视频按任务 ID 调用 `prepare_video_playback`，可恢复副本按资产 ID 调用 `prepare_asset_playback`。Rust 校验路径后为实际视频文件动态授权 Tauri asset 协议，静态文件 scope 为空。媒体使用原生 Range 能力，不通过 IPC/Blob 整体传送；不内置解码器、不修改或转码原文件。本地视频解码失败、只识别音频轨或无法建立媒体源时，自动调用系统播放器，每次会话最多切换一次并提示结果。自动播放策略限制由原生播放控件供用户继续操作，不因未自动播放而打开外部应用。任务媒体弹窗的右侧详情底部固定显示“使用系统播放器”。外部启动失败保留错误和手动重试；关闭、任务移除或切换会话后，迟到媒体结果不得重开或启动外部播放。

## 8. 页面 C：设置

设置采用独立的左右分栏面板。用户提供的图二决定分类导航和内容区结构，图一决定灰白色分组、行式排布、白色控件、胶囊操作与黑色开关。不在应用主侧栏旁再堆叠两层导航。分组标题在浅灰组面之外，组内左侧是名称及必要说明，右侧是当前值或操作。保留原有保存、错误、认证、代理、UA、依赖和 R2/S3/Telegram 能力。

### 8.1 分类结构与外观

面板最大宽度1120px、高840px，四周至少24px；Windows为自绘标题栏让出32px，高度上限820px。顶部64px标题行保留“设置”及关闭按钮。左栏232px，1100px及以下208px，包含搜索与通用设置、下载设置、平台账号、远端备份、运行依赖五个分类。搜索按分类及相关能力过滤，清空后焦点保留在搜索框。左栏不套卡片、不加装饰标题，使用0.5px分隔；导航高40px、14px / 500，中性灰选中态。

右侧留白24px × 28px，窄窗20px；分类和分组标题12px灰色，设置名称14px，必要说明12px。分组底色使用 `settings-group`，圆角14px、水平内边距16px；行最小68px、上下14px，列间24px，窄窗18px，相邻行0.5px分隔。白色输入与选择器最小34px、圆角10px；次要操作为白色胶囊，主操作近黑。开关34px × 20px，开启近黑。Cookie、UA及长凭据使用右侧宽编辑区，真实错误持续展示。1024 × 680仍保持两栏，仅右侧内容内部滚动，分类与顶部操作不随表单滚动。

关闭或按Esc返回此前工作区，恢复有效入口焦点，入口已移除时回退到当前列表或设置入口。切换分类、关闭再打开保留未保存草稿和选中空间，不借关闭动作隐式保存。各表单继续显式保存，目录和并发仍即时保存。原位改名的Esc只取消改名，输入法组合时不关闭面板；嵌套弹窗先处理自己的Esc。隐藏时暂停页面内备份与Telegram账号轮询，返回保留内容并刷新状态，不影响后台下载与同步。

#### 主题模式

通用设置的“外观”提供“跟随系统 / 浅色 / 深色”，默认跟随系统。选择后沿用即时保存，成功后切换；保存失败保留原主题并显示错误。跟随系统在运行期间监听系统外观变化，手动选择不受系统变化影响。重启恢复保存的模式，启动画面使用本机缓存提前应用，读取 SQLite 后以数据库为准。

浅色使用 `palette` 与 `colors`；深色以 `palette-dark` 替换同名色阶，并应用 `colors-dark` 覆盖，其余语义 token 继续复用。调色板来自 [Radix Colors](https://github.com/radix-ui/colors/blob/main/src/dark.ts)，遵循 [色阶用途](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale)。`white`、媒体覆盖底色及阴影保持固定；媒体、品牌素材不反色。开关关闭时使用 `switch-thumb`，开启时使用 `on-primary`。Toast 保持深灰底白字，工具提示随前景及背景 token 切换。

详情文件类型标签使用同色系第 3 阶背景与第 12 阶文字：视频 blue、音频 orange、Web 视频 jade、图集 cyan；深浅两种模式均复核不低于 4.5:1 的文字对比度。

#### 通用设置

复用已有设置行和开关，依次提供“开机启动”“关闭时最小化到托盘”“自动检查更新”，修改后即时生效。关闭到托盘默认开启，开机启动以操作系统登记状态为准，自动检查默认关闭；读取或保存失败持续显示错误，保留已生效状态，开机启动读取失败提供重试。关闭到托盘关闭后，窗口关闭沿用完整退出与资源回收流程。

自动检查启用后立即检查，之后每6小时检查一次，托盘运行时继续。发现更新时，在侧栏底部、设置入口上方显示常驻更新提示，随侧栏布局定位；使用浅色背景、0.5px中性边框、10px圆角、12px版本文字和蓝色查看入口，关闭按钮始终可见。侧栏收起时保留查看与关闭两个图标操作，不溢出侧栏。不自动消失，也不被普通通知挤出。点击“查看更新”打开既有更新说明和安装流程，提醒继续保留，直到用户点击关闭。本次运行中同一版本不重复提醒，新版本可以再次提醒；检查失败仅记录后台日志，按原间隔再次检查，手动检查仍显示既有错误反馈。更新提醒的查看和关闭按钮不显示Tooltip，保留可访问名称和键盘焦点；查看按钮按内容自适应高度、最小56px，上下内边距8px，两行文字间距4px，提示区域上下外间距12px。

### 8.2 下载设置

下载目录在名称下以只读路径显示，右侧“更改”沿用系统目录选择与即时保存。“同时下载”采用行内 Select，左侧为名称与简短说明，右侧最小140px数量选择器；1–10 个任务、默认 5。选择后立即使用原接口保存，保存期间锁定并显示 Spinner；失败回滚原值，在当前设置行持续显示错误。重新选择后清除错误，不重挂载页面或清空命名草稿，不弹额外 Toast。提高上限立即补位，降低不打断运行中任务；FIFO 和核心恢复契约保持。


下方提供“文件命名”分组，包含规则输入、恢复默认、直接可见的变量快捷插入栏和实时预览；快捷栏四列排列，同时显示变量标识及中文名称，不收进菜单。预览按变量保留七种高亮背景，完整示例路径使用预览标签的Tooltip显示。默认 `{platform}/{user_name}-{content}`，支持 `{platform}`、`{user_name}`、`{user_id}`、`{link_id}`、`{content}`、`{current_time}`、`{quality}`；当前时间为下载开始时本地时间 `YYYYMMDD_HHmmss`，清晰度取真实短边，未知时标明未知。作者昵称缺失使用“未知作者”，`{user_id}` 使用平台作者或频道 ID，缺失时显示“未知作者ID”。描述缺失使用作品 ID。作品发布时间和批量列表信息不作为命名变量。

变量在光标或选区处插入，保留焦点；规则通过“保存命名规则”或 Enter 保存，失败保留草稿。恢复默认先恢复草稿，保存后生效。规则输入、实时预览和示例路径按下载目录的平台风格显示分隔符：Windows 使用 `\`，macOS 使用 `/`。Windows 输入兼容两种分隔符，提交预览与保存前统一为内部 `/` 格式，已有规则无需迁移。相对路径最多 4 段（3 层子目录），拒绝空目录和上级目录；内部协议仍拒绝反斜杠；仅替换完整且受支持的变量，未知变量、未闭合或多余的花括号按普通文本保留，不报变量错误。变量插入菜单使用中文名称及技术标识，选择后返回规则输入并保留光标位置，悬停显示手形；实时预览变量使用中性浅底、字重和Tooltip标识来源；固定文字、目录分隔符及扩展名不着色，不为变量类型另建彩色色板。Rust 同时返回最终路径与带变量来源的片段，清理及截断后仍逐字一致。已保存规则的成功预览在应用会话内保留，切换页面后立即复用，不重复请求或显示加载占位；只缓存当前已保存规则，未保存草稿和失败结果不替换缓存，保存成功后更新。下载目录前缀随设置直接更新；预览的实际命名仍由 Rust 计算。预览仍保留 150ms 输入防抖，更新期间保留上一帧内容和路径，不切换加载占位；标记计算中并禁止保存，失败时清空无效结果并显示错误，迟到响应不能覆盖新结果。预览和下载复用 Rust 命名逻辑；扩展名按下载实际容器自动追加，图集只命名独占目录，内部图片名称保持原样。非法文件名字符替换为下划线，处理 Windows 保留名称及过长文本；已有重名文件或目录添加 ` (1)` 等序号，保留原有不覆盖提交。规则持久化到 SQLite，并在提交下载时保存到操作快照，仅影响新提交的下载及重试；不重命名已有文件。

### 8.3 平台账号

右侧顶部为下划线 Tabs：抖音、小红书、TikTok、YouTube、B 站、微信视频号、Telegram，每次只显示一个平台；隐藏面板不进入焦点顺序，切换分类/平台保留未保存输入。抖音/小红书/TikTok/YouTube/B 站/微信视频号每个平台一张配置表单，Cookie、代理、YouTube HTTP 分块、User-Agent 按需分组；Telegram 使用独立账号流程。

平台Tab前显示中性平台图标，后显示绿色/黄色6px呼吸点。当前启用的认证方式有对应已保存Cookie或登录会话时为jade-9绿色，其余为amber-9黄色；不将配置标志当作凭据有效性验证。Telegram使用下载用途的真实账号状态，ready且有账号才为绿色，未知或未登录为黄色；Tooltip及可访问描述说明状态。账号变更立即同步状态点，初次打开账号分类读取Telegram状态，不自动登录。呼吸仅改变透明度，周期1800ms；减少动态效果时停用。窄窗口仅Tab栏横向滚动，名称不换行。

- 账号卡片显示当前生效的认证方式。抖音、小红书、B 站、TikTok 和微信视频号提供内置登录与手动 Cookie 面板，切换面板时可查看配置，面板内的主按钮负责保存或切换。切换保留另一种方式的已保存凭据。TikTok 直接打开官方二维码，微信视频号使用元宝官方登录。内置登录完成后自动关闭窗口并恢复主窗焦点。
- YouTube 与其他网页平台一样提供“内置登录 / 手动 Cookie”；内置登录在隔离窗口完成 Google 登录并回到 YouTube 后保存会话。手动 Cookie 页保留打开系统浏览器登录的入口。各平台的手动 Cookie 在多行输入框中明文显示。编辑器读取失败时显示错误，其他平台设置照常保存。会话和手动 Cookie 均不进入普通设置摘要、事件或日志。没有启用认证方式时显示匿名访问。
- 内置登录成功后显示“已绑定登录浏览器”；旧会话提示重新登录绑定。User-Agent 编辑项用于手动 Cookie，保持可编辑；内置会话使用登录时绑定的浏览器信息，不随此项编辑改变。
- 网络代理保留直连、自定义 HTTP/SOCKS5 与原有配置读取/保存；仅自定义显示地址。每个平台提供“解析与下载不走代理”复选项，辅助文案“开启 TUN／透明代理时启用，保留已保存的代理地址。”默认关闭，由用户手动启用；开启时禁用代理方式和地址编辑，保存仅改变是否绕过代理，不清除原地址，关闭后恢复原配置。代理密码仍经系统凭据存储，未修改时传 `proxy=null` 保留。读取失败持续显示，不用空值覆盖已有配置；仍允许启用绕过代理。
- YouTube 保留“继承上游默认 / 关闭分块 / 自定义”HTTP 分块设置；自定义为 1–1024 MiB 整数，非法时提示并禁止保存。继承与关闭不是同一值；只影响新任务下载，不更改视频规格或音轨。
- User-Agent 保持与 Cookie 来源匹配的浏览器标识。当前平台底部“保存平台配置”同时提交该平台修改，不提交其他平台，未改动/无效/忙碌时禁用。保存成功及失败均使用 Toast 提醒并标明平台，不在表单内嵌入保存结果提示；只影响新任务，进行中任务沿用配置快照。
- 保留公开解析不等于登录身份有效的必要提示；不新增未实现的“测试 Cookie”按钮，也不以公开作品成功模拟认证检测。

### 8.4 运行依赖

固定分类头显示“重新检测”与一条必要依赖策略；本次运行自动检测一次，结果、错误和进行中状态跨页面保留，切换不重复检测。卡片顺序为 **FFmpeg → JavaScript 运行时 → Fun-ASR-Nano**，下方是下载位置与内置引擎说明。

每项卡片使用相同标题、状态徽标、版本/路径和来源位置。独立的下载、修复、取消与进度都放在该卡片内容区，不使用单独灰底页脚。可用、缺失/版本不足、检测中、未检测必须区分，不能把未知当作缺失。

| 依赖 | 保留能力与交互 |
| --- | --- |
| FFmpeg / FFprobe | 实际版本、路径、系统/应用专属来源；缺失时“下载 FFmpeg”，包含 FFprobe，已可用不重复安装 |
| JavaScript | Node.js 22+ 或 Deno 2.3+ 满足其一；缺失时“下载 Deno”，已有符合要求的运行时不重复下载 |
| Fun-ASR-Nano | 一张语音模型卡，下载/重新下载修复；Windows x64 按实际可用能力选择 CPU / CUDA，macOS 保留 CPU；不展示虚假可用后端 |

模型选择只改变待安装选项，不立即切换运行后端；安装验证成功才保存，失败/取消保留原安装和后端。模型大小随选择显示实际返回值，未知明确未知；CPU 约 1.2 GiB、CUDA 约 1.0 GiB 仅为理解量级，首次附加程序/组件和实际传输大小以数据为准。CUDA 错误提供现有修复或选择 CPU 的明确路径，不静默改后端。


依赖下载保留真实字节、总量、校验、解压、执行验证和重新检测，支持取消与错误重试；仅通过验证才成功。默认下载到应用数据目录 runtime；固定头部展示实际下载位置及“更改”按钮，用户选择根目录后自动追加当前应用标识与 runtime（预览版为 `me.disign.yingqu.ui-preview/runtime`），创建并验证可写后保存。旧依赖保留原处继续识别，新下载只写新目录；取消选择不改变状态，失败保留原路径与可读错误，安装、检测或选择目录期间禁用更改。路径显示去掉 Windows 长路径前缀，超长省略并可通过 Tooltip 阅读全文，不撑宽设置面板。不改系统 PATH、不覆盖系统工具，不使用平台 Cookie 或平台代理；不支持自动下载的系统明确说明。Python、yt-dlp、DTK 随软件分发，通过应用更新升级，不提供单独热更新。

### 8.5 Telegram 账号与登录

平台账号 → Telegram 未配置代理时默认直连；代理方式或有效地址与已保存配置相同时禁用“保存代理”，修改后才可保存，保存成功使用 Toast 提示，不在卡片内保留成功文案。使用共用 SDK 账号组件，提供扫码登录、恢复登录和退出账号。此处仅维护授权，不要求选择私有频道或创建备份库；两处默认沿用已登录账号；“切换其他账号”只切换当前用途，允许下载与备份分别使用不同账号。扫码取消/失败保留原账号，共用时退出一处不退出另一处。已有备份空间继续显示固定的账号/频道绑定，登录账号不匹配时禁用重新连接。移除 tdl 路径检测、HTTP 实验开关、风险确认和专用登录界面。扫码与 2FA 沿用现有 Dialog、二维码和输入清理；缺少应用身份、取消及认证失败持续可见。下载仅展示原始文件规格，不转码。详见 [Telegram 下载](docs/telegram-download.md)。

## 9. 页面 D：关于软件与更新

### 9.1 关于页

沿用统一外壳，内容最大宽 1040px 居中，最小视口内纵向滚动。品牌区为本地应用图标、20px “映取”、构建注入的当前版本和一句简介；品牌区平台范围与当前支持能力一致，不保留已经退役的tdl HTTP实验模式提示。

按品牌/版本操作、已有能力、项目支持、开源致谢顺序组织。能力和支持区在宽屏可两列、窄窗单列；常规分组圆角 12px、内边距 16px、间距 16px，无大阴影与装饰背景。保留复制版本信息、手动检查更新、现有下载进度/安装包入口。

项目支持链接采用两行内容按钮，复用 `button-multiline` 的最小56px高度及上下8px留白；高度可随内容撑开，悬停背景不得挤压标题与说明。

项目源码、问题反馈、Apache-2.0 许可证均指向本仓库，由现有 opener 在系统浏览器打开。致谢保留 yt-dlp、DTK、Tauri、React、shadcn/ui、Lucide 的已核实仓库和键盘入口；折叠区展示真实组件版本与本机工具要求，完整来源/许可指向 `vendor/UPSTREAM.md`，不把摘要称为完整传递依赖列表。

页面离线可读，不加载远程贡献者头像、赞助二维码或虚构更新日志。应用版本来自构建，不能把旧硬编码引擎文案当作当前安装版本事实。

### 9.2 更新流程与弹窗

“检查更新”仅在用户点击后由现有 Rust 命令请求本仓库 GitHub Releases 最新正式版本并按 SemVer 比较；检查中只在按钮显示 Spinner 和“正在检查…”，禁用重复请求。无更新使用 Toast，失败在关于页持续展示并保留发行页入口，发现更新打开 Dialog。

更新 Dialog 宽 640px、最大高 85dvh，标题/底部操作固定，正文滚动。显示新版本、当前版本、真实发布日期、GitHub Markdown 更新说明、适用安装包名称和真实大小。说明正文 14px，各级标题统一 14px / 600，通过间距区分；支持列表、加粗、代码、引用、表格及只读任务列表，不执行原始 HTML，图片只显示替代文字；HTTP/HTTPS 链接走系统浏览器，其余链接为文字，失败原因在弹窗内可见。

自动匹配 Windows x64、macOS Intel、Apple Silicon 的安装包，缺适用包或 SHA-256 则禁用自动下载并保留“前往发行页面”。下载、取消、校验、完成及失败沿用 `UpdateDownload`，真实字节/总量/百分比按可得数据展示；取消需等后台停止并清理后才显示已取消。失败可重新下载。

“后台下载”、Escape 和遮罩关闭弹窗均继续当前更新下载，焦点回检查按钮，关于页可查看进度；切页再返回恢复现有操作，不重复启动。下载完通过大小和 SHA-256 校验后才提供“打开安装包 / 重新下载”；打开时再次校验，文件缺失或被修改提示重新下载。Windows 安装器成功启动后应用正常退出，下载完成时提示“安装包打开后，映取将自动退出。”macOS 打开 DMG 后应用继续运行。

更新存于应用数据目录 updates，使用系统网络/系统代理，不用平台凭据。启动时及新安装包校验并保存成功后自动清理缓存，按语义版本只保留最高版本的一份安装包；同版本优先保留当前刚下载且可打开的文件，否则保留较新的文件。只清理应用生成的 UUID-Yingqu 安装包，不处理其他文件、子目录或符号链接；未完成的新下载不淘汰旧完整包。被占用等原因无法删除的旧包保留，后续清理时再尝试，并记录诊断。检查更新、下载、安装和重新启动均由用户发起。退出取消未完成下载，重启后重新检查下载，不承诺断点续传。

## 10. 弹窗、菜单与视频文案

### 10.1 通用组件规格

所有文本、数字、密码和多行输入统一关闭浏览器自动填充，由共享 `Input`、`Textarea` 设置 `autocomplete="off"`，组合输入控件沿用该行为。

| 组件 | 尺寸与视觉 |
| --- | --- |
| Button | 标准/次级/ghost 高 32px；紧凑附属按钮 28px；文字 12px，标准水平内边距 12px，图标 16px。顶栏图标按钮32px正圆；列表的重试与更多操作为28px正圆，只显示图标，保留可访问名称及Tooltip |
| 多行内容链接 / 图集缩略图 | 项目支持链接为自动高度、最小 56px、padding 8px；图集缩略图 40 × 48px，选中使用蓝色选择标记与中性边界和 CircleCheck 标记，均不套标准按钮固定高度 |
| Input / Select | 标准高 32px、文字 14px、圆角 8px、0.5px 输入边界；搜索可用 28px 紧凑规格 |
| Textarea | 14px 自然换行；底部分享输入正文 42px，操作行 34px，Cookie 初始四行且沿用可调整高度，不套单行高度 |
| Card / 媒体列表 | 下载条目及素材卡片14px圆角、白色与0.5px边界；下载条目间距8px，素材列表与网格间距12px；紧凑素材列表最小80px，中性悬停/选择，详见第4、5节 |
| Dropdown / ContextMenu | 通用最小宽192px；任务菜单最小宽224px、最大320px，条目最小高34px、padding 6px、圆角20px、条目圆角9px。14px文字，glass-strong与shadow-task-menu；与第3节层级及碰撞要求一致 |
| Tooltip | 12px，统一浅黑色实底（foreground / Radix gray-12）、浅色文字（on-primary / gray-1），箭头及0.5px边界同背景色，小圆角；内容过长时在窗口内滚动，不替代必需的持续错误 |
| 通用 Dialog / AlertDialog | 默认宽 480px、最大视口减 32px、最大高 85dvh、padding 20px、圆角20px、实底和弹窗阴影 |
| 专用 Dialog | 视频文案 720px、更新 640px，宽度受视口减 32px 限制。任务媒体按当前媒体比例、原尺寸和视口调整，每侧预留至少 48px |
| Alert | 通常内联图标和文字；必要风险分组可浅语义底、0.5px 边界，避免整块饱和色 |

弹窗标题 14px / 600，说明 12px / 400，内容正文 14px；标题与关闭按钮留出独立空间。上下操作区域使用相同实色，以间距组织，不给每个弹窗增加灰色大页脚。长正文使用 `min-height: 0` 与单一滚动区，正文块不被 Flex 压缩；底部按钮在 1024 × 680 仍可见，必要时换行，不覆盖文字。Dialog 保留焦点约束与中文关闭名称。

普通菜单无遮罩，打开/关闭不滚动页面。ContextMenu 保留输入编辑和封面操作的现有作用域，不为所有页面启用浏览器默认菜单。菜单键盘关闭返回触发器；菜单转弹窗时先结束菜单焦点生命周期，再将焦点交给弹窗。

### 10.2 关闭、确认与后台处理

| 对象 | 关闭或操作语义 |
| --- | --- |
| 单条移除/本地删除 | 直接执行，不新增确认 |
| 当前任务取消 | 保留取消确认，仅操作该任务 |
| 重复下载 | 仅按平台和作品 ID 判断；对比已有与本次规格，覆盖沿用原记录，取消清除本次预览；进行中禁止重复入队 |
| 批量清理历史 | 保留范围确认及失败后重试，忙碌时防止重复提交 |
| Telegram 登录 Dialog | Escape / 关闭取消登录并清空密码 |
| 视频文案 Dialog | Escape / 关闭只收起，继续提取 |
| 更新下载 Dialog | Escape / 遮罩 / 后台下载只收起，继续下载 |
| 封面/图集 Dialog | 关闭结束查看，回到可用的原触发器 |

不要因为统一弹窗外观而统一这些不同的操作语义。

### 10.3 单视频文案

保留 `VideoTranscriptDialog` 与现有转录客户端：仅已完成视频可开始，图集不支持；每次只提取一个视频，转录不改变下载状态。已有文案在原视频缺失后仍可查看、复制、导出；没有文件时不能新提取或重新提取。

标题“视频文案”，宽 720px、最大视口减 32px、最大高 85dvh。标题及底部固定，只读正文独立滚动；保留换行、全文选择和连续长文本换行，提取时间排在正文之后，不被文本或按钮覆盖。展示该份结果实际模型和 CPU/CUDA 后端；旧结果保留 SenseVoiceSmall，重新成功后才更新 Fun-ASR-Nano，不用当前安装模型冒充历史结果来源。

依赖不足时提供手动检测/下载、模型版本选择和缺失 FFmpeg 的独立下载；安装完成仍需用户点击“开始提取”。提取中显示真实音频提取、语音分段、模型识别阶段及不确定进度，可取消；其他视频正在提取时提供查看该操作入口，不开启第二个。关闭窗口继续处理，再开恢复状态。

成功提供复制全文、系统保存对话框导出 TXT、重新提取；只导出已保存正文，不混入时间和提示。失败、取消、中断、无语音及源文件变化保留各自状态，存在上次成功结果时继续显示并说明来源，不能用空白结果覆盖旧文案。操作错误持续显示；关闭后恢复入口焦点，入口已消失则回到合理列表/导航位置。完整边界见 [Fun-ASR-Nano 集成方案](docs/fun-asr-nano.md)。

## 11. 开发验收门槛

### 11.1 文档与 token

YAML 必须可解析、无重复键；每个 `{路径}` 引用存在且无循环。颜色只来自Radix与其透明混合，正文与YAML的尺寸、圆角、层级和断点一致。规范值、当前实现与验证结果必须能区分，不把设计目标冒充已实现值。

### 11.2 视觉阻断项

存在以下任一情况，不能判定本版UI验收通过：

- 蓝色实心主按钮、多套强调色、中点分隔、装饰眉题，或页面自行硬编码另一套token。
- 导航大蓝底、卡片整块彩色状态底、标题旁状态Badge，或擅自更改已确认的素材库卡片结构。
- 详情/正文透明、每行blur、无层级大阴影，或悬停抬升、按钮缩放和循环装饰动效。
- 只保留右键而没有可见更多入口、只有Toast报错、未知值伪装已知，或不可用占位功能。
- 1024×680有横向溢出、底部输入遮住最后任务/焦点、设置失去两栏、详情浮层/Tooltip超出窗口。

### 11.3 实现验证

按1440×900、1280×800、1024×680实际渲染检查下载空态/各状态、素材双模式、长标题/路径/错误、横竖封面、图集、长文案和设置草稿；Windows125%/150%缩放复核细边线与焦点。覆盖点击、键盘、焦点恢复、减少动效与减少透明度/不支持blur的实色替代。

执行现有 `npm run build`、相关隔离IPC浏览器回归及 `git diff --check`；任务/素材去重、清理、文案与备份边界按迁移方案验证。浏览器、原生Tauri、真实平台与安装包分别记录，Windows、macOS Intel、Apple Silicon分别标记PASS/FAIL/NOT_RUN/UNAVAILABLE。构建和本规范落盘均不等于原生或真实平台已通过。

## 12. 远端备份的展示与操作契约

远端备份只在系统设置中开启和配置，不增加独立主导航。素材库合并展示已完成本机素材和当前空间远端资产，沿用列表、卡片、搜索及平台筛选；下载过程和失败/取消任务留在下载页。远端资产保持独立数据类型，不能伪造下载完成状态。

列表和卡片模式均在标题前方展示同步图标，与单行标题垂直居中，图标和文字间距4px；本机任务与远端资产使用相同位置，封面上不再显示备份图标。待上传使用空心云朵（Lucide Cloud，14px、1.75px笔画）。上传状态根据后端操作的 pending/running/retry_wait 显示，完成或取消的历史操作不继续占用状态；右键菜单与标题图标使用相同传输判断，排队、传输和重试等待中可取消，不重复提交上传。点击后立即使用现有Spinner表示提交、排队和准备中，等待 Tooltip 为“待备份，点击取消上传”，从首个上传字节开始显示“备份中”及“点击取消上传”，视频按真实字节提示进度；仅封面/文案传输时显示不确定进度，不显示虚构百分比；取得实际传输进度后，复用现有圆形Progress顺时针逐渐补满圆环，最多显示99%，成功发布远端记录后变为绿色圆圈对号（CircleCheck）。绿色使用 `--success`（Radix jade-11）。S3 恢复使用圆圈向下箭头（CircleArrowDown）并按实际字节填充；普通平台下载保持现有进度。未知进度不播放虚构填充动画，图标通过可访问名称及现有Tooltip显示阶段、操作和错误原因；禁用状态使用可聚焦的外层触发器，仍可悬停或聚焦查看提示。任务标题、备份图标、作者名称和作者ID均使用Tooltip，不使用原生title属性。标题前的备份按钮为20px点击区域，图标14px，与标题字号匹配，无背景色和边框；空心云朵及下载箭头轮廓为 `--muted-foreground`，进度为 `--progress-value`，已备份圆圈对号为 `--success`，所有状态统一使用1.75px笔画。悬停与聚焦时保持图标位置和尺寸，用中性底及可见焦点反馈，不播放缩放动画。当前空间已备份时图标不可点击，通过外层容器提供悬停反馈；切换空间保留其它渠道的已备份圆圈对号，Tooltip 只显示“已备份至：备份 Tab 名称”，多个位置用顿号并列，不追加提供商、频道或状态说明。当前空间未备份且本机有文件时可点击上传，图标 Tooltip 仍仅显示已备份的 Tab 名称；缺本机文件时不提供跨空间恢复。减少动态效果时禁用缩放和过渡。

列表/卡片的右键菜单和更多菜单提供“上传云端”“从远端下载”。同一库的设备平等读写，按当前空间成员状态允许恢复、释放及删除；尚未加入当前空间的有效本机视频可显式上传，此动作才建立当前空间关联，切换和展示不自动加入；传输中禁用重复操作，本机有效副本优先，云端墓碑禁止恢复；仍有有效本机副本时允许显式“重新上传”。图标点击上传、恢复或取消，不打开菜单。更多菜单区分“释放本机空间”“从列表移除”和“从当前同步库删除”。删除只影响当前库云端对象和发起设备明确选定的受管文件；其它设备本机视频保留。显式删除在原卡片内展示进度：卡片模式在封面中央复用64px圆环及加载动画，使用destructive红色，悬停或键盘聚焦删除图标时，Tooltip 随后端实际执行步骤更新，区分归档发布、回读核对、等待同批清理、删除消息、确认消失和本地收尾；两条共用消息清理时显示同一批的实际步骤。阶段通过 Tooltip 和可访问状态显示，不额外增加底部进度文字或留白；列表模式复用标题前的备份图标，悬停或键盘聚焦时显示相同的实时阶段；提交与排队时保持标题、元信息和行高稳定，不提前移除下载记录、不新增远端卡片；先确认远端消息和附件清理，再删除本机受管文件，最后原子提交列表隐藏及任务移除，并沿用220ms退出。失败保留同一卡片、阶段和错误原因，提供“重试删除”；进行中禁用重复删除、播放、恢复及移除入口，后台延后复查不让已删卡片重新出现。已删且缺文件的云端资产隐藏；仍有本机变更或冲突时显示“本机待处理”，允许查看和导出，不提供恢复。冲突在标题区提供“冲突 N”入口，可查看独立版本、采用版本或保留当前版本，选择经条件发布确认后才清除。已有下载记录释放副本后，仍可从播放和文案入口按需读取。断网保留列表，图标 Tooltip 持续显示任务失败原因；当前任务仍有错误时优先显示失败图标及原因，不因其它空间已有回执呈现纯完成状态。新错误用 Toast，首次成功加载不重弹历史错误。封面按可见区域加载，文案独立读取，浏览与搜索不恢复视频。

备份及删除的自动退避阶段显示等待重试并保留取消等当前可用操作，不显示上一次尝试的错误文案、错误 Tooltip 或错误 Toast；保留原错误槽高度。达到最终失败（blocked）才显示持续错误和一次 Toast，标题前使用静态错误图标，点击沿原操作重试；开始重试后清除旧错误显示。主动删除导致同一资产上传停止的 BACKUP_DELETE_PENDING/BACKUP_ASSET_DELETED 是删除流程的一部分，保留后台操作与清理证据，不作为额外上传失败提示；真正删除失败仍正常展示，不全局屏蔽云端已删除错误。

远端备份顶部使用与平台账号相同的线形 Tabs，共用字号、内边距、高度和选中态，不设置另一套备份专用外观。每保存一个新目标增加一个 Tab，首个成功保存的配置自动成为默认通道并显示“默认”，保留当前备份开关状态；后续新配置不替换已有默认。启动时没有默认且仅有一个已验证配置时补齐默认标记，未完成连接的配置不参与。已有空间双击标签或聚焦后按 F2 原位改名，Enter 或失焦保存，Esc 取消；中文输入法选字时不提交。保存期间显示加载反馈，失败保留输入与错误，允许重试。已有空间不在下方重复显示名称输入框；仅新建空间在表单首项填写“空间名称”，随“新建配置”持久化。未命名时仅显示提供商与 Bucket，Tooltip 只显示该 Tab 的空间名称，不展示 Endpoint、Bucket、Prefix 或其它配置详情。名称最多 64 个字符，仅是本机配置的显示名称，不改变远端身份或对象。长标签截断，窄窗口仅 Tab 栏横向滚动。

查看 Tab 不改变默认渠道，来回查看保留尚未保存的表单草稿；切页后不持久化草稿或明文凭据。“远端备份”标题行右侧提供“启用远端备份”按钮，与标题垂直居中；标题下使用“备份视频与文案，视频按需下载。”概括功能；当前按单人备份使用，不再宣传多设备同时上传或上传断点续传。标题区固定，仅下方配置滚动；启用后变为“停用远端备份”，状态独立持久化，不提交配置草稿。启停只等待本机保存，不等待网络；未就绪时单独显示“正在连接备份存储…”，连接失败持续显示原因与“重新连接”，期间仍可停用。连接期间每秒读取本机状态，不重置表单、凭据或 Tab 草稿。移除表单启用复选框。底部操作依次为“设为默认”“保存配置”“测试连接”“删除配置”；新建空间的主按钮改为“新建配置”，保存成功成为已有配置后显示“保存配置”；当前配置已是默认时隐藏“设为默认”；新建空间隐藏“删除配置”。其它配置仅启用远端备份后可设为默认。必填字段标签后加红色 *，使用输入框下方 12px 错误提示、错误边框及焦点定位，禁用系统原生验证气泡。删除配置有视频或任务引用时弹窗确认，说明关联视频将无法通过此配置同步；取消保留原配置，失败保留重试入口。删除只移除本机配置入口及凭据并暂停待办，保留本机视频、远端文件和未同步文案。所有本页按钮及对话框按钮直接使用 100ms ease-out 状态过渡，尊重减少动态效果设置。“设为默认”“删除配置”和启停按钮保持固定尺寸，点击后立即禁用并淡入 Spinner 与处理文案，加载反馈至少 300ms，完成后才更新显隐；失败保留入口并显示错误。新草稿与尚未保存的修改先保存，首个成功配置自动设为默认，后续通过“设为默认”将当前空间设为默认渠道，保存其它空间不暂停原队列。一次只启用一个自动同步空间，原空间待办在实际切换时暂停，回切继续；新空间只接收实际切换后新完成的视频。

已有本机视频收到远端删除后仍可播放，并在操作菜单和同步按钮提供“重新上传”；缺少有效本机文件时不显示可用重新上传动作。重新上传期间沿用现有加载、进度和失败反馈，云端删除标志直到活动记录确认后才清除；保留未解决冲突。冲突文件不存在时，详情显示引用已保留并可导出，禁用采用，不移除记录。不增加协议或设备期限选项。

已保存的 S3/R2 和 Telegram 空间在配置操作下方提供「数据库备份」。自动备份开关默认关闭，每次开启都弹出恢复密码设置，提示密码丢失后无法恢复数据，支持手动输入并确认。弹窗底部「自动生成」会直接保存密码并关闭弹窗。使用自动生成密码的空间显示「复制备份密码」。频率可选每 1、3、6 或 24 小时，默认 24 小时。开启后按所选间隔安排首次备份。显示上次成功时间、上次平均上传速度及下次自动备份时间。排队或执行时显示 Spinner、当前阶段及「取消备份」，上传阶段显示「正在上传数据库备份」。有上传数据后显示实际传输量和速度，进度条在远端确认后达到 100%。「立即备份」始终显示，自动备份或远端备份关闭、任务在排队、执行或取消时置灰。Telegram 最近备份提供「复制 Telegram 数据库备份链接」，说明换机恢复时粘贴链接即可定位频道中的备份文件。S3/R2 恢复先输入密码再选择快照。Telegram 恢复在所选私有频道中粘贴数据库备份链接并输入密码，验证通过后显示备份时间。确认时说明退出及替换数据库的影响。

数据库备份的密码和链接复制按钮保持固定尺寸。文字状态立即开始 100ms 淡入淡出。复制时在按钮内显示进度，成功后「已复制」停留 1 秒，同排控件保持可用。

恢复数据库的查找和验证按钮使用相同的状态过渡。等待过程保留弹窗位置、关闭按钮及反馈行；未找到匹配备份和验证失败使用 `--destructive` 提示。

新建空间的提供商复用 Select，支持 Cloudflare R2、通用 S3 和 Telegram。已保存空间的提供商固定为只读文本，移除下拉框及必填标记。Telegram 当前提供独立存储账号验证：隐藏 S3 目标与凭据字段，点击“扫码登录”打开现有共用扫码 Dialog，二维码自动刷新，扫码后按需输入两步验证密码；关闭或 Escape 取消本次扫码。支持恢复登录、退出及只读私有频道列表；缺少应用身份时明确显示不可用。输入提交后清空，切页不退出有效会话。频道选择后可直接保存配置，读取频道及保存配置不发布消息。首个成功配置自动设为默认，后续保存不替换已有默认；保存期间锁定空间选择和全局启停，操作显示 Spinner 且至少保留 300ms 反馈。已保存空间提供重新连接、设为默认和本地删除配置；更换未保存频道时不能启用旧目标。Telegram 按连接时确认的删除权限显示“从当前同步库删除”；执行云端删除时重新检查权限，先确认远端删除记录再清理本机和归属明确的附件。本机副本释放不要求云端删除权限，沿独立的备份完整性与未同步修改校验。有效本机副本可显式重新上传；释放本机空间先完整回读并校验远端视频，失败保留本机文件。R2 使用内置预设，通用 S3 增加 Region 和路径样式。目标变化立即清空显示的旧凭据并转为新空间草稿，不将旧凭据发送到新目标，不允许草稿提交其它空间操作。两项凭据通过专用接口回填、默认掩码并各有眼睛按钮；普通摘要不含密钥。连接测试使用未保存草稿，验证读取、分页、原子条件写、Range、分片及清理，不保存配置或创建库；不支持条件写明确拒绝。R2/S3 只提供当前同步协议，不显示新旧格式提示、升级入口、升级弹窗或要求替换凭据的复选框；保存或启用直接复用现有凭据校验连接，失败显示实际错误。新建空间隐藏“设为默认”，保存成功后仅对非默认配置显示。保存按钮尺寸固定，加载至少300ms，100ms ease-out淡入淡出；不整体变淡、重新挂载或重置滚动。结果用 Toast，持久空间错误保留可查看。滚动容器为焦点环保留4px空间。复用视觉 token、12/14/20px 字号、Spinner 及减少动态效果规则。

Telegram 任务因连接异常等待时，状态显示“等待连接”，卡片状态行显示“正在重连 Telegram，连接恢复后自动继续”。保留取消入口，速度与预计剩余时间留空；不将等待呈现为红色失败，也不把取消操作提示复制到状态行。恢复连接后沿原任务继续。 远端备份设置中的账号与空间状态沿用相同的重连反馈；网络重试不显示红色“请重试”，连接恢复后清除旧网络错误。认证、权限及索引校验失败仍持续可见。设置页只轮询本机状态，不因此发起连接、上传或删除。

Telegram 新建配置沿用相同的“空间名称 → 备份提供商”顺序。扫码成功自动关闭登录弹窗并读取可访问的私有频道，选定频道后可保存配置；首个成功保存的配置自动成为默认，保存后续配置不替换已有默认空间。已保存配置展示账号和私有频道，不再提供读取频道、修改目标或退出账号按钮；重新连接、非默认空间的“设为默认”和删除配置位于同一操作行。会话失效时可扫码恢复，未配置应用身份时仍可查看及删除本机配置。已保存配置切页只读取本机摘要，不自动枚举频道或发起重连；实际备份连接取得的频道名称保存到本机。新建配置仍自动读取频道，读取、保存及重连分别显示对应进度；后台会话恢复不自动打开登录弹窗，进入扫码或两步验证阶段才显示登录引导。

重复下载确认选择“暂不下载”时，先取消本次已解析预览，再移除其记录；保留之前的下载和本地文件。取消或移除失败时明确反馈并允许重试，不伪装清理成功。

下载失败仅在列表行使用中性灰提示块；未选中使用 surface-control，选中后使用 task-problem-selected-background，始终与选中行底色保持区分：16px 错误图标、14px 原因、12px 次级说明，右侧提供复制错误信息、重试及适用的平台账号入口；空间不足时操作换行，原因保持完整可见，不依赖 Tooltip 或 Toast。匿名图集只在后端确实识别到图片数组时使用图集提示，不按短链接猜测类型。不提供浏览器或插件下载兜底，不承诺登录能解锁所有不支持的内容。点击账号入口定位到对应平台，不自动登录、保存 Cookie 或提交下载。未解析任务仍以来源链接为标题、平台图标作封面占位；详情省略没有依据的格式与文件摘要，不重复展示列表错误卡片。详情主操作区保留适用的账号设置、重试、复制链接，并直接提供移除记录图标；失败原因及恢复提示在对应步骤下持续展示；旧记录缺少阶段证据时保留“失败阶段未记录”及原因、恢复提示，不虚构失败步骤。移除等待及失败返回期间保持失败提示、封面、元信息和行高稳定，只禁用重复操作；确认移除成功后才按既有动画退出。失败列表直接提供移除记录图标，更多菜单只保留其他有效操作；下载详情已有直接移除入口时，不在更多菜单重复移除记录，空菜单不显示。右键菜单保留原有操作。下载记录默认展开，错误摘要标红；引擎提供原始诊断时增加“原始报错”记录，使用灰色正文并保留换行，复制记录包含两者。原始诊断先脱敏再持久化，最多4096字符，不包含 Cookie、认证头、代理密码或自由文本中的链接。旧记录没有诊断时不补造原文。支持折叠和复制。重试读取原任务与最新配置，失败保留错误，旧任务没有可恢复来源时继续使用已有重新输入流程。
## 13. 轻量素材库页面契约

本节规定当前学习素材库的可见界面。它与“已下载”分别管理收藏资料和下载记录，复用现有核心与本机 MCP。历史工作台、专题、比较和导出功能的底层接口及数据保留，当前导航不展示这些面板。历史阶段记录见 [任务清单](docs/workbench-knowledge-base-tasks.md)和[实施记录](docs/workbench-knowledge-base-validation.md)，不作为当前版本的验收证明。

### 13.1 导航与布局

复用现有应用外壳和 YAML token，不新增颜色、文字尺寸或装饰性标签。导航顺序见第 3.1 节；现有链接输入、解析预览及下载能力保留在下载页，不因导航调整丢失当前任务。

知识库主区域由分类筛选、列表和按需进入的资产详情组成。1440 × 900 与 1280 × 800 可同时展示分类栏和主区域；1024 × 680 保留导航与可折叠分类入口，避免再强塞第三列。主内容具有明确滚动容器，不让播放器、文案和底部保存按钮互相覆盖。

### 13.2 列表、分类和标签

列表顶部使用“全部视频”“待分类”“待整理”同级 Tab 切换范围。左栏为一级分类列表，分类标题旁的加号在列表内展开新建输入框，Enter 添加、Escape 取消，不弹窗。分类管理仅负责改名和删除。列表保留关键词、分类、标签、平台及文件状态筛选；移除已移出、导入视频和刷新图标入口。研究专题、选题草稿和视频比较退出默认导航。分类、标签及批量操作复用现有菜单、Dialog、Checkbox、Select 和可访问焦点行为。

多分类按 OR、标签按 AND 组合；切换范围清空所选分类，切换筛选后回到首页并清空勾选。分类筛选下“全部视频”Tab 仍为当前范围；在“待分类”中选择具体分类时切回“全部视频”。每页 20 条，通过“加载更多”追加；全选仅覆盖已加载视频。顶部 Tab 及筛选固定，只有列表滚动；分类与标签过长时在各自区域滚动。1024 × 680 通过“分类”按钮展开分类栏，范围 Tab 始终可见并支持方向键切换。应用变更事件、返回页面或窗口重新聚焦会重新读取当前查询，不保留失效分类 / 标签筛选。

一个视频可勾选多个一级分类和标签；分类仅匹配直接关联，历史层级不扩展筛选。新建分类使用空 parent_id；桌面与 MCP 不接受新建或调整上级。旧分类 ID、关联和备份信息保留，旧层级在界面中平铺。历史删除约束继续保护旧关系；删除分类或标签不删除资产和文件。新建、重命名及删除都有结果反馈，错误保留在操作处。

批量“分类与标签”以全部 / 部分 / 未关联表示当前状态，仅提交明确勾选过的关系。每项关系使用核心原子批量命令，不将多个关系伪装为同一事务；部分成功后显示已保存项数并保留剩余修改，重试只提交尚未完成项。分类标签名称最多 128 个 Unicode 字符，不提供上级分类选项。

无资料时显示“暂无视频”；筛选无结果显示“未找到匹配视频”及清除筛选入口。未知作者、时长、规格保持未知，不由文件名推测。文件缺失仍展示标题、封面和文案入口，播放入口说明缺失并提供重新关联。

### 13.3 资产详情与正文编辑

单击列表标题或聚焦后按 Enter 进入详情，返回列表保留搜索及筛选并恢复焦点。左侧为视频播放器，分类和标签放在视频下方，可通过“修改”调整；文件状态、路径、规格和来源信息也归入左侧。右侧仅提供“原始文案 / AI 总结”两个页签。不展示文件版本、文案版本、笔记摘要、历史片段或关键帧入口。

原始文案来自 AI 或本地模型提取，可人工修改并保存。界面默认读取最近保存的原文或人工修改，搜索命中文案时打开命中的内容。保留现有不可变识别证据、人工文稿来源链和并发保存校验，不增加数据库迁移，不因界面精简删除历史资料。新提取完成不覆盖当前输入，提供“读取最新内容”。提取、重新提取、取消和真实进度仍在原始文案页签中。

AI 总结记录对文案或视频的写作手法、表达手法和画面分镜手法的分析，可编辑 Markdown 并预览。复用现有笔记正文和修订接口；默认读取最近更新的 AI 或手法总结，其他历史笔记仍可读取编辑，不冒充 AI 总结，多条内容使用简短选择器，不显示修订号。结构化旧分析继续保存原记录，纯 Markdown 修改另存自由文本总结。界面不提供复制和导出。

切换页签、内容、资产或离开编辑页有未保存修改时，沿用“保存后离开 / 放弃修改 / 继续编辑”。保存失败保留输入；冲突后重新读取，保留本次输入并可恢复编辑；写入成功而回读失败时只重读，不重复提交。普通刷新和新转录不替换当前编辑内容。Markdown 不执行 HTML，不加载远程图片。

1440 × 900 和 1280 × 800 使用媒体与正文等宽双列，1024 × 680 改为纵向。详情独立滚动，长路径和 Markdown 代码、表格在自身区域换行或滚动，不扩大窗口。用户点击播放后校验资产与文件关系，使用原生媒体控制栏和等比显示；离开详情释放媒体。播放失败、文件缺失和变化持续显示真实状态；重新关联仍复用原生选择器和核心探测，保留原有资料及稳定 ID。

### 13.4 移除、删除与恢复

| 操作文案 | 可观察结果 |
| --- | --- |
| 移出分类 | 只移除当前分类关系，视频仍可从全部视频找到 |
| 移除下载记录 / 清理历史 | 按下载中心既有交互执行，保留知识库文案、笔记、封面及视频 |
| 移出知识库 | 从默认列表隐藏，操作完成后提供反馈，可在“已移出”恢复 |
| 删除本地视频 | 使用现有明确文件删除动作；知识库显示文件缺失，保留资料 |
| 重新关联文件 | 原生选择器选择文件并经核心检查，成功后恢复播放入口，旧文案仍保留原始来源信息 |

第一阶段不提供永久删除知识资料。已提交视频但知识资料保存失败时，下载状态仍为完成；现有任务错误区域持续展示“视频已下载，知识资料保存失败，请保留下载记录并重新启动应用”。修复前移除历史明确失败，避免删除唯一可恢复资料；不额外弹出一次性提示替代持续错误。

### 13.5 备份和 MCP 入口

当前素材库直接进入收藏列表，详情提供原始文案和 AI 总结；工作台、专题、选题、比较、片段和导出面板保留历史数据与底层接口，不提供导航入口。设置“素材库”分组提供备份和恢复。默认选择“仅资料备份”，选择“包含视频”时展示实际范围和体量。恢复要求空素材库；取消文件或目录选择不开始操作。完成结果显示保存位置、恢复数量或失败原因。

MCP 设置沿用导航与操作区，默认关闭；显示真实的读取、关闭、运行、开启中、关闭中和异常状态。开启后提供只读本机 Streamable HTTP 连接地址及“复制地址”，不展示命令启动、适配程序路径或 TOML/JSON 格式切换。默认地址为 http://127.0.0.1:17653/mcp，异常或关闭时不可复制。保留“允许 AI 写入”开关，服务关闭时禁用并清除授权；展示仅允许读取或已允许写入，写入范围为笔记、分类标签、转录和画面采样。所有操作均有等待、成功与持续失败反馈。保留本机访问及模型数据使用说明，沿用现有 token、12/14px 字号、0.5px 分隔与键盘焦点。具体契约见 [MCP 设置](docs/mcp-settings.md)和[本机 HTTP](docs/mcp-streamable-http.md)。

前端验证依据现有 `package.json` 执行 `npm run build` 并执行 `git diff --check`；浏览器预览与 Tauri 真实运行分开记录，Windows / macOS Intel / Apple Silicon 分开标注 PASS、FAIL、NOT_RUN 或 UNAVAILABLE。源码构建不能替代真实平台、视觉、在线下载或全新设备安装验收。本次已实现本规范的前端重构，最终交付与验证范围见 [UI 调整汇总](docs/task-ui-final-validation.md)，各阶段记录保留当时的运行证据。


备份恢复使用独立滚动区及现有 Field / ToggleGroup / Button / Progress，不新增视觉 token。选择备份位置后由核心新建唯一子目录；恢复分别选择备份目录与恢复文件保存位置，任一步取消都不开始操作。页面展示真实文件处理计数 / 字节、阶段、终态结果与位置；准备阶段使用不确定进度，不能用模拟百分比。进入最终保存阶段后禁用取消，已接受的取消须先于提交生效。切页后可继续处理，返回设置恢复当前状态；关闭应用等待取消和实际 worker 回收。

“备份说明”按需展开，区分可迁移的资料逻辑包与可能含设置 / 凭据、仅供本机版本回退的升级前数据库备份。恢复缺媒体是可用结果，提示可在知识库重新关联；非空库、活动任务、选择失败、损坏包及连接失败保持各自错误或禁用原因，并提供可执行的重新读取或重试。

### 13.8 轻量素材库入口

主导航依次为下载中心、下载任务、素材库、系统设置、关于软件。原工作台不再单独展示；选题、专题、比较和结构化拆解退出默认导航，已有服务与历史资料保留。

下载成功仍登记资产与文件，新资产默认未收录。完成视频在卡片模式中使用心形图标收藏，未收藏为空心，收藏后为红色实心；再次点击或按 Space 可取消。收藏使用当前任务的独立等待状态，不禁用其他卡片，不改变卡片选中态或重载封面。列表模式沿用文字操作，任务菜单可打开详情或移出。重复下载保持已有收藏状态。列表默认只展示已收录素材，展示封面、标题、作者、平台、分类、标签和文案状态，支持关键词、分类、标签、平台筛选及批量分类标签操作。内部手动导入服务继续保留，默认素材库不展示导入与已移出入口；重新收藏仍可从下载任务完成。

搜索命中的文案或笔记可直接打开相应内容。转录、备份与恢复进度保留在对应操作处；关键帧不在素材详情提供入口，已有数据与 MCP 服务保留；未保存保护和文件生命周期沿用既有契约。1440 × 900、1280 × 800 使用双列详情，1024 × 680 使用单列。
