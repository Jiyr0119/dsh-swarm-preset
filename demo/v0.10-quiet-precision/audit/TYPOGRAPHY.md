# 蜂群编队（Swarm Formation）侧栏排版审计与 v0.10 字体规范

- **审计对象**：`@jiyr0119/dsh-swarm-preset` v0.9.1，源码基线 `HEAD = 2e584ad`（`docs: record v0.9.1 publication and plugin display verification`），工作区干净；范围 `src/client` 全部 18 个文件、10,754 行。
- **审计日期**：2027-01-02。
- **审计性质**：只读审计与规范建议；**未修改仓库任何文件**，未派子代理，未启动浏览器对运行中 UI 做逐像素测量；图表换行结论来自对 `planModel.ts` 自带估算函数的离线模拟（下文标 `[拟]`）。
- **产出**：本报告；支撑脚本与数据同在 `/tmp/swarm-v10/audit/`（`inventory.mjs`、`summary.mjs`、`counts.mjs`、`lists.mjs`、`gen-appendix.mjs`、`simulate-wrap.mjs`、`asar.mjs`、`typography-inventory.csv`、`appendix.md`、宿主 token 抽取文件）。
- **证据标记**：
  - `[实]` 源码/命令/脚本直接得到的事实（可复现，附 `file:line` 或输出）；
  - `[宿主]` 从本机 DSH 0.4.0-rc.1 的 `app.asar` 中读到的定义与用法；
  - `[拟]` 用源码估算函数做的离线模拟，不是浏览器渲染；
  - `[图]` 对仓库既有截图的人工观察，不是像素测量；
  - `[判]` 设计判断/建议，**未经浏览器验证**；
  - `[未]` 明确未验证的风险/限制。

---

## 0. 一页结论（TL;DR）

**实测现状（`[实]`）**

| 指标 | 现状 | 证据 |
|---|---|---|
| 含排版声明的文件 | 9 个（共 652 处静态声明 + 6 处动态/类型 + 7 处其他匹配） | `inventory.mjs` 输出 |
| 字号种类 | **12 个数值字号 + 1 个相对字号**：11、11.5、12、12.5、13、13.5、14、19、20、21、22、32、0.92em | 附录 A |
| 11px 占比 | **146 / 264 = 55.3%**；11+11.5 = **200 / 264 = 75.8%** | 附录 A |
| 12–13.5px 区间 | 32+14+3+6 = **55 / 264 = 20.8%** | 附录 A |
| ≥14px 数值字号 | **8 / 264 = 3.0%**（14×2、19、20×2、21、22、32） | 附录 A |
| 字重种类 | **8 种**：400×2、500×3、550×1、600×26、650×37、660×3、680×8、700×34 | 附录 B |
| 非标准字重 | 550/650/660/680 共 **49 / 114 = 43.0%**；≥650 的字重占 **82 / 114 = 71.9%** | 附录 B |
| 行高写法 | **13 种倍率 + 3 种 SVG px**：1、1.12、1.15、1.2、1.3、1.35、1.4、1.45、1.5、1.55、1.6、1.65、1.7；14.5、15、16 | 附录 C |
| 字距写法 | **6 种**：.01em、.06em×6、.08em×3、.1em、.14em×3、.16em；其中 **10/15 落在含中文的标签上** | 附录 D |
| 全大写英文标签 | **5 处**：`SWARM FORMATION · v0.9`、`SWARM · v0.9`、`SESSION COST`、`DELIVERY RECEIPT`、`LEAD`（另有 `AC-01` 编号） | §2.5 |
| `textTransform` | **0 处**；全大写全部是字面量 | `inventory.mjs` |
| 排版 token | **0 个**；`theme.tsx` 不声明任何字体；字号全部内联硬编码 | `grep -c font theme.tsx` = 0 |
| 字号下限定义 | **4 处各自为政**：`tokens.ts:44` 的 `MIN_FONT_SIZE = 11`、`FormationGraph.tsx:62` 的 `FONT_META = 11`、`planModel.ts:653` 默认参数 11、`FormationPanel.tsx` 直接写 11 | §2.7 |
| 等宽栈 | **4 份**：`tokens.ts:41`、`HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31`（后三处是重复字面量） | §2.6 |

**建议（`[判]`；已与 design-lead 的 `/tmp/swarm-v10/design/quiet-mock.html` 对齐）**

- **6 个字号档**：**12 / 13 / 14 / 16 / 20 / 28**。角色：**12** 标签/字段/辅助/紧凑数据；**13** 正文与名字；**14** 泳道/阶段名、次级卡片、KPI 小数字（hero 四事实、成员 Token、约束/图表小数字）；**16** 区块标题/顶层卡片标题（会话成本、交付回执）；**20** 展示（hero 编队名、compact 标题、成本主指标）；**28** 仅主 KPI（总 Token）。**11px 退役**（全站 0 处；若浏览器实测 SVG 必须，才允许纯 ASCII 等宽元数据 11px，见 §5.4）。
- **3 个字重档**：**400 / 500 / 600**。删 550/650/660/680/700；700 全部降为 600。分工：400 正文/辅助/字段名；500 标签/表头/紧凑数字；600 标题/名字/KPI/状态。
- **6 个行高语义带**：KPI 1.15；展示 1.3；标题 1.4–1.45；标签/紧凑 1.5；正文/辅助 1.6（13→21px）；仅独立符号/图标允许 1；SVG 用整数行步 17（13 名字）/20（14 阶段名）/16（12 元数据）。
- **字距**：**产品区 0**（quiet-mock 13:08 最新版产品文本已无任何 `letter-spacing`；仅设计稿板头 `.bh-tag` 的 `.02em` 不计入产品）；中文 0。旧 `.06/.08/.1/.14/.16em` 共 15 处全部删除。**全大写英文 eyebrow 5 处全部删除**（含 `SWARM FORMATION · v0.9`、`SWARM · v0.9`、`SESSION COST`、`DELIVERY RECEIPT`、`LEAD`；quiet-mock 13:08 已无英文品牌行，仅保留中文 eyebrow “蜂群编队 / 编队与执行” 12/500/0 与 `AC-1…AC-6` 编号；若产品仍要品牌行，至多 1 处 `SWARM FORMATION` 12/500/0，不设字距）。
- **字体**：正文继承宿主 `--dsw-font-family`；等宽统一为单一 token，贴近宿主 `--ds-font-family-code`（含 PingFang SC / Microsoft YaHei 回退，去掉裸 `monospace` 尾巴）；等宽只用于 ASCII 的 ID/模型/effort/Token/时间/编号/阶段号；数字列补 `tabular-nums`。
- **宿主 token 结论（`[宿主]`）**：DSH **确实提供** `--dsw-font-*` 复合 `font` token：`xxxs-11`、`xxs-12`、`xs-13`、`s-14`、`base-16`、`l-20`、`xl-24` 及其 strong 变体（仅 500 字重），定义在 app.asar 内 `dsh-client-ui-theme/src/styles/gradient-shadow-text.css:186-283`。但宿主 composite token 只有 400/500（24px 档为 600），行高固定 14/18/20/22/24/28/32；本规范需要 600 的标题/KPI 和更松的 CJK 行高，因此建议**借宿主的字号/字体栈，不直接套 composite token 的固定字重**，定义一层本地语义 token（§5.6）。
- **落地量（估算）**：9 个源文件 + `tokens.ts`（新增 `typography.ts`）+ 5 个测试文件；静态排版声明 652 处（字号 264、字重 114、行高 217、字距 15、字体族 42）。其中字号 **257/264 数值会变**（仅 7 处保持：12×3、13×2、20×2）；字重 **83/114 会变**；行高至少 38 处必改、按角色重排约 100 处量级；字距 15 → 0（产品区）；全大写英文 5 → 0；3 份重复 mono 栈合并为 1。

**为什么更舒服（`[判]`，量化推导见 §5.5）**

1. 现在 11–13.5 之间挤了 **6 个字号**（11、11.5、12、12.5、13、13.5），0.5px 级差在同字重下几乎不可辨，层级只能靠 13.5→19 以上的跳变，于是观感是“一片很小的字 + 突然很大的数字”。新档 12/13/14 分别绑定 Label/Meta、Body/Name、Lane/KPI 小数字，12 以下不再有档，真正读的正文从 11–12 提到 13/1.6（21px）。
2. 现在 **71.9% 的静态字重 ≥650**、43% 是非标准 550/650/660/680；这些值在 PingFang SC / SF / Segoe UI / 微软雅黑 等非可变字体上会被吸附或合成，跨平台不稳，还会让标题、标签、数字一起“喊”。新规范 3 档真实字重，标题/名字/KPI 600，正文/字段名 400，表头/标签/紧凑数字 500。
3. 32px 等宽总数字对 11px 正文的比是 **2.91×**；改 28/13 后为 **2.15×**；hero 四个事实数字 22→**14**、KPI 条 19→**14**、成本占比 21→**20**、容量 20→**20**；全页只保留 1 个 28 与 3 个 20。KPI 仍然突出，但不再压过一切。
4. 去掉中文上的 .06/.08/.1em 字距和 5 个全大写英文 eyebrow 后，标题不再靠“大字距 + 全大写 + 双语文案”装饰；420px 侧栏里也省回横向空间（`[图]` 现有窄侧栏截图里 `SESSION COST` 与 `会话成本` 并存）。

> 边界：本报告只审计**排版层**。“太浮夸”还涉及 hero 深空渐变/极光、阴影、发光点、胶囊描边、动效等——那些不在本报告范围，由 design-lead 的 quiet-mock 处理；但字号/字重/字距/全大写这四项是独立可量化的排版诱因。

---

## 1. 审计范围、方法与数据口径

### 1.1 范围

- 全量扫描 `src/client/**/*.{ts,tsx}`，覆盖题目点名的 `formation/HeroBand.tsx`、`formation/theme.tsx`、`formation/CostConsole.tsx`、`formation/ReceiptCard.tsx`、`FormationGraph.tsx`、`FormationPanel.tsx`、`PlanCharts.tsx`、`ExecutionCharts.tsx`、`index.tsx`、`planModel.ts`；另外检查了 `formationGraphModel.ts`、`executionModel.ts`、`formation/costModel.ts`、`formation/receiptModel.ts`、`tokens.ts`、`formation/theme.tsx`（这些文件无排版声明，除 `tokens.ts` 的 `MONO`/`MIN_FONT_SIZE`）。
- 宿主观测：本机 `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar` 内 `dsh/node_modules/@deepseek-ai/*`（宿主包版本 0.4.0-rc.1，与插件 `engines.dsh: ^0.4.0-rc.1` 对齐）。用 `/tmp/swarm-v10/audit/asar.mjs` 只读解析 asar 头并读取文件，未解包写入安装目录。
- 同级插件：`dsh-mission-deck`、`dsh-git-review`、`dsh-service-console`、`dsh-workspace-explorer` 的 `src`，仅用于对照。

### 1.2 计数口径（重要）

- 正则匹配 `fontSize\s*[:=]` 等形态，共命中 `fontSize` **270**、`fontWeight` **120**、`lineHeight` **218**、`letterSpacing` **15**、`fontFamily` **42**，合计 **665** 行级匹配。
- 其中 **静态排版声明 652 处**：
  - `fontSize` **264** 处（字面量 181 + 常量引用 83：`FONT_META` 59、`FONT` 22、`FONT_BODY` 2）；
  - `fontWeight` **114** 处；
  - `lineHeight` **217** 处；
  - `letterSpacing` **15** 处；
  - `fontFamily` **42** 处。
- 其余 13 处为：`fontSize` 3 处动态透传（`PlanCharts.tsx:156` 的 `fontSize={run.fontSize}`、`:160` 的 `` `${run.fontSize}px` ``、`planModel.ts:926` 的 `fontSize: meta.fontSize`）+ 3 处类型/参数声明（`planModel.ts:627`、`:733`、`:919`）；`fontWeight` 3 处条件表达式（`PlanCharts.tsx:157`、`:791`、`ReceiptCard.tsx:231`）+ 3 处类型/透传（`planModel.ts:734`、`:919`、`:927`）；`lineHeight` 1 处类型（`planModel.ts:919`）。
- 常量已代入有效值：`FONT_META = 11`（`FormationGraph.tsx:62`）、`FONT_BODY = 12`（`:63`）、`FONT` = `MIN_FONT_SIZE` = 11（`PlanCharts.tsx:39`、`ExecutionCharts.tsx:34`、`tokens.ts:44`）。
- 行号均为 1-based；路径相对仓库根。
- 另有 SVG `<text fontSize={...}>`：其模式同样被 `fontSize` 正则捕获；`planModel.ts` 的布局 run 字号见 §2.2 与 §3.1。

**与同伴审计口径的对照（避免数字对不上）** `[实]`

- 本报告：**生效的 fontSize 声明 264 处**（数字字面量 180 处 + 文件内常量引用 83 处 + `0.92em` 1 处），其中 11×146、11.5×54，合计 200（75.8%）。
- `IMPACT.md`：报“179 个数字字面量、12 值、118 处 <12px（66%）”——只统计数字字面量（64×11 + 54×11.5），不含 `FONT_META`/`FONT` 常量引用；其“269 总引用”与本报告 270 的 1 处差异来自是否计入 `FONT_TITLE` 定义/某处动态引用。`VISUAL.md` 的 248 是另一种提取口径。
- 两种口径结论一致：**约四分之三的生效字号 ≤11.5px，11–13.5 区间挤了 6 档**；本报告采用“生效声明”口径是因为它反映实际渲染的分布。

### 1.3 未做的验证

- **未在浏览器/真实 Host 中渲染并测量**：字重在不同系统字体上的实际落点、12px SVG 节点在 420px 侧栏中的换行与高度、MiniFormationGraph 在 360px 卡片中的 KPI 换行、以及长文可读性，均需实现后实机验证（`[未]`）。
- 截图观察只能说明“现状观感”，不能替代测量；截图 DPR/侧栏 CSS 宽度未从图片元数据确认（`[图]`/`[未]`）。
- 未运行仓库测试（避免写缓存/改动工作区）；测试冲突分析基于静态读取测试断言 + 对 `planModel` 估算函数的离线模拟（`[实]`/`[拟]`）。

---

## 2. 全量盘点（`[实]`，脚本产物见附录与 CSV）

### 2.1 按文件总表

| 文件 | fontSize | fontWeight | lineHeight | letterSpacing | fontFamily | 合计（含类型/动态） |
|---|---:|---:|---:|---:|---:|---:|
| `src/client/FormationGraph.tsx` | 77 | 31 | 72 | 2 | 16 | 198 |
| `src/client/FormationPanel.tsx` | 53 | 19 | 44 | 2 | 7 | 125 |
| `src/client/formation/CostConsole.tsx` | 32 | 10 | 28 | 4 | 2 | 76 |
| `src/client/formation/ReceiptCard.tsx` | 28 | 18 | 23 | 4 | 4 | 77 |
| `src/client/ExecutionCharts.tsx` | 28 | 13 | 19 | 0 | 7 | 67 |
| `src/client/PlanCharts.tsx` | 21 | 7 | 14 | 0 | 4 | 46 |
| `src/client/planModel.ts` | 18 | 16 | 7 | 0 | 0 | 41 |
| `src/client/formation/HeroBand.tsx` | 12 | 6 | 11 | 3 | 2 | 34 |
| `src/client/index.tsx` | 1 | 0 | 0 | 0 | 0 | 1 |
| **合计** | **270** | **120** | **218** | **15** | **42** | **665** |

> `fontSize` 270 = 静态 264 + 动态 3 + 类型 3；`fontWeight` 120 = 静态 114 + 条件 3 + 类型/透传 3；`lineHeight` 218 = 静态 217 + 类型 1。静态合计 652。

### 2.2 字号完整清单（264 处静态）

| 字号 | 次数 | 占比 | 所在文件（次数） |
|---|---:|---:|---|
| **11** | **146** | 55.3% | Execution 10、FormationGraph 60、FormationPanel 11、PlanCharts 12、CostConsole 25、HeroBand 5、ReceiptCard 16、planModel 7 |
| **11.5** | **54** | 20.5% | Execution 13、FormationGraph 5、FormationPanel 20、PlanCharts 3、HeroBand 4、ReceiptCard 5、planModel 4 |
| **12** | **32** | 12.1% | Execution 4、FormationGraph 3、FormationPanel 16、PlanCharts 3、CostConsole 3、ReceiptCard 3 |
| **12.5** | **14** | 5.3% | Execution 1、FormationPanel 4、PlanCharts 1、HeroBand 1、ReceiptCard 3、index 1、planModel 3 |
| **13** | **3** | 1.1% | FormationGraph 3 |
| **13.5** | **6** | 2.3% | FormationGraph 6 |
| **14** | **2** | 0.8% | CostConsole 1、ReceiptCard 1 |
| **19** | **1** | 0.4% | FormationPanel 1 |
| **20** | **2** | 0.8% | CostConsole 1、HeroBand 1 |
| **21** | **1** | 0.4% | CostConsole 1 |
| **22** | **1** | 0.4% | HeroBand 1 |
| **32** | **1** | 0.4% | CostConsole 1 |
| **0.92em** | **1** | 0.4% | FormationPanel 1（`codeStyle`） |
| **合计** | **264** | 100% | — |

