# 蜂群编队 v0.10「降噪 + 5–6 档字阶」影响面评估

- **评估对象**：`/Users/jonathan/workspaceforme/dsh-swarm-preset`，v0.9.1，HEAD `2e584ad`（`docs: record v0.9.1 publication and plugin display verification`），工作区干净。
- **评估范围**：只读影响面评估。**未修改仓库任何文件，未运行测试**（避免 vitest 缓存落盘）；测试数、断言数、字号数均为静态计数，并与 `docs/reports/v0.9.0-delivery.md` 的 0.9.0 实测记录交叉核对。
- **标记约定**：**【实证】** = 可直接在仓库/磁盘复核的事实（附 `file:line` 或计数）；**【判断】** = 我的推断、取舍或建议，不是现状事实。
- **历史证据可用性**：`/tmp/swarm-v09`、`/tmp/swarm-v091`、`/tmp/swarm-report-work` **当前均不存在**（仅存在 `/tmp/swarm-v10/`，内含本轮其他成员的审计产物）；因此 v0.9 的 `RENDER-v09.md`、`sel-*.mjs`、`verify/ACCEPTANCE.md`、`shots-v09/` 等**无法读取**，下文凡涉及它们处均按“文档有记录、现场不可复核”处理，未编造内容。

---

## 0. 一页结论

### 0.1 关键数字（实证）

| 项目 | 现状 | 来源 |
| --- | --- | --- |
| 测试文件 / 用例 | 10 files / **275 tests**（node 123 + DOM 152） | 静态计数：host 86、client-remote 11、apply 1、docs 25、v09 24、panel 35、formation-graph 47、plan-charts 21、execution-charts 24、dom/apply 1。0.9.0 记录 272，0.9.1 新增 3 项 docs 守卫 → 275 |
| 源码内字号 | **269 处 `fontSize` 引用**（9 个文件）；其中 **179 个数字字面量**，**12 个不同值**（11、11.5、12、12.5、13、13.5、14、19、20、21、22、32），**118 处 < 12px（66%）** | `src/client/**` 静态扫描 |
| 字号测试 | **20 行 `>=11` 断言**（19 处 `smallestFontSize`/`smallestSvgFontSize` + 1 处 `run.fontSize`），**4 个 helper**；**没有任何 `body ≥12` 断言** | 见 §1.2 A |
| 文档守卫 | `test/docs.test.ts` 共 **25 项**；其中直接耦合截图/预览/演示/版本的有 **约 8 项**，另有 6 项 stale-term 扫描 | 见 §1.4 |
| 截图 | `docs/screenshots/` **9 张**，共 **14,622,064 B（13.94 MiB）**；8 张为组件 fixture 渲染，1 张为真实外壳拍摄（`mode-selector.png`） | `screenshots.json` + 文件实测 |
| Client 产物体积 | `lib/client.js` **465,261 B**（0.9.0 记录 gzip 93.48 kB）；`lib/index.js` 90,365 B；`lib/` 不入库、由 build 重建 | `ls`、`docs/reports/v0.9.0-delivery.md` §4 |
| 浏览器/布局门禁 | **CI 无**；仓库**无**截图/布局/对比度测试脚本（只有 jsdom 结构断言） | `.github/workflows/ci.yml`、`scripts/` |

### 0.2 最容易被忽略的 3 个破坏点（详见 §6）

1. **字号测试会“假通过”**：`smallestFontSize` 只读内联 `style.fontSize` 且要求以 `px` 结尾；一旦字阶改成 CSS 变量/类名，helper 返回 `Infinity`，而 `Infinity >= 11` 永远成立。同时 `panel.test.tsx:421` 注释写着 “body ≥12px, meta ≥11px”，实际只断言 `>=11` —— **“body ≥12”目前没有任何守卫**。
2. **Hero 文案/结构是 16 个测试的等待锚点 + 一批精确硬编码**：`蜂群编队 / 编队与执行` 被 16 个 `findByText` 当作渲染完成信号；`SWARM FORMATION · v0.9`、`SESSION COST`、`.sw-aurora`、4 个 `@keyframes`、3 个 `rgb(...)`、21 处十六进制色值、约 13 条 `color-mix`/`--sw-*` 精确字符串都在测试里写死。降噪删英文 eyebrow / 极光 / 动画或换色，失败面远大于“视觉那几个测试”。
3. **字阶改动会真实重排 SVG 与长页，而收尾集中撞 docs 守卫**：`planModel.ts` 把 11 / 11.5 / 12.5 直接写进阶段流几何（换行、行高、节点宽高、`estimateTextWidth`），改字阶会重排阶段流并影响 420/720 与 32 节点高度、卡片高度；收尾时 `docs.test` 还同时卡着 `screenshots.json ≥9 张且含 mode-selector`、README 必须含 3 张指定截图、`preview.svg` 必须 640×360 且无文字/样式/动画/图片、`demo/v0.9-*` 文件与两句固定短语、`package.json` 版本必须等于 CHANGELOG 最新条目。且 **v0.9 的截图重渲脚本与临时证据已丢失**，不能照抄旧流程。

### 0.3 工作量与建议（判断）

- **完整一轮**（字阶 token 化 + 降噪 + Hero 结构调整 + 重拍 8 图 + 重画预览 + 文档/演示/发布）：约 **4–7 人日**（含独立复核与修 P1）。
- **最高性价比切片**：**字阶 token 化与 5–6 档收口 + 去除/弱化无限动效与彩虹渐变/光晕 + 重建可复现的截图/布局测量脚本 + 重拍 8 图与文档同步**，**先不动 Hero 的 DOM 结构、英文 eyebrow 与版本字样**。预计 **2.5–4 人日**，直接回应“字阶没规范 + 太浮夸 + 搭配不舒服”，测试/文档改动可控。Hero 结构重写、英文小标去留、卡片 ≤360 高度可作为后续独立批次。

---

## 1. 会约束/依赖当前视觉与排版的测试、脚本、文档守卫、截图与发布资料

### 1.1 测试地图（实证）

| 文件 | 用例数 | 行数 | 与视觉/排版耦合 | 关键位置 |
| --- | ---: | ---: | --- | --- |
| `test/dom/v09-client.test.tsx` | 24 | 1233 | **高**：Hero、成本/回执样式、keyframes、对比度、字号、折叠 | 见 §1.2 |
| `test/dom/panel.test.tsx` | 35 | 1609 | **中高**：字号 floor、DOM/role/文案锚点、旧计划层结构 | 见 §1.2 |
| `test/dom/formation-graph.test.tsx` | 47 | 1639 | **中高**：420 布局、迷你图、折叠、侧栏顺序、字号、reduced-motion | 见 §1.2 |
| `test/dom/plan-charts.test.tsx` | 21 | 706 | **中**：字体驱动 SVG 几何、宽窄重排、字号 | 见 §1.2 |
| `test/dom/execution-charts.test.tsx` | 24 | 731 | **低**：无字号/样式断言，仅 data/aria/文案 | 无 `smallestFontSize` |
| `test/dom/apply.test.tsx` | 1 | 138 | 无 | — |
| `test/docs.test.ts` | **25** | 370 | **高**：文档/截图/预览/发布守卫 | 见 §1.4 |
| `test/host.test.ts` | 86 | 4094 | 无（Host 契约） | — |
| `test/client-remote.test.ts` | 11 | 578 | 无 | — |
| `test/apply.test.ts` | 1 | 128 | 无 | — |

> 说明：`docs.test.ts` 文件里只有 18 个 `it(`，但 `README screenshots` 循环 2 个 README、`README sibling links` 循环 2 个 README、`stale terms` 循环 6 个文档，运行时为 25 项；与 `docs/PUBLISHING.md:156` 的 “docs 22 → 25” 一致。

### 1.2 具体断言清单（实证）

#### A. 字号下限与“body ≥12”

- `src/client/tokens.ts:44`：`export const MIN_FONT_SIZE = 11`；被 `PlanCharts.tsx:14`、`ExecutionCharts.tsx:15` 引入，常量为 `FONT = MIN_FONT_SIZE`（`PlanCharts.tsx:39`、`ExecutionCharts.tsx:34`）。
- `FormationGraph.tsx:62-64`：`FONT_META = 11`、`FONT_BODY = 12`、`FONT_TITLE = 12.5`（另有约 60 处 `fontSize: FONT_META` 等引用）。
- **20 行 `>=11` 断言**：
  - `v09-client.test.tsx`：273、427、501、740、1033、1059（6 处）；
  - `formation-graph.test.tsx`：1005、1023、1110、1301、1387、1450、1534（7 处）；
  - `panel.test.tsx`：422、949、1245（3 处）;
  - `plan-charts.test.tsx`：142（`run.fontSize`）、381、402、458（3 处 `smallestSvgFontSize`）。
- **4 个 helper**：`v09-client.test.tsx:137-150`、`panel.test.tsx:142-157`、`formation-graph.test.tsx:198-210`、`plan-charts.test.tsx:81-99`。共同实现：遍历 `[style]` 的 `element.style.fontSize`（**仅当以 `px` 结尾**）与 `[font-size]` 属性，取最小值；**不解析 CSS 变量、类名、`var()`**。
- **盲区**：若无任何可解析字号，helper 返回 `Number.POSITIVE_INFINITY`，`expect(Infinity).toBeGreaterThanOrEqual(11)` 通过。
- **`body ≥12` 只存在于注释**：`panel.test.tsx:421` 写 “typography floor: body ≥12px, meta ≥11px”，`422` 只断言 `>= 11`；全仓无 `>= 12` 字号断言（grep 仅命中该注释）。
- **计划层几何与字号耦合**：`planModel.ts` 在 `937-965`（节点内文字）、`1039-1064`、`1193-1222` 用 11 / 11.5 / 12.5 计算 `run` 与换行；`estimateTextWidth` 在 `627-639`、`wrapSvgText` 在 `653-...`，系数全部乘 `fontSize`。`plan-charts.test.tsx` 在 `142-145`、`188-189`、`300` 断言文字不越出节点、`run.fontSize >= 11`。
- **demo/mock 自检**：`demo/v0.9-visual-mock.html:1653` 有 `if (fs < 11) out.minFont.push(...)`；`demo/v0.9-aurora-design.md:621-628` 记录 mock 实测 “最小字号 11px（0 处 <11）”。**这是设计稿自检，不是产品测试**。
- **产品字号实况（实证）**：12 个值分布：11×64、11.5×54、12×30、12.5×14、13.5×6、13×3、14×2、20×2、19×1、21×1、22×1、32×1。按文件：`ExecutionCharts` 18、`FormationGraph` 16（另有常量）、`FormationPanel` 52、`PlanCharts` 7、`CostConsole` 32、`HeroBand` 12、`ReceiptCard` 28、`index.tsx` 1、`planModel.ts` 13；其余经常量/动态引用约 90 处。**宿主 DSH 自身有 11/12/13/14/16/20/24 的阶梯与 `--dsh-content-font-size`（10–22，默认 14）**（同伴提取于 `/tmp/swarm-v10/audit/theme-font-tokens.css`）；插件当前全部写死 px，未绑定宿主字号设置——这是“没有规范”的结构性原因之一。

