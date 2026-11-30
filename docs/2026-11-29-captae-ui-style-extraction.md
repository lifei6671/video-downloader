# Captae UI 风格提取记录

日期：2026-11-29

用途：记录参考项目的真实视觉特征、来源及映取的采纳决策。**后续开发必须执行 [DESIGN.md](../DESIGN.md) 3.4；本记录中的 Captae 原始值不是映取的第二套 token。**

## 1. 提取范围与证据

参考本机 `F:\wx_lifeilin\github.com\Captae`，提交 `aa60a59af2c083d2f1b176f7d8ef7e244a255f28`，上游为 [sol1560/Captae](https://github.com/sol1560/Captae)。初始提取阅读其设计规范、动效规范、主题CSS、页面和设置表单，并目视检查仓库三张截图。当时没有运行原生应用，不将截图比例当作CSS像素测量；后续已实际查看本机运行中的下载、素材库及来源筛选，补齐结果见 [逐页对照验证](2026-11-29-captae-download-library-validation.md)。

| 证据 | 作用 |
| --- | --- |
| [界面规范](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/docs/design/README.md) | 明确中性近白、局部轻玻璃、近黑主按钮和蓝色强调的设计意图 |
| [theme.css](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/apps/desktop/src/theme.css) | `:root`、`.cp-main`、`.cp-topbar`、`.cp-composer`、`.cp-job`、`.cp-dcard`、`.cp-tile`、`.cp-set-row` 的实际取值 |
| [下载截图](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/screenshots/downloads.png) | 任务条目、输入浮层、右侧步骤详情的层级关系 |
| [素材库截图](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/screenshots/library.jpg) | 横向封面卡片、紧凑工具栏、右侧素材信息 |
| [设置截图](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/screenshots/settings.png) | 中性浅凹面分组、同行标签/控件、细线及主次操作 |
| [动效规范](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/docs/MOTION.md) | 高频操作即时、鼠标选中详情轻淡入、减少动效和透明度处理 |
| [Downloads.tsx](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/apps/desktop/src/pages/Downloads.tsx) / [Library.tsx](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/apps/desktop/src/pages/Library.tsx) | 列表与选中详情的联动、窄内容区浮卡、页内状态组织 |
| [设置实现](https://github.com/sol1560/Captae/blob/aa60a59af2c083d2f1b176f7d8ef7e244a255f28/apps/desktop/src/dialogs/Settings.tsx) | 表单分组及设置行结构；不据此引入其额外设置能力 |

这些文件和截图定义观察到的参考风格；产品能力及执行规则仍由映取当前源码、专项契约和已确认迁移范围决定。

## 2. 风格特征与采纳决策

| 特征 | Captae 的具体表现 | 映取必须采用的方向 |
| --- | --- | --- |
| 中性灰白 | 灰侧栏、近白主区、白内容卡片，背景没有米黄、青绿或蓝紫染色 | Radix gray 表面分层，真实封面成为视觉焦点 |
| 单一蓝色强调 | 蓝用于进度、链接、焦点和选择点，主要按钮近黑 | 分离近黑动作 token 与蓝色交互 token，不再用一个 primary 同时控制按钮和所有进度 |
| 内容不透明 | 下载条目、网格卡片、详情和正文保持白色实底 | 内容层实色；玻璃只给悬浮顶栏、输入和菜单 |
| 浅层次 | 细线、克制投影、浅凹面和圆角，不靠大面积颜色分区 | 明确卡片/详情/浮层的阴影权限，禁止每个区域都包重阴影卡片 |
| 封面优先 | 素材网格为上图下文，下载为横向条目，右侧有大预览 | 素材卡片改为16:10横向封面框架；图集/视频完整预览继续保持自然比例 |
| 紧凑阅读 | 标题、来源/规格、阶段/进度分层 | 保留三档字体，长错误扩高或进入持续详情，不裁掉错误 |
| 主从联动 | 列表点选后右侧显示该任务/素材 | 两页共享详情骨架，窄窗用Sheet，播放继续用现有媒体Dialog |
| 设置行 | 浅灰组面、左标签右控件、行间0.5px分隔 | 采用用户图二的独立左右分栏面板和图一的行式设置风格，右侧浅灰分组、白色控件与近黑开关 |
| 少量状态色 | 小图标、小字和下一步动作，不将标题当状态标签堆放 | 取消标题旁/封面角落的彩色生命周期Badge，使用中性状态行和语义图标 |
| 稳定反馈 | 高频选择不运动，数字等宽，错误旁有恢复动作 | 点击/键盘都有反馈；尊重减少动效，不照搬弹簧、扫光和按压缩放 |

## 3. 参考原始数值与 token 转译

### 3.1 颜色与材质

下表原始值来自 `theme.css` 的 `:root`。映取颜色必须使用 Radix，最终精确值以 `DESIGN.md` YAML 为准。

| Captae 原变量 | 原始值 | 映取语义映射 |
| --- | --- | --- |
| `--side` / `--main` / `--card` / `--well` | `#ebebeb` / `#f7f7f7` / `#ffffff` / `#f3f3f3` | sidebar / background / surface / surface-control，使用中性gray色阶 |
| `--ink` / `--ink-2` / `--ink-3` | `#171717` / `#525252` / `#8b8b8b` | 正文/辅助采用gray-12/11，辅助文字不按原灰值机械降低对比 |
| `--accent` / `--accent-ink` | `#007aff` / `#0066d6` | blue-9用于进度，blue-11用于小号链接 |
| `--ok` / `--warn` / `--err` | `#1f8f50` / `#c2660a` / `#d6382a` | jade/amber/red语义色，仅上小图标和必要文字 |
| `--glass` / `--glass-main` / `--glass-strong` | 白68% / 主区74% / 白82% | 从Radix基色透明混合，保留层级而不是复制原色板 |
| `--glass-blur` | `blur(24px) saturate(1.8)` | 仅单层悬浮表面允许，系统减少透明度或不支持时使用实色 |
| `--glass-edge` | 内侧0.5px亮边 | 边线从white与透明度组合，不重复叠1px边框 |
| `--scrim` | `rgba(140,140,140,.5)` | Radix gray-9透明混合，保持中灰遮罩 |

Radix 值核对 [官方浅色色阶源码](https://github.com/radix-ui/colors/blob/main/src/light.ts)。用途按 [官方阶次说明](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale)：背景和控件底、边界、实色与文字分别使用适当阶次；项目仍须检查实际组合对比。

### 3.2 尺寸与布局

| Captae 源位置 | 实际观察值 | 采纳或适配 |
| --- | --- | --- |
| `.cp-main` | 外侧8px间距、12px圆角、356px详情列 | 采纳内嵌主区；详情列适配映取三视口为344/316px |
| `.cp-topbar` | 56px高，标题15px，工具间距12px | 采纳高与间距；标题保持映取20px，不新增15px字号 |
| `.cp-job` / `.cp-thumb` | 条目14px圆角，120×68px封面，14px列间距，约10px内边距 | 下载条目沿用关系，内边距统一12px |
| `.cp-dcard` / `.cp-preview` | 16px外圆角，约10px内边距，16:9封面 | 详情保留该结构，内边距统一12px；完整媒体另用原播放器 |
| `.cp-tile` / `.cp-tile-media` | 卡片14px圆角、6px内边距、16:10媒体、9px内圆角 | 卡片14px配6px留白，内媒体圆角统一8px，更接近同心关系 |
| `.cp-grid` | 最小列宽200px、间距12px | 素材卡片采用；保留映取额外的紧凑列表模式 |
| `.cp-composer` / `.cp-dock` | 输入外壳20px圆角、底部16px、悬浮玻璃 | 保留底部浮层结构，复用映取三行输入与解析交互 |
| `.cp-group` / `.cp-set-row` | 12px组圆角、12px水平留白、行最小50px、上下8px、列间16px | 原始参考值；用户两张新参考图对应的面板及行距以 DESIGN.md 3.3 为准 |
| `Downloads` / `Library` 的 `useWideEnough` | 主区不足900px改浮卡，源侧栏244px | 保留自适应原则；不复制900px和244px，使用映取1100px断点与192/56px侧栏 |

这些数值来自源码，而非对2880像素截图直接等比换算。映取适配后的所有数值必须集中在 `DESIGN.md` YAML，不能从本表随意拼接一套样式。

### 3.3 字体、图标与动效

- Captae 使用 Geist/苹方、13.5px正文、12–12.5px元信息，主要图标来自Hugeicons。采纳无衬线、紧凑层级和等宽数字；映取保留本地字体、12/14/20px与Lucide，不新增字体或图标依赖。
- Captae 明确要求高频切页与键盘选择即时，鼠标切换详情120ms透明度。这一原则采纳；其他浮层显隐统一到映取250ms ease-out。
- Captae 的按压缩放、列表弹簧、步骤绘制、呼吸/扫光不采纳；卡片悬停不抬升、界面减少动效的项目约束优先。
- 原生系统窗口按钮与品牌属于各自应用，不复制其Logo、截图中的电影封面或Mac红黄绿按钮。

## 4. 页面语言与状态范式

下载页负责“现在进行到哪、为何失败、下一步能做什么”，素材库负责“有哪些可用成果、在哪里、怎么使用”。已完成记录可在两处引用同一素材，不能用两份数据模拟页面拆分。

主要动作近黑，每个局部任务只有一个推荐动作；并列操作通过中性次级/ghost样式区分。取消与危险操作明确命名，不能通过颜色猜测。复制、保存、跳转、取消等均有可感知反馈。

错误使用“小图标 + 原因 + 可行操作”，持续保存在任务或详情。认证证据不足不显示“重新登录即可解决”；网络失败不借用参考文案承诺断点恢复。只有真实阶段可显示完成标记。

界面去掉中点分隔、重复副标题、装饰性眉题和解释性段落；保留影响选择、权限与失败恢复的必要信息。长标题用Tooltip提供全文，必要错误不能只放Tooltip。

## 5. 规则落地与检查入口

后续开发按以下顺序读取：

1. [项目设计规范](../DESIGN.md)：必须遵守的token、布局、组件、交互及视觉阻断项。
2. [UI迁移方案](2026-11-29-captae-ui-migration-plan.md)：功能范围、任务/素材边界、清理语义和实施步骤。
3. 本记录：追溯为何采用该样式，辨别原始参考与项目适配，不直接复制参考实现。

项目已有 `AGENTS.md` 已要求使用 `DESIGN.md`；本次不增加另一份工作规范。旧版蓝色主按钮、雾蓝灰结构、连续下载列表、3:4信息流封面及彩色状态徽标由 `DESIGN.md` 3.4 对应条目替换，不能作为后续开发的备选风格。

本轮只更新规范与文档。未启动参考原生程序、未修改映取实现、未完成浏览器/原生/安装包视觉验收。