- 完整 `file:line` 见 **附录 A**；CSV 见 `typography-inventory.csv`。
- 11px 的 146 处里，**59 处来自 `FONT_META`（`FormationGraph.tsx:62` 定义为 11）**、**22 处来自 `FONT`（`PlanCharts.tsx:39` / `ExecutionCharts.tsx:34` = `MIN_FONT_SIZE`）**、65 处直接写 11；即约 81 处通过常量间接出现，说明“11px 是事实上的全局正文/元数据默认值”，而不是少量例外。
- `FONT_TITLE = 12.5`（`FormationGraph.tsx:64`）**是死常量**，全仓无引用（`grep -rn FONT_TITLE` 仅定义行）。
- SVG 文本字号（`planModel.ts`）：name / stage-name **12.5**（L937、1064、1209）；access **11.5**（L940）；stage-number / parallel **11.5**（L1039、1049、1193）；model / seat / unbound / binding / source **11**（L948、951、958、961、965）；窄布局 stage-number **11**（L1222）；`wrapSvgText` 默认参数 **11**（L653）。合计 13 处渲染 run 字号，另 1 处默认参数。
- 相对字号仅 `FormationPanel.tsx:996-997` 的 `fontFamily: MONO` + `fontSize: '0.92em'`（行内 code，嵌在 12.5/13 正文里约 11.5–12px）。

### 2.3 字重完整清单（114 处静态 + 3 条件）

| 字重 | 次数 | 占比 | 所在文件（次数） | 典型用途 |
|---|---:|---:|---|---|
| 400 | 2 | 1.8% | FormationPanel 1、planModel 1 | 极少；仅表格子行、SVG model |
| 500 | 3 | 2.6% | planModel 3 | 仅 SVG seat/unbound/source |
| 550 | 1 | 0.9% | planModel 1 | SVG access |
| 600 | 26 | 22.8% | Execution 3、Graph 8、Panel 7、Plan 1、Cost 2、Receipt 5 | 状态、标签、按钮、部分正文强调 |
| **650** | **37** | **32.5%** | Execution 5、Graph 6、Panel 7、Plan 2、Cost 1、Hero 3、Receipt 7、planModel 6 | 被当作“默认强调”：标题、标签、名字、按钮、SVG |
| 660 | 3 | 2.6% | Graph 3 | agentName / stage.name / seat.roleName |
| 680 | 8 | 7.0% | Graph 6、Cost 1、Receipt 1 | h4 卡片标题 |
| **700** | **34** | **29.8%** | Execution 5、Graph 8、Panel 4、Plan 2、Cost 6、Hero 3、Receipt 4、planModel 2 | KPI、编号/图标、Hero、按钮、状态 |
| **合计** | **114** | 100% | — | — |

- 完整 `file:line` 见 **附录 B**。
- 条件字重 3 处：`PlanCharts.tsx:157`（`fontWeight={run.fontWeight}`，值来自 `planModel`）、`PlanCharts.tsx:791`（`item.step === level ? 650 : 400`）、`ReceiptCard.tsx:231`（`model.hasVerification ? 600 : 400`）。
- **非标准值 550/650/660/680 共 49 处 = 43.0%**；**≥650 共 82 处 = 71.9%**；700 单独 34 处 = 29.8%。若把“650 当作 semibold、700 当作 bold”的意图算进去，等于全站近四分之三的强调都落在 non-regular 档，且其中 43% 不是标准 CSS 字重。`[实]`
- 标准 400/500/600 合计 31 处（27.2%），其中 400 仅 2 处——**正文的 400 字重几乎缺席**，大部分说明文字也伴随 600/650 的强调（如 `ReceiptCard.tsx:178` 的 summary、`FormationPanel.tsx:653` 的 summary、很多 11px 标签）。
- 无 800/900；无 italic；无 `font-stretch`/`font-variation-settings`。`[实]`

### 2.4 行高写法（217 处静态 + 1 类型）

| 写法 | 次数 | 占比 | 典型位置 |
|---|---:|---:|---|
| 1.5 | 90 | 41.5% | 大量正文/说明/chip/SVG 容器默认值 |
| 1.45 | 46 | 21.2% | 11–11.5px 笔记、meta、SVG binding、tables |
| 1.4 | 29 | 13.4% | 标题、小标签、KPI 标签 |
| 1.55 | 18 | 8.3% | 说明段落（如 `FormationPanel.tsx:688/710/889/938`） |
| 1.35 | 7 | 3.2% | 卡片标题、mini KPI |
| 1 | 6 | 2.8% | 独立 glyph/数字（`ReceiptCard.tsx:136/306/369`、`FormationGraph.tsx:452`、`PlanCharts.tsx:518/717`） |
| 1.6 | 4 | 1.8% | 少数 chip/按钮 |
| 15（SVG px） | 3 | 1.4% | `planModel.ts:944/958/961` |
| 1.15 | 2 | 0.9% | KPI（`FormationPanel.tsx:251`、`CostConsole.tsx:85`） |
| 1.2 | 2 | 0.9% | KPI（`HeroBand.tsx:98`、`CostConsole.tsx:350`） |
| 1.3 | 2 | 0.9% | hero 编队名（`HeroBand.tsx:346`）、`PlanCharts.tsx:632` |
| 1.65 | 2 | 0.9% | chip（`CostConsole.tsx:242`、`PlanCharts.tsx:744`） |
| 1.7 | 2 | 0.9% | pill（`ReceiptCard.tsx:131`）、`FormationPanel.tsx:291` |
| 14.5（SVG px） | 2 | 0.9% | `planModel.ts:948/951` |
| 1.12 | 1 | 0.5% | 总 Token 32px（`CostConsole.tsx:256`） |
| 16（SVG px） | 1 | 0.5% | `planModel.ts:937` |
| `number` | 1 | — | 类型声明（`planModel.ts:919`） |
| **合计** | **218** | — | 静态 217 |

- **13 种倍率 + 3 种 SVG px = 16 种写法**。1.5 / 1.45 / 1.4 三种占 76.1%。
- 中文正文/说明（11–12.5px）主要落在 1.45–1.55；1.6 仅 4 处、1.65 仅 2 处。SVG 多行行步为 16（1.28×）、15（1.30–1.32×）、14.5（1.32×），对可能换行的中文节点名偏紧。
- 独立 glyph 使用 `lineHeight: 1` 是合理的；但 `FormationGraph.tsx:452`（阶段编号 11px，行高 1）与 `PlanCharts.tsx:518/717`（图内数字/图例，11px）也用了 1，需在规范中限定为“仅独立符号/无下行字母的单行数字”。`[实]`/`[判]`

### 2.5 字距与“全大写”写法（15 处字距；5 处全大写英文）

**字距（`letterSpacing`，共 15 处，6 种值）** `[实]`

| 值 | 次数 | 位置 | 作用对象 |
|---|---:|---|---|
| `.06em` | 6 | `CostConsole.tsx:250/297/342`、`ReceiptCard.tsx:211/230/251` | **中文标签**（总 Token、缓存读占比、Host 并发容量 vs 模式预算、验收项、独立验证、未验证项） |
| `.08em` | 3 | `FormationGraph.tsx:426`、`HeroBand.tsx:97/293` | `LEAD`（英文）；hero 中文 KPI 标签；中文 eyebrow“蜂群编队 / 编队与执行” |
| `.14em` | 3 | `FormationGraph.tsx:1699`、`CostConsole.tsx:239`、`ReceiptCard.tsx:115` | `SWARM · v0.9`、`SESSION COST`、`DELIVERY RECEIPT`（全大写英文） |
| `.16em` | 1 | `HeroBand.tsx:291` | `SWARM FORMATION · v0.9`（全大写英文） |
| `.1em` | 1 | `FormationPanel.tsx:630`（用于 `:702`） | 中文 eyebrow“蜂群编队 / 编队与执行”（空态） |
| `.01em` | 1 | `FormationPanel.tsx:199` | 中文区块标题（SectionTitle） |

- 合计：**10 处字距作用于含中文的文本**（`FormationPanel.tsx:199/630`、`CostConsole.tsx:250/297/342`、`HeroBand.tsx:97/293`、`ReceiptCard.tsx:211/230/251`），**5 处为纯英文全大写**（`Graph:426/1699`、`Cost:239`、`Hero:291`、`Receipt:115`）。完整行见 **附录 D**。
- 中文加字距会让本来方正的字间出现不自然的空隙，尤其在 11px 且 1.45 行高时；“总 Token / 缓存读占比 / 验收项”这类字段名并不需要 tracking 来表达层级。`[判]`

**全大写英文标签（`textTransform: 0`，全部为字面量）** `[实]`

| 文案 | 位置 | 当前样式 | 中文对应/问题 |
|---|---|---|---|
| `SWARM FORMATION · v0.9` | `HeroBand.tsx:291` | 11px / 650 / .16em / mono | hero 品牌行；测试 `v09-client.test.tsx:707` 断言该文本 |
| `SWARM · v0.9` | `FormationGraph.tsx:1699` | 11px / 650 / .14em / mono | mini 悬浮卡头部；与“编队总览”并存 |
| `SESSION COST` | `CostConsole.tsx:239` | 11px / 650 / .14em / mono | 紧邻“会话成本”，语义重复；测试 `v09-client.test.tsx:215` 断言 |
| `DELIVERY RECEIPT` | `ReceiptCard.tsx:115` | 11px / 650 / .14em / mono | 紧邻“交付回执”，语义重复 |
| `LEAD` | `FormationGraph.tsx:426` | 11px / 700 / .08em / chip（MONO） | 紧邻 `lead.label`（主理人），语义重复 |
| `AC-{index}` | `ReceiptCard.tsx:309` | 11px / 700 / mono | 编号，属于 ID，不是 eyebrow，可保留为 12/600 mono |

- 另有 `HeroBand.tsx:293` 与 `FormationPanel.tsx:702` 的中文 eyebrow“蜂群编队 / 编队与执行”（非全大写，但带 .08em/.1em 字距），被 `v09-client.test.tsx:706`、`panel.test.tsx:175/195`、`formation-graph.test.tsx:1364/1396/1468/1489` 多处断言——**文本应保留，样式可改**。

### 2.6 字体族与等宽用法

- 正文未显式设置字体族，继承宿主 `--dsw-font-family`（`formation/theme.tsx` 没有任何 font 声明；`FormationPanel.tsx:598/616`、`FormationGraph.tsx:87` 的按钮用 `'inherit'`）。这是正确的方向。`[实]`
- 等宽出现 **42 处**引用，值分布：
  - `MONO` 28 处；`mono.fontFamily` 5 处；`mono` 2 处；`run.mono === true ? MONO : 'inherit'` 1 处；`'inherit'` 3 处；重复字面量 `'ui-monospace, …'` 3 处（`HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31`）。完整行见 **附录 E**。
  - 单一定义在 `tokens.ts:41`：`'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'`。
- 等宽被用于**含中文**的文本（`[实]`）：
  - `FormationGraph.tsx:102-120` 的 `chipBase` 设 `fontFamily: MONO`，被 `:550` 的 access chip（`W 写域`/`R 只读`）、`:272` 的来源 chip（`命名归位`）、`:279-281` 的“父级成环/席位已占/未知席位”、`:1101-1102` 的“角色名 · seatId / 机动 / 未归位”、`:1110` 的继承上下文、`:1480-1499` 的 Token 图例 chip 等复用；
  - `CostConsole.tsx:259`（`精确 {totalExactText}`）；`:199` 是数值轴（`0` 与容量上限），用 mono 合理，不计入中文滥用；
  - `FormationPanel.tsx:159-162`（accessChip 的 `W 写域`/`R 只读`）。

  当前 `MONO` 以裸 `monospace` 结尾，没有任何 CJK 字体；Windows 下这些中文会落到系统 CJK 回退（宿主 `base.css:2-6` 的注释明确说裸 `monospace` 会让 Windows CJK 掉到 SimSun）。`[宿主]` + `[未]`（未在 Windows 实机验证）
- `fontVariantNumeric` 仅 **14 处**（Execution 5、Graph 4、Panel 1、Plan 1、Cost 1、Hero 1、Receipt 1），而 KPI、Token 值、时间、表格数字大量存在，等宽与数字对齐不完整。`[实]`

### 2.7 字号下限与常量的四处定义（`[实]`）

| 位置 | 定义 | 问题 |
|---|---|---|
| `tokens.ts:44` | `MIN_FONT_SIZE = 11` | PlanCharts / ExecutionCharts 用；Graph 不用 |
| `FormationGraph.tsx:62` | `FONT_META = 11` | 60 处引用；与 `MIN_FONT_SIZE` 重复 |
| `FormationGraph.tsx:63` | `FONT_BODY = 12` | 仅 2 处引用（`:875`、`:1100`），实际 12px 并未成为正文默认 |
| `FormationGraph.tsx:64` | `FONT_TITLE = 12.5` | **死常量**，0 引用 |
| `FormationPanel.tsx` | 直接写 `11`（11 处）、`11.5`（20 处）、`12`（16 处）等 | 不引用任何常量；`FormationPanel.tsx:159-162` 的 accessChip 11.5 与 Graph 的 chipBase 11 同角色不同值 |
| `planModel.ts:653` | `wrapSvgText(..., fontSize = 11)` | 默认 11，与 token 无关；各 run 调用处又写 11/11.5/12.5 |
| `tokens.ts:41` | `MONO` 栈 | 三处文件各自复制字面量 |

- `theme.tsx` 的 `SWARM_STYLE_CSS` 只声明颜色/阴影/动效变量，**没有任何 `--sw-type-*` 或 font 变量**（`grep -c font src/client/formation/theme.tsx` = 0）。也就是说当前排版没有任何 token 层，全部散落在 JSX 内联样式与 `planModel` 的 SVG 布局里。
- 测试侧的 `smallestFontSize`（`v09-client.test.tsx:137-150`、`panel.test.tsx:142-155`、`formation-graph.test.tsx:198-211`、`plan-charts.test.tsx:88-100`）只读取 `element.style.fontSize`（且只认 `px` 结尾）和 SVG `[font-size]`。当前 `0.92em` 已经能绕过这层检查；若未来改用 CSS 变量/`font` 简写，`style.fontSize` 可能不是 px 字符串，现有下限断言会**静默失效**（`[实]` 从实现机制判断 → `[未]` 需在实现时验证 jsdom 行为）。

---

## 3. 角色—当前字号/字重/行高映射与问题

### 3.1 角色映射表（现状，`[实]`）