#### B. Hero 结构与文案

- 测试中 `data-hero-*` 共 **19 行**（全部在 `v09-client.test.tsx`）：`563, 564, 596, 598, 695, 696, 697, 698, 705, 708, 709, 716, 721, 722, 724, 727, 753, 758, 1039`。
- 测试 `683-741`（主 Hero 测试）断言：
  - `tagName === 'HEADER'`、`data-swarm-v09="hero"`、`aria-label="编队总览摘要"`（691-693）；
  - 精确文字颜色 `rgb(248, 250, 252)` / `rgb(201, 214, 242)` ×3（695-697）——直接来自 `HERO.ink #f8fafc`、`HERO.muted #c9d6f2`；
  - 无 `background-clip`（698-701，其中 `[data-hero-aurora]` 在源码中**不存在**，为**空转断言**）；
  - `.sw-aurora` 非空、`[data-hero-grid="true"]` 非空（704-705）；
  - 固定文案 `蜂群编队 / 编队与执行`、`SWARM FORMATION · v0.9`（706-707）；
  - 模式/方向/阵型/描述精确文案（708-711）；
  - 4 个 Hero 摘要 `['running','bound','tokens','receipt']` 及 aria 文案、`data-hero-scale` 分段数（714-727）；
  - 区块顺序 hero → overview → receipt → KPI、成本位于 overview 内（730-738）；
  - 字号 ≥11、无横向滚动（740-741）。
- 测试 `744-764`（旧 Host plan-only hero）：摘要键 `['seats','budget','verify','receipt-plan']`、4 条 aria、`旧 Host：会话成本与回执不可用`、不得出现 `运行中/已派/已归位`、无 cost/receipt（744-764）。
- 源码属性：`HeroBand.tsx:62`（scale）、`86`（stat）、`269`（`.sw-aurora`）、`272`（grid）、`291`（`SWARM FORMATION · v0.9`）、`293`（`data-hero-eyebrow` + `蜂群编队 / 编队与执行`）、`297`（mode）、`318`（direction）、`339`（meta）、`346-347`（formation/description）、`356`（stats）、`371-372`（`data-hero-next`）。迷你 Hero `FormationGraph.tsx:1664-1705`（`HERO.grad` 1675、`.sw-aurora` 1682、`SWARM · v0.9` 1699）。
- **16 个测试以 `蜂群编队 / 编队与执行` 作为 `findByText` 等待锚点**：`formation-graph.test.tsx:1364,1396,1468,1489`（4）；`panel.test.tsx:175,195,627,1158,1182`（5）；`v09-client.test.tsx:394,637,706,750,941,994,1031`（7）。改这句 eyebrow 文案/结构会让 16 处失败或超时。
- `SWARM · v0.9`（迷你 Hero）**无测试断言**，但出现在 `README.md:45`、`docs/README.zh.md:45` 与截图里。

#### C. 极光、动画、reduced-motion

- 源码：`theme.tsx:166-185` 五个 `@keyframes`（`swarmPulse` 166、`swarmHalo` 171、`swarmDash` 176、`swarmAuroraDrift` 179、`swarmRise` 183）；`187-191` 类（`[data-swarm-pulse]`、`[data-swarm-halo]`、`[data-swarm-flow]`、`.sw-aurora`、`.sw-rise`）；`208-222` reduced-motion 总开关；`FormationGraph.tsx:173,1176` 硬编码 `animation: 'swarmPulse 1.8s ease-out infinite'`；`HeroBand.tsx:269` / `FormationGraph.tsx:1682` 极光层。
- 测试 `v09-client.test.tsx:766-814`：
  - CSS 文本必须含 `@keyframes swarmPulse / swarmHalo / swarmDash / swarmAuroraDrift`（771-774）、`prefers-reduced-motion: reduce`（775）、`animation: none !important`（776）；
  - `style` 必须**严格等于** `SWARM_STYLE_CSS`（778，`toBe`）；
  - 运行卡有光环 `[data-swarm-halo]`、边框含 `var(--sw-green`、流水边 `data-swarm-flow`、dash 不出现在属性（783-803）；
  - 视觉块 `role="img"` + 隐藏可读列表（805-808）；<阈值时无折叠按钮（813）。
- 其他 reduced-motion 断言：`formation-graph.test.tsx:902-904`、`1300`。
- **缺口**：没有任何测试统计“无限动画数量/名称集合”，只断言存在与样式文本；降噪若删除动画，这些断言必须重写而不是简单删掉。

#### D. 对比度测试读取 HERO/SW 常量

- `v09-client.test.tsx:13` 直接 `import { HERO, SW, SWARM_STYLE_CSS } from '../../src/client/formation/theme'`。
- `816-847`：对 5 个深空渐变停点循环断言 `HERO.ink/muted/faint` 与 `HERO.aurora.green/amber` ≥4.5；CTA 两个 hex 停点；浅色回退 3 个背景 × `#141c33/#45526b/#5c6882`；6 个语义 ink hex 对白底；并断言 CSS 精确含 `color-mix(in srgb, var(--sw-green) 50%, var(--sw-ink))`、violet 50%、red 58% 等（842-846）。
- `849-875`：真实浅色 tertiary `#81858c` 必须 <4.5；CSS 必须精确含 `--sw-faint: color-mix(... 55% ...)`（856-858）；`SW.faint === 'var(--sw-faint, #5c6882)'`（860）；不得出现 raw tertiary 形式（861）；主色循环 `#1f2328/#141c33/#24292f` 混色后对 5 个浅底 ≥4.5（863-870）；`--sw-ink`/`--sw-muted` 精确绑定（870-871）；`HERO.faint === '#a8b8dc'`（873）。
- 测试内硬编码：`rgb(` 3 处、6 位 hex **21 处**（全部在 v09）。`contrast()`/`mixHex()` helper 在 `152-181` 只接受 hex；而 `SW.*` 多为 `var(--sw-*, #hex)`，所以测试只能另抄回退 hex —— token 改色时测试与源码容易失配。
- **现状对比度强项与薄弱点（实证）**：0.9.0 独立像素审计最低值很薄：真实浅 4.92/4.79、真实深 4.60/4.70、fallback 4.91、卡片 4.92、hero 4.79–4.92；hero 固定 `faint` 若移动极光/文本解析最坏 3.75（见 `README.md:313`、`docs/reports/v0.9.0-delivery.md` §5）。仓库内**没有**自动对比度/axe 审计，上述数字来自已丢失的 `/tmp` 证据。

#### E. 英文 eyebrow 与标题

- `CostConsole.tsx:239` `SESSION COST`（`aria-hidden`，11px，letter-spacing `.14em`）；测试 `v09-client.test.tsx:215` 精确断言；中文 `会话成本` 在 `238`，断言于 `214`。
- `ReceiptCard.tsx:115` `DELIVERY RECEIPT`；**测试 0 处**断言该英文；中文 `交付回执` 在 `114`，断言于 `v09-client.test.tsx:443,448,625,639` 等。
- 成本/回执卡片的彩条：`CostConsole.tsx:236` 顶部 2px 四色渐变条；`ReceiptCard.tsx:110-111` 顶部 4px 状态色带（`tone.band`）。均**无测试断言**，但属于“浮夸/搭配”观感的主要来源。

#### F. 折叠、DOM 结构、role/landmark

- 折叠：`v09-client.test.tsx:938-1081`（32 节点；`data-fold-button="mobile"` 813；按钮名 `展开其余 21 个机动成员` 962/988、`展开其余 24 行` 1007；`aria-expanded`/`aria-controls` 962-1026；`已折叠 24 行（默认显示前 8 行）` 1013；`MOBILE_FOLD_LIMIT`/`TIMELINE_FOLD_LIMIT` 从源码导入）；`formation-graph.test.tsx:1046-1057`、`1122`、`1400-1447`（`details[data-plan-details]`、`details[data-execution-details]`、summary 精确文案 `计划层详情：阵型 / 席位 / 预算（展开）`、`已归位席位执行明细（旧聚合，展开）`、`数据来源与口径（展开）`）；`panel.test.tsx:397-405`（`details[data-lead-guidance]`）。
- 侧栏顺序：`formation-graph.test.tsx:1357-1388`（header → overview → KPI；overview 内 `编队图（窄布局）`、`Token 构成`、`舰队时间线`）；`v09-client.test.tsx:730-738`（hero → overview → receipt → KPI）。
- role/landmark 断言密度：`v09-client` 29 处、`formation-graph` 47 处、`panel` **117 处**（`getByRole/queryByRole/getAllByRole/findByRole`）；`panel` 另有 281 处 `*ByText`。改文案/DOM 结构会大面积震荡。
- `data-chart` 是测试定位主要钩子（`chart()` helper：v09 `132-136`、panel 等），重构时**保留 `data-chart`/`data-swarm-v09`/`data-hero-*` 等钩子**可显著降低测试改写量。
- 旧 Host 降级分支（必须保留）：`v09-client.test.tsx:383-405, 634-645, 670-680, 744-764`；`formation-graph.test.tsx:908-940, 1454-1502`；`panel.test.tsx:1155-1194`。

#### G. 420/720 布局与溢出

- jsdom **不做真实布局**：`expectNoHorizontalScroll` 只检查内联 `overflowX !== 'auto'|'scroll'`（`v09:153-157`、`formation-graph:213-216`、`panel:159-162`、`plan-charts:104-107`）；`smallestFontSize` 只读内联样式。
- 宽度模型：`formation-graph.test.tsx:237-246`（`chooseFormationLayout(420) === 'narrow'`、`720 === 'wide'`，阈值 560）；窄布局 `989-1034`（无 SVG 总线、22 条边、4 泳道、5 席位、长名 `overflowWrap/wordBreak`）；`plan-charts` 宽 440 / 窄 352、`RESIZE` 重排 433-474。
- 真实 420/720 数据只存在于已丢失的 `/tmp` 证据与文档记录：420 默认 7394 / overview 5267 / 展开 13458；720 4631 / 3206 / 7992 / 6566；`minFont 11`；32 节点长名无横向滚动（`CHANGELOG.md:88`、`docs/reports/v0.9.0-delivery.md` §4）。**本仓库目前无法重跑这些测量。**

### 1.3 文档 / 交付物 / 演示 / 截图清单

#### 现状引用（实证）

| 资产 | 与视觉/字号相关的现状 | 本轮是否要动 |
| --- | --- | --- |
| `README.md` | 当前版本说明 `:18`；Screenshots 5 图 + 图注 `:29-53`（“Aurora hero”“deep-space mini hero”“v0.9.0”）；插件页预览 `:90`；Surfaces `:147-148`；视觉/无障碍规则 `:150`（Aurora、≥11px）；右侧栏/卡片说明 `:152-181`（`SWARM · v0.9`、深空、成本、回执）；架构 `:287`（`formation/theme.tsx` tokens/keyframes）；Known limits `:304-315`（≥11px、对比度数字、hero faint 3.75）。Aurora ×10、hero ×19。 | **是**（版本说明、图注、视觉规则、Known limits、架构文件说明） |
| `docs/README.zh.md` | 与英文版一一对应：`:18`、`:29-53`、`:90`、`:148-150`、`:175`、`:287`、`:304-315`。Aurora ×9、hero ×19、深空 ×4。 | **是** |
| `CHANGELOG.md` | 0.9.0 条目（`:63, :87`）与 0.9.1（`:13-25`）为历史；Aurora ×5。 | **追加新版本条目**；不改历史 |
| `ROADMAP.md` | 总览表 `:9-16`（0.9.0/0.9.1 行）；0.9.0 交付 `:178-195`；Aurora ×3。 | **追加 0.10 行/节**；历史节保留 |
| `docs/PLAN.md` | `:8` v0.9 修订；`:138` 信息层级；`:176` Aurora 视觉规则；`:191` 无障碍/对比度记录；`:221` 文件图；`:271` demo 文件树；`:372-381` 已决定事项。Aurora ×7、hero ×11。 | **是**（新增修订、文件图若加 `typography.ts`、视觉规则、决策） |
| `docs/PUBLISHING.md` | `:8, :10, :14` 版本/门禁说明；`:56` pack 内容；`:84` 发布后核对；`:106-107` §3 人工核对（写死 “Aurora hero”“深色迷你 hero 头”）；`:156-157` 发布记录表。Aurora ×3。 | **是**（发布记录行、人工核对步骤、示例版本；如截图清单变化同步） |
| `docs/reports/v0.9.0-delivery.md` | 0.9.0 完整交付记录；记录 8 张组件图 12:08 重渲、fixture、尺寸、字节、`mode-selector` 实拍、`/tmp/swarm-v09` 证据路径。 | **历史保留**（`docs.test:304-305` 要求其存在且被 `delivery-summary` 引用）；新增 `v0.10.0-delivery.md` |
| `docs/reports/delivery-summary.md` | v0.8.0 历史交付摘要，顶部有 0.9.0 更新注；`docs.test:305` 要求含 `v0.9.0-delivery.md`。 | **保留**（可不改；如需注明 v0.10 交付，保留该字符串） |
| `docs/reports/swarm-mode-report.html` | v0.8.0 评估报告（历史）；`docs.test:302-303` 强制保留两句横幅。 | **不动** |
| `demo/v0.9-aurora-design.md` | 设计规范：字号表 `:150-156`（hero 24/21、数字 26/22、标题 14、正文 12、元数据 11–11.5、下限 11px）；P0 清单 `:591`；收尾验证 `:583`；自检实测 `:621-636`。 | **判断**：作为 v0.9 历史保留；新增 v0.10 设计说明（或在原文件标注被 v0.10 取代） |
| `demo/v0.9-visual-mock.html` | 设计稿（126 KB，单文件，`?diag=1`：minFont、对比度、动画、迷你卡高度）。**不是实机 UI**。 | **判断**：同上；`docs.test:306,310` 要求文件存在且 demo README 提到它 |
| `demo/README.md` | 明确 “设计稿 ≠ 插件实机 UI”；列出 v0.9 两份文件与 v0.8/历史；v0.9 能力摘要含 Aurora、mini 高度 369/410。`docs.test:308-310` 强制含 `不是插件实机 UI` 与 `v0.9-visual-mock.html`。 | **是**（说明新设计稿、历史化 v0.9；务必保留被守卫的两句） |
| `screenshots.json` | 9 个路径的字符串数组（**不在 npm `files` 中**，仅仓库/守卫用）。`docs.test:313-325` 要求 ≥9、真实 PNG、含 `mode-selector.png`。 | **是**（同名单张重拍无需改；新增/改名需同步；建议升级为带尺寸/来源/样例的清单） |
| `docs/screenshots/*.png` | 9 张（见下表）。`docs` 随包发布，9 张合计 **13.94 MiB / docs 15.87 MB**，是 tarball 体积主体。 | **8 张需重渲**；`mode-selector.png` 不受视觉改版影响 |
| `docs/DETAIL.md` / `DETAIL.zh.md` | 各一行 `![alt](preview.svg)`；alt 描述 “deep-space hero / 深空 hero、会话成本环、三态回执卡”。`docs.test:351-358` 要求一行、alt ≥20 字、指向 `preview.svg`。 | **判断**：若视觉语言变化，alt 与预览需同步；否则可不动 |
| `docs/preview.svg` | 17,130 B，640×360 无文字插画；深空背景 + 极光/渐变 + 95 rect / 48 circle / 18 path / 6 线性渐变 / 2 径向渐变 / 1 个 `feGaussianBlur` 滤镜；`<title>`/`<desc>` 可留（守卫只禁 `text/script/style/foreignObject/image/animate/animateTransform/set`）。`docs.test:360-369` 约束：640×360、无文字/样式/脚本/动画/图片、无 `on*`、无远程引用、唯一 id、<1 MiB。 | **判断**：若 Hero/配色/极光改动，插件详情页预览会与新版不一致，应重绘并重新验收；仅改字号则视觉差异小，可暂缓 |
| `locale/en.json` / `locale/zh.json` | `description` 明写 “Aurora-style formation overview” / “Aurora 风格编队总览”；`title` 必须精确为 `Swarm Formation` / `蜂群编队`；`detail` 指向 `docs/DETAIL*.md`。`docs.test:327-349` 要求非空纯文本、无 `<`/`](`、标题精确、detail 存在。 | **判断**：若去 Aurora 化/换风格，描述文案需改（保持纯文本）；否则可不动 |
| `README.md:90` / `docs/README.zh.md:90` | 说明插件页显示 `docs/preview.svg` 单图预览。 | 若预览重绘可保留；若改变展示形态需同步 |
| `icon.svg` | 独立品牌图标（32×32，蓝/绿节点），与 Aurora 无耦合。 | **不需要** |
| `docs/PLAN.md:271` 文件树、`ROADMAP` 顶部表 | 含 demo 文件名、版本状态。 | 是（如新增文件/版本） |

#### 9 张截图现状（实证）

| 文件 | 尺寸 | 字节 | 来源/影响 |
| --- | --- | ---: | --- |
| `formation-overview.png` | 1440×4900 | 1,951,202 | v0.9.0 组件 fixture（720 侧栏裁切 0–2450 CSS）；**重渲** |
| `sidebar-formation.png` | 1440×7644 | 2,542,770 | 组件 fixture 720 宽；**重渲** |
| `sidebar-narrow.png` | 840×11488 | 2,482,163 | 组件 fixture 420 宽；**重渲** |
| `sidebar-plan-expanded.png` | 1440×9490 | 2,874,822 | 组件 fixture，计划层展开；**重渲**（字阶/图表重排） |
| `sidebar-execution-expanded.png` | 1440×8890 | 2,785,577 | 组件 fixture，执行明细展开；**重渲** |
| `session-panel-summary.png` | 840×1048 | 209,594 | 组件 fixture，340 卡 in 420 画布；**重渲** |
| `session-panel-card-360.png` | 840×1048 | 212,193 | 组件 fixture，360 卡；**重渲** |
| `legacy-host-fallback.png` | 1440×4576 | 1,354,267 | 旧 Host 组件 fixture（hero + 旧聚合）；**重渲** |
| `mode-selector.png` | 820×1076 | 209,476 | **真实 DSH 外壳实拍**（隔离 profile + npm 0.9.0；2× 裁切）；**不受视觉改版影响，无需重拍**（除非 preset 名/版本展示变化） |

- **图片引用面**：`README.md` 与 `docs/README.zh.md` 各嵌 5 张（`formation-overview`、`sidebar-formation`、`session-panel-summary`、`sidebar-narrow`、`mode-selector`）；`screenshots.json` 与交付记录覆盖 9 张；`docs.test` 只要求 README 含 `sidebar-formation.png`、`session-panel-summary.png`、`mode-selector.png` 且所有图片真实存在。
- **尺寸/字节记录**：`CHANGELOG.md:87`、`docs/reports/v0.9.0-delivery.md` §2/§4、`ROADMAP.md:186`、`docs/PLAN.md:381` 有 fixture、时间、尺寸、字节、重渲时间（8 张 12:08，基于 12:05 冻结源码）的记录。**文档里没有期望尺寸/哈希守卫**，`docs.test` 只查 PNG 签名与 >1000 B。