| 角色 | 当前字号 / 字重 / 行高 | 位置（file:line） | 主要问题 |
|---|---|---|---|
| 英文 eyebrow（全大写） | 11 / 650–700 / — / .08–.16em | `HeroBand.tsx:291`、`Graph.tsx:1699`、`CostConsole.tsx:239`、`ReceiptCard.tsx:115`、`Graph.tsx:426` | 5 处 11px + 大字距；4 处与中文标题重复；LEAD 与“主理人”重复 |
| 中文 eyebrow | 11 / 650 / .08em；11.5 / 700 / .1em | `HeroBand.tsx:293`；`FormationPanel.tsx:630→702` | 同角色两种字号/字重/字距；中文加字距 |
| Hero 编队名 | 20 / 700 / 1.3 | `HeroBand.tsx:346` | 唯一 20/700；与 22px hero KPI 并列，数字比标题大 |
| Hero 描述 | 12.5 / 400 / 1.55 | `HeroBand.tsx:347` | 正文偏小（12.5），1.55 对 CJK 偏紧 |
| Hero 备注 / next 行 | 11.5 / 400 / 1.5 | `HeroBand.tsx:349/380` | 11.5px 中文句子 |
| Hero KPI 数值 | 22 / 700 / 1.2 / mono | `HeroBand.tsx:98` | 与 20/21/19/32 并存；比编队名还大 |
| Hero KPI 标签 / 注释 | 11 / 400 / 1.4 / .08em；11 / 400 / 1.45 | `HeroBand.tsx:97/100` | 中文 label 加 .08em（未显式设字重，继承 400）；注释 11px |
| Hero 模式/方向 pill | 11.5 / 700 / 1.55；11.5 / 650 / 1.55 | `HeroBand.tsx:308-310/328-330` | 两枚 pill 同尺寸不同字重；文本 11.5 |
| 区块标题（Section） | 12 / 650 / 1.4（+ .01em） | `FormationPanel.tsx:199` | 与卡片标题 13.5/14 倒挂；12px 标题无法建立区块感 |
| 卡片标题（h3/h4） | 12 / 650 / 1.4；13.5 / 680 / 1.4；14 / 680 / 1.35 | `PlanCharts.tsx:105`、`ExecutionCharts.tsx:353/485`、`FormationPanel.tsx:322`、`Graph.tsx:700/1270/1401/1419/1435`、`CostConsole.tsx:238`、`ReceiptCard.tsx:114` | 同一角色 12 / 13.5 / 14 三档；字重 650/680 混用 |
| 图内小标题 | 12 / 650 / 1.4；12.5 / 700 / 1.3（数值） | `PlanCharts.tsx:505/631` | 与卡片标题竞争；无 13 档 |
| 编队/阶段名 | 13 / 680 / 1.35；SVG 12.5 / 650 | `Graph.tsx:457`；`planModel.ts:937/1064/1209` | HTML 13 vs SVG 12.5；660/680/650 混用 |
| 席位/成员/主理人名 | 13 / 660 / 1.4；13 / 660 / 1.4；13.5 / 700 / 1.35；12.5 / 650 / 1.4；12 / 660 / 1.4；11.5 / 700 / 1.35；SVG 12.5 / 650 | `Graph.tsx:349/554/425/1100/1712`；`ExecutionCharts.tsx:235`；`planModel.ts:937` | 同一“名字”角色 11.5 / 12 / 12.5 / 13 / 13.5 五档，字重 650/660/700 三种 |
| 正文 | 12.5 / 400 / 1.55；12.5 / 600 / 1.55；12.5 / 650 / 1.45；11.5 / 1.55；12 / 1.5；12 / 1.55；12 / 1.45（表格） | `HeroBand.tsx:347`、`ReceiptCard.tsx:178/310/314`、`FormationPanel.tsx:268/285/688/710/792/889/938`、`PlanCharts.tsx:743` | 无 13px 正文档；12–12.5 为主；1.45–1.55 行高；表格 12/1.45 |
| 列表/表格 | 12 / 1.45（表）；12 / 600 表头；11 / 400 子行；11 mono seatId；11.5 mono effort | `FormationPanel.tsx:417/427-430/440/445/451` | 表格子行 11px；表头 600 与正文 400 对比过大；无统一的 12/500 表头 |
| 标签/徽章/chip | 11 / 400–650 / 1.55–1.65（Badge 400、chipBase 400、accessChip 650）；11.5 / 650–700 / 1.5–1.7；SVG chip 11 / 1.55 | `Panel.tsx:159-162/186`、`Graph.tsx:102-120/426/1480-1499`、`CostConsole.tsx:242`、`HeroBand.tsx:308/328`、`ReceiptCard.tsx:129/151`、`Panel.tsx:635` | 11/11.5 两档；字重 400/600/650/700 混用；中文标签被套 MONO；`.06em` 字距 |
| 辅助说明 / 脚注 | 11 / 1.45–1.55；11.5 / 1.5–1.55 | `CostConsole.tsx:99/244/262/368/371`、`Panel.tsx:200/328/549/661/925`、`ReceiptCard.tsx:173/234/253/276`、`Graph.tsx:427/461/707/1335` 等 | 146 处 11px 的主体；中文句子 11px + 1.45/1.5 |
| 图例 | 11 / 1.4–1.5；11.5 / 1.45；11 mono | `CostConsole.tsx:179`、`PlanCharts.tsx:117/798`、`Graph.tsx:463/547/1480-1499/1513/1533/1773/1780`、`HeroBand.tsx:97` | 11/11.5 两档；`Graph.tsx:1480-1499` 的中文图例 chip 在 MONO 栈；KPI 标签带 tracking |
| 时间线 | 13.5 / 680（h4）；12 / 660（行名）；11 / 600（状态）；12 / 700 mono（Token）；11 mono（轴）；11（caption）；11.5 / 650–700（Execution） | `Graph.tsx:1270/1100/1104/1115/1301/1335`、`ExecutionCharts.tsx:232/235/237/490/494/564/585/614` | 行名 12/660 比席位名 13/660 小；Token 值 12/700；轴/caption 11 |
| KPI / 大数字 | 19 / 700 / 1.15；20 / 700 / 1.2；21 / 700 / 1.15；22 / 700 / 1.2；32 / 700 / 1.12；11.5 / 650–700（mini） | `Panel.tsx:250`、`CostConsole.tsx:85/350/256`、`HeroBand.tsx:98`、`Graph.tsx:1822` | 5 个字号（19/20/21/22/32）服务同一角色；全 700；32px 与 11px 正文 2.91× |
| 小数字 | 12 / 700 mono（Token 值、容量、绑定计数）；12.5 / 700（约束总览）；11.5 / 700（Token 合计）；11 / 700 mono（编号） | `Graph.tsx:1115/1439`、`CostConsole.tsx:410-414`、`ExecutionCharts.tsx:94/179/315/563/613`、`PlanCharts.tsx:631`、`ReceiptCard.tsx:258/309` | 11 / 11.5 / 12 / 12.5 四档；一律 700；部分未用 tabular-nums |
| 图标 / 符号 | 11 / 1；12 / 1 | `ReceiptCard.tsx:136/306/369` | `lineHeight: 1` 需限定为独立 glyph，不能扩散到文字 |
| 按钮 / 可折叠 summary | 11.5 / 650 / 1.5；11.5 / 1.6；12 / 700 / 1.5；12 / 600 / 1.5 | `Graph.tsx:83`、`Panel.tsx:595/612/653` | 同角色 11.5/12 两档，650/700/600 三种 |
| 错误/状态/加载 | 12.5 / 1.5；12 / 1.5；11.5 / 650；12 / 600 | `index.tsx:241`、`Panel.tsx:577/992/1111`、`ExecutionCharts.tsx:232` | 12 / 12.5 两档；状态 11.5 |
| 行内 code | `0.92em` / MONO | `Panel.tsx:996-997` | 相对字号可跌破 12；依赖正文大小 |

### 3.2 具体问题清单（按影响排序，均带出处）

1. **相邻级过多、层级不可辨（`[实]`）**：11–13.5 之间 6 个字号，合计 255/264 = 96.6%；其中 11 / 11.5 / 12 / 12.5 / 13 / 13.5 各自有独立用途但互相只差 0.5px。真正拉开层级的只有 14 以上 8 处（3.0%），以及 19–32 的 5 个 KPI 字号。观感上要么“全是小字”，要么“突然一个大数字”，这正是“大小搭配不舒服”的来源。
2. **同一角色不一致（`[实]`）**：
   - 卡片/区块标题：12（`PlanCharts.tsx:105`、`ExecutionCharts.tsx:353/485`、`FormationPanel.tsx:199/322`）vs 13.5（`Graph.tsx:700/1270/1401/1419/1435`）vs 14（`CostConsole.tsx:238`、`ReceiptCard.tsx:114`）。
   - 席位/成员名：11.5（`Graph.tsx:1712`）到 13.5（`Graph.tsx:425`）五档，见 §3.1。
   - KPI：19/20/21/22/32 五档（`Panel.tsx:250`、`CostConsole.tsx:85/350/256`、`HeroBand.tsx:98`）。
   - 正文：11.5 / 12 / 12.5 三档，行高 1.45 / 1.5 / 1.55 / 1.6 混用。
   - 标签/chip：11 / 11.5 两档，字重 400 / 600 / 650 / 700 混用，tracking 0 / .06 / .08 / .14 / .16em。
3. **字重膨胀且非标准（`[实]`）**：≥650 占 71.9%，43% 非标准；`650` 被当成“万能强调”用了 37 次（从按钮、标签、SVG access 到标题），`660` 专用于名字，`680` 专用于 h4，`700` 用于 KPI/按钮/状态——类似“每个组件自创一档”。在非可变字体上 650/660/680 的落点不可控（`[未]` 未做跨平台渲染验证，但 CSS 规范与宿主仅用 400/500/600 可作为对照）。
4. **11px 被当成正文/脚注字号（`[实]`）**：146 处 11px 中，大量是中文句子/说明/脚注，而非仅 ID/刻度：`CostConsole.tsx:99/244/262/368/371`、`ReceiptCard.tsx:276`、`Graph.tsx:707/715/732/737/1335`、`Panel.tsx:549` 等。11px 中文配 1.45–1.5 行高读起来挤；加上 `.06em` 字距更散。
5. **全大写 + 大字距英文标签泛滥（`[实]`）**：5 处 11px 全大写（`.14em`/`.16em`），其中 `SESSION COST`/`DELIVERY RECEIPT`/`LEAD` 与紧邻中文标题重复；`SWARM FORMATION · v0.9` 和 `SWARM · v0.9` 在 hero 与 mini 卡各出现一次；中文标签也被加 `.06em/.08em/.1em`（10 处）。这是“浮夸”最直接的排版来源之一。
6. **行高写法碎片化（`[实]`）**：16 种写法；1.5/1.45/1.4 占 76%；CJK 句子行高下限没有统一规则；SVG 多行步长 14.5/15/16 对中文换行偏紧；同时又有 `1`/`1.12`/`1.15` 用于数字/标签，语义不清。
7. **等宽滥用与中文混排（`[实]`/`[未]`）**：等宽被套到 `W 写域`、`R 只读`、`父级成环`、`角色名 · seatId`、`继承上下文`、`命名归位`、`精确` 等中文上（`Graph.tsx:102-120/550/272/279-281/1101-1102/1110`、`CostConsole.tsx:259`、`Panel.tsx:159-162`）；`MONO` 以裸 `monospace` 结尾，Windows CJK 回退风险（宿主 `base.css:2-6` 注释）；3 个文件复制同一字面量（`HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31`）。
8. **没有 token 与守卫（`[实]`）**：`theme.tsx` 0 个字体变量；下限 4 处定义；`FONT_TITLE` 死常量；`0.92em` 可绕过 px 断言；字重/行高/字距没有任何允许集或测试；测试只断言 ≥11px。结果就是任何人加一个 `fontSize: 11.5` 都不会被拦。
9. **大数字的视觉体重（`[实]`/`[判]`）**：`CostConsole.tsx:256` 32px 700 mono 1.12；hero `HeroBand.tsx:98` 22/700 mono；`CostConsole.tsx:85` 21/700 mono；`CostConsole.tsx:350` 20/700 mono；`Panel.tsx:250` 19/700（Sans + tabular-nums）；五处全部 700（成本/hero 为 mono，Panel KPI 为 Sans+tabular），叠加深色 hero 渐变（`HeroBand.tsx` 的 `HERO.grad`/aurora）与 2px 渐变发丝线（`CostConsole.tsx:234` 等），共同形成“浮夸”的视觉重心。`[图]` 现有窄侧栏截图中，32px 的 2.8M 与 11px 的正文/脚注形成强烈反差，长页中段几乎全是 11px 小字。

### 3.3 与“太浮夸”的排版因果（`[判]`）

- 不是“有一个 32px 数字”本身浮夸，而是**字号断层（11 → 19/32）+ 近四分之三字重 ≥650 + 5 个全大写 .14–.16em 英文标签 + 中文也被加字距 + 32px 700 mono 与 11px 400 文本并置**。这四者叠加，让版面的“装饰性”压过“信息层级”。
- 反过来说，只要把字号收成 6 档、字重收成 3 档、删掉英文 eyebrow 与中文 tracking、把 KPI 从 32/700 收到 28/600，即使保留 hero 的深色渐变，排版层也会安静很多。`[判]`

---

## 4. 参照：DSH 宿主 token 与同级插件

### 4.1 DSH 宿主 `--dsw-font-*`（`[宿主]`，已查到定义与用法）

**结论：宿主提供 `--dsw-font-*` 复合 `font` token，也提供 `--dsw-font-family` / `--ds-font-family-code` 与逐项子 token。**

- 安装位置：`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar` → 内部路径 `dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/...`；宿主 `@deepseek-ai/dsh-desktop-runtime` 版本 **0.4.0-rc.1**（`dsh/package.json`），`dsh-client-ui-theme` 版本同为 0.4.0-rc.1。
- **定义文件**：`dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/styles/gradient-shadow-text.css`（构建产物同内容在 `lib/client.js`；`lib/styles/` 与 `lib/welcome/` 亦有副本）。仓库内抽取版：`/tmp/swarm-v10/audit/theme-font-tokens.css`。
- **token 表（复合 `font` 简写，同时提供 `-font-family`/`-font-weight`/`-line-height`/`-font-size`/`-font-style` 子 token）**：