### 1.4 `test/docs.test.ts` 25 项逐项影响（实证 + 判断）

| # | 用例（行号） | 断言要点 | 本轮影响 |
| ---: | --- | --- | --- |
| 1 | README placement（50） | 根 README + `docs/README.zh.md`、语言切换链接 | 无 |
| 2 | README screenshots — EN（64） | 必须含 `sidebar-formation.png`、`session-panel-summary.png`、`mode-selector.png`；文中所有本地/raw 图片真实存在、>1000 B、PNG | **中**：重拍同名图通过；改名/删除/新增不存在路径即挂 |
| 3 | README screenshots — ZH（64） | 同上 | **中** |
| 4 | README sibling links — EN（83） | 6 个兄弟仓库/包链接 | 无 |
| 5 | README sibling links — ZH（83） | 同上 | 无 |
| 6 | publishable package metadata（94） | `package.json.version` **必须等于 CHANGELOG 最新 `## x.y.z —` 条目**；files/exports/icon 等 | **中**：升版本必须先写 CHANGELOG 条目；新增文件如需发布要进 `files`（`docs`、`scripts`、`src` 已覆盖） |
| 7 | modes.json 两档（127） | 模式数据 | 无 |
| 8 | personas/patch（144） | persona/生成补丁 | 无 |
| 9-14 | stale terms × 6 文档（184） | 扫描 README、README.zh、PLAN、ROADMAP、PUBLISHING、demo README 的 `swarm-lite/轻量模式/至少 6/三个模式/三档/Lite / Standard / Pro`；命中行若含 `historicalMarkers`（含 `0.9`、历史、legacy、旧、不再、移除、升级…）则豁免 | **低**：通常不触发；但新写“轻量/三档”且不带历史标记会被误报；重写 demo README 时注意 |
| 15 | current mode definitions/tables（196） | README/zh 模式行与表 2 行 | 无（除非重写 Modes 段） |
| 16 | README mode tables & triage（213） | 预算表/分诊文案 | 无 |
| 17 | cost/receipt docs（228） | README/zh/PLAN 必须含 `leadTokens` 等、`swarm_receipt`、`receipt.json`、非计费/自报等关键词 | **低**：若大改相关段落，需保留这些关键词 |
| 18 | Host capacity vs budget（258） | `maxActiveSubagents`、`selectedDefault` 等 | 无 |
| 19 | breaking swarm-lite（270） | 升级说明关键词 | 无 |
| 20 | publish.yml（287） | 工作流关键词 | 无 |
| 21 | historical v0.8 report/demo（300） | `v0.9.0-delivery.md` 存在 + `delivery-summary` 提及它；`demo/v0.9-visual-mock.html`、`v0.9-aurora-design.md` 存在；`demo/README.md` 含 `不是插件实机 UI` 且含 `v0.9-visual-mock.html` | **高**：若新增 v0.10 mock 并替换/清理 v0.9 文件，或重写 demo README 丢两句 → 失败。建议保留 v0.9 作历史并扩展守卫 |
| 22 | screenshots.json（313） | 解析为数组、`length >= 9`、每项存在/PNG/>1000 B、含 `mode-selector.png` | **中**：合并/删减到 <9 或改名即挂；同名单张重拍通过。若升级为对象清单需同步改测试 |
| 23 | locale resources（327） | `./locale/*.json` 导出、`locale` 在 files；标题精确；描述非空、无 `<`/`](`；detail 存在 | **低中**：可改描述配合视觉；标题不能变 |
| 24 | localized detail doc（351） | 恰好一行、`![≥20 字](preview.svg)` | **中**：改 alt 可行，但必须一行且 ≥20 字、仍指向 `preview.svg` |
| 25 | preview.svg 约束（360） | 640×360、`viewBox="0 0 640 360"`；禁 `text/script/style/foreignObject/image/animate/animateTransform/set`；禁 `on*=`、远程 `href/src`；<1 MiB；id 唯一 | **高**：重绘/加动画/加文字/改尺寸/加外部图都会挂 |

### 1.5 构建、打包与门禁（实证）

- **源码→产物**：`pnpm build` = `tsdown && tsc -p tsconfig.build.json`；`lib/client.js` 为浏览器 CJS closure（`tsdown.config.ts:99-108`），当前 **465,261 B**；`lib/index.js` 90,365 B；`lib/` 在 `.gitignore` 中，需重新 build。
- **`scripts/check-build.mjs`**：只做三件事——manifest 导出的文件存在、`lib/types` 存在、若 bundle 含 `data-plugin-css` 则检查热更新原地替换逻辑。**不检查 client 体积**；当前 bundle 无 CSS modules，走 `no CSS modules in bundle` 快路径（脚本尾部）。若本轮引入 `.module.css`，会切到 CSS-modules 分支；同时 jsdom 测试不会加载模块 CSS，**字号/颜色测试会变成盲测**。
- **`scripts/sync-standard.mjs`**：只生成/校验 `cordis.patch.yml` 与 `modes.json` 的 preset 对齐，与视觉/字号无关。
- **`lib/client.js` 体积无预算**：从 0.8.0 的 335.84 kB 增至 0.9.0 的 465.26 kB（+38.5%），`check-build` 与 CI 都未设阈值；降噪/字阶 token 化若新增运行时样式表或组件，需要加体积基线。
- **CI（`.github/workflows/ci.yml`）**：`pnpm typecheck`、`pnpm test`、build + `check-build`；**没有**浏览器/截图/布局/对比度门禁。`sync-standard --check` 仅在本地发布门禁（`PUBLISHING.md` §1）。
- **打包面**：`files` 含 `docs`（→ 9 张截图、`preview.svg`、`DETAIL*.md`、`PLAN.md`、`reports/*` 全部随包发布），**不含** `screenshots.json`、`demo/`、`test/`。0.9.1 实测 90 files / 17.4 MB unpacked；截图 13.94 MiB 是包体大头，重拍会改变 tarball 大小（PUBLISHING 说明“以实际输出为准”）。
- **npm 页面**：README 图片用 `raw.githubusercontent.com/.../main/docs/screenshots/...`；重拍后需提交并推送才生效。发布由 `v*` tag 触发 `publish.yml`（typecheck → test → tag/version 校验 → build → check-build → publish → 可见性轮询）；`prepublishOnly` 再跑 build + check-build。

---

## 2. 一次「降噪 + 5–6 档字阶」改版的改动面评估

### 2.1 必须修改的源文件（实证 + 判断）

| 文件 | 行数 | fontSize 引用（数字/总） | 视觉资产（实证） | 字阶改版 | 降噪 |
| --- | ---: | ---: | --- | --- | --- |
| `src/client/formation/theme.tsx` | 226 | 0 / 0（无 CSS font-size） | 81 hex、7 渐变、23 处动画引用、8 处阴影；`HERO` 18-55、`LANE_COLORS` 58-66、`SW` 71-111、`CARD_SHADOW/GLOW` 114-115、`CARD_SURFACE` 118-125、`SWARM_STYLE_CSS` 126-223（keyframes 166-185、reduced 208-222） | **新增字号/行高 token 或新文件** | **核心**（去极光/渐变/阴影/彩条、配色收口、动画策略） |
| `src/client/tokens.ts` | 44 | 0 / 0 | `COLORS`、`text*` 混色 token、`MONO`、`MIN_FONT_SIZE=11` | **新增 `TYPE` 5–6 档**（或放 `typography.ts`） | 颜色 token 对齐（可与 theme 合并/分工） |
| `src/client/formation/HeroBand.tsx` | 397 | 12 / 12（11×5、11.5×4、12.5、20、22） | 极光层 269、网格 272、英文 eyebrow 291/293、chip/统计区、5 hex + 4 渐变 | 改 12 处 | **核心**（决定是否保留极光/网格/英文 eyebrow；结构改动需先迁 16 个锚点） |
| `src/client/formation/CostConsole.tsx` | 417 | 32 / 32（11×25、12×3、14/20/21/32） | 32 hex、13 渐变、顶部四色条 236 | 改 32 处（11 最多） | **高**（彩条/渐变/环/仪表） |
| `src/client/formation/ReceiptCard.tsx` | 385 | 28 / 28（11×16、11.5×5、12×3、12.5×3、14） | 13 hex、4 渐变、顶部 4px 状态带 110-111 | 改 28 处 | **中高** |
| `src/client/FormationGraph.tsx` | 1834 | 16 数字 / 77 总（`FONT_META/BODY/TITLE` 62-64） | **83 hex、36 渐变、6 处动画、22 处阴影**；迷你 Hero 1664-1705（grad 1675、极光 1682、`SWARM · v0.9` 1699）；pulse 173/1176；卡片/泳道/网络 | 改 16 数字 + 常量；FONT_* 映射到新档 | **最大**（网络/迷你图/迷你 Hero 的渐变、光晕、脉冲、彩条） |
| `src/client/FormationPanel.tsx` | 1137 | 52 / 53（11×11、11.5×20、12×16、12.5×4、19） | 5 hex、1 渐变；根容器 1108 `data-swarm-v09-root`；KPI 248-257 | 改 52 处 | 中（根、KPI、折叠区、脚注） |
| `src/client/PlanCharts.tsx` | 805 | 7 / 21（11.5×3、12×3、12.5×1；`FONT=MIN_FONT_SIZE`） | 5 渐变 | 改 7 数字 + `FONT` 常量 | 中（图表色/条/栅格） |
| `src/client/ExecutionCharts.tsx` | 626 | 18 / 28（11.5×13、12×4、12.5×1；`FONT=MIN_FONT_SIZE`） | 以实色/条形为主 | 改 18 数字 + `FONT` 常量 | 中低（容量条/点阵/执行卡/时间线） |
| `src/client/planModel.ts` | 1375 | 13 / 17（**写进 SVG 几何**：937-965、1039-1064、1193-1222） | 无样式；宽 440/352、阈值 400/560、`estimateTextWidth` 627、`wrapSvgText` 653 | **必须同步**（字号/行高/节点高与换行） | 低 |
| `src/client/index.tsx` | 293 | 1 / 1（错误行 `:241` 12.5） | overlay 错误行 | 改 1 处 | 低 |
| `formationGraphModel.ts` / `costModel.ts` / `receiptModel.ts` | — | 0 | 模型/文案 | 无（除非改阈值/文案） | 无 |
| 合计 | — | **179 数字 / 269 总** | 9 个文件含字号 | 全部引用需纳入 token 白名单 | — |

> 判断：真正的工作量不在“把 179 改成 6 个值”本身，而在 **① 给 118 处 <12px 的 11/11.5 分清 meta 还是 body**（body 需 ≥12）；② **同步 `planModel.ts`/`FormationGraph` 布局常量**；③ **重做对比度与 keyframe 断言**；④ **重拍截图/文档收尾**。

### 2.2 预计测试改写项（判断，附依据）

**如果只做字阶 token 化 + 收档（保留 hero/颜色/动画/文案）：**
- 新增 1 个 token 白名单单测；改 4 个 helper 或让它们解析 token；20 处 `>=11` 若 token 仍输出数字 px，则可保留，但应加 `smallest !== Infinity` 断言并改为“允许集合”。
- `plan-charts` 几何测试（142-145、188-189、300）与 `planModel` 需重跑/调参；若 11.5→12、12.5→13、13.5→14、19/20/21/22→20、32 不变，节点文字会增高/换行变化，**纯布局测试会最先报错**。
- `v09-client` 的 6 处字号断言、`panel` 3 处、`formation-graph` 7 处：值变化但 `>=11` 仍通过；新增允许集合断言后需改 expected 集合。
- 不需要改 hero 结构/颜色断言；但 **8 张截图、README 图注、Known limits、preview 外观**会因字号变化不一致（即使结构不变，截图必须重拍；preview 可暂缓）。

**如果做完整降噪（去/弱化极光、无限动画、英文 eyebrow、顶部彩条、改配色，甚至改 hero 结构）：**
- `v09-client.test.tsx` 至少重写 5 个测试：`683`（hero 结构）、`744`（旧 Host hero，若摘要键变动）、`766`（keyframes/halo/flow）、`816`（对比度）、`849`（faint 混色）；另 `215`（SESSION COST）、`707`（v0.9 文案）随文案/版本改；`938-1081` 折叠测试若折叠按钮/阈值/文案动则改。
- 16 个 eyebrow 等待锚点需先迁移（统一改成 `data-*` 就绪钩子，或保留 eyebrow 文案只改样式）。
- `formation-graph.test.tsx`：若迷你 Hero/网络/时间线结构或图例/折叠变化，改 `989-1034`、`1251-1304`、`1357-1638` 中相关断言；若只改颜色/动画，仅 `1300-1301`（reduced-motion/字号）与 `902-904` 相关。
- `panel.test.tsx`：若保留文案与 `data-chart`/role，35 项基本不动；`421-422` 的 body≥12 注释与断言需统一。
- `docs.test.ts`：受影响约 **6–9 项**（#2/#3、#6、#9-14 低、#21、#22、#23、#24、#25）；见 §1.4。
- 断言量级：v09 中硬编码视觉断言约 **35–45 处**（3 rgb + 21 hex + 4 keyframes + 4 CSS 精确串 + 4 `--sw-*` 精确串 + 7 选择器/文案 + 1 identity + 折叠/结构），是主要改写对象。

### 2.3 截图 / 文档 / 演示重拍与更新范围（判断）

- **截图**：**8 张组件图全部重渲**（字号/颜色/动画/hero 任一变化都会影响全部 8 张）；`mode-selector.png` 无需重拍。若新增 32 节点截图（0.9.0 遗留缺口），`screenshots.json` 增至 10 张并需同步 README/交付文档。
- **preview.svg + DETAIL**：若 Hero 去深空/Aurora 或配色明显变化，**必须重绘**（否则插件详情页与新版不一致），并更新 `DETAIL.md`/`DETAIL.zh.md` 的 alt 与 `locale` 描述；重绘受 §1.4 #25 严格约束。若仅字阶变化且 Hero 仍是深空极光，可暂缓并在交付记录注明。
- **演示**：保留 `demo/v0.9-*` 作历史（守卫要求存在），新增 `demo/v0.10-*` 设计稿/规范（或标注 v0.9 已被取代），更新 `demo/README.md`（保留被守卫的两句）。若选择直接改写 v0.9 文件，则必须同步改 `docs.test:306-310`。
- **文档**：README/英文、README/中文、CHANGELOG 新条目、ROADMAP 新行/节、PLAN 修订与信息层级/视觉规则/文件图、PUBLISHING 发布记录与 §3 人工核对、新交付报告（`docs/reports/v0.10.0-delivery.md`）。v0.8 报告、v0.9.0 交付、delivery-summary 保留历史。若 `screenshots.json` 升级为对象清单/新增截图，同步 README 图注与交付记录。
- **无需动**：`icon.svg`、`docs/reports/swarm-mode-report.html`、`docs/reports/v0.9.0-delivery.md`、`docs/reports/delivery-summary.md`、v0.8/v0.9 历史 demo 文件、Host 代码/契约、`modes.json`/`directions.json`/`personas/`、`screenshots.json` 若维持同 9 个路径。

### 2.4 潜在回归（按风险排序）

| 回归 | 触发条件 | 现有覆盖 | 缺口/建议 |
| --- | --- | --- | --- |
| **对比度跌破 4.5** | 改 hero 渐变/极光停点、faint/muted 混色比例、透明度、或把 fill 当文字色 | 仅 v09 一组 token 级单元断言；像素级审计在已丢失的 `/tmp` | 现状最低 4.60–4.92，余量很小；hero faint 移动即可能 3.75。改色后必须重跑真实浅/深/fallback 像素采样，并把采样脚本入库 |
| **420/720 溢出与长名** | 字号增大/字距增大/新增 pill/改节点宽 | jsdom 只能查内联 `overflowX`；真实宽度靠文档记录 | 加浏览器 420/720 测量（`scrollWidth == clientWidth`、越界元素数、32 节点长名） |
| **minFont / body≥12 失守** | 把字号改成 CSS 变量/类名；或把 body 留 11px | 4 个 helper 只读 inline px；`>=11` 且 `Infinity` 通过；无 body≥12 | token 白名单 + 解析后集合断言 + `smallest !== Infinity`；否则新规范形同虚设 |
| **折叠/结构** | 改 Hero 摘要、折叠阈值、折叠按钮文案、`details` 结构 | v09 938-1081、formation-graph 1400-1447、panel 397-405 | 先迁移 16 个等待锚点；保留 `data-chart`/`aria-expanded`/`data-fold-button` 钩子 |
| **reduced-motion** | 删除/新增动画；CSS 作用域变化（`[data-swarm-v09-root]`） | 只查 CSS 文本含开关 | 改为“无无限动画/允许列表 + 媒体查询下 animation none”，并实测计算样式 |
| **旧 Host 降级** | 重写 Hero/成本/回执的旧 Host 分支 | v09 383-405/634-645/670-680/744-764、formation 908-940/1454-1502 | 保留 `snapshot` 缺字段分支；不要把“空态/旧 Host”合并 |
| **卡片高度** | 字号/行高增大；改 `@container` 紧凑规则 | 已知 340 卡 = 369px（目标 ≤360 未达）；根因是内联 `display` 覆盖 `@container` 隐藏规则（`README.md:310`、`docs/reports/v0.9.0-delivery.md` §5） | 字号上调很可能让高度更差；要 ≤360 需显式解决图例/闸门折叠取舍，并实测 300/340/360 |
| **阶段流 SVG 几何** | 改 `planModel.ts` 字号/行高 | plan-charts 142-145/188-189/300 边界断言 | 保留边界断言并重跑；注意 440/352 固定宽度下换行增多 |
| **构建/热更新** | 引入 CSS modules/新样式注入 | `check-build` 仅查 marker；jsdom 不加载模块 CSS | 字号/颜色继续走内联 token 或 `SWARM_STYLE_CSS`；若引入 CSS modules，需补 computed-style 集成测试 |
| **文档/发布守卫** | 版本/CHANGELOG、截图 <9、改 demo/preview、`files` 变化 | docs.test 25 项 | 收尾按 §1.4 清单逐项过；`preview.svg` 与 `screenshots.json` 最易漏 |
| **产物/包体** | 新增样式/资源；重拍 PNG 体积变化 | check-build 不查体积；PUBLISHING 以实际为准 | 记录新 `lib/client.js` 与 tarball 体积；建议加体积预算 |

---

## 3. 实施顺序与安全网建议（判断）

### 3.1 建议分批（每批保持可回滚、测试可绿）

**Batch 0 — 重建安全网（先于任何视觉改动）**
1. 在仓库内（或至少稳定存在于 `/tmp/swarm-v10` 并写入交付记录）建立**可复现的渲染/测量脚本**：用 headless Chrome + 固定 fixture 渲染 8 个截图场景，输出：截图、`minFont`、可见文本对比度（真实浅/深/fallback）、420/720 `scrollWidth`/越界、卡片高度（300/340/360）、`animationName` 统计、32 节点高度。**这是本轮最关键的缺口**：现有 `/tmp/swarm-v09` 脚本已丢，没有它就无法验证“降噪后没变糟”。
2. 记录基线：截图尺寸/字节、字体值集合、对比度最低值、420/720 高度、`lib/client.js` 大小、测试数。
3. 建议把脚本纳入 `scripts/`（CI 可选跑；至少本地门禁与发布记录引用仓库内路径，不再引用易失 `/tmp`）。