| token | 值 | 行号（gradient-shadow-text.css） |
|---|---|---|
| `--dsw-font-xl-24` | `600 24px/32px var(--dsw-font-family)` | L186（子 token L187-191） |
| `--dsw-font-l-20` | `500 20px/28px …` | L193 |
| `--dsw-font-m-18` | `500 16px/28px …`（**名字是 18，实际 16px**） | L200 |
| `--dsw-font-base-16` | `16px/24px …` | L207 |
| `--dsw-font-base-strong-16` | `500 16px/24px …` | L214 |
| `--dsw-font-s-14` | `14px/22px …` | L221 |
| `--dsw-font-s-strong-14` | `500 14px/22px …` | L228 |
| `--dsw-font-xs-13` | `13px/20px …` | L235 |
| `--dsw-font-xs-strong-13` | `500 13px/20px …` | L242 |
| `--dsw-font-xxs-12` | `12px/18px …` | L249 |
| `--dsw-font-xxs-strong-12` | `500 12px/18px …` | L256 |
| `--dsw-font-xxxs-11` | `11px/14px …` | L263 |
| `--dsw-font-xxxs-strong-11` | `500 11px/14px …` | L270 |

  - Markdown/内容侧：`--dsw-font-markdown-base` 跟随 `--dsh-content-font-size`（默认 14px，L94）；表格/次级用 `--dsh-content-font-size-secondary`（默认 13px，L122）；`--dsw-font-markdown-small` 12/20（L136）；行内 code `calc(12px + delta)`（L164）；代码块 `--dsh-code-font-size` 默认 11（L171）；小代码块 11/16（L179）。这些说明宿主把“正文 14 / 次级 13 / 小号 12 / 极小 11”作为一套固定阶梯。`[宿主]`
  - 字体栈（`src/styles/base.css`）：`--dsh-font-family-text-default` = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Helvetica, Arial, sans-serif`（L8-9）；`--dsw-font-family` 绑定它（L10）；`--dsw-font-family-brand` = Montserrat（L11）；代码栈 `'SF Mono', 'JetBrains Mono', 'Fira Code', Consolas, 'Liberation Mono', Menlo, Courier, 'PingFang SC', 'Microsoft YaHei'`（L12-13），**刻意省略裸 `monospace` 尾巴**，注释说明否则 Windows CJK 会掉 SimSun（L2-6）；`--ds-font-family-code` 绑定代码栈（L14）。
  - 用户字号：`DEFAULT_FONT_SIZE = 14`，范围 **10–22**（`theme-settings.ts:24-31`、`:59`）；代码 10–16 默认 11（`:60`）；终端 10–20 默认 13（`:61`）。README 亦说明正文默认 14、步进 10–22（`README.zh.md:35`），以及小号文本保持固定字号、只有内容/表格随设置缩放（`:93`）。`[宿主]`
- **用法（真实调用点）**：
  - `dsh-client-ui-chat/src/client/chat/TurnTriggerNodeView.module.css:46/50-51`：`font: var(--dsw-font-xxs-12)`；
  - `dsh-client-ui-attachment/src/DropOverlay.module.css:45/50`：`--dsw-font-l-20`、`--dsw-font-s-14`；
  - `dsh-client-ui-deliverables/src/client/FileDiff.module.css:13`：`--dsw-font-xs-13`；
  - `dsh-client-ui-session-panel/src/client/SessionPanel.module.css:366/490/684`：`--dsw-font-xxs-12`、`--dsw-font-xs-13`、`--dsw-font-xxs-12`；
  - `dsh-client-ui-session-panel/src/client/ActivitySection.module.css:30/94/103/169/270`：13/20 行文本、12/20 时间、11/18 状态、12 折叠、13 行。
  - `dsh-client-ui-session-panel/src/client/PanelDetails.module.css:15/25/48`：14/20 面板标题、12/16 描述、12/20 状态。
- **宿主 session-panel 实测字号（右侧栏最接近的参照）**：行 13px / 20px；行标题 12 / 500；detail 12 / 17；计数徽章 11 / 500 / 16；折叠 12；stopLabel 11 / 500 / 18。
- **结论**：宿主右侧栏 chrome 的实测阶梯是 **13 行 / 12 meta 与标题 / 11 仅计数徽章**；11px 在宿主里只是 16px 高的计数徽章，而不是正文——这与本规范“13 正文、12 标签与辅助、11 仅极端 micro 例外”一致。`[宿主]`
- **宿主字重上限**：composite token 只有 400（默认）和 500（strong）；唯一 600 是 `xl-24`。**没有 650/660/680/700 的字体 token**。`[宿主]`
- **对本项目的含义（`[判]`）**：
  1. 宿主提供完整的 `--dsw-font-*`；本插件目前**一个都没用**，而是自建了 11–32 的 13 种字号与 8 种字重。这是“没有类型规范”的直接证据，也说明可直接借宿主的字体栈与字号档。
  2. 不建议直接把 composite token 当唯一来源：它只有 400/500（除 24px 档），行高固定 18/20/22/24/28/32，CJK 正文 13/20（1.54）比我们期望的 13/21–22（1.6）紧；而本规范需要 600 的标题/名字/KPI。建议**借其字号/字体栈，自建 `--sw-type-*` 语义层**（§5.6）。
  3. 宿主固定 chrome 字号（11–24）与用户可调的正文（10–22）是两条线。本侧栏属于 chrome/数据面板，用固定 px token 与宿主一致；不要用 11px 承载中文句子。`[判]`
  4. 宿主代码栈含 CJK 回退且不带裸 `monospace`；本插件的 `MONO` 应向其对齐，而不是继续用 4 份 `ui-monospace…monospace`。

### 4.2 同级插件排版对照（`[实]`，只读源码）

| 插件 | 根/正文 | 标题 | 小字/元数据 | 等宽 | 字重 | 宿主字体 token |
|---|---|---|---|---|---|---|
| `dsh-mission-deck` | 12–13（`card.tsx:76-79`、`:360-362`） | tab 14/600（`card.tsx:313`）；section 12/600/.02em（`sections.tsx:117-120`） | 11 / 11.5（`sections.tsx:373-380`）；mono 10.5–11（`card.tsx:205/208/212`） | `MONO` + 内联 | 500×9、600×36、650×1、700×6 | 未见 |
| `dsh-git-review` | 12/18（`panel.module.css:27` 用 `--dsw-font-xxs-12`）；12/18（`:455-456`） | 13/600/18（`:75-77`） | 11/15–16（`:86-87`、`:164-166` 等，23 处 11px）；mono 10/14（`:221-222`） | `ui-monospace, SFMono-Regular, Menlo, monospace` | 500、600 | 2 处：`xxs-12`（`:27`）、`markdown-code-block`（`:852`） |
| `dsh-service-console` | 13/1.45（`service-console.module.css:15`）；12–12.5 | 13/600（`:26`）；12/600（`:96`、`:193`） | 11px×41、12px×11、9px×2（`:231/301`） | 11px mono（`:221/282` 等） | 500、600、700 | 未见 |
| `dsh-workspace-explorer` | 13/1.45（`panel.module.css:14`）；行 12.5（`:121`） | 15/600（`:74`）；modal 14/600（`:299`） | 11（多处）；11/600/.05em 大写 section（`:223`）；mono 11.5/1.6（`:163/177`） | `ui-monospace, SFMono-Regular, Menlo, monospace` | 400、500、600 | 未见 |

- **可借鉴**：以 13px 作行/正文、12px 作 meta 的主干（git-review、workspace-explorer）；标题用 600（mission-deck、git-review）；数字用 `tabular-nums`；间距/密度控制。
- **不照搬**：同级普遍仍有 10–11px 的小字（git-review 10px mono、service-console 9px 箭头、mission-deck 10.5px mono），以及 11px 承载中文说明；这些不能解决用户“太小/不舒服”的反馈。workspace-explorer 的 11/600/.05em 大写 section 也是同类“装饰性小标签”，不宜再复制。
- mission-deck 的 14px tab 标题、12/600 section、13/600 目标正文说明 13–14px 标题层级在该生态里可行；workspace-explorer 的 15/600 标题说明 16px 区块标题在 420px 侧栏不会突兀。`[判]`

---

## 5. 建议规范：Quiet Precision · Typography（适合中文侧栏）

> 除标注外均为 `[判]`，并已与 design-lead 的 `/tmp/swarm-v10/design/quiet-mock.html`（2027-01-02 13:08 最新版）对齐。mock 头注释（L15）原文：“字阶：12 / 13 / 14 / 16 / 20 / 28；字重：400 / 500 / 600；产品区最小 12px。” 与本审计独立结论一致；角色分配按 mock 的实际用法落表（§5.7 列出逐项对照）。mock 未覆盖的时间线 / Token 构成 / 计划明细 / SVG 阶段流按同一 6/3 规则延伸。

### 5.1 六档字号、三个字重、六个行高带

| 档 | 字号 | 角色（quiet-mock 对应类） | 行高带 | 字重 | 说明 |
|---|---:|---|---|---|---|
| KPI Hero | **28** | 仅总 Token（`.total`） | 1.15 | 600 | 每面最多 1 个；Mono + tabular；可 `-0.015em` |
| Display / KPI 主指标 | **20** | hero 编队名（`.hero-title`）、compact 标题（`.cc-title`）、成本主指标（`.metric-val`：缓存读占比、Host 并发容量） | 1.3 | 600 | 不是 hero 四个事实数字（那是 14） |
| Section / 顶层标题 | **16** | 区块标题（`.sec-title`）、顶层卡片标题（`.r-title` 交付回执）、方向名（`.dir-name`）、compact 品牌（`.cc-brand`） | 1.4 | 600 | 旧 h4 卡片标题在 v0.10 升为 16 |
| Lane / Stage / 次级卡片 / KPI 小数字 | **14** | 泳道/阶段名（`.lane-name`）、次级卡片标题、空态标题、hero 四个事实值（`.fact .v`）、成员 Token 值（`.m-metrics .tok`）、约束/图表小数字 | 1.4–1.45 | 600 | Mono + tabular 用于数字；“小数字”主档 |
| Name / Body | **13** | 成员/席位/主理人名（`.m-name`、`.lead-name`、`.mob-name`）、正文/描述（`.hero-desc`、`.r-summary`）、摘要、判据、表格正文、主按钮 | 名字 1.45；正文 1.6（21px） | 名字 600；正文 400 | 真正“读”的档；≥13 是正文下限 |
| Label / Field / Meta / Dense | **12** | 标签/徽章/chip（500–600）、表头（500）、字段名/KPI 标签（400）、辅助说明/脚注/图例/时间/SVG 元数据/表格紧凑数据（400）；紧凑卡小数字（500） | 标签 1.5；辅助 1.6；紧凑行 1.5 | 400 / 500 / 600 | 产品区最小档 |
| Micro（条件例外） | 11 | 仅纯 ASCII 等宽 SVG 元数据（`model`/`seatId`/`source`），且仅当 12px 在 420px 下换行不可接受；全站 ≤10 处 | 1.5 | 400/500 | **默认不启用**；不得用于中文/句子/正文/标签 |

- **字重**：400（正文/辅助/紧凑数据）、500（字段名/表头/次级强调/紧凑数字）、600（标题/名字/标签/KPI/展示）。删 550/650/660/680/700；700 全部降 600。
- **行高带（6 个语义带；quiet-mock 13:08 实际用到 1.15/1.3/1.4/1.45/1.5/1.6，13 正文 21px = 1.615）**：KPI 1.15；Display 1.3；标题 1.4–1.45；标签/紧凑 1.5；正文/辅助 1.6（13/21px）；glyph 1；SVG 整数步 17（13 名字）/20（14 阶段名）/16（12 元数据）。
- **字距**：**产品区 0**。quiet-mock 13:08 已把 `wordmark .08em`、mono ID `-0.01em`、KPI `-0.015em` 全部去掉，产品文本无 `letter-spacing`；仅板头 `.bh-tag` 保留 `.02em`（不算产品 UI）。旧 `.06/.08/.1/.14/.16em` 共 15 处（10 处中文）全部删除。
- **全大写英文 eyebrow**：quiet-mock 13:08 已删除 `SWARM FORMATION` 在内的全部英文品牌行，产品区 **0 处全大写英文**（仅 `AC-1…AC-6` 编号）；中文 eyebrow “蜂群编队 / 编队与执行”保留文本、12/500/0 字距（`.eyebrow`）。若产品仍要品牌行，至多 1 处 `SWARM FORMATION` 12/500/0（不设字距），不得恢复 `SESSION COST`/`DELIVERY RECEIPT`/`SWARM · v0.9`/`LEAD`。

### 5.2 角色规范表（目标，已按 quiet-mock 对齐）

| 角色 | 字体 | 字号 / 行高 / 字重 | 颜色语义 | 允许 | 禁止 | 现状 → 目标 |
|---|---|---|---|---|---|---|
| **KPI Hero** | Mono + tabular | **28 / 1.15 / 600** | `SW.ink`；缺失 `SW.muted` | 每面 1 个总 Token | 多列 28；700；中文整段 mono | 32/700/1.12（`CostConsole.tsx:256`）→ 28/600/1.15 |
| **Display / KPI 主指标** | Sans（标题）/ Mono（数字） | **20 / 1.3 / 600** | hero `HERO.ink`；成本 `SW.ink`；缺失 `SW.muted` | hero 编队名（`Hero:346`）、compact 标题、成本占比（`Cost:85`）、容量（`Cost:350`） | hero 四事实数字用 20；正文；700 | 20→20、21→20、20→20；700→600 |
| **Section / 顶层标题** | Sans | **16 / 1.4 / 600** | `SW.ink`/`COLORS.text` | 区块标题（`Panel:199`）、会话成本/交付回执（`Cost:238`、`Receipt:114`）；若按 mock 把方向名提为 `.dir-name` 也用它 | 子卡片标题用 16；正文；中文 tracking；全大写英文 | 12/650（`Panel:199`）、14/680（`Cost:238`、`Receipt:114`）→ 16/600 |
| **Lane / Stage / 次级卡片 / 空态标题** | Sans（SVG 同） | **14 / 1.4–1.45 / 600** | `SW.ink` | 阶段/泳道名（`Graph:457`、`planModel:1064/1209`）、图内 h4（`Graph:700/1270/1401/1419/1435`）、图表 h4（`Plan:105`、`Exec:353/485`）、约束卡（`Panel:322`）、空态标题（`Receipt:172`、`Panel:687/709/937`）；compact 阶段名用 12 | 正文；11.5/12.5/13.5；650/680/700 | 13/680、13.5/680、12/650、12.5/650 → 14/600 |
| **KPI 小数字** | Mono + tabular（或 Sans tabular） | **14 / 1.4 / 600**：hero 四事实、成员 Token、时间线 Token、席位卡 Token、容量/绑定计数、约束/图表小数字；**13 / 1.4 / 600**：mini/compact KPI；**12 / 1.5 / 500**：紧凑明细小数字 | `SW.ink`；缺失 `SW.muted`；单位 `SW.muted` | 数字为主；可带短单位（Token、人、回合） | 11/11.5/12.5；700；非数字 mono；无 tabular | 22/700（`Hero:98`）、19/700（`Panel:250`）、11.5/700（`Graph:295/1439`、`Exec:315`）、12/700（`Graph:1115`、`Exec:94/179`）、12.5/700（`Plan:631`）、11.5/700（`Exec:563/613`、`Graph:1822`）→ 14/600 或 13/600 |
| **Name 姓名/阶段名/席位名** | Sans（SVG 同） | **13 / 1.45 / 600** | `SW.ink`；teal 用于直属机动；状态色仅状态 | 主理人、成员、席位、阶段名（`.m-name`、`.lead-name`、`.mob-name`）、timeline 行名、mini 主理人、SVG node name 13 | 11.5/12/12.5/13.5；650/660/700 | 13/660（`Graph:349/554`）、12.5/650（`Exec:235`、`planModel:937`）、12/660（`Graph:1100`）、13.5/700（`Graph:425`）、11.5/700（`Graph:1712`）→ 13/600 |
| **Body 正文** | Sans，继承 `--dsw-font-family` | **13 / 1.6（21px）/ 400** | 主 `SW.ink`；次 `SW.muted`；hero `HERO.muted`；长文不用 `faint` | hero 描述（`Hero:347`）、回执摘要/证据（`Receipt:178/314`）、列表项（`Panel:268/285`）、说明句（`Panel:688/710/792/889/938`）、错误/加载句 | 11/11.5/12/12.5；`faint`；tracking；整段 mono；`lineHeight: 1` | 12.5/12/11.5 → 13/1.6（21px）/400（摘要 400、判据 500、证据 400；compact 信息行可 13/1.5） |
| **Body Strong / Sub-title** | Sans | **13 / 1.4–1.5 / 500–600** | `SW.ink` | 回执判据 500（mock `.ac-title` 13/21/500）；图内小标题（`Plan:505`）600；可折叠 summary（`Panel:653`）600；compact `.dir` 13/600 | 整段 600；长列表；摘要用 600 | 12.5/650（判据）→ 13/500；12.5/600（摘要）→ 13/400；12/650（图内小标题）、12/600（summary）→ 13/600 |
| **Label 标签/徽章/chip** | Sans（纯 ASCII ID 可 Mono） | **12 / 1.5 / 600**（状态/主 badge）；**12 / 1.5 / 500**（次级 tag/chip） | `SW.ink`/`SW.muted`；语义 ink 仅状态；faint 仅非关键 | 模式/方向 pill、access chip、来源 chip、状态、计数、token chips、tag | 11/11.5；中文 tracking；中文 mono；句子；650/700 | 11/11.5（`Panel:159/186`、`Graph:102-120/426/1480-1499`、`Cost:242`、`Hero:308/328`、`Receipt:129/151`、`Panel:635`）→ 12/1.5/500–600；`LEAD` 删除 |
| **Field 字段名/表头/KPI 标签** | Sans | **12 / 1.5 / 400–500**（字段名/KPI 标签 400–500；表头 500） | `SW.muted` | 总 Token、缓存读占比、验收项、独立验证、未验证项、表头、KPI label、hero fact label | 11；650/700；中文 tracking；600 表头 | 11/650+.06em（`Cost:250/297/342`、`Receipt:211/230/251`）、11/650+.08em（`Hero:97`）、12/600（`Panel:427-430`）→ 12/400–500，无字距 |
| **Meta / Footnote / Time / Legend** | Sans（时间/轴 Mono） | **12 / 1.5–1.6 / 400**（常规 1.5；多行说明 1.6；轴 1.4） | `SW.muted` 或 `SW.faint`（≥4.5:1）；hero `HERO.muted`/`HERO.faint` | 备注、口径、脚注、时间戳、图例、范围说明、空态说明、SVG model/seat/source、表格子行、model 行 | 11 中文句子；14px 以下的正文 1.45/1.5；faint 核心信息；tracking；mono 中文 | 11/1.45–1.55、11.5/1.5 → 12/1.5–1.6/400（紧凑 1.5） |
| **Dense / Table** | Sans | **12 / 1.5 / 400**（单元）；表头 12/500；子行 12/400；ID/effort Mono 12 | `SW.ink`/`SW.muted`；子行 `SW.faint` | 席位表 4 列、图例、密集数据行 | 11 子行；12/1.45；表头 600；正文 13 放不下时 | 12/1.45（`Panel:417`）、12/600 表头、11 子行（`Panel:440`）、11 mono（`Panel:445`）、11.5 mono（`Panel:451`）→ 12/1.5；表头 500；ID/子行 12 |
| **Timeline** | 行名 Sans；Token/轴 Mono | 行名 13/1.45/600；Token 14/1.4/600；时间/轴 12/1.5/400 mono；状态 12/1.5/600；caption 12/1.6/400 | `SW.ink`/`SW.muted`；状态语义色 | 行名、Token、时间、轴、caption | 12/660 行名；12/700 Token；11 轴/caption | 12/660（`Graph:1100`）、11/600（`Graph:1104`）、12/700（`Graph:1115`）、11 mono（`Graph:1301`）、11 caption（`Graph:1335`）、11.5（`Exec:232/490/564/585/614`）→ 13/14/12 |
| **Buttons / Summary** | Sans | 主按钮 **13 / 1.4 / 600**；次按钮 **12 / 1.5 / 600**；summary **13 / 1.45 / 600** | `SW.ink`/accent；主按钮 onAccent | 打开编队、折叠/重试、summary | 11.5；700；主按钮 12 | 12/700（`Panel:612`）、11.5/650–1.6（`Panel:595`、`Graph:83`）、12/600（`Panel:653`）→ 13/600、12/600、13/600 |
| **Hero 中文 eyebrow** | Sans | **12 / 1.5 / 500**（无字距；mock `.eyebrow` 12/18/500 muted） | 跟随 hero 配色（深色 hero 用 `HERO.muted`；浅色按 quiet-mock 用 muted） | 同文案“蜂群编队 / 编队与执行”各 1 处（hero 与空态；不得再增） | 11/11.5；.08/.1em；重复多行 | 11/650/.08em（`Hero:293`）、11.5/700/.1em（`Panel:630→702`）→ 12/500/0 |
| **英文 wordmark / 全大写 eyebrow** | — | **退役（0 处）**；若品牌确需保留，最多 1 处 `SWARM FORMATION` 12/500/0（不设字距） | 跟随配色 | 仅可选的 hero/compact 品牌行（quiet-mock 13:08 已无） | `SESSION COST`、`DELIVERY RECEIPT`、`SWARM · v0.9`、`LEAD`、`SWARM FORMATION · v0.9`；任何 `.08/.14/.16em`；中文 | 5 处全部删除（`Hero:291`、`Graph:1699`、`Cost:239`、`Receipt:115`、`Graph:426`）；`AC-1` 保留为 12/500 mono |
| **Inline code** | Mono | **12 / 1.5 / 400**（固定 12） | `SW.ink`/`COLORS.text` | `swarm_form` 等短命令 | `0.92em`；长段 mono；中文 | `Panel:996-997` → 12px |
| **Glyph / icon** | — | **12 / 1 / 400** | 跟随语义色 | 单字符符号、无下行字母的单行数字 | 中文；多行；正文混排 | `Receipt:136/306/369` → 12/1；`Graph:452`、`Plan:518/717` 的 `1` 仅留给无文字单行数字 |
| **Error / Status / Loading** | Sans | 错误 **13 / 1.6 / 400**；状态 **12 / 1.5 / 600**；加载 **13 / 1.6 / 400** | 错误 `SW.redInk`/`COLORS.red`；状态语义 ink | 错误句、状态标签、加载句 | 12/12.5 混用；11.5 状态；错误用 faint | `index:241` 12.5、`Panel:577/992/1111` 12、`Exec:232` 11.5 → 13/12/13/12/13；状态 12/600 |
| **Compact card（悬浮卡 360）** | Sans/Mono | 品牌 16/600；标题 20/1.3/600；事实 13/1.5/600（数字 13/600 mono）；阶段 top 12/1.5/500；明细/脚注 12/1.5–1.6/400–500；圆点计数 13/600 | 同各角色 | 悬浮卡内 | 用 14/16 撑大卡片；11/11.5 | mini graph 11/11.5 → 12/13（品牌/标题按 mock 16/20） |

### 5.3 中英文、数字、等宽混排规则

1. **字体栈**：界面文本一律继承宿主 `--dsw-font-family`（当前未显式设置即继承，保持）；不要给可能含中文的容器设只含拉丁字体的栈。按钮可继续 `fontFamily: 'inherit'`（`Panel:598/616`、`Graph:87`）。`[实]`+`[判]`
2. **等宽单一来源**：删除 `HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31` 的本地 `mono` 字面量，统一从 `tokens.ts` 导入。建议把 `MONO` 对齐宿主代码栈并去掉裸 `monospace`：
   `var(--ds-font-family-code, 'SF Mono', 'JetBrains Mono', 'Fira Code', Consolas, 'Liberation Mono', Menlo, Courier, 'PingFang SC', 'Microsoft YaHei')`（宿主 `base.css:12-14`）。
   说明：若在无宿主测试环境，fallback 仍可包含 `ui-monospace, SFMono-Regular`，但末尾不要只留裸 `monospace`。`[宿主]`+`[判]`
3. **等宽只给 ASCII**：ID（`build-impl-a`）、模型（`deepseek-v4-pro`）、effort（`high`）、seatId、时间/轴、Token 值、AC 编号、阶段号（`01`）、`W/R` 访问码可 mono；**含中文的 chip/标签/图例不要设 `fontFamily: MONO`**（当前 `chipBase`、accessChip、Cost 的 `精确` 需要摘掉）。若无法避免中文进入 mono 容器，至少保证 CJK 回退字体在栈内且字号 ≥12。`[判]`
4. **中文 + 数字混排**：保持“中文用 Sans、数字用 Mono/tabular”的局部切换，不把整个短语设 mono。例：`总 Token`（12/500 Sans）+ `2.8M`（28/600 Mono/tabular）；`主理人 3.2M + 子代理 1.2M`（13/400 Sans 文本，数字可 Mono 或 tabular）。等宽数字与中文之间的间距用普通空格/`gap`，**不要用 letter-spacing**。`[判]`
5. **数字对齐**：所有 KPI、计数、Token、容量、表格数值、时间、轴刻度加 `fontVariantNumeric: 'tabular-nums'`（当前仅 14 处；mock 的 `.mono`/`.tnum`/`.total`/`.metric-val`/`.fact .v`/`.lane-no`/`.axis`/`.cc-facts b` 均已加；目标 30+ 处）。`[判]`
6. **单位与缺失值**：单位/说明 12/400 `SW.muted`（不缩到 11）；缺失值 `—` 用 `SW.muted`，不造 0；KPI 大数字缺失时仍 28/600 但色为 muted（保持现有行为，`CostConsole.tsx:256`）。`[判]`
7. **换行/截断**：不为“塞下”而缩字号；用 `overflow-wrap: anywhere`、`word-break`、省略或折行。当前大量 `wordBreak: 'break-word'`/`overflowWrap: 'anywhere'` 可保留；SVG 保持 `wrapSvgText` 折行，不降到 11px 以下。`[判]`
8. **字距与英文 eyebrow**：中文 0；**产品区 letter-spacing 0**（quiet-mock 13:08 产品文本无任何字距；`.02em` 仅设计稿板头）；全站不得出现 `.06/.08/.1/.14/.16em` 旧值；**全大写英文 0 处**（仅 `AC-` 编号）；若品牌确需保留 `SWARM FORMATION`，至多 1 处、12/500/0，不得恢复其余 4 个英文 eyebrow；中文 eyebrow 至多 1 处（hero/空态），12/500/0。`[判]`
9. **CJK 与拉丁空格**：保留现有中英间空格（“Host 并发容量”“总 Token”）；不新增字距；全角标点保持。`[判]`

### 5.4 11px 的使用边界

- **主规范：11px 退役，全站 0 处**（`[判]`；quiet-mock 亦明确“产品区最小 12px”，L15/L1033）。原 146 处 11px 全部至少升到 12px；原 54 处 11.5px 中 46 处升到 12、5 处到 13、3 处到 14。
- **唯一允许的例外（条件性、需实测后启用）**：12px 在 420px 侧栏的 **SVG 阶段流节点**中若造成不可接受的换行/增高，可保留 **11px 仅用于纯 ASCII 的等宽元数据**（`model`、`seatId`、`source` 等），不得用于中文、句子、脚注、SVG 名字、HTML 正文/标签；且全站 ≤10 处、行高 ≥1.5、对比度 ≥4.5:1，并在 token 中命名为 `micro` 例外。
  - 依据：`[拟]` 模拟显示，把 SVG binding 从 11→12 时，`已归位 · 实现甲` 在 83.5px 内经下由单行变为 `['已归位 ·','实现甲']`（详见 §7.3）；这是唯一需要权衡的紧点。若采用 §6 的默认迁移（SVG 全部 ≥12），需同步更新测试或微调节点内宽。
- **禁止**：任何中文句子/说明/脚注/标签用 11px；任何 `<p>`/`<li>` 正文 <13px（数据表/图例/元数据可为 12px）；用 `em`/`rem`/`var()` 绕过字号下限。

### 5.5 为什么这些值相对当前更舒服（量化，`[判]` + `[实]`）

| 维度 | 现状 | 新规范（与 quiet-mock 对齐） | 变化 |
|---|---|---|---|
| 字号档数 | 12 数值 + 0.92em = 13 | **6**（12/13/14/16/20/28） | −7 |
| 11–13.5 区间档数 | **6**（11/11.5/12/12.5/13/13.5，占 96.6% 声明） | 3（12/13/14，按 Label-Body-Lane 与 400/600 分工）；12 以下无档 | −3，0.5px 级差消失 |
| 最小 / 最大（正文 vs KPI） | 11 → 32 = **2.91×** | 12 → 28 = **2.33×**；13 正文 → 28 = **2.15×** | −20% / −26% |
| 大数字档 | 19/20/21/22/32 五档（hero 22、占比 21、容量 20、KPI 条 19、总 32） | **28×1**（总 Token）、**20×3**（hero 标题、占比、容量）；hero 四事实与 KPI 条降到 **14** | 5 档 → 2 档（+14 小数字） |
| 中位正文 | 11–12 / 1.45–1.5（行盒 ≈16–18px） | 13 / 1.6（**21px**）；辅助 12 / 1.6（19.2px） | 行盒 +20%–32%，CJK 呼吸感明显 |
| 字重档数 | 8；非标准 43%；≥650 占 71.9% | **3**（400/500/600）；非标准 0；≥650 0 | 强调回到真实 semibold |
| 行高写法 | 16 种（13 倍率 + 3 SVG px） | 6 个语义带（1.15 / 1.3 / 1.4–1.45 / 1.5 / 1.6 / 1）；正文/辅助 1.6 | 减少 10 种；CJK 下限明确 |
| 字距 | 6 种 15 处（10 处中文） | **0 处**（产品区；mock 仅板头 `.02em`），中文 0 | 去掉全部装饰性 tracking |
| 全大写英文 eyebrow | 5 处 + AC 编号 | **0 处**（仅 `AC-` 编号；可选品牌行最多 1 处、0 字距） | 去掉重复双语与“喊叫” |
| 等宽栈 / 中文 mono | 4 份；chip/图例/`精确` 等中文在 mono | 1 个 token；中文 mono 0 | 去重 + CJK 回退安全 |

- **落地后分布（264 处静态字号）**：12：**196**（74.2%）、13：**36**（13.6%）、14：**25**（9.5%）、16：**3**（1.1%）、20：**3**（1.1%）、28：**1**（0.4%）。12 仍是主力（quiet-mock 420 浏览器实测 12px 占 76.6%、13px 占 13.3%，与本映射的 74.2% / 13.6% 一致）；13 从 3 增至 36，14 从 0 增至 25；层级由 14/16/20/28 与字重/颜色共同拉开。`[实]`（按 §6.1 映射计算）
- **可读性**：13px/1.6（21px）的中文行盒比 11px/1.45 的 15.95px 高约 32%；meta 12/1.6=19.2px 比 11/1.45 高约 20%。在 420px 侧栏（`[图]` 窄侧栏截图按 2× 约 420 CSS px，内容宽约 390px）每行约 30 字（13px）对 35–36 字（11px），更接近舒适行长。`[判]`
- **层级**：新档的相邻档都由“角色 + 字重/颜色”绑定（12 辅助/标签、13 正文/名字、14 泳道/小数字、16 标题、20 展示、28 主 KPI）；不再出现“11.5 的标签 vs 12 的正文 vs 12.5 的强调”这种 0.5px 猜谜。`[判]`
- **大数字**：28/600 的 2.8M 仍显著高于 13px 正文（2.15×），但不再像 32/700 那样以 2.91× 压住全页；hero 四事实从 22 降到 14、KPI 条 19→14，版面的数字密度与体量同时下降。`[判]`
- **密度**：字号整体升 1px、行高升 0.1–0.15，页面会更高。可用三处抵消：删 5 条英文 eyebrow、把 Section 标题从 12 提到 16 后减少重复小标题、压缩全大写/字距占位；实际高度需浏览器量测（`[未]`）。若高度吃紧，优先保留 12/13 差异，不降回 11。`[判]`
- **备选（若浏览器评审仍觉得 12/13/14 过密）**：可再收成 **5 档**：12（辅助/标签）、14（正文/名字/泳道/小数字）、16、20、28；即取消 13 档。代价是正文 14 会让 420px 侧栏每行约 28 字、长回执更高，SVG 名字 14 更易折行，且与 quiet-mock 的 13 正文不一致；**首版不建议**。`[判]`

### 5.6 与宿主 token 的落地方式（避免“两套名字”）

- **借**：字号值（12/13/14/16/20/24）、字体栈 `--dsw-font-family`、代码栈 `--ds-font-family-code`、`tabular-nums`、用户字号偏好只影响内容区的边界。
- **自建语义层**（推荐）：在 `src/client/typography.ts` 定义 TS 常量，或放进 `theme.tsx` 的 `SWARM_STYLE_CSS` 定义 `--sw-type-*`；每个角色一个对象（`fontSize`、`lineHeight`、`fontWeight`、`fontFamily` 可选）。
  - 例（与 §5.2 / quiet-mock 对齐）：
    ```ts
    export const TYPE = {
      kpiHero: { fontSize: 28, lineHeight: 1.15, fontWeight: 600 },
      display: { fontSize: 20, lineHeight: 1.3, fontWeight: 600 },
      section: { fontSize: 16, lineHeight: 1.4, fontWeight: 600 },
      lane:    { fontSize: 14, lineHeight: 1.45, fontWeight: 600 },
      kpiSmall:{ fontSize: 14, lineHeight: 1.4, fontWeight: 600 },
      card:    { fontSize: 14, lineHeight: 1.45, fontWeight: 600 },
      name:    { fontSize: 13, lineHeight: 1.45, fontWeight: 600 },
      body:    { fontSize: 13, lineHeight: 1.6, fontWeight: 400 },
      label:   { fontSize: 12, lineHeight: 1.5, fontWeight: 600 },
      field:   { fontSize: 12, lineHeight: 1.5, fontWeight: 500 },
      meta:    { fontSize: 12, lineHeight: 1.6, fontWeight: 400 },
    } as const
    export const TYPE_SIZE = { meta: 12, body: 13, lane: 14, section: 16, display: 20, kpiHero: 28 } as const
    export const TYPE_WEIGHT = { regular: 400, medium: 500, semibold: 600 } as const
    ```
  - 内联样式直接展开（`style={{ ...TYPE.body, color: SW.muted }}`），保留 `style.fontSize` 为 px 数字，现有测试辅助仍可读取；**不要**用 `font: var(--dsw-font-xxs-12)` 简写替代（它会把字重锁 400/500、行高锁 18/20/22，并可能让 `style.fontSize` 不再是 px 字符串，影响现有下限断言与守卫）。`[判]`/`[未]`
  - 若确实要用宿主 composite token：仅建议用于 **12/13 的元数据/正文**，再单独覆盖 `fontWeight`（600）与 `lineHeight`（1.6 / 21px）；并注意 `font` 简写会重置 `font-variant-numeric` 等长属性，tabular 需在之后声明。`[判]`/`[未]`
  - 若实现改为 CSS Modules/变量（更接近 quiet-mock 的写法）：现有 4 个 `smallestFontSize` helper 只读内联 px 与 SVG `font-size`，会返回 `Infinity` 而“假通过”（`IMPACT.md` 已指出）；必须同步重写 helper 或按 `data-type` 角色断言（§7.2）。
- 宿主 token 的 `--dsw-font-m-18` 名字与实际 16px 不一致（L200），以及 `brand` 字体 Montserrat 只用于品牌字（`base.css:11`），不要拿来排中文。`[宿主]`

### 5.7 与 design-lead `quiet-mock` 的对齐（已更新）

- **来源**：`/tmp/swarm-v10/design/quiet-mock.html`（**13:08 最新版**，62 KB）与 `quiet-light-720.png`、`quiet-light-420.png`、`quiet-compact-card-360.png`、`_ref/`。mock 头注释（L15）与文末自检（L1033）均写：6 档 12/13/14/16/20/28、字重 400/500/600、产品区最小 12px、数字等宽 + tabular-nums；L1033 还明确“产品内英文 eyebrow 0 处，仅保留中文 eyebrow 1 处”。**浏览器/脚本实测**（`/tmp/swarm-v10/design/audit-420.json`、`audit-720.json`、`audit-compact.json`）：420/720 下 `fonts.min = 12`、`sizes = [12,13,14,16,20,28]`、`below12Count = 0`、`overflow.count = 0`；compact 下 `sizes = [12,13,16,20]`、`below12Count = 0`。`[实]`（对设计稿，不是产品）
- **一致（无需再改）**：6 档字号；3 档字重；最小 12px（11 退役）；中文正文 13/1.6（21px）；hero 编队名 20/600/1.3（不是 24–28）；成本总数字 28/600/1.15；成本主指标 20/600/1.3；区块/顶层标题 16/600/1.4；泳道/阶段与 hero facts/成员 Token 14；label/meta 12；**产品区 0 处字距**（`.02em` 仅板头）；**0 处全大写英文**（`SWARM FORMATION` 等 5 处全部移除，仅 `AC-1…AC-6` 编号）。
- **本报告按 mock 修正的点（相对我早先发给 design-lead 的初稿）**：
  | 项 | 我早先的建议 | quiet-mock 实际 | 报告采用 |
  |---|---|---|---|
  | hero 四事实数字 22、KPI 条 19 | 都升到 20 | `.fact .v` = 14/600 mono（KPI 条并入 facts） | **22/19 → 14** |
  | 成本/回执卡片标题 14 | Card 14 | `.sec-title`/`.r-title` = 16/1.4/600 | **14 → 16**（Section/顶层标题） |
  | 泳道/阶段名 | Name 13 | `.lane-name` = 14/20/600 | **13/12.5 → 14** |
  | 成员 Token 值 / hero facts / 小数字 | 统一 13/600 | `.m-metrics .tok`、`.fact .v` = 14/600 mono；compact `b` 13/600；紧凑明细 12/500 | **14/13/12 三级** |
  | 行高 | 6 个精确倍率 | 1.15/1.3/1.4/1.45/1.5/1.6（13 正文 21px；`.bh-tag` 等板头 18px/20px） | **6 个语义带，允许上述 mock 值** |
  | 字距 | 0～1 处 | **0 处产品字距**（13:08 已移除 wordmark `.08em`、mono ID `-0.01em`、KPI `-0.015em`；仅板头 `.bh-tag` `.02em` 与 hero-title 0） | **0 处**（中文 0） |
  | 英文 eyebrow | 最多 1 处 wordmark | **0 处**（`SWARM FORMATION` 也已删除；仅 `AC-1` 编号） | **0 处**（可选品牌行最多 1 处、0 字距） |
  | 主按钮 | 12/600 | `.btn-primary` = 13/1.4/600 | **主按钮 13/600；次按钮 12/600** |
  | 方向名 pill 11.5 | 12/500 pill | `.dir-name` = 16/600（去 pill） | **可选**：保留 pill 用 12/500；若按 mock 提为 dir-name 用 16/600（§6.1 按保留 pill 计） |
- **mock 未覆盖、由本报告延伸的部分**：舰队时间线 / Token 构成 / 计划明细 / 约束卡 / SVG 阶段流 / 回执逐项与空态 / 错误与加载 / 宿主 token 接入与测试守卫。这些沿用同一 6/3 规则；其中 SVG 阶段流（name 13、stage 14、meta 12）与 `plan-charts` 的 binding 换行断言是主要实现风险（§7.3 C）。
- **剩余待确认（不阻塞规范）**：① SVG 阶段流是否保留 11px micro 例外，还是接受 binding 折行并更新测试；② 方向名是否按 mock 从 pill 提升为 16/600 `.dir-name`；③ 时间线/Token 构成/计划明细在 v0.10 是否保留（mock 注明“保留并后置”）；④ 13 正文 vs 14 正文的最终浏览器观感（mock 选 13，本报告同意）；⑤ 真实 DSH 外壳下的字重/行高/容器宽度复核；⑥ 品牌行是否彻底不保留（quiet-mock 已删；旧测试 `v09-client.test.tsx:707` 相应删除/改写）。

---

## 6. 迁移映射与改动清单

### 6.1 字号：旧 → 新（合计 264 处，按 quiet-mock 对齐）

| 旧值 | 次数 | 新值（主映射） | 例外/说明 |
|---|---:|---|---|
| 32 | 1 | **28** | 仅 `CostConsole.tsx:256` 总 Token；700→600 |
| 22 | 1 | **14** | `HeroBand.tsx:98` hero 四事实值（`.fact .v`）；700→600 mono |
| 21 | 1 | **20** | `CostConsole.tsx:85` 缓存占比（`.metric-val`） |
| 20 | 2 | **20** | `HeroBand.tsx:346` 编队名（`.hero-title`）；`CostConsole.tsx:350` 容量（`.metric-val`）；700→600 |
| 19 | 1 | **14** | `FormationPanel.tsx:250` KPI strip（mock 并入 facts；作为 KPI 小数字 14/600） |
| 14 | 2 | **16** | `CostConsole.tsx:238` 会话成本、`ReceiptCard.tsx:114` 交付回执 h4（升为 Section/顶层标题）；680→600 |
| 13.5 | 6 | **14**（5）/ **13**（1） | 5 个次级 h4（`Graph:700/1270/1401/1419/1435`）→14；`Graph:425` lead.label→13 |
| 13 | 3 | **14**（1）/ **13**（2） | `Graph:457` 阶段名→14（`.lane-name`）；`Graph:349/554` 名字→13；680/660→600 |
| 12.5 | 14 | **14**（7）/ **13**（7） | 14：空态标题（`Receipt:172`、`Panel:687/709/937`）、`Plan:631` 约束值、SVG 阶段名（`planModel:1064/1209`）；13：`Exec:235`、`Hero:347`、`Receipt:178/310`、`Panel:1085`、`index:241`、SVG node name（`planModel:937`） |
| 12 | 32 | **13**（21）/ **14**（7）/ **16**（1）/ **12**（3） | 16：`Panel:199` SectionTitle；14：`Plan:105`、`Exec:94/179/353/485`、`Graph:1115`、`Panel:322`；12 保持：`Panel:417` 表、`Receipt:306/369` glyph；其余 21 处→13（`Receipt:231`、`Graph:875/1100`、`Panel:268/285/577/612/653/688/710/792/889/928/938/992/1111`、`Plan:505/743`、`Cost:410/412/414`） |
| 11.5 | 54 | **14**（3）/ **13**（5）/ **12**（46） | 14：`Graph:295/1439`（成员/合计 Token）、`Exec:315`（席位卡 Token）；13：`Graph:1822`（mini KPI）、`Receipt:129`（回执状态 pill，mock `.r-status` 13/600）、`Receipt:314`（证据正文）、`Exec:563/613`（mini 容量/圆点计数）；其余→12 |
| 11 | 146 | **12**（146） | 全部；SVG 元数据也在内（若启用 micro 例外见 §5.4） |
| 0.92em | 1 | **12** | `Panel:996-997` 行内 code 固定 12 |
| **合计** | **264** | 12:196、13:36、14:25、16:3、20:3、28:1 | **257 处数值变化**；7 处保持（12×3、13×2、20×2） |

- **落地后分布**：12：196（74.2%）、13：36（13.6%）、14：25（9.5%）、16：3（1.1%）、20：3（1.1%）、28：1（0.4%）。12 仍是主力（quiet-mock 的浏览器实测里 420 下 12px 占 76.6%、720 下约 78%；13 两者均约 13%；14 在 mock 420 下占 4.6%）；13 从 3 处增至 36（正文 + 名字 + 按钮文案 + 回执状态），14 从 0 增至 25（泳道/阶段、空态、hero facts、Token 小数字、约束/图表小数字），16 有 3 处（2 个顶层卡片标题 + SectionTitle 源声明），20 有 3 处（hero 编队名、成本占比、容量），28 有 1 处。若评审希望“正文观感更松”，可把长的 note（约 20–30 处，主要在 `Graph.tsx` / `CostConsole.tsx` / `ReceiptCard.tsx`）从 12 提到 13，但不要再加第 7 档。`[判]`
- 映射细节：`Graph:875`（`FONT_BODY`，空态句）→13/400；`Graph:1100`（timeline agentName）→13/600；`Exec:235`（role.name）→13/600；`Plan:505`（预算尺小标题）→13/600；`Plan:743`（闸门文本）→13/400/1.5；`PlanCharts:592/751/798` 的 11.5 →12（label/空态/验证步骤）；`Cost:410-414`（compact 成本小数字）→13/600 mono；`Panel:612`（主按钮）→13/600；`Panel:595`（次按钮）→12/600。**回执权重**：`Receipt:178` 摘要 12.5/600 → 13/21/400；`Receipt:310` 判据 12.5/650 → 13/21/500；`Receipt:314` 证据 11.5 → 13/21/400；`Receipt:129` 状态 pill 11.5/650 → 13/600（mock `.r-status`）。
- 注：`11.5 → 12` 的 46 处中，`HeroBand:308/328` 两枚 pill 分别 12/600 与 12/500（若按 mock 把方向名提为 `.dir-name`，`HeroBand:328` 可改 16/600，届时空档 16 变 4 处）；`Panel:160` accessChip → 12/600；`Graph:83` 折叠按钮 → 12/600；`Graph:1712` mini 主理人 → 13/600（Name 档，mock `.m-name` 13）；`Panel:628` eyebrowStyle → 12/500 无字距；其余为 12/400 Meta 或 12/500 label。
- `HeroBand:346` 编队名与 `Cost:350` 容量保持 20；`Graph:349/554` 保持 13——这 7 处是仅有的“旧值=新值”。

### 6.2 字重：旧 → 新（114 处静态）

| 旧 | 次数 | 新 | 说明 |
|---|---:|---|---|
| 400 | 2 | **400** | 保留；新增到正文/表头等 |
| 500 | 3 | **500** | 保留；SVG seat/unbound/source；表头/字段名/标签 |
| 550 | 1 | **500** | `planModel.ts:941` SVG access |
| 600 | 26 | **600** | 保留；状态、标签、按钮、部分名字/标题 |
| 650 | 37 | **600** | 全部降 |
| 660 | 3 | **600** | 名字 |
| 680 | 8 | **600** | h4 / KPI？均降 |
| 700 | 34 | **600** | 全部降；包括 KPI/Hero/按钮/状态 |
| 条件 | 3 | `650→600`；`600/400` 保留；`run.fontWeight` 随 `planModel` token | `PlanCharts.tsx:791`、`ReceiptCard.tsx:231`、`PlanCharts.tsx:157` |
| **合计** | **114** | 400:2、500:3、600:26+83=109 | 83 处变化；最终 ≥650 = 0 |

- 若浏览器评审后认为 28px KPI 需要更多“重量”，**唯一可选的额外例外**是把 `kpiHero` 提到 700（1 处），不要恢复 650/660/680，也不要扩散到标题/标签。

### 6.3 行高映射（6 个语义带；quiet-mock 13:08 实际值 1.15/1.3/1.4/1.45/1.5/1.6，13 正文 21px = 1.615）

| 旧写法 | 新写法（主） | 说明 |
|---|---|---|
| 1.5（90） | 标签/字段/表格/chip/紧凑行 **1.5**；正文/辅助 **1.6** | 按角色重排；`Panel:268/285`、`Receipt:314` 等正文 1.5→1.6；compact facts 保持 1.5 |
| 1.45（46） | 名字 **1.45**；lane **1.45**；卡片 **1.4**；11–11.5px meta **1.5–1.6** | 大量 1.45 是 11px 笔记 → 1.5/1.6；`m-name`/`lead-name`/`lane-name` 用 1.45 |
| 1.4（29） | 区块/次级标题 **1.4**；标签 **1.5** | Section 16/1.4、Lane 14/1.4；保留合理部分 |
| 1.55（18） | 紧凑信息行 **1.5**；正文 **1.6** | mock 13:08 的 `.m-metrics`/`.m-role`/`.split-line` 均为 1.5，`.ac-title`/`.r-summary`/`.hero-desc` 21px；不再保留 1.55 |
| 1.35（7） | 标题 **1.4**；mini KPI **1.4**；显示 1.3 | mock `.hero-title`/`.cc-title` 1.3；`lane-name` 1.45 |
| 1（6） | 仅 glyph / 单行无文字数字保留 **1**；其余按角色 | 限定边界 |
| 15 / 14.5 / 16（SVG px，6） | **16**（meta）/ **17**（name 13）/ **20**（stage-name 14） | `planModel:937/940/948/951/958/961/1039/1049/1064/1193/1209/1222` |
| 1.6 / 1.65（6） | 正文/辅助 **1.6**（13/21px）；chip 可 1.5 | mock `.hero-desc`/`.r-summary`/`.next`/`.sheet-foot` 均 21px 或 1.6 |
| 1.15（2） / 1.2（2） / 1.12（1） | KPI Hero **1.15**；Display **1.3** | 32→28 用 1.15；20 用 1.3；22/19→14 用 1.4 |
| 1.3（2） | Display **1.3**；约束值 14/1.4 | `PlanCharts:632` 值 12.5→14/1.4 |
| 1.7（2） | pill **1.5**；`Panel:291` → 1.5 | 2 处 |

- 允许集（6 个语义带）：`{1, 1.15, 1.3, 1.4, 1.45, 1.5, 1.6}` + SVG `{16, 17, 20}`。当前 217 处中，**38 处数值不在允许集**（1.55×18、1.35×7、1.7×2、1.2×2、1.65×2、1.12×1、14.5×2、15×3、16×1）；若按角色重排，1.45 的 11px 笔记 →1.5/1.6、1.5 的 13px 正文 →1.6 等，约 **100 处量级**（估算）。`[实]`+`[判]`

### 6.4 字距、全大写、字体族

- **字距 15 处 → 0 处（产品区）**：quiet-mock 13:08 已移除全部产品字距（仅板头 `.bh-tag` `.02em`）；`HeroBand.tsx:291` 的 `.16em`、`Graph:1699`/`Cost:239`/`Receipt:115` 的 `.14em`、`Graph:426` 的 `.08em` 随英文 eyebrow 一并删除；中文 10 处（`Cost:250/297/342`、`Receipt:211/230/251`、`Hero:97/293`、`Panel:199/630` 的 `.06/.08/.1/.01em`）全部改 0。若品牌行保留，也不设字距。
- **全大写英文 5 处 → 0 处**：`Hero:291`（`SWARM FORMATION · v0.9`）、`Graph:1699`（`SWARM · v0.9`）、`Cost:239`（`SESSION COST`）、`Receipt:115`（`DELIVERY RECEIPT`）、`Graph:426`（`LEAD`）全部删除（quiet-mock 13:08 已删，含 wordmark）；`Receipt:309` 的 `AC-01` 保留为 12/500 mono。中文 eyebrow 文本保留，改 12/500 无字距。
- **字体族**：`tokens.ts:41` 更新为单一 `MONO`（向宿主代码栈对齐）；删除 `HeroBand:21`、`CostConsole:26`、`ReceiptCard:31` 的本地 `mono`；`HeroBand:336`、`Cost:259`、`Receipt:258/309`、`Graph:1752`、`Exec:237` 等改用 `MONO`；`FormationGraph` 的 `chipBase`（含 `W 写域`、`角色名 · seatId`、`已归位`、`父级成环` 等）、`Cost` 的 `精确`、`Panel:159` 等含中文的 mono 摘除；为 KPI/数值补 `tabular-nums`（现 14 处 → 预计 30+ 处）。

### 6.5 按文件的改动清单与调用点

| 文件 | 必须改的调用点 | 关键改动 |
|---|---|---|
| `src/client/tokens.ts`（+新增 `typography.ts`） | `MONO`（L41）、`MIN_FONT_SIZE`（L44） | 新增 `TYPE`/`TYPE_SIZE`/`TYPE_WEIGHT`/`SVG_TYPE`；`MIN_FONT_SIZE` 12（或 11 仅 micro 例外）；`MONO` 单源、宿主对齐 |
| `src/client/formation/theme.tsx` | 0 个字号；新增 token 区（可选） | 若要 CSS 变量，加 `--sw-type-*`/`--sw-font-mono`；保留颜色/动效不动；`HERO.muted` 保持供测试 |
| `src/client/formation/HeroBand.tsx` | 12 fontSize、6 weight、11 lineHeight、3 letterSpacing、2 fontFamily（本地 mono L21） | 编队名 20/600/1.3；hero 四事实 22→14/600/1.4 mono；事实 label 12/400（去 .08em，mock `.fact dt`）、注释 12/1.5；描述 12.5→13/1.6（21px）；备注 12（next 13/1.6）；pills 11.5→12/600–500；eyebrow 去 `.08/.16em`；删除英文 eyebrow（含 `SWARM FORMATION · v0.9`；若保留品牌行则 12/500/0）；中文 eyebrow 12/500/0；700→600；颜色按 hero 配色（`HERO.muted` 供旧测试或同步改 697） |
| `src/client/formation/CostConsole.tsx` | 32 fontSize、10 weight、28 lineHeight、4 letterSpacing、2 fontFamily（本地 mono L26） | 32→28/600/1.15（无字距）；21→20/600/1.3；20→20/600/1.3；h4 14→16/600/1.4；11→12；12（紧凑成本值）→13/600 mono；删除 `SESSION COST` 与 `.14em`；删中文 `.06em`；`精确` 去 mono（数值轴保留 mono）；700→600；`tabular-nums` 补 |
| `src/client/formation/ReceiptCard.tsx` | 28 fontSize、18 weight、23 lineHeight、4 letterSpacing、4 fontFamily（本地 mono L31） | h4 14→16/600/1.4；12.5→14/13；11.5→12/13；11→12；删除 `DELIVERY RECEIPT`；中文 `.06em` 去；AC/序号 mono 12/500；`·` 去 mono；empty 标题 14/600；summary 13/21/400、criterion 13/21/500、证据 13/21/400、状态 pill 13/600；700/680/650→600 |
| `src/client/FormationPanel.tsx` | 53 fontSize、19 weight、44 lineHeight、2 letterSpacing、7 fontFamily | SectionTitle 12→16/600 去 `.01em`；ConstraintCard 12→14/600；列表/正文 12→13/1.6（21px）；KPI 19→14/600/1.4；空态标题 12.5→14/600；eyebrowStyle 11.5/700/.1em→12/500/0；表格 12/1.5、表头 500、子行/ID 12；`0.92em`→12；主按钮 12→13/600、次按钮 12/600；summary 13/600；`650→600` |
| `src/client/FormationGraph.tsx` | 77 fontSize、31 weight、72 lineHeight、2 letterSpacing、16 fontFamily | `FONT_META` 11→12、`FONT_BODY` 12→13、删 `FONT_TITLE`；次级 h4 13.5→14/600；阶段名 13→14/600；lead/agent/seat/timeline 名字 13/600；member Token 11.5→14/600、Token 合计 11.5→14/600、timeline Token 12→14/600；mini 主理人 11.5→13/600、mini KPI 11.5→13/600；`SWARM · v0.9`/`LEAD` 删除；`.14em/.08em` 去；chipBase 去 MONO（`W 写域`、`角色名 · seatId`、`继承上下文` 等）；700/680/660/650→600；`tabular-nums` 补 |
| `src/client/PlanCharts.tsx` | 21 fontSize、7 weight、14 lineHeight、4 fontFamily | `FONT` 11→12；chartTitle 12→14/600；`plan` 小标题 12→13/600；gate 文本 12→13/1.5；SVG：node name 13、stage name 14、meta 12；650/700→600；`tabular-nums` 补 |
| `src/client/ExecutionCharts.tsx` | 28 fontSize、13 weight、19 lineHeight、7 fontFamily | `FONT` 11→12；h4 12→14/600；role 12.5→13/600；席位卡 Token 11.5→14/600；mini 容量/圆点 11.5→13/600；容量/绑定计数 12→14/600；状态 11.5→12/600；650→600；mono 仅 ASCII；`tabular-nums` |
| `src/client/planModel.ts` | 18 fontSize、16 weight、7 lineHeight | SVG：node name 12.5→13、stage-name 12.5→14、access 11.5→12、model/seat/unbound/binding/source 11→12、stage-number/parallel 11.5→12；行步：name 16→17、stage-name 16→20、access 15→16、model/seat 14.5→16、binding 15→16、source chip 16→18；`sourceBox` 高度 16→18、文本 top 2.5→3；weight 550→500、650/680→600；`wrapSvgText` 默认/调用同步；`estimateTextWidth` 不改 |
| `src/client/index.tsx` | 1 fontSize | 12.5→13（错误块） |
| 测试（见 §7.3） | 约 20 处 min 断言 + 4 处文本/颜色断言 + 2 处 binding 断言 | 详见 §7.3 |

- **调用点合计**：字号 264、字重 114、行高 217、字距 15、字体族 42 = **652 处静态声明**（含 13 处类型/动态的 665 行匹配）。按文件：Graph 198、Panel 125、Receipt 77、Cost 76、Execution 67、Plan 46、planModel 41、Hero 34、index 1（以上为行匹配数）。
- **最小改动估算**（如果实现团队不做全量 token 化，只做视觉收敛）：至少改 257 处 fontSize 值 + 83 处 weight + 38 处必改 lineHeight（按角色重排约 100 处）+ 15 处旧 tracking 删除 + 约 20 处 mono/中文/重复栈 + 3 个本地 `mono` 删除 + 测试 ≈ **420–450 处**；全量 token 化约 **650 处**。`[判]`（估算，基于上述计数）

### 6.6 实施顺序（建议）

1. 新增 `typography.ts` 与 `tokens.ts` 调整（先不删旧值，加新 token；`MONO` 更新、`MIN_FONT_SIZE=12`）；统一 3 个本地 `mono`。
2. `planModel.ts` SVG 字号/行步/`sourceBox` + `PlanCharts.tsx` 切到 token；跑 `plan-charts` 测试，处理 §7.3 的 binding 断言。
3. Hero/Cost/Receipt 三件套（hero facts 22→14、成本总 32→28、占比 21→20、成本/回执标题 14→16、删英文 eyebrow 与中文 tracking、700→600；调正文/标签/注释）→ 跑 `v09-client` 测试并更新 215/707。
4. Graph/Execution/PlanCharts（阶段名 14、名字 13、Token 14、标题 14、标签 12、图例、时间线、mono 中文、tabular）→ 跑 `formation-graph`、`execution-charts`、`plan-charts`。
5. FormationPanel（SectionTitle 16、ConstraintCard 14、正文 13/1.6、表格 12、KPI 14、空态 14、主按钮 13、summary 13、0.92em→12）→ 跑 `panel`。
6. 更新最小字号断言至 12、注释、`smallestFontSize` 辅助补“非 px 拒绝”；新增 §7 的静态/DOM 守卫测试。
7. 浏览器复核（420 / 480 / 360 三档宽度；检查 hero 标题与 facts、成本总数字、SVG 节点、mini 卡、回执长文、表格、脚注、Windows 字体回退），再决定是否启用 11px micro 例外/是否把方向名按 mock 提为 16。`[未]`

---

## 7. 守卫与测试建议

> 以下为 `[判]` 的工程建议；现有测试事实为 `[实]`。目标：把“字号/字重/行高/字距/等宽”从“随手写内联”变成有白名单和下限的 token 系统。

### 7.1 静态守卫（建议新增 `test/typography-guard.test.ts` 或 node 脚本）

扫描 `src/client/**/*.{ts,tsx}`（排除 `typography.ts` 与 `tokens.ts`）：

1. **字号只能来自 token**：禁止在组件/`planModel` 中写数字 `fontSize` 字面量；只允许 `TYPE.*` 展开、`TYPE_SIZE.*`、`SVG_TYPE.*`、`run.fontSize`/`meta.fontSize`（动态）以及 `0.92em` 之类的白名单（建议没有）；正则检查 `fontSize\s*[:=]\s*\{?\s*['"]?\d` 应 0 命中。
2. **字号值白名单**：如果保留字面量作为过渡，允许值必须是 `{12,13,14,16,20,28}`（加 micro 例外时多一个 11 且只允许出现在带 `data-mono-micro` 的 SVG/span）。禁止 11.5、12.5、13.5、19、21、22、32、18、15、10。
3. **字重白名单**：`fontWeight` 字面量 ∈ `{400,500,600}`（若保留 KPI 700，则白名单只有 `kpiHero` 一处 700，且不得出现在其他文件）；禁止 550/650/660/680/700 其它。
4. **行高白名单**：`lineHeight` ∈ `{1,1.15,1.3,1.4,1.45,1.5,1.6}`（SVG 行步 16/17/20 由 `SVG_TYPE` 生成）；`1` 只允许在 glyph/图标行或 `aria-hidden` 单字符（静态检查可限定在 `ReceiptCard`/`FormationGraph:452`/`PlanCharts:518/717` 或改为 token）。
5. **字距**：产品区 `letterSpacing` 应为 0/缺失；禁止任何非 0 的 `letterSpacing`（quiet-mock 13:08 产品区已全 0；`.02em` 仅设计稿板头，不得进源码）；禁止出现在含中文文本的 JSX 行（同一行/相邻行检查 CJK，或靠 DOM 守卫）。
6. **全大写英文**：禁止字面量 `SESSION COST`、`DELIVERY RECEIPT`、`SWARM · v0.9`、`>LEAD<`；`SWARM FORMATION` 默认也禁止；若品牌确需保留，至多 1 处且必须 12/500/0；`AC-` 编号不在此列。
7. **等宽单源**：禁止 `ui-monospace` 字面量出现在 `tokens.ts` 之外（当前 3 处：`HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31`）；禁止 `fontFamily: MONO` 与中文同处一个元素/样式对象（需人工审查或 DOM 守卫）。
8. **token 使用量**：`TYPE`/`SVG_TYPE` 覆盖 100% 的静态 fontSize；`MIN_FONT_SIZE` 单一定义；`FONT_TITLE` 删除；每个文本角色建议带 `data-type`（§7.2.9）。

### 7.2 DOM 守卫（建议扩展 `test/dom/` 或新增 `typography.test.tsx`）

在完整 snapshot（复用 `v09-client.test.tsx` 的 `fullSnapshot`）上分别渲染 sidebar / aside / receipt：

1. **字号白名单 + 最小 12**：遍历所有 `[style]` 的 `style.fontSize` 与 `[font-size]`；收集数值；断言都在 `{12,13,14,16,20,28}`（若启用 micro，则 11 只能出现在 `[data-mono-micro="true"]` 或 `text[data-role="model|seat|source"]` 等白名单选择器）；断言最小值 ≥12；**并断言不存在非 px 的 `style.fontSize`（`em/rem/%/var()`）**，堵住当前 `0.92em` 的绕过。
2. **字号种类数**：一次完整渲染的字号集合应为 `{12,13,14,16,20,28}` 的子集且 ≤6；防止再出现 19 或 13.5。
3. **字重白名单**：收集 `style.fontWeight` 与 SVG `font-weight` 属性，值 ∈ `{400,500,600}`；可选：28px KPI 允许 700（仅 `[data-type="kpi-hero"]`）；集合大小 ≤3。
4. **CJK 行高下限**：对含 CJK 的元素，取自身或最近祖先的 `lineHeight`：
   - 正文（`p`、`li`、`[data-type="body"]`）：`lineHeight` 1.6（13/21px；或 px/字号 ≥1.6）；
   - 标题（`h2`/`h3`/`h4`/`[data-type="section|lane|card"]`）：1.4–1.45；
   - 标签/chip（`[data-type="label|field"]`）：≥1.45（推荐 1.5）；
   - KPI 主数字（`[data-type="kpi-hero|display"]`）：允许 1.15–1.3（不含中文句子）；
   - 任何含 CJK 的文本不得为 `1`；SVG 多行节点名行步/字号：node 17/13、stage 20/14、meta 16/12。
   注意：jsdom 不解析 CSS 变量，若采用 CSS 变量而非内联 px，需要改为读取 `data-type` 并对照 token 表。`[未]`
5. **字距**：收集所有 `style.letterSpacing`；产品区应 **0 命中**（quiet-mock 13:08 产品区已全 0；或仅可选的 1 处品牌行且值为 0）；任何非 0 值都失败；元素文本必须为纯 ASCII（不含 CJK）。
6. **全大写英文**：`[data-hero-eyebrow]` 保留中文文本（测试需要）；统计文本匹配 `/^[A-Z][A-Z0-9 ·.-]{4,}$/` 的元素，应 ≤1（可选 `SWARM FORMATION` 品牌行；quiet-mock 为 0）。
7. **等宽与中文**：遍历 `style.fontFamily` 含 `mono` 的元素；其 `textContent` 不得含 CJK（或至少不得含整句中文）；`fontFamily` 只能是 `MONO` 或 `inherit`/`var(--dsw-font-family)`，不得出现裸 `ui-monospace` 字面量。
8. **KPI tabular**：`[data-cost-total]`、`[data-kpi]`、Token 值、时间、轴、表格数字等元素应有 `fontVariantNumeric: tabular-nums`（或继承自 token）。
9. **角色标记**（建议）：给关键文本加 `data-type="section|lane|card|name|body|label|field|meta|kpi-small|kpi-hero|display|glyph|eyebrow|mono-id"`，测试与后续样式/主题都从这里取；比按 `p`/`span` 猜角色稳定。

### 7.3 与现有测试的冲突点（逐条，`[实]`/`[拟]`）

**A. 必须同步改的文本/颜色断言（删英文 eyebrow 会挂）**

| 测试 | 断言 | 与规范的关系 | 处理建议 |
|---|---|---|---|
| `test/dom/v09-client.test.tsx:215` | `within(cost).getByText('SESSION COST')` | quiet-mock 已删除 `SESSION COST`（`CostConsole.tsx:239`） | 删除该断言（或改为断言中文“会话成本”）；不保留英文 |
| `test/dom/v09-client.test.tsx:707` | `within(hero).getByText('SWARM FORMATION · v0.9')` | **quiet-mock 13:08 已删除全部英文品牌行**（含 `SWARM FORMATION`；hero 品牌区只剩中文 eyebrow、方向名、模式、观察时间；见 quiet-mock L627-631） | 删除该断言，或改为断言中文 eyebrow / 方向名；若产品坚持保留品牌行，则字距也应为 0，断言文本按实际保留 |
| `test/dom/v09-client.test.tsx:697` | `[data-hero-eyebrow]` 的 `style.color === 'rgb(201, 214, 242)'` | 中文 eyebrow 规范只约束 12/500/0；颜色随 hero 配色（quiet-mock 为浅色 hero + `.eyebrow` muted，见 L146-151） | 若保留深色 hero 与 `HERO.muted`：通过；若按 quiet-mock 改浅色 hero/换 token：更新 697 的颜色期望 |
| `test/dom/v09-client.test.tsx:706`、`panel.test.tsx:175/195`、`formation-graph.test.tsx:1364/1396/1468/1489` | 中文 eyebrow “蜂群编队 / 编队与执行” | 规范保留文本，改 12/500 无字距 | 文本不变则通过；不要删除该行 |
| `formation-graph.test.tsx:1366/1579/1618` | mini 卡“编队总览”文本 | 保留文本（只改样式/去掉 `SWARM · v0.9`） | 不要改“编队总览”文案 |
| `panel.test.tsx:402`、`formation-graph.test.tsx:1445` | `summary` 文本“主理人指引” | 规范保留 summary 文本（13/600） | 文案不变则通过 |

**B. 字号下限断言（全部仍通过；建议同步改注释/阈值）**

- `test/dom/v09-client.test.tsx:273`、`:427`、`:501`、`:740`、`:1033`、`:1059`：`expect(smallestFontSize(...)).toBeGreaterThanOrEqual(11)`；
- `test/dom/panel.test.tsx:422`、`:949`、`:1245`：同上；注释 `:139-140`“≥11px (the meta floor)”、`:421`“body ≥12px, meta ≥11px”；
- `test/dom/formation-graph.test.tsx:1005`、`:1023`、`:1110`、`:1301`、`:1387`、`:1450`、`:1534`：同上；
- `test/dom/plan-charts.test.tsx:381`、`:402`、`:458`：`smallestSvgFontSize(...) >= 11`；`:142`：`run.fontSize >= 11`。

处理：把 `>= 11` 改为 `>= 12`、注释改为“min 12 / body ≥13”；这些断言在最小 12 下**不会失败**（只是不再足够严格）。若启用 SVG 11px micro 例外，则 `plan-charts` 的 SVG 断言保持 ≥11 或按白名单排除；HTML 断言仍 ≥12。注意 `plan-charts.test.tsx:360` 的 `estimateTextWidth('已归位 · 实现甲', 11)` 是估算函数单测，不受迁移影响。

**C. `plan-charts.test.tsx` 的 SVG 换行断言（可能挂，需改测试或调几何）**

- `test/dom/plan-charts.test.tsx:281`：`expect(implA?.lines.binding).toEqual(['已归位 · 实现甲'])`；`:284`：`expect(implB?.lines.binding).toEqual(['已归位 · 实现乙'])`。
  - 现状：binding 11px，宽 83.5px，`estimateTextWidth('已归位 · 实现甲', 11) = 79.2` → 单行。
  - `[拟]` 12px 时宽度 86.4 > 83.5 → 折成 `['已归位 ·', '实现甲']`（用 `planModel.ts:618-712` 的估算/换行函数离线模拟）。**281/284 会失败**。
- `test/dom/plan-charts.test.tsx:421`：`expect(boundNode?.textContent).toContain('已归位 · 实现甲')`。
  - 当前渲染是每个 run 一个 `<text>` 元素；折行后 textContent 变成 `已归位 ·实现甲`（`·` 后空格落在断行处被裁掉），**421 会失败**。
- `:292`/`:423` 的 aria-label 断言**不受影响**（`stageFlowAriaLabel` 直接用原始 `agentName`，不读折行结果，`planModel.ts:852-885`）。
- `:155-160` 的 access / seatId 精确折行：`[拟]` 12px 下 `W backend/**`、`W frontend/**`、`R 只读`、`W 集成 / 构建产物`（`['W 集成 /','构建产物']`）、`build-integrate`（`['build-','integrate']`）均保持原样；这些不会挂。
- `:142/144/145/188/189/300` 的动态几何检查会自动适配 run.fontSize；`:137` 的 `node.height > 60` 仍满足（高度只会增）；`:148` 的相对高度比较仍成立。
- **处理选项**（任选其一，推荐 1）：
  1. **更新测试**：把 281/284 的期望改为折行结果（或改为 `join('')` 归一化）；421 改为归一化空白后匹配，例如 `boundNode?.textContent?.replace(/\s+/g,'')` 包含 `已归位·实现甲`；同时新增“SVG 最小字号 12”断言。代价：接受 binding 两行。
  2. **调几何**：把 `WIDE_GAP` 14→10 且 `NODE_PAD_X` 6→5 → 440px 下 inner ≈ 86.5px ≥ 86.4，binding 可在 12px 保持单行（余量仅 0.1px，脆弱）；不推荐作为唯一手段。
  3. **保留 binding 11px micro 例外**：只把 `binding` 这一 run 留 11px；则 281/284/421 全过，但违反“全站最小 12”，需在规范中明确列出该例外并补白名单测试。
- 其它 SVG 断言（`:325/329/333/355/358` 等）是显式传 11/11.5 的估算函数单测，不受组件字号迁移影响；`:360` 同理。

**D. 其它**

- `v09-client.test.tsx:841-871` 的 faint 对比度测试：断言 `SWARM_STYLE_CSS` 含 `--sw-faint: color-mix(in srgb, var(--dsw-alias-label-tertiary, #5c6882) 55%, var(--dsw-alias-label-primary, #141c33))` 等。规范不改 `--sw-faint` 混合比例（12px 比 11px 更易过 4.5:1），**不会失败**；只需把测试标题/注释里的“11px”改为“12px”与规范一致。若为了统一 12px 而调整 faint，则需重新验证对比度并更新断言。`[实]`
- 现有测试没有任何 `lineHeight`/`letterSpacing`/`fontWeight`/`fontFamily` 断言（`grep` 确认），因此字重/行高/字距的收敛不会直接挂测试；但也意味着**没有守卫**，需新增 §7.1/§7.2。`[实]`
- `formation-graph.test.tsx` 的 `smallestFontSize` 辅助只检查 `[style]` 与 `[font-size]`，不检查 CSS 类/变量；若实现转向 CSS 变量，这些辅助会“看不见”字号而误通过。**必须**保持内联 px 或重写辅助（读 `data-type` + token 表，或新增允许集检查）。`[实]`/`[未]`
- `panel.test.tsx:421` 的注释“body ≥12px, meta ≥11px”：规范应改为“body ≥13px, meta ≥12px”；若严格按角色检查，需要 `data-type` 或按 `p`/`li` 选择器；否则只保留全局 ≥12 的下限断言。`[判]`

### 7.4 建议的验收门槛（实现后）

- `grep` 静态：`fontSize` 数字字面量 0（除 token 文件）；`letterSpacing` 产品区 0 命中（可选品牌行也只能为 0）；`fontWeight` 只出现 400/500/600（+可选 28 KPI 700）；`lineHeight` ∈ `{1,1.15,1.3,1.4,1.45,1.5,1.6}`；`ui-monospace` 只在 `tokens.ts`；`FONT_TITLE`/`FONT_META`/`FONT` 等旧常量删除；`SESSION COST`/`DELIVERY RECEIPT`/`SWARM · v0.9`/`>LEAD<` 0 命中；`SWARM FORMATION` 默认 0（可选 ≤1）。
- DOM：完整 snapshot 中最小字号 ≥12；字号集合 ⊆ {12,13,14,16,20,28}；字重集合 ⊆ {400,500,600}；含 CJK 的元素无 `letterSpacing`；含 CJK 的元素无 mono 样式；正文 `lineHeight` 1.6（21px）；全大写英文 ≤1（quiet-mock 为 0）。
- 已有测试：`v09-client`、`panel`、`formation-graph`、`plan-charts`、`execution-charts` 通过；仅 §7.3 A/C 的断言按上述更新。
- 与 quiet-mock 对照：hero facts 14、成本主指标 20、总 Token 28、Section 16、lane 14、Name/Body 13、Label/Meta 12、最小 12；产品区 0 字距；无 `SESSION COST`/`DELIVERY RECEIPT`/`SWARM · v0.9`/`LEAD`/`SWARM FORMATION`。
- 浏览器实机：420px/480px/360px 三档宽度下无横向滚动；hero/KPI/SVG/mini 卡不溢出；Windows 字体回退下中文 chip 不再掉 SimSun（若仍保留 mono 中文）。`[未]`

---

## 8. 未验证、风险与边界

1. **未做浏览器实测**：所有字号/行高/字重/字距的“舒适度”是设计判断与源码量化推导；实际字重落点、SVG binding 12px 折行、mini 卡 13px KPI 是否溢出、hero facts 14px 与 2.8M 的视觉平衡、长回执高度增加、420px 侧栏行长，都需要在 v0.10 实现后浏览器复核。`[未]`
2. **字重的跨平台渲染**：PingFang SC / SF / Segoe UI / Microsoft YaHei / Noto Sans CJK 对 550/650/660/680 的匹配/合成策略不同；本报告只以 CSS 规范与宿主仅用 400/500/600 为对照，未在 Windows/Linux 实测。`[未]`
3. **11px micro 例外**：若为了 SVG 布局保留 11px，需要明确白名单与测试；否则全站最小 12 会迫使 `plan-charts.test.tsx:281/284/421` 调整（§7.3 C）。
4. **高度增加**：字号/行高整体上升会让侧栏更长；需要配合删英文 eyebrow、减少重复小标题或调整间距；本报告未做总高度预算（无浏览器）。`[未]`
5. **宿主 token 的直接复用**：`--dsw-font-*` 是 composite `font` 简写且字重仅 400/500（24px 档 600），行高固定；直接套用会限制 600 标题与 CJK 1.6 行高，并可能影响现有测试对 `style.fontSize` 的读取；本报告推荐“借值/借字体栈 + 自建语义 token”，未在宿主内验证 CSS 变量解析顺序（`font` 与 `fontVariantNumeric`）。`[未]`
6. **截图推断**：窄侧栏截图 840px 设备像素，按 2× 推断约 420 CSS px；未从图片元数据确认 DPR，也未在运行中 GUI 上测量当前插件；仅用于“现状观感”佐证。`[图]`/`[未]`
7. **与 design-lead `quiet-mock` 的一致性（已对齐，13:08 版）**：报告 v3 已按 `/tmp/swarm-v10/design/quiet-mock.html`（**13:08 最新版**）修正：hero facts 22/19→**14**（不是 20）、成本/回执标题 14→**16**、泳道/阶段 13→**14**、成员 Token 14、成本主指标 20、总 Token 28、主按钮 13；**产品区字距 0**、**全大写英文 0 处**（13:08 已删 `SWARM FORMATION` 等全部品牌行；`.02em` 仅板头）；行高 6 语义带（1.15/1.3/1.4–1.45/1.5/1.6，13 正文 21px）；最小 12。**设计稿浏览器实测**：420/720 下字号集合 = {12,13,14,16,20,28}、min 12、<12 为 0、溢出 0；compact = {12,13,16,20}（`audit-*.json`）。**剩余待确认**：① SVG 阶段流是否保留 11px micro 例外；② 方向名 pill 是否按 mock 提为 16/600 `.dir-name`；③ 时间线/Token 构成/计划明细在 v0.10 是否保留（mock 注明“保留并后置”）；④ 13 vs 14 正文的实机观感；⑤ 真实 DSH 外壳复核；⑥ 旧测试 215/707 随英文 eyebrow 删除而更新。`[判]`/`[未]`
8. **范围边界**：未审计颜色对比度、动效、渐变、阴影、边框、间距（另由 design-lead/其他审计覆盖）；本报告仅在角色表里给出颜色语义与“faint 不得用于正文”的边界，未重算所有新组合的对比度。`[未]`

---

## 9. 附：数据与脚本

- `typography-inventory.csv`：665 行原始清单（file, line, prop, raw, effective）。
- `appendix.md`：按有效值分组的全量 file:line（附录 A–E，已并入本报告文末）。
- `summary.mjs`：文件 × 属性计数、字号/字重/行高/字距/字体族汇总（本报告 §2 数字来源）。
- `inventory.mjs`：逐行提取与 CSV 生成。
- `lists.mjs`：按字号列出带源码上下文的清单（§3/§6 分类依据）。
- `gen-appendix.mjs`：附录 A–E 生成。
- `simulate-wrap.mjs`：对 `planModel` 估算/换行函数的离线复现，用于 §7.3 C 的 binding 折行判断（`[拟]`）。
- `asar.mjs`：app.asar 只读解析/检索；`theme-font-tokens.css`、`theme-base.css`、`theme-README.zh.md`、`FontSizeRow.tsx`、`theme-settings.ts`、`host-session-panel.css`、`host-activity.css`、`host-sidebar-right.css`、`host-SidebarRight.tsx` 为宿主抽取文件。
- 仓库截图（人工观察）：`docs/screenshots/sidebar-formation.png`、`docs/screenshots/sidebar-narrow.png`、`docs/screenshots/session-panel-card-360.png`。
- 设计对齐源（只读）：`/tmp/swarm-v10/design/quiet-mock.html`（13:08 版；L15 字阶/字重/最小字号；L1033 自检；角色类 `.hero-title`/`.eyebrow`/`.fact .v`/`.sec-title`/`.r-title`/`.lane-name`/`.m-metrics .tok`/`.total`/`.metric-val`/`.cc-*`/`.btn-primary`/`.m-name .id`）、`quiet-light-720.png`、`quiet-light-420.png`、`quiet-compact-card-360.png`、`/tmp/swarm-v10/design/_ref/`、`audit-420.json`、`audit-720.json`、`audit-compact.json`。

---


## 附录：全量 file:line 清单（脚本生成，自动并入）

> 以下附录由 `gen-appendix.mjs` 从源码直接生成，行号为 1-based；`fontSize` 已代入文件内常量。与 `typography-inventory.csv` 一一对应。

## 附录 A：fontSize 全量 file:line（按有效值分组）
> 有效值已代入文件内常量：FormationGraph `FONT_META=11`、`FONT_BODY=12`、`FONT_TITLE=12.5`；PlanCharts `FONT=MIN_FONT_SIZE=11`；ExecutionCharts `FONT=MIN_FONT_SIZE=11`。未列 `number` / `run.fontSize` / `meta.fontSize` 等 6 处非静态声明。

**11**（146 处）

- `src/client/ExecutionCharts.tsx`: L237、L251、L269、L278、L336、L354、L464、L486、L494、L527
- `src/client/FormationGraph.tsx`: L113、L290、L304、L306、L312、L354、L357、L427、L450、L461、L463、L547、L555、L563、L566、L599、L653、L654、L656、L701、L702、L707、L715、L732、L737、L909、L1024、L1031、L1036、L1104、L1114、L1217、L1224、L1271、L1273、L1295、L1301、L1323、L1331、L1335、L1341、L1402、L1404、L1420、L1423、L1436、L1466、L1513、L1533、L1537、L1543、L1574、L1697、L1713、L1752、L1753、L1773、L1780、L1814、L1828
- `src/client/FormationPanel.tsx`: L186、L200、L257、L289、L324、L328、L440、L445、L562、L644、L925
- `src/client/PlanCharts.tsx`: L117、L506、L517、L629、L656、L657、L716、L725、L726、L744、L753、L785
- `src/client/formation/CostConsole.tsx`: L87、L99、L179、L199、L239、L242、L244、L250、L259、L262、L282、L292、L297、L301、L304、L307、L325、L336、L342、L351、L356、L363、L368、L371、L403
- `src/client/formation/HeroBand.tsx`: L97、L100、L289、L336、L339
- `src/client/formation/ReceiptCard.tsx`: L115、L136、L151、L164、L200、L211、L230、L234、L251、L258、L268、L276、L305、L309、L335、L362
- `src/client/planModel.ts`: L653、L948、L951、L958、L961、L965、L1222

**11.5**（54 处）

- `src/client/ExecutionCharts.tsx`: L57、L116、L142、L232、L239、L316、L324、L327、L386、L490、L564、L585、L614
- `src/client/FormationGraph.tsx`: L83、L295、L1439、L1712、L1822
- `src/client/FormationPanel.tsx`: L160、L248、L361、L451、L504、L509、L526、L542、L547、L549、L595、L628、L661、L758、L797、L801、L837、L866、L956、L963
- `src/client/PlanCharts.tsx`: L592、L751、L798
- `src/client/formation/HeroBand.tsx`: L308、L328、L349、L380
- `src/client/formation/ReceiptCard.tsx`: L129、L173、L253、L257、L314
- `src/client/planModel.ts`: L940、L1039、L1049、L1193

**12**（32 处）

- `src/client/ExecutionCharts.tsx`: L94、L179、L353、L485
- `src/client/FormationGraph.tsx`: L875、L1100、L1115
- `src/client/FormationPanel.tsx`: L199、L268、L285、L322、L417、L577、L612、L653、L688、L710、L792、L889、L928、L938、L992、L1111
- `src/client/PlanCharts.tsx`: L105、L505、L743
- `src/client/formation/CostConsole.tsx`: L410、L412、L414
- `src/client/formation/ReceiptCard.tsx`: L231、L306、L369

**12.5**（14 处）

- `src/client/ExecutionCharts.tsx`: L235
- `src/client/FormationPanel.tsx`: L687、L709、L937、L1085
- `src/client/PlanCharts.tsx`: L631
- `src/client/formation/HeroBand.tsx`: L347
- `src/client/formation/ReceiptCard.tsx`: L172、L178、L310
- `src/client/index.tsx`: L241
- `src/client/planModel.ts`: L937、L1064、L1209

**13**（3 处）

- `src/client/FormationGraph.tsx`: L349、L457、L554

**13.5**（6 处）

- `src/client/FormationGraph.tsx`: L425、L700、L1270、L1401、L1419、L1435

**14**（2 处）

- `src/client/formation/CostConsole.tsx`: L238
- `src/client/formation/ReceiptCard.tsx`: L114

**19**（1 处）

- `src/client/FormationPanel.tsx`: L250

**20**（2 处）

- `src/client/formation/CostConsole.tsx`: L350
- `src/client/formation/HeroBand.tsx`: L346

**21**（1 处）

- `src/client/formation/CostConsole.tsx`: L85

**22**（1 处）

- `src/client/formation/HeroBand.tsx`: L98

**32**（1 处）

- `src/client/formation/CostConsole.tsx`: L256

**'0.92em'**（1 处）

- `src/client/FormationPanel.tsx`: L997

**run.fontSize**（1 处）

- `src/client/PlanCharts.tsx`: L156

**`${run.fontSize**（1 处）

- `src/client/PlanCharts.tsx`: L160

**number**（3 处）

- `src/client/planModel.ts`: L627、L733、L919

**meta.fontSize**（1 处）

- `src/client/planModel.ts`: L926

---

## 附录 B：fontWeight 全量 file:line

**400**（2 处）

- `src/client/FormationPanel.tsx`: L440
- `src/client/planModel.ts`: L948

**500**（3 处）

- `src/client/planModel.ts`: L951、L958、L965

**550**（1 处）

- `src/client/planModel.ts`: L941

**600**（26 处）

- `src/client/ExecutionCharts.tsx`: L61、L146、L394
- `src/client/FormationGraph.tsx`: L259、L471、L653、L1104、L1110、L1530、L1701、L1753
- `src/client/FormationPanel.tsx`: L324、L427、L428、L429、L430、L438、L654
- `src/client/PlanCharts.tsx`: L798
- `src/client/formation/CostConsole.tsx`: L180、L301
- `src/client/formation/ReceiptCard.tsx`: L152、L178、L271、L316、L338

**650**（37 处）

- `src/client/ExecutionCharts.tsx`: L232、L235、L240、L353、L485
- `src/client/FormationGraph.tsx`: L84、L129、L547、L656、L1699、L1822
- `src/client/FormationPanel.tsx`: L161、L199、L322、L687、L709、L867、L937
- `src/client/PlanCharts.tsx`: L106、L505
- `src/client/formation/CostConsole.tsx`: L239
- `src/client/formation/HeroBand.tsx`: L291、L293、L329
- `src/client/formation/ReceiptCard.tsx`: L115、L130、L172、L211、L230、L251、L310
- `src/client/planModel.ts`: L937、L961、L1050、L1065、L1194、L1210

**660**（3 处）

- `src/client/FormationGraph.tsx`: L349、L554、L1100

**680**（8 处）

- `src/client/FormationGraph.tsx`: L457、L700、L1270、L1401、L1419、L1435
- `src/client/formation/CostConsole.tsx`: L238
- `src/client/formation/ReceiptCard.tsx`: L114

**700**（34 处）

- `src/client/ExecutionCharts.tsx`: L95、L180、L317、L565、L615
- `src/client/FormationGraph.tsx`: L296、L425、L426、L451、L1115、L1439、L1712、L1752
- `src/client/FormationPanel.tsx`: L252、L290、L613、L629
- `src/client/PlanCharts.tsx`: L633、L744
- `src/client/formation/CostConsole.tsx`: L85、L256、L350、L410、L412、L414
- `src/client/formation/HeroBand.tsx`: L98、L309、L346
- `src/client/formation/ReceiptCard.tsx`: L258、L305、L309、L368
- `src/client/planModel.ts`: L1040、L1223

**run.fontWeight**（1 处）

- `src/client/PlanCharts.tsx`: L157

**item.step**（1 处）

- `src/client/PlanCharts.tsx`: L791

**model.hasVerification**（1 处）

- `src/client/formation/ReceiptCard.tsx`: L231

**number**（2 处）

- `src/client/planModel.ts`: L734、L919

**meta.fontWeight**（1 处）

- `src/client/planModel.ts`: L927

---

## 附录 C：lineHeight 全量 file:line

**1**（6 处）

- `src/client/FormationGraph.tsx`: L452
- `src/client/PlanCharts.tsx`: L518、L717
- `src/client/formation/ReceiptCard.tsx`: L136、L306、L369

**1.12**（1 处）

- `src/client/formation/CostConsole.tsx`: L256

**1.15**（2 处）

- `src/client/FormationPanel.tsx`: L251
- `src/client/formation/CostConsole.tsx`: L85

**1.2**（2 处）

- `src/client/formation/CostConsole.tsx`: L350
- `src/client/formation/HeroBand.tsx`: L98

**1.3**（2 处）

- `src/client/PlanCharts.tsx`: L632
- `src/client/formation/HeroBand.tsx`: L346

**1.35**（7 处）

- `src/client/FormationGraph.tsx`: L425、L457、L1712、L1815
- `src/client/FormationPanel.tsx`: L257
- `src/client/formation/CostConsole.tsx`: L238
- `src/client/formation/ReceiptCard.tsx`: L114

**1.4**（29 处）

- `src/client/ExecutionCharts.tsx`: L235、L353、L485
- `src/client/FormationGraph.tsx`: L349、L554、L700、L1100、L1270、L1401、L1419、L1435、L1713、L1752、L1753、L1822
- `src/client/FormationPanel.tsx`: L199、L248、L322、L631
- `src/client/PlanCharts.tsx`: L107、L505、L506、L629、L785
- `src/client/formation/CostConsole.tsx`: L87、L199、L259、L351
- `src/client/formation/HeroBand.tsx`: L97

**1.45**（46 处）

- `src/client/ExecutionCharts.tsx`: L232、L239、L387
- `src/client/FormationGraph.tsx`: L297、L354、L357、L427、L461、L463、L547、L563、L566、L599、L653、L654、L701、L702、L1104、L1114、L1115、L1217、L1224、L1271、L1273、L1301、L1402、L1420、L1436、L1828
- `src/client/FormationPanel.tsx`: L200、L324、L328、L417
- `src/client/PlanCharts.tsx`: L743、L798
- `src/client/formation/CostConsole.tsx`: L179、L250、L282、L297、L307、L325、L342
- `src/client/formation/HeroBand.tsx`: L100
- `src/client/formation/ReceiptCard.tsx`: L172、L200、L310

**1.5**（90 处）

- `src/client/ExecutionCharts.tsx`: L58、L116、L143、L278、L324、L327、L354、L486、L490、L494、L585
- `src/client/FormationGraph.tsx`: L85、L290、L304、L306、L555、L707、L715、L732、L737、L875、L909、L1024、L1031、L1036、L1295、L1323、L1331、L1335、L1341、L1404、L1423、L1513、L1537、L1543、L1697、L1773、L1780
- `src/client/FormationPanel.tsx`: L162、L268、L285、L362、L504、L509、L526、L542、L547、L562、L578、L614、L656、L758、L792、L797、L801、L838、L866、L925、L928、L956、L964、L1086
- `src/client/PlanCharts.tsx`: L118、L593、L753
- `src/client/formation/CostConsole.tsx`: L99、L244、L262、L292、L301、L304、L336、L356、L363、L371、L404
- `src/client/formation/HeroBand.tsx`: L289、L339、L349、L381
- `src/client/formation/ReceiptCard.tsx`: L164、L231、L234、L253、L257、L268、L305、L309、L335、L363

**1.55**（18 处）

- `src/client/ExecutionCharts.tsx`: L528
- `src/client/FormationGraph.tsx`: L114、L1575
- `src/client/FormationPanel.tsx`: L549、L645、L662、L688、L710、L889、L938
- `src/client/formation/CostConsole.tsx`: L368
- `src/client/formation/HeroBand.tsx`: L310、L330、L347
- `src/client/formation/ReceiptCard.tsx`: L173、L178、L276、L314

**1.6**（4 处）

- `src/client/ExecutionCharts.tsx`: L237
- `src/client/FormationPanel.tsx`: L187、L596
- `src/client/formation/ReceiptCard.tsx`: L153

**1.65**（2 处）

- `src/client/PlanCharts.tsx`: L744
- `src/client/formation/CostConsole.tsx`: L242

**1.7**（2 处）

- `src/client/FormationPanel.tsx`: L291
- `src/client/formation/ReceiptCard.tsx`: L131

**14.5**（2 处）

- `src/client/planModel.ts`: L948、L951

**15**（3 处）

- `src/client/planModel.ts`: L944、L958、L961

**16**（1 处）

- `src/client/planModel.ts`: L937

**number**（1 处）

- `src/client/planModel.ts`: L919

---

## 附录 D：letterSpacing 全量 file:line

**'.08em'**（3 处）

- `src/client/FormationGraph.tsx`: L426
- `src/client/formation/HeroBand.tsx`: L97、L293

**'.14em'**（3 处）

- `src/client/FormationGraph.tsx`: L1699
- `src/client/formation/CostConsole.tsx`: L239
- `src/client/formation/ReceiptCard.tsx`: L115

**'.01em'**（1 处）

- `src/client/FormationPanel.tsx`: L199

**'.1em'**（1 处）

- `src/client/FormationPanel.tsx`: L630

**'.06em'**（6 处）

- `src/client/formation/CostConsole.tsx`: L250、L297、L342
- `src/client/formation/ReceiptCard.tsx`: L211、L230、L251

**'.16em'**（1 处）

- `src/client/formation/HeroBand.tsx`: L291

---

## 附录 E：fontFamily 全量 file:line

**MONO**（28 处）

- `src/client/ExecutionCharts.tsx`: L93、L178、L237、L315、L335、L563、L613
- `src/client/FormationGraph.tsx`: L112、L294、L311、L449、L555、L564、L564、L1115、L1218、L1302、L1307、L1439、L1533
- `src/client/FormationPanel.tsx`: L159、L288、L445、L451、L996
- `src/client/PlanCharts.tsx`: L506、L715、L744

**'inherit'**（3 处）

- `src/client/FormationGraph.tsx`: L87
- `src/client/FormationPanel.tsx`: L598、L616

**mono**（2 处）

- `src/client/FormationGraph.tsx`: L1699、L1752

**run.mono === true ? MONO : 'inherit'**（1 处）

- `src/client/PlanCharts.tsx`: L160

**'ui-monospace**（3 处）

- `src/client/formation/CostConsole.tsx`: L26
- `src/client/formation/HeroBand.tsx`: L21
- `src/client/formation/ReceiptCard.tsx`: L31

**mono.fontFamily**（5 处）

- `src/client/formation/CostConsole.tsx`: L239
- `src/client/formation/HeroBand.tsx`: L336
- `src/client/formation/ReceiptCard.tsx`: L115、L258、L309