**Batch 1 — 字阶 token 化与 5–6 档收口（不改视觉语言）**
1. 在 `tokens.ts`（或新 `typography.ts`）定义 5–6 档语义字号（建议 `meta 11 / body 12 / title 13 / heading 14 / stat 20 / display 32`，最终由设计定），行高成对定义；`MIN_FONT_SIZE` 与 `FONT_META/BODY/TITLE`、`FONT` 全部改为引用 token。
2. 迁移 269 处引用：先 11.5→12、12.5→13、13.5→14、19/20/21/22→20，保留 32；**逐个判定 64 处 11px 是 meta 还是 body**：meta 保留 11，body 升 12。建议给元素加 `data-font-role` 或至少以 token 名体现（`TYPE.meta`/`TYPE.body`），否则无法验证“body ≥12”。
3. 同步 `planModel.ts` 的 13 处布局字号/行高与 `FormationGraph` 常量；重跑 plan-charts 几何断言，必要时调 `NODE_*`/wrap 参数。
4. 更新 4 个字号 helper：解析 token（或断言 token 值集合 + 渲染后集合 ⊆ 允许集），并加 `smallest !== Infinity`；新增“token-only”单测（静态扫描 `src/client` 不得出现裸数字 `fontSize` 与 `font-size:`；`Object.values(TYPE)` 唯一值 ≤6、min ≥11、body ≥12）。
5. 跑全量测试 + Batch 0 测量；此批 **不重拍截图**，确认文字不溢出/不撑高卡片（若 340 卡变差，先记录并决定是否同步处理紧凑规则）。

**Batch 2 — 降噪：动效与表面/配色（保留 DOM 结构）**
1. 动效：把 `swarmAuroraDrift`、`swarmPulse`、`swarmHalo`、`swarmDash` 改为“默认无无限动画”或仅保留极弱/一次性；`swarmRise` 可保留；相应删除/替换 `.sw-aurora` 冗余层与 `FormationGraph.tsx:173,1176` 的内联 pulse。
2. 表面：去掉或弱化 `CostConsole:236` 四色条、`ReceiptCard:110-111` 4px 色带、`CARD_SURFACE` 渐变/阴影、`SW`/`HERO` 中 81+ hex 的彩虹渐变与光晕，收口到一组语义色（accent/success/warn/danger + 中性）；统一 `letter-spacing`、圆角、阴影档位。
3. 先改 `theme.tsx` + 三张 v0.9 卡 + FormationGraph 的视觉常量，再逐组件替换硬编码 hex（CostConsole 32、ReceiptCard 13、FormationGraph 83）。
4. 同步重写对比度测试：从**导出的 token 值**计算（建议在 `tokens.ts` 导出 `PALETTE`/`SW_FALLBACK` 原始 hex，测试不再抄硬编码）；对浅/深/fallback 与 HERO 各停点算 ≥4.5；保留“raw fill 不得作小字色”。
5. 重写动效测试：`SWARM_STYLE_CSS` 不含 `infinite`（或只允许白名单），reduced-motion 下所有 animation 为 none；保留“运行态有静态形状/文字冗余”。删除 `.sw-aurora` 断言（若删层）与 `toBe(SWARM_STYLE_CSS)` 之外的实现细节绑定。
6. 更新 v09 的 rgb 断言为“基于 token 计算/对比度”，删除空转 `[data-hero-aurora]`；`SW.faint`/`HERO.faint` 精确串改为对比度与 token 一致性断言。
7. 跑全量测试 + Batch 0 测量（重点：对比度、卡片高度、420/720、32 节点）。

**Batch 3 — Hero/英文 eyebrow/版本字样（可选独立批次）**
1. 若决定去英文 `SESSION COST`/`DELIVERY RECEIPT`/`SWARM FORMATION` 或改 Hero（去极光/网格、减少摘要、改信息顺序）：**先改测试锚点**——把 `findByText('蜂群编队 / 编队与执行')` 换成稳定就绪钩子（例如根 `data-formation-ready` 或标题 role），再改 Hero。
2. 同步 `SWARM FORMATION · v0.9` → 新版本（最好从 `package.json` 注入单一来源，避免每版改测试/文案）；`SWARM · v0.9` 迷你 Hero 若保留需与 README/zh/截图一致。
3. 保留 `data-chart`、`data-swarm-v09`、`data-hero-*`、折叠 `aria-*` 钩子，减少测试翻修。
4. 跑测试；此批后再进入截图/文档。

**Batch 4 — 截图、预览、文档、演示与发布**
1. 用 Batch 0 脚本重拍 **8 张**组件图（覆盖写入同名文件；写清时间/源码冻结 commit/fixture）；`mode-selector.png` 保留并注明未变。
2. 更新 `screenshots.json`（至少保持 9 项、含 `mode-selector.png`；建议升级为 `{file,width,height,kind,fixture}` 并同步改 `docs.test` 断言与 README 图注）。
3. 重绘 `docs/preview.svg`（受 640×360/无文字/无样式/无动画/无图片/唯一 id/<1MiB 约束；保留 `sw-p` 前缀风格）；更新 `DETAIL.md`/`DETAIL.zh.md`（保持单行、alt ≥20 字）与 `locale` 描述（标题不变、纯文本）。
4. 更新 README/zh（版本、Screenshots 图注、视觉规则、Surfaces、Known limits、架构说明、插件页预览说明）、CHANGELOG（新版本 + Verification 实测数字）、ROADMAP、PLAN、PUBLISHING（发布记录/人工核对/Aurora 字样）、新交付报告、demo README + 新设计稿；保留历史文件与被守卫短语。
5. 全量门禁：`pnpm typecheck`、`pnpm test`、`pnpm build`、`check-build`、`sync-standard --check`、`npm pack --dry-run`、`git diff --check`；跑 Batch 0 测量与独立复核；隔离 profile 验证插件页（`DETAIL` + `preview.svg` + 中英/浅深/390px），再升版本打 tag 发布。

### 3.2 必须新增的测试/守卫（判断）

| 新增守卫 | 目的 | 可落地方式 |
| --- | --- | --- |
| **字阶白名单 & token-only** | 强制 5–6 档、禁止裸数字回归 | 单测：`TYPE` 唯一值 ≤6、min ≥11、body ≥12；静态扫描 `src/client/**`：`fontSize:\s*\d` 与 CSS `font-size:\s*\d` 仅允许出现在 token/布局定义文件（或零容忍，全部用 token/布局常量） |
| **渲染后字号集合** | 防止 token 改名/漏改 | DOM 测试汇总所有 inline px 与 SVG `font-size`，断言集合 ⊆ 允许档，且 `smallest !== Infinity`；按 `data-font-role` 断言 body 最小 12、meta 最小 11 |
| **对比度基于新 token** | 避免硬编码 hex 与源码失配、防止降噪压线 | 从 `tokens.ts` 导出原始 hex 调色板；浅/深/fallback × 卡片/hero 停点遍历 ≥4.5；保留 raw fill 不作小字色；负例（raw tertiary）仍 <4.5 |
| **无无限动画 / reduced-motion** | 对应“太浮夸”，防止动画回潮 | 断言 `SWARM_STYLE_CSS` 无 `infinite`（或仅白名单 + 数量上限）；`prefers-reduced-motion` 下 `animation: none`；浏览器脚本统计计算样式 `animationName` 为空 |
| **卡片高度上限** | 已知 369px 超 360 的回归 | jsdom 难测高度 → 浏览器脚本断言 300/340/360 卡高 ≤360（或记录已接受上限）；结构单测可断言紧凑规则/图例/闸门数量与 `@container` 行为 |
| **420/720 真实布局** | 字阶/字距增大后的真实溢出 | 浏览器脚本：420/720 + 32 节点 + 长名，`docScrollWidth == innerWidth`、`beyondViewport == 0`、minFont、折叠前后高度；纳入发布门禁 |
| **截图/预览守卫** | 防止截图与产品脱节 | 扩展 `docs.test` 或新测试：截图清单含尺寸/来源/fixture/`sha256`（或至少 IHDR 尺寸与清单一致）；README 引用的图都在清单；`preview.svg` 保持 640×360 无文字/动画/样式/图片、<1MiB；`DETAIL` 单行 |
| **新版本与演示守卫** | 防止 v0.10 文档/演示漏项 | 在 `docs.test` 增加：新 demo 文件存在、demo README 说明“设计稿 ≠ 实机”、旧 v0.9 仍被标记历史；新 `v0.10.0-delivery.md` 存在且摘要被引用（可选） |
| **构建体积基线** | 防止 client 无界增长 | `check-build.mjs` 增加 `lib/client.js` 体积阈值（如 ≤ 当前值 ×1.05 或明确预算）并打印体积 |
| **ExecutionCharts 字号** | 目前 24 项里完全没有字号断言 | 套用同一 helper/白名单，补 `>=` 与集合断言（`ExecutionCharts` 有 18 处字号） |

### 3.3 建议删除/重写的现有断言（判断 + 理由）

| 现有断言 | 处理 | 理由 |
| --- | --- | --- |
| `v09:698` `[data-hero-aurora]` 不含 `background-clip` | **删除**（或源码补属性后再保留） | 源码无此属性，`querySelector` 返回 null，`''` 永不包含 `background-clip` → 永远通过的空断言 |
| `v09:695-697` 精确 `rgb(248,250,252)`/`rgb(201,214,242)` | **重写**为“基于 HERO token 的对比度 ≥4.5 + 不含渐变文字” | 颜色一改就红，但真正要守的是可读性，不是具体 RGB |
| `v09:771-774` 必含 4 个 `@keyframes` | **改写**为“无无限动画/白名单 + reduced-motion 全关” | 与“降噪”目标直接冲突；现状只证明“有动画” |
| `v09:778` `style === SWARM_STYLE_CSS` | **保留或弱化**：若样式仍单一静态串可留；否则改“同页仅一份 style、内容稳定” | 防止轮询重建有意义，但绑定实现形式；组件拆分/多 surface 时易误伤 |
| `v09:784-810` 光环/流水边/`.sw-aurora` 存在 | **重写**为运行态静态冗余（点/边/文字）+ 可选弱动效 | 降噪后光环/流水可能被移除；应保留“运行态不靠颜色 alone” |
| `v09:842-846`、`856-858`、`860-861`、`870-873` 精确 `color-mix`/`--sw-*`/`SW.faint`/`HERO.faint` 字符串 | **重写**为从 token/调色板计算的对比度与一致性断言 | 精确字符串把测试锁死在当前实现；改混色比例/变量名即红，且无法证明可读性 |
| `v09:707` `SWARM FORMATION · v0.9` | **更新**为新版本或删版本号（从 package.json 注入） | 版本一升就红；若保留英文 eyebrow，文案由单一来源生成 |
| `v09:215` `SESSION COST` | **保留或删除**（看设计）：若保留英文小标则保留；若去英文则删除，不改成模糊匹配 | 精确断言可防误删/重复，但仅当该文案是产品决策 |
| `panel:421` “body ≥12, meta ≥11” | **重写注释与断言**：要么真的断言 body ≥12（推荐），要么修正注释 | 当前文案与断言不一致，是“规范存在但无人守”的典型 |
| 4 个 `smallestFontSize` helper 的“只认 inline px” | **重写** | token 化后失效（见 §0.2）；应解析 token 并断言集合/非空 |
| `docs.test:306-310` 只认 v0.9 demo 文件 | **扩展**（保留 v0.9 历史 + 新 demo 要求），不要直接删 | 历史可追溯 + 新版本可验证；若替换 v0.9 文件则同步改，避免“删旧即通过” |
| `docs.test:313-325` `screenshots.json` 仅 ≥9/PNG | **增强**（尺寸/来源/哈希），保留原断言或迁移 | 当前无法发现陈旧/错尺寸/错场景的截图 |
| `plan-charts:142-145,188-189,300` 几何边界 | **保留**，仅按新字号调期望/常量 | 这是字阶改版最有价值的防回归断言，不应删除 |
| `formation-graph` 420/折叠/顺序、旧 Host 降级、role/aria | **保留** | 结构正确性核心；只迁移被改动的文案/结构 |
| `execution-charts` 24 项 | **保留**，另补字号检查 | 纯数据/文案断言价值高，不受视觉改版影响 |

### 3.4 对“字阶”本身的设计提醒（判断，供设计/lead 决策）

- 当前 12 个值里 11 与 11.5、12 与 12.5、13 与 13.5 仅差 0.5px，肉眼几乎不可辨却制造了“没有规范”的观感；收成 **6 档**（如 11/12/13/14/20/32，或 11/12/13/14/22/32）即可显著统一。
- **11px 只留给 meta/eyebrow/label**；正文/说明/脚注若属正文应升 12。注意当前 64 处 11px 中混有脚注/说明（例如 `FormationPanel` 的 foot、`CostConsole`/`ReceiptCard` 的 note/legend），逐处判定是必要工作。
- 若把 11.5→12、11→12 大面积上调，**420 高度与卡片高度会上升**，与已知“340 卡 369px > 360”目标冲突；建议先在 Batch 1 实测高度，再决定是保留 11px 元数据、还是同步做卡片紧凑化。
- 宿主 DSH 提供 `--dsh-content-font-size`（10–22，默认 14）与 11/12/13/14/16/20/24 阶梯；插件若要“跟宿主字号设置”，需要动态尺寸（`calc`/CSS 变量），会让截图层、jsdom 数值断言与 420 布局更复杂。**判断**：本轮优先“插件内 6 档固定 px + 宿主语义色绑定”，不跟随宿主字号；把“跟随宿主字号”列为后续独立议题更稳妥（并在 README 说明）。
- 除字号外，“搭配不舒服”更可能来自：高频使用高饱和青/靛/紫/绿/琥珀渐变（CostConsole 13 处渐变、Receipt 4 处、FormationGraph 36 处）、顶部四色彩条、hero 4 层极光 + 网格 + 发光、11px 上 `.14em`/`.16em` 大字距、大量 0.5px 级字号差异叠加。**先把色/动效降下来，再收字阶**，观感提升更直接。

---

## 4. 工作量 / 风险与「下一轮做什么最划算」

### 4.1 工作量估算（判断，人时级别）

| 工作包 | 估计 | 风险 | 说明 |
| --- | --- | --- | --- |
| Batch 0 重建渲染/测量 harness + 基线 | 4–8 h（若复用历史脚本则 2–4 h；历史脚本已丢） | 低–中 | 需 headless Chrome、8 场景 fixture、对比度/minFont/高度/溢出/动画采样；建议入库 |
| 字阶 token 化 + 6 档映射 + 11px 逐处判定 + 布局同步 + helper/新测 | **8–16 h（1–2 人日）** | 中 | 179 数字 + 常量；`planModel` 重排是主要不确定性；纯机械部分可并行 |
| 降噪：动效 + 表面/配色 + 对比度重算 + 重写视觉测试 | **12–24 h（1.5–3 人日）** | 中–高 | 主观审美迭代占一半；需真实浅/深/fallback 审计；FormationGraph 36 渐变/83 hex 清理量大 |
| Hero 结构/英文 eyebrow/版本处理 + 16 锚点迁移 | 4–8 h | 中 | 若保留 eyebrow 与结构则接近 0；若重写则单独批次 |
| 重拍 8 图 + 预览重绘 + DETAIL/locale + 插件页复验 | 4–8 h（+ 发布等待） | 中 | 预览受严格守卫；插件页复验需隔离 profile（0.9.1 已验证流程） |
| 文档/CHANGELOG/ROADMAP/PLAN/PUBLISHING/演示/交付报告 | 4–8 h | 低 | 多文件但机械；注意 docs.test 逐项 |
| 独立复核 + P1 修复 + 发布 | 4–8 h | 中 | 0.9.0 曾两轮 4 个 P1（均为对比度/回执状态），需预留 |
| **合计（完整一轮）** | **40–80 h（约 5–10 人日；中心估计 4–7 人日）** | **中–高** | 若只做 Batch 1+2+截图/文档（保留 hero 结构），约 **2.5–4 人日** |

- **技术风险**：中（测试/布局/守卫都可控，最大不确定是真实布局与卡片高度）。
- **审美验收风险**：中–高（“太浮夸/搭配不舒服”是主观目标，需设计先给一版清晰方向并快速真机评审，避免多轮返工）。
- **发布风险**：低–中（沿用 0.9.x 的 tag→publish→可见性轮询流程；但插件页预览/DETAIL 同步需发布前用隔离 profile 验证）。

### 4.2 下一轮做什么最划算（判断）

**推荐组合（按性价比排序）**
1. **字阶 token 化 + 5–6 档收口 + body/meta 规则与自动守卫**：直接命中“侧栏文字大小没有规范”，改动可枚举、可测试、可复用；约 1–2 人日。
2. **降噪优先做“动效 + 渐变/光晕/彩条 + 语义色收口”**：去掉/弱化 `swarmAuroraDrift`/`swarmPulse`/`swarmHalo`/`swarmDash` 的无限循环、卡片顶部彩条、重阴影与彩虹渐变，统一中性色 + 1 个强调色；保留信息结构与深色 Hero 语义；约 1.5–2 人日。这两项合起来已能明显改善“浮夸/搭配不舒服”，且不需要动 16 个测试锚点。
3. **重建仓库内渲染/测量 harness 并重拍 8 图 + 同步 README/CHANGELOG/交付**：避免下一轮再次丢失证据，也让截图重新可信；约 1–1.5 人日。
4. **可选加项**：卡片 ≤360 高度（解决 `@container` 被内联 `display` 覆盖的已知限制；需设计确认窄宽隐藏图例/闸门的取舍；约 0.5 人日）；`screenshots.json` 升级为带尺寸/来源/哈希的清单（约 2–4 h）。

**建议推迟/单独评审**
- **Hero 结构重写 / 英文 eyebrow 去留 / 版本字样**：视觉收益需设计确认，但会牵动 16 个测试锚点、README/zh 图注、`docs.test` 演示与截图、`preview.svg`/`DETAIL`/`locale`，属于高联动项；放在字阶与降噪稳定后单独一批更稳。
- **跟随宿主字号设置**（`--dsh-content-font-size`）：不确定性与回归面大（布局/卡片/截图/测试），不建议与降噪同轮。
- **用 CSS Modules 重构样式**：会绕过现有 jsdom 字号/样式断言与 `check-build` 快路径，收益不明；不建议本轮做。

**最小可行范围（若时间紧）**：Batch 1（字阶）+ Batch 2 的动效与彩条/阴影削减（保留 Hero 结构/英文 eyebrow）+ 重拍 8 图 + README/zh 图注与 CHANGELOG/交付记录；preview 暂缓并注明“插件页预览待 v0.11 与新版对齐”。这样 2–3 人日即可交付一个明显更安静、字阶统一的版本，且不触碰最脆弱的锚点与演示守卫。

---

## 5. 额外检查：截图来源/重渲流程、发布引用、插件详情预览

### 5.1 现有 9 张图的来源与重渲流程是否有记录（实证）

- **有文字记录**：
  - `README.md:29-53` / `docs/README.zh.md:29-53`：8 张组件图来自 v0.9.0 组件 + 固定虚构 fixture（`swarm-pro × build`、观测 `2026-12-30T02:15:00Z`、6 节点 + 2 未入图、成本与回执数值、340 卡 `swarm-pro × review`）；`mode-selector.png` 为真实外壳实拍（隔离 profile + npm 0.9.0）。
  - `CHANGELOG.md:87`：headless Chrome、8 张 2× PNG 的尺寸/字节/裁切/写入时间（12:08，基于 12:05 冻结源码）、`mode-selector` 820×1076 实拍；`CHANGELOG.md:88`：32 节点/420/720/minFont 11/对比度/布局顺序测量。
  - `docs/reports/v0.9.0-delivery.md` §2/§4：同上细节 + 过程证据路径 `/tmp/swarm-v09/integrate/{RENDER-v09.md,sel-*.mjs,shots-v09/}`、`verify/ACCEPTANCE.md`。
  - `ROADMAP.md:186`、`docs/PLAN.md:381`：重渲时间/数量/实拍说明；`demo/v0.9-aurora-design.md:600-636`：**mock** 的 headless Chrome 命令与 `?diag=1` 自检结果（不是产品组件截图流程）。
- **没有可复现流程**：
  - 仓库内**没有任何截图/渲染脚本**（`scripts/` 只有 `check-build.mjs` 与 `sync-standard.mjs`）；`/tmp/swarm-v09`（含 `RENDER-v09.md`、`sel-*.mjs`、`shots-v09/`、`harness-from-client/`）与 `/tmp/swarm-report-work`、`/tmp/swarm-v091` **均已不存在**。
  - 因此“用哪个 harness、如何 mock DSH 主题 token、如何注入 fixture、如何裁切、如何 2× 截图、如何测 minFont/对比度”**只能从文档描述重建，不能直接复跑**；`mode-selector.png` 的隔离 profile 实拍步骤（`sel-*.mjs`）同样丢失。
  - 结论：**来源有记录、重渲流程不可复现**。下轮必须重建 harness（建议入库 `scripts/` 并在交付记录引用仓库内路径，不再引用 `/tmp`）；否则无法验证“同 fixture 重拍”与“降噪未破坏布局/对比度/高度”。
- **同一问题也影响对比度/32 节点/高度证据**：0.9.0 的 verify 数字（4.60–4.92、420 7394→13458 等）均来自 `/tmp/swarm-v09/verify/ACCEPTANCE.md`，当前不可复核；文档中的数字只能作为历史记录引用，不能当作可重跑基线。

### 5.2 预发布/发布文档对截图的引用（实证）

| 文档 | 引用方式 |
| --- | --- |
| `docs/PUBLISHING.md` | §0 版本/CHANGELOG 步骤（`:12-14`）；§1 门禁（`:50-58`，pack 内容说明含 `docs/screenshots/*.png`）；§3 发布后核对（`:84`）；§3 人工检查（`:106-107`，写死“Aurora hero”“深色迷你 hero 头”）；§7 发布记录（`:156-157` 引用 `mode-selector.png` 实拍与版本记录）。**没有独立的“截图重渲/检查”步骤**，也没有尺寸/新鲜度校验。 |
| `README.md` / `docs/README.zh.md` | 各嵌 5 张 raw GitHub 图；图注含 v0.9.0、Aurora、深空、`SWARM · v0.9`、fixture 说明。 |
| `ROADMAP.md` / `docs/PLAN.md` | 记录 8 张重渲 + `mode-selector` 实拍；PLAN 文件树含 demo 文件。 |
| `docs/reports/v0.9.0-delivery.md` | 9 张全量尺寸/字节/来源；§5 记录卡片高度取舍与证据路径；§6 发布记录。 |
| `docs/reports/delivery-summary.md` | v0.8 历史，含当时 8 张截图与 RENDER 路径（`/tmp/swarm-report-work`），已不可用。 |
| `CHANGELOG.md` | 0.9.0/0.9.1 的截图/实测/插件页实拍记录（0.9.1 提到 `/tmp/swarm-v091/plugin-*.png`，当前不存在）。 |
| `screenshots.json` | 9 个路径；不在 npm `files` 中，发布 tarball 靠 `docs/` 携带图片。 |

- **判断**：发布文档目前只在历史记录里“提到”截图，没有可执行的重拍/校验步骤；建议在 `PUBLISHING.md` 增加“视觉改版时：重拍 → 脚本测量 → 更新 `screenshots.json`/README 图注/交付记录 → 隔离 profile 复核”的清单，并在 `docs.test` 加尺寸/来源守卫。

### 5.3 是否需要同步 `DETAIL*.md` / `preview.svg`（插件页）才能与新版一致（判断）

**需要，建议同步；至少要在交付记录中显式决定“暂缓”并说明原因。**

- **为什么**：`locale/*.json` 的 `meta.detail` 指向 `DETAIL*.md`，其唯一图是 `docs/preview.svg`；插件列表描述直接写 “Aurora-style” / “Aurora 风格”；README/zh `:90` 也说明插件页展示该预览。若 v0.10 去掉极光/深空 Hero 或明显换色/降噪，而预览仍是旧风格，**插件页（用户第一触点）会与新版侧栏不一致**。
- **约束**：`docs.test` 对预览有硬约束（640×360、无文字/样式/脚本/动画/图片/`foreignObject`、无 `on*`、无远程、唯一 id、<1 MiB、`DETAIL` 单行且 alt ≥20 字）；现有 `preview.svg` 为 17,130 B、95 rect/48 circle/18 path + 多个渐变 + 1 个模糊滤镜。重绘时应保持无文字插画与 `swp-` 命名空间，避免引入 `<style>`/`<animate>`/`<image>`。
- **若本轮不动 Hero 结构、仅弱化动效/彩条/字阶**：可以重绘预览的配色/光晕强度（中等工作量，约 2–4 h），或暂缓并在 `v0.10.0` 交付记录写明“预览保留 v0.9 外观，待 v0.11 统一”；但**不建议在未验证的情况下改 `DETAIL`/`preview` 而不更新插件页说明**。
- **验证方式**：沿用 0.9.1 的隔离 profile 流程（发布 npm 后或 `link:` 预发布）：插件列表显示中英标题/描述；详情页加载 `DETAIL.zh.md`/`DETAIL.md` + 640×360 预览；浅/深色与 390px 无横向溢出；截图记录（0.9.1 的 `/tmp/swarm-v091/plugin-*.png` 已丢失，本轮需重新拍摄并入库或记录仓库内路径）。
- **locale 标题不要动**：`Swarm Formation` / `蜂群编队` 是 `docs.test` 精确断言，也是已发布 0.9.1 的展示标识；只改 description 文案（保持纯文本、非空、不含 `<`/`](`）。

---

## 6. 最容易被忽略的破坏点（汇总）

1. **字号断言会静默失效**：4 个 helper 只认内联 `px`，token 改成 CSS 变量/类名后返回 `Infinity`，`>=11` 恒真；且 **“body ≥12” 只写在 `panel.test.tsx:421` 注释里，没有任何断言**。降噪/字阶改完若只看“测试绿”，可能实际出现了 10px 或 11px 正文。
2. **Hero 是测试的“全局等待锚点”**：`蜂群编队 / 编队与执行` 被 16 个 `findByText` 使用；`SWARM FORMATION · v0.9`、`SESSION COST`、`.sw-aurora`、4 个 keyframes、3 个 rgb、21 个 hex、约 13 条精确 `color-mix`/`--sw-*` 字符串写死在 `v09-client.test.tsx`。删极光/动画/英文 eyebrow 或换色，不只是那 4 个“视觉测试”红，而是成片失败；`data-hero-aurora` 还是空转断言（源码没有该属性）。
3. **字阶改动会真实重排 SVG/长页，收尾再集中撞 docs 守卫**：`planModel.ts` 把 11/11.5/12.5 写进阶段流几何（换行、节点高、宽度估算），`FONT_META/BODY/TITLE` 写死在 `FormationGraph`；同时 `docs.test` 卡着 `screenshots.json ≥9 且含 mode-selector`、README 必须含 3 张指定图、`preview.svg` 640×360 无文字/样式/动画/图片、`demo/v0.9-*` 存在与 demo README 两句短语、`package.json` 版本 = CHANGELOG 最新条目。**并且 v0.9 的 `RENDER-v09.md`/`sel-*.mjs`/verify 证据已丢**，无法照旧流程重拍与复核。
4. **次级但同样易漏**：`lib/client.js`（465,261 B）由 build 重建，`check-build` 与 CI **都不校验体积、不做浏览器布局/对比度/截图检查**；jsdom 的“无横向滚动”只查内联 `overflowX`。降噪后的真实 420/720、32 节点、卡片高度（现状 340 卡 369px，已超 360 目标）没有自动门禁，必须靠重建的 headless 测量兜底。
5. **插件页与包体**：`docs/screenshots/` 随包发布且占 13.94 MiB；预览/DETAIL/locale 描述与新品不一致时，`.test` 不会报错但用户会在插件页看到旧风格；`screenshots.json` 不在 npm `files` 中，README 用 raw GitHub 链接，重拍后必须提交推送才在 npm 页生效。

---

## 7. 建议的最终顺序（浓缩版）

1. **冻结基线 + 重建渲染/测量 harness**（入库；输出 8 图、minFont、对比度、420/720、卡片高度、动画统计）。
2. **字阶 token 化 + 6 档收口 + body/meta 规则 + 新守卫**（同步 `planModel`/`FormationGraph` 常量与 4 个 helper；新增 token 白名单/token-only/集合断言）。
3. **降噪（动效→表面/渐变/阴影→语义色）**，保留 Hero 结构与文案；重写对比度/动效断言；跑真实主题对比度与 420/720/卡片高度。
4. **（可选独立批）Hero 结构/英文 eyebrow/版本处理**：先迁 16 个锚点，再改 DOM/文案。
5. **重拍 8 图 + 更新 `screenshots.json` + 重绘/决定 `preview.svg` 与 `DETAIL`/locale + 插件页隔离 profile 复验**。
6. **文档与版本**：README/zh（图注/规则/Known limits/架构）、CHANGELOG、ROADMAP、PLAN、PUBLISHING、新交付报告、demo README + 新设计稿；保留历史被守卫文件/短语。
7. **门禁与发布**：typecheck / test / build / check-build / sync-standard / pack / 测量 / 独立复核（重点对比度与卡片高度）/ 版本 bump + tag → publish → 可见性轮询。

---

## 附录：本次评估的复核入口（只读命令）

- 测试静态计数：逐个文件 `grep -nE '^\s*(describe|it|test)\(' test/...`；`docs.test` 展开循环（`README screenshots` 2、`README sibling links` 2、`currentDocs` 6）得 25；总数 275（0.9.0 记录 272 + 0.9.1 新增 3）。
- 字号清单：`grep -rnoE 'fontSize: *[0-9]+(\.[0-9]+)?' src/client | sort | uniq -c`；`fontSize` 总引用含常量/动态 269。
- 关键断言：`grep -n 'smallestFontSize\|>= 11\|data-hero\|ruby...' test/dom/*.tsx`；`grep -n 'SESSION COST\|SWARM FORMATION\|sw-aurora\|swarmAuroraDrift\|HERO\.\|SW\.' test/dom/v09-client.test.tsx`。
- 截图/预览：`ls -la docs/screenshots`、`file docs/screenshots/*.png`、`grep -c`（preview.svg 元素统计）；`screenshots.json` 9 项。
- 缺失证据：`ls -d /tmp/swarm-v09 /tmp/swarm-v091 /tmp/swarm-report-work` → 均不存在；仅 `/tmp/swarm-v10` 存在。
