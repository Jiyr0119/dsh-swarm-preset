# CHALLENGE.md — 独立反方/替代方案评审：v0.10 视觉与字体改版

- 评审人：`challenger-v10`（独立于主理人/设计/实现；只读评审，**未修改仓库任何文件**）
- 评审对象：`/Users/jonathan/workspaceforme/dsh-swarm-preset` @ `2e584ad`（v0.9.1）
- 评审日期：2027-01-02
- 证据标记：**[实证]** = 直接来自仓库文件/截图/已安装宿主包；**[判断]** = 设计或工程判断；**[待实测]** = 需浏览器/真实外壳/跨平台验证。
- 局限：没有在真实 DSH 外壳里打开本插件，也没有运行修改后的测试；截图均为仓库已提交的固定 fixture 渲染图（README 明说不是真实外壳）。宿主证据来自本机安装的 DSH **0.4.0-rc.1**（`/Applications/DeepSeek Harness.app/Contents/Resources/app.asar` 内的 `@deepseek-ai/dsh-client-ui-theme` / `dsh-client-ui-session-panel`），与仓库 `engines.dsh: ^0.4.0-rc.1` 一致。工作区里的 `deepseek-harness-master` 是另一版本（0.1.0-rc.5），未拿它当宿主依据。

---

## 0. 先给结论（TL;DR）

1. **用户的批评有充分事实基础，且比“感觉”更可量化**：`src/client` 里 179 处 `fontSize:` 字面量、**12 个字号**、**8 个字重**、**16 种行高**；把 `FONT_META=11` 等常量展开后 265 处里约 **75.5% ≤11.5px、87.5% ≤12px**；大量中文口径/证据/脚注在 11–11.5px。这不是“审美分歧”，是类型系统缺失。
2. **“浮夸”不是单一元素**：固定深空渐变 + 四层极光 + 点阵网格 + 顶边渐变线 + 5 套 keyframes + 发光运行点/光环/流动连线 + 青色→靛蓝 CTA 与辉光 + 英文全大写眉题（版本号还停在 `v0.9`，而包已是 0.9.1）+ 420 下约 365px 高的 hero + 340 卡宽下约 490px 高的卡片。只删其中一两项不会改变观感。
3. **A/B 大方向正确，但“降噪”有过删风险**：四态运行状态、**继承/fork**、回执三态、W/R 只读边界、只读声明、方向/阶段身份、观察时间与数据来源、hero 的“还差”、旧 Host/空/未知降级，都是功能或诚信语义，不能随装饰一起删。尤其注意：**hero 当前并不显示“观察时间”**（它显示的是方向来源+选择时间，`HeroBand.tsx:245`）；唯一显示运行观察时间/“只读”的是卡片迷你 hero（`FormationGraph.tsx:1640-1645, 1702-1704`）。删迷你 hero 必须把这两个信息迁走。
4. **推荐最小高价值范围 = 只做“视觉/字体/密度”一个主题**：宿主主题（或至少宿主自适应）紧凑 hero + 宿主对齐的 6 档字号/3 字重 + 去装饰/去英文眉题/CTA 宿主化 + 合并口径脚注 + 卡片减高（**不靠藏图例、不靠 11px**） + 真实外壳浅/深实测与文档/截图同步。**i18n 单独 0.11**；复制/导出、整栏单列、全量 axe 延后。
5. **最容易被低估的三件事**：① 卡片高度的“口径”（369/410 是裸内容，不是用户看到的卡片；host-framed 约 429/491，截图实测约 490 CSS px）；② 字号上调与卡片减高互相抵消，且卡片高度规则目前是**死 CSS**；③ 文档/截图/preview/locale/测试的工作量，且**截图与对比度 harness 没有提交到仓库**（`scripts/` 只有两个脚本；fixture 数值在仓库中搜不到）。

---

## 1. 事实基线：批评成立吗？最严重的是什么？

### 1.1 用户两点批评的证据

#### (a) “侧栏文字大小没有类型规范”

**[实证]** `src/client` 全量静态计数（排除类型定义；`FONT_META` 等常量按值展开）：

| 指标 | 数值 |
| --- | --- |
| 显式 `fontSize:` 字面量 | **179 处** |
| 不同字号（字面量） | **12 个**：11 / 11.5 / 12 / 12.5 / 13 / 13.5 / 14 / 19 / 20 / 21 / 22 / 32 |
| 展开常量后的有效引用 | **265 处** |
| 11px | **146 处（55.1%）** |
| 11.5px | **54 处（20.4%）** |
| 12px | 32 处（12.1%） |
| 12.5px | 14 处（5.3%） |
| 13 / 13.5 / 14px | 3 / 6 / 2 处 |
| 19 / 20 / 21 / 22 / 32px | 1 / 2 / 1 / 1 / 1 处 |
| ≤11.5px 合计 | **200 / 265 ≈ 75.5%** |
| ≤12px 合计 | **232 / 265 ≈ 87.5%** |
| 不同字重 | **8 个**：400 / 500 / 550 / 600 / 650 / 660 / 680 / 700 |
| 不同行高 | **16 个**：1 / 1.12 / 1.15 / 1.2 / 1.3 / 1.35 / 1.4 / 1.45 / 1.5 / 1.55 / 1.6 / 1.65 / 1.7 / 14.5 / 15 / 16 |

典型角色混乱（默认可见视图）：

- 二级节标题“编队总览 / 计划 KPI”是 **12px/650**（`FormationPanel.tsx:199`），而卡片标题“会话成本 / 交付回执”是 **14px/680**（`CostConsole.tsx:238`、`ReceiptCard.tsx:114`）——节标题比卡标题还小；
- hero 阵型标题 20px/700（`HeroBand.tsx:346`），描述 12.5px（`:347`），指标值 22px/700（`:98`），指标标签/注释 11px（`:97,100`）；
- 同一屏里数字/正文有 32 / 22 / 21 / 20 / 19 / 13.5 / 13 / 12.5 / 12 / 11.5 / 11 共 11 档；
- 大量中文口径与证据在 11–11.5px：成本卡标签/注释（`CostConsole.tsx:250,262,304,307,368-373`）、回执证据（`ReceiptCard.tsx:300-310` 附近，11.5）、页脚口径（`FormationPanel.tsx:659-661`，11.5）、节 aside（`:200`，11）。**这些不是“非关键辅助”，它们承载“非计费/含继承/不伪造 0/覆盖≠通过”等诚信声明**——把诚信声明排成全界面最小的字，本身就和“降噪不降信息”矛盾。
- 11px 的“下限”来自 `tokens.ts:44` 的 `MIN_FONT_SIZE = 11` 和 `FormationGraph.tsx:62` 的 `FONT_META = 11`；它是**旧审计的合规下限**（“可见字号 ≥11px”），不是可读性标准。

**[判断]** 中文正文 11–11.5px + 1.5 行高、8 个字重、0.5px 步进的假层级，会直接产生“搭配不舒服”。用户不是在挑剔审美，而是在指出缺少 role → size/weight/line-height 的映射。

#### (b) “太浮夸”

**[实证]** 逐项列出“浮夸预算”：

- 固定深空渐变 `#070b1a → #0c1431 → #141c44 → #0b1230`（`theme.tsx:25`）；
- 4 层极光径向渐变（`theme.tsx:36-41`），在 hero 内 `inset:-22%` 并 18s 无限漂移（`theme.tsx:179-182,191`；`HeroBand.tsx:269`）；
- 点阵网格 + 顶边青→靛→紫渐变线 + 发光青点（`HeroBand.tsx:272-284,290`）；
- 5 组 keyframes：运行脉冲 1.8s、运行光环 3.6s、流动虚线 1.5s、极光漂移 18s、入场 `sw-rise` 420ms（`theme.tsx:166-192`）；迷你 hero 里再来一遍极光/网格/顶边线（`FormationGraph.tsx:1675-1696`）；
- CTA 青→靛渐变 + 青色辉光 + 黑色粗字（`FormationPanel.tsx:601-622`）；模式 chip 也是青→靛渐变（`HeroBand.tsx:306`）；
- 4 个阶段泳道色（`theme.tsx:48-53`）+ teal + violet + 语义四色 + accent，`theme.tsx` 内 34 个 hex、7 个 `gradient()`；`src/client` 共 51 个 hex 字面量、70 处 `gradient()`（含 `var()` fallback）；
- 英文全大写眉题：`SWARM FORMATION · v0.9`（`HeroBand.tsx:291`，**版本已陈旧**）、`SESSION COST`（`CostConsole.tsx:239`）、`DELIVERY RECEIPT`（`ReceiptCard.tsx:115`）、`LEAD`（`FormationGraph.tsx:426`）、`SWARM · v0.9`（`FormationGraph.tsx:1699`）；
- 体量：见 §1.3。

**[实证]** 版本号漂移：代码写死 `v0.9`，`package.json:3` 已是 `0.9.1`；`test/dom/v09-client.test.tsx:707` 还断言这个字符串。它既不是功能信息，也不是可靠版本标识——删掉它顺便消灭一个维护谎言。

### 1.2 截图与体量实测

**[实证]**（本次用 PIL 对已提交 PNG 测量；@2x 像素换算为 CSS px）：

| 截图 | 尺寸 | 测量 |
| --- | --- | --- |
| `docs/screenshots/sidebar-narrow.png`（420 CSS 宽） | 840×11488 | hero 深色带 y≈28–757px → **约 365 CSS px 高**；在 800px 高的侧栏视口里约占 45%，首屏只能看到 hero + 编队总览开头 |
| `docs/screenshots/sidebar-formation.png`（720 CSS 宽） | 1440×7644 | hero 深色带到 y≈480–534；CHANGELOG 记录 hero 0–279.7 CSS px |
| `docs/screenshots/session-panel-summary.png`（340 卡） | 840×1048（420×524 CSS） | 卡片外框 x=32–715 / y=32–1012 → **约 342×490 CSS px**，几乎占满 524 高的画布 |
| `docs/screenshots/session-panel-card-360.png`（360 卡） | 840×1048 | 卡片 x=32–755 / y=32–1012 → **约 362×490 CSS px**；与 340 版**同高**，只是宽 20px |

**[实证]** CHANGELOG 自己记录了卡片高度的已知问题（0.9.0 “Changed / Session card” 与 “Not verified”）：裸内容 340 卡宽 **369px**、300 卡宽 **410px**；host shell 口径约 **429px**；340/360 卡同 **429/491**；根因是 `@container` 规则被元素的 inline `display` 覆盖；加 `!important` 可到 340→**348px**、300→**338px**，但会隐藏四态图例/闸门。**这个“修复”只是把 490 变成 348，还把状态解码键删了**（见 §4.1）。

**[实证]** 340 截图里四态图例确实仍然可见——也就是说 `theme.tsx:202-207` 的两条 `@container` 规则当前是**不生效的死 CSS**：
- `theme.tsx:203` `[data-mini-legend="true"] { display: none; }` vs `FormationGraph.tsx:1773` 的内联 `display: 'flex'`；
- `theme.tsx:206` `[data-chips="gates"] { display: none; }` vs `FormationPanel.tsx:974` 的内联 `display: 'flex'`。
jsdom 不计算容器查询，因此现有 DOM 测试不可能发现它；只有真实浏览器测量能发现。

### 1.3 最严重的问题排序

| 排序 | 问题 | 为什么严重 | 主要证据 |
| --- | --- | --- | --- |
| 1 | **类型系统缺失** | 用户直接点名；12 字号 / 8 字重 / 16 行高；75% ≤11.5px；诚信声明被排成最小字 | §1.1a；`FormationGraph.tsx:62-64`、`FormationPanel.tsx:199`、`CostConsole.tsx:238-373` |
| 2 | **首屏体量与视觉层级** | 420 下 hero ~365px、卡片 ~490px；hero 四个指标 2×2 堆叠 + 眉题 + 描述 + 还差；卡片在一屏 524 内占 490 | 上表；`HeroBand.tsx:286-393`；`ReadyAside` |
| 3 | **视觉语言与宿主/同级断裂** | 固定深空 + 极光 + 渐变 CTA 在浅色宿主是最大异色块；深色宿主背景是中性 `rgb(35,35,36)/rgb(53,54,56)`，hero 是深蓝 `#070b1a–#141c44`；同级 git-review 明确“native-looking / 全 `--dsw-alias-*`”，mission-deck v0.10 也是宿主原生卡片 | §2.4；宿主 `design-platform.css`；`dsh-git-review/src/client/panel.module.css:1-16` |
| 4 | **口径/指标重复与装饰标签** | 用户嫌“搭配不舒服”；同一屏「非计费」可见 ≥5 次、「四桶合计/fork」各 ≥4 次；「已派 8」在 hero/成本/gauge/预算对比出现 ≥4 次；`SESSION COST`/`DELIVERY RECEIPT`/`LEAD` 与中文标题重复 | §1.1b；§4.1；`costModel.ts:22-26`、`CostConsole.tsx:242-244,368-373`、`HeroBand.tsx:179,188`；`formationGraphModel.ts:55` |
| 5 | **验证与文档缺口** | 视觉断言硬编码在测试；截图是 fixture 浅色 fallback；没有已提交 harness；无真实外壳浅/深图；无自动 axe；预览图仍有深空 | §4.5；`scripts/` 仅 2 个脚本；`test/dom/v09-client.test.tsx:695-816`；`README.md:33,313` |

---

## 2. 对 A（视觉降噪）的逐项挑战

### 2.1 我同意删的（低风险、收益明确）

1. **极光层、点阵网格、顶边渐变线、发光点**（`HeroBand.tsx:269-290`、`FormationGraph.tsx:1682-1696`）：纯装饰，无信息。
2. **循环动画与入场动画**：`swarmPulse` / `swarmHalo` / `swarmDash` / `swarmAuroraDrift` / `swRise` 及对应 keyframes（`theme.tsx:166-192`）。运行态由绿点+绿字+运行卡静态边条+文字“运行中”承载；删动画不丢语义。**但** `path[data-active="true"]` 的“哪条连线活跃”是高亮信息（`FormationGraph.tsx` 的 bus/flow；测试 `v09-client.test.tsx:791-797` 断言 1 条活跃边），删流动后要保留**静态**活跃边强调（更粗/强调色/端点），不能把活跃边一起删掉。
3. **英文全大写眉题与冗余标签**：`SWARM FORMATION · v0.9`、`SWARM · v0.9`、`SESSION COST`、`DELIVERY RECEIPT`、`LEAD`。宿主已经渲染侧栏标题“蜂群编队”，hero 眉题又写“蜂群编队 / 编队与执行”；`SESSION COST` 紧贴“会话成本”；`LEAD` 紧贴“主理人”。删除安全，且消除“中文界面里的英文装饰条”这一搭配不适来源。
4. **写死的版本号**：见 §1.1b；如要保留版本，只能从包版本注入，且不应占 hero 首行。
5. **CTA 的青色→靛蓝渐变 + 辉光 + 模式 chip 渐变**：改成宿主按钮/中性 chip（§2.5）。
6. **多层阴影、过大的圆角与装饰性胶囊**：卡片阴影 `CARD_SHADOW`、hero 大阴影（`theme.tsx:44,105`）、GLOW_SHADOW（`:106`）；圆角从 20/16/14/12/10/9 收敛到 2–3 档。保留状态/角色胶囊本身可以，但要少而稳。
7. **重复的渐变条**：成本卡/回执卡顶边 2–4px 渐变条（`CostConsole.tsx:236`、`ReceiptCard.tsx:110-111`）可改为 2px 实色状态条（回执仍靠 pill+字形+文字表意）。
8. **4 个阶段泳道色**（`theme.tsx:48-53`）：阶段身份由 `01/02/03/04` + 阶段名 + 并行宽/席位数承载（`FormationGraph.tsx:449-461, 1751-1754`）。测试也按 `data-stage`/`data-mini-stage` 查，不依赖颜色。可收成中性 + 一个 accent 序号。

### 2.2 不能一起删的：必须保留清单

| # | 元素 | 承载什么 | 当前载体（证据） | 降噪后的最低要求 |
| --- | --- | --- | --- | --- |
| 1 | **运行中 / 未运行 / 状态未知 / 未归位** 四态 | 成员/席位状态；未知 ≠ 未运行，未归位 ≠ 未派 | 文本 + 点形状 + 颜色（`FormationGraph.tsx:187-190` statusColor、`StatusDot` `:148-186`；图例 `:1773-1778`；KPI `:1791-1826`；aria `:1631-1638`） | 保留**文字 + 形状**；颜色可减到绿/中性；图例必须保留，或把状态文字内联到每个点/成员（不能只靠 `title`——触屏无 hover） |
| 2 | **继承 / fork 上下文** | token/回合/步数含父历史，父子同时计入可能重复；影响 Token 可信度 | 紫色“继承上下文/含继承”徽章 `FormationGraph.tsx:248-267, 1105-1111, 1493-1495`；青色“↳ 来自/父级” `:354-357`；`TOKEN_SCOPE_NOTE`；测试 9 处“继承上下文”、22 处“含继承” | 至少保留**链接图标 + “含继承（可能重复）”文字 + 父子“↳ 来自”**；颜色可用中性/一个继承色，但不得静默消失；见 §2.3 |
| 3 | **回执三态**：已覆盖 / 部分覆盖 / 未覆盖 | 验收覆盖；覆盖≠通过；主理人自报+证据，非自动验收 | 字形 ✓/◐/○ + 文字 + 颜色 + 分段条（`ReceiptCard.tsx:57-82, 132-160, 190-206, 287-330`）；整卡总体状态按计数推导 | 三态三冗余全保留；`RECEIPT_SELF_REPORT_BADGE`（`receiptModel.ts:50`）与“覆盖≠通过”至少各可见一次；空态/旧 Host 降级保留 |
| 4 | **W/R 读写边界与写域** | 并行实现是否互不重叠；只读 vs 可写；计划闸门只是提示词约束 | `accessChipStyle`（write 实线/accent、read 虚线、other 点线，`FormationPanel.tsx:141-176`）；`写域边界`/`写域图例`（`:840-847`）；测试 37 处“写域”、88 处“只读” | 保留 W/R 文字 + 实/虚线冗余 + 列出的写域原文；不要靠颜色区分；保留“不阻断、不自动验收”的限定 |
| 5 | **模式 × 方向身份** | 模式创建时锁定、不可热切；方向可切；当前方向是什么 | 模式 chip/方向 chip（`HeroBand.tsx:296-337`）；方向 id 供 `/swarm direction <id>`；方向说明 | 保留模式名、方向名（可留 id）；模式锁定提示可放 `title`/帮助；不要只剩一个无上下文的标题 |
| 6 | **阶段/席位身份** | 哪个阶段、并行宽、计划几席、哪些已归位/未归位 | 编号 `01..`、阶段名、`并行宽`、阶段席位计数（`FormationGraph.tsx:449-461`） | 保留数字+名称；可去 4 色；保留“未归位”虚线幽灵卡 + “尚未绑定真实 agent；归位后显示在此” |
| 7 | **运行观察时间 + 方向来源/选择时间 + 只读 + 数据来源** | 数据新鲜度、是否只读、谁选的、从哪读的；旧 Host 更需说明 | hero 实际只有方向来源+`updatedAt`（`HeroBand.tsx:245, 338-340`）；**观察时间/只读只在卡片迷你 hero**（`FormationGraph.tsx:1640-1645, 1702-1704`）；侧栏节副标题“（只读）”`FormationPanel.tsx:747`；页脚来源 `:670-673, 898-900` | **修正 brief**：hero 现在没有观察时间；删迷你 hero 时必须把“观察 HH:MM / 只读”迁到卡片顶栏；建议 hero 同时保留“方向选择时间”和“运行观察时间”（`runtimeObservedAt` 为 null 时显示 `—` 或省略说明）；数据来源保留在节副标题/折叠脚注 |
| 8 | **“还差”** | 唯一可执行的验收缺口摘要；由 gaps + 非 covered 项同源推导 | `HeroBand.tsx:220-243, 369-393`；`receiptModelOf`；测试 7 处“还差” | 原样保留（可压成一行/最多 2 项 + 另 N 项）；全 covered 且无 gaps 才允许说满覆盖；空回执/旧 Host 文案保留 |
| 9 | **旧 Host / 空 / 非蜂群 / 错误/刷新失败降级** | 不伪造 0、不伪造成员/进度；加载失败保留上次快照 | 旧 Host hero 切 模板岗位/模式预算/验收/回执（`HeroBand.tsx:138-169`）；空回执（`ReceiptCard.tsx:169-174, 331-341`）；非蜂群（`FormationPanel.tsx:687-698`）；`ErrorLine` + 重试（`:566-584`，各调用点 `:694,719,905,948,984`） | 全部保留；错误行可补“上次成功读取于 …”；不要在新 hero/卡片里引入假 0 |
| 10 | **只读边界与折叠控制** | 插件不提供 Stop/控制、不显示阶段进度；>6 机动 / >8 时间线折叠，隐藏成员仍可读 | `HONEST_BOUNDARY`（`:673`）；折叠按钮（测试 `v09-client.test.tsx:938-1080`）；`aria-expanded`/`aria-controls` | 保留“只读/无 Stop”，保留折叠按钮与完整可读列表；折叠状态轮询不重置 |
| 11 | **回执/成本口径本身** | 非计费、四桶合计、含缓存读、fork 继承可能重复、不含主理人、缺失显示 — | `costModel.ts:22-26`、`receiptModel.ts:51`、`formationGraphModel.ts:55`、`FormationPanel.tsx:670-673` | **保留信息，去重表达**：可见 1 处完整口径 + 1 处短口径/按需展开 + aria 完整；不得把“非计费”全删（否则成本会被误读为账单） |
| 12 | **品牌识别** | 用户认出“蜂群编队” | `icon.svg`（蓝绿网络图标）、`SwarmGlyph`/`SwarmHubIcon`、标题“蜂群编队” | 保留图标+名称+一个 accent；**不需要**固定深空画布来承载品牌（§2.4） |

### 2.3 三个最容易删错的点

**① “继承”与“绿色只表运行中”**

- 现状不是“1 accent + 运行/部分/错误 + 中性”，而是：accent + 绿 + 琥珀 + 红 + **violet（继承/自报）** + **teal（直属机动/父子）** + 4 个泳道色。A 的预算漏掉了“继承/父子血缘”这一类。
- **实证**：`FormationGraph.tsx:256-258`（violet 继承徽章）、`:354-357`（teal 父级）、`:652-656`（teal 直属机动/菱形）、`:692-698`（机动组 teal 虚线）、`theme.tsx:48-53`（4 泳道色）。
- **判断**：如果严格收窄到 4 色，最干净的映射是：
  - accent（宿主 info/business 蓝）→ 选中、链接、强调；
  - green → “运行中/已覆盖”这类正向状态（**同一绿，但必须文字/字形区分**）；
  - amber → “部分覆盖/注意”；
  - red → “未覆盖/错误”；
  - **继承/父子 → 中性 chip + 链接图标 + “含继承/↳ 来自”文字**（不再用 violet/teal）；或保留 1 个 violet 专表继承、把 teal 收掉。二者选一，明确写进规范。
- **文档/测试要同步**：`README.md:150` 与 `docs/README.zh.md:150` 声称“green means running / 绿色只表运行中”；实际上回执“已覆盖”也用绿色（`ReceiptCard.tsx:28-37` 的 `#34d399` 带、绿色 segment），`v09-client.test.tsx:816-833` 也只是在固定深空底上算 hero 绿/琥珀的对比度，并不验证“绿只表运行中”。若统一成一个绿，应把规则改成“绿色 = 正向/活跃状态，且始终配文字/字形”，并改 README，别继续宣称“绿只表运行中”。

**② 活跃连线**：删掉流动虚线后，`data-active` 的静态强调必须保留（否则“哪条阶段连线活跃”这一扫描线索没了）。这是功能性的，不是光效。

**③ 图例与 `title`**：`StatusDot` 依赖 `title` 与图例解码（`FormationGraph.tsx:1756-1765, 1773-1778`）。`title` 在触屏不可用，且色弱用户不能只靠颜色；如果为降高隐藏图例，必须用内联状态文字/分组标题替代，否则 4 个点的含义只剩“有颜色的点”。已知的 `!important` 修法（340→348）直接删图例，这是**以可读性换 12px**，不建议。

### 2.4 深色品牌 hero vs 跟随宿主主题

**宿主事实 [实证]**（安装包 `@deepseek-ai/dsh-client-ui-theme`）：
- 浅色：`--dsw-alias-bg-layer-1` = 白、`bg-layer-3` = 白、`card-fill` = neutral-50；
- 深色：`bg-layer-1` = `rgb(35,35,36)`、`bg-layer-3` = `rgb(53,54,56)`、`card-fill` = neutral-850；
- 即宿主深色是**中性灰**，而 hero 是**深蓝紫** `#070b1a–#141c44`；
- 宿主 README 明说：Feature plugins read the `--dsw-*` tokens in CSS and **do not manage theme state themselves**（安装包 `dsh-client-ui-theme/README.md:28`）；`base.css` 专门提醒 code 字体栈**不要留裸 `monospace`**（Windows CJK 回退 SimSun）；字号设置标签是“**仅影响会话内容的字号**”，10–22px、默认 14（`src/client/locales.ts`、`theme-settings.ts`），且说明“small text keeps a fixed size”。
- 同级插件：`dsh-git-review` 面板注释写明 “Native-looking review surface. Every colour is a `--dsw-alias-*` token … inherits light/dark”（`panel.module.css:1-16`），并用 `font: var(--dsw-font-xxs-12)`（`:28`）；`mission-deck` v0.10 设计也是宿主原生卡片；`service-console` 同样以 `--dsw-alias-*` + CSS Modules 为主。**没有同级插件用固定深空 hero。**

**判断矩阵**：

| 维度 | 保留“克制的固定深色 hero” | 跟随宿主主题（推荐） |
| --- | --- | --- |
| 品牌/辨识度 | 强，和同级明显区分 | 中；靠图标 + 标题字重 + accent 线 + 留白 |
| 浅色宿主风险 | 仍是全页最大深色块；即使去掉极光，仍可能被说“像 banner/浮夸”；但比 v0.9 好很多 | 与宿主/同级一致，最稳；需用字号/留白/accent 防“和白卡糊在一起” |
| 深色宿主风险 | 深蓝 hero vs 中性灰宿主，色相/明度均不齐；需描边/提亮，仍显突兀 | 原生融合；层次靠 accent 顶线 + 卡片 tint |
| 与 mission-deck / git-review / service-console | 明显异类 | 一致 |
| 迁移/测试成本 | 低：保留 `HERO` 固定色与现有 hero 对比度测试；只缩体量、去极光/动效 | 中高：hero 的所有文本/状态色要从 `HERO.*` 换成 `SW.*`；**`HERO.faint/#a8b8dc`、`HERO.aurora.green/#fbbf24` 在白底对比度不足**（`HeroBand.tsx:382`、`HeroScale`、`:389`），必须换 `SW.faint/ink`、`SW.greenInk/amberInk` 并重测真实浅/深；hero 视觉断言重写 |
| 预览/文档 | `preview.svg` 可保留深空基调，重画为克制版 | `preview.svg` 需重画成宿主中性/浅深通用示意；DETAIL 文案更新 |
| 卡片 | **不应保留**：浅色宿主里 12px 卡片再嵌深色条，重复且最显“浮夸” | 原生卡片；观察时间/只读移到顶栏 |

**建议 [判断]**：**0.10 默认跟随宿主主题**，hero 做成紧凑标题条（宿主表面 + 2px accent 顶/左线 + 图标 + “蜂群编队”标题），卡片迷你 hero 删除。理由：用户抱怨的是“浮夸”，同级与宿主规范都指向原生；保留深色 hero 的“品牌”收益抵不过它作为异色块的存在感。

**如果维护者坚持品牌深色**：只允许**侧栏**保留一个小号、低饱和、无动效/无渐变的深色/中性深色条（建议放成宿主 `bg-layer` 近似的中性深色，而不是蓝紫），**不得进入会话卡**；必须补浅/深真实外壳对比与截图；把它当成 0.10.1 的 A/B 实验也可。不要做“深色 hero + 浅色/深色都靠固定 navy”的半吊子。

**host-adaptive 迁移陷阱 [实证+待实测]**：
- `HeroBand.tsx:98,290,382,389` 用 `HERO.ink/muted/faint/aurora.green/amber`；在浅色宿主白底上，`#34d399`（绿）≈2:1、`#fbbf24`（琥珀）≈1.7:1、`#a8b8dc`（faint）≈2:1，全部不达 4.5:1；必须换 `SW.greenInk/amberInk/faint` 等已验证 token，并用真实 `--dsw-*` 值重测。
- 现有 hero 对比度测试（`v09-client.test.tsx:816-847`）只在固定深空底色上算；换成宿主表面后它不再是有效证据，必须重写为真实浅/深（和卡片同样的审计口径）。
- 如果保留深色 hero，则现有固定色测试仍可复用一部分，这是它唯一的工程优势——但用户观感风险更大。

### 2.5 CTA、配色与圆角/阴影

- **CTA [实证]**：`openButton`（`FormationPanel.tsx:601-622`）是青→靛渐变 + 青色辉光 + `#061024` 字；浅色宿主里非常抢眼，且与宿主/同级（git-review 的黑色提交按钮、mission-deck 的描边/中性按钮）不一致。**建议**：用宿主 `--dsw-alias-button-primary-fill` + `--dsw-alias-label-on-color`（浅色=黑、深色=白）或 host `button-info-fill`；去掉 box-shadow 辉光；保留 ≥32px 高与 focus-visible。若用 info 蓝，必须实测浅/深对比（不能只沿用 `#061024 on cyan` 的旧测试）。
- **配色预算建议 [判断]**：accent（宿主 info/business）+ green（运行/已覆盖）+ amber（部分/注意）+ red（未覆盖/错误）+ neutral（含继承/父子/只读/W-R/普通 chip）+ 语义浅底（运行卡/回执三态 tint，保留但降低饱和）。这是一个可执行的 4 色 + 中性方案；若保留 violet 专表继承，则 5 色。**不要**把状态语义 tint 全部删成纯灰——那会失去“扫一眼看到哪张卡在跑/哪项未覆盖”的能力。
- **泳道色**：删除 4 个 hue；用 accent 序号徽章 + 中性卡面；保留 write 实线/read 虚线、running 左边条/微 tint（静态）。
- **圆角/阴影 [判断]**：建议 3 档：卡 10–12、控件 8、徽章 6/999（仅状态/模式）；阴影只保留 1 层轻边框 + 极浅阴影，或直接用宿主 `--dsw-shadow-*`/`elevation` token。去掉 hero `0 28px 64px` 大阴影与 CTA 辉光。
- **删除装饰不是目的**：`CardShadow`、`GLOW_SHADOW` 等 token 可留但降级；重点是把“多层光/渐变/全大写/重复字”清掉。

---

## 3. 对 B（字体系统）的逐项挑战

### 3.1 5–6 档够不够？够；但别造 11/12/13/15/20/32 这种新平行体系

**判断**：5–6 档对一个面板是正常且足够的；现在的病是 **12 个值 + 8 个字重 + 0.5px 假层级**，不是“档位少”。推荐 **6 档，直接映射宿主 0.4.0-rc.1 已有 type scale**：

| 档 | 字号/行高 | 角色 | 字重 | 来源 |
| --- | --- | --- | --- | --- |
| xs | **12 / 18** | 元信息、标签、chips、表头、脚注、单位 | 400–600 | 宿主 `--dsw-font-xxs-12` |
| sm | **13 / 20** | 正文、证据、描述、席位/成员名（13/600） | 400 / 600 | 宿主 `--dsw-font-xs-13` |
| md | **14 / 22** | 节标题、卡片标题、h3/h4 | 600 | 宿主 `--dsw-font-s-14` |
| lg | **16 / 28** | 可选：大节/分组标题 | 600 | 宿主 `--dsw-font-m-18`（名字叫 18，实际 16） |
| hero | **20 / 28** | hero 阵型标题；也可用于卡片主值 | 600–700 | 宿主 `--dsw-font-l-20` |
| display | **28 / 34** | 成本总额/大指标（一个屏最多 1–2 个） | 700 | 自定义（宿主无 28 token） |

- 若想更省，砍到 5 档（12/13/14/20/28）也够；不必保留 16 或 11。
- **11px 不应作为中文常规档**：宿主自己最小命名档是 12（`xxs-12`）；`git-review` 的正文 token 也是 `xxs-12`（虽然 CSS 里仍有 11px 细节）。11px 最多用于**等宽 ID / 数字 / 单位**，且必须是拉丁/数字；**中文（尤其口径/证据/状态）不得 <12px**。
- 不要把 650/660/680 当成层级手段：系统字体上不可靠（见 §3.3）。
- 如果“5–6 档”里出现 11/12/13/15/20/32，四档挤在 11–15 且都不是宿主 token，实际仍会回到“0.5px 层级”；不建议。
- **图表例外 [实证]**：`PlanCharts.tsx:39` 用 `FONT = MIN_FONT_SIZE = 11`，`planModel.ts:937-965` 的 StageFlow 用 11/11.5/12.5 + 固定行高 14.5/15/16 + `estimateTextWidth` 做布局，测试断言文字不溢出节点（`plan-charts.test.tsx:142-145,188-189,300`）。这些图在默认折叠的“计划层详情/旧执行聚合”里；**0.10 不要顺手把它们全升到 12/13**，否则要重算节点高度/换行/宽度与测试；把 SVG 图表标为“图表 token 例外”，或单独一轮重排。

### 3.2 12 vs 13 正文；11px 中文；行高；字重；数字

- **正文 13 [判断]**：宿主默认会话正文 14、次级 13、小字 12；这个面板文字密度高、中文长句多（证据/口径/说明），**13/20 是合理折中**；12px 只适合极短标签与元信息。若仅因卡片高度而把正文压回 12，等于把“高度目标”凌驾于可读性——而高度的大头是 hero/重复内容，不是字号（见 §4.1）。
- **11px 中文必须提高 [实证+判断]**：见 §1.1a；尤其“非计费/含继承/不伪造 0/覆盖≠通过/旧 Host”这些文字，是本产品的诚信卖点，不应小于 12。
- **行高**：16 个值收敛为每档一个配对值（12/18、13/20、14/22、20/28、28/34）；中文正文 1.5–1.6；不要再用 `lineHeight: 1` 于文字（仅字形/圆点可用）。当前 90 处 `1.5` 是“放之四海”的默认，不是设计。
- **字重 3 档**：400（正文/元信息）、600（标题/名称/强调）、700（关键数字/最强标题）。当前 8 个：`550`（1 处）、`650`（37）、`660`（3）、`680`（8）、`700`（34）等。**[判断]** 系统字体环境下：macOS PingFang SC 有 Regular/Medium/Semibold 等，Windows Microsoft YaHei 基本只有 Regular/Bold；`650/660/680` 在 Windows 很可能全部落到 Bold，650 与 700 的层级消失；[待实测] 在 macOS/Windows 各截一张对比。用 400/600/700，且不依赖 600 与 700 的差异表达关键层级（配合字号/颜色）。
- **数字等宽**：大数字（22/32/21/19/20）与表格数字应统一 `font-variant-numeric: tabular-nums`；目前有的有（`HeroBand.tsx:22`、`FormationPanel.tsx:256`），有的只有 `fontVariantNumeric` 没有 mono，有的没有；`CostConsole.tsx:259` 的“精确 2,772,566”用 11px mono。建议：**ID/模型/seatId/等宽代码用 mono；指标数字用统一数值样式（tabular-nums，可 mono 也可 sans，但全站一致）**；大数不要 32/22/21/20/19 五种。
- **字体配对**：删掉英文全大写眉题与 `.06em` 中文 tracking（`CostConsole.tsx:250,297,342`）后，中文 + 拉丁/数字的混排会干净很多；12px 中文 + 11px mono 的“细小拼贴”是当前不适的主因之一。

### 3.3 与 DSH 宿主字号设置 / 字体设置的关系（重要）

**[实证]** 安装版 DSH 0.4.0-rc.1 的主题设置：
- `字号大小` 描述：**“仅影响会话内容的字号”**（`dsh-client-ui-theme/src/client/locales.ts`；`theme-settings.ts` 中 `text` role 10–22、默认 14；变量 `--dsh-content-font-size`）。code/terminal 各有独立字号。
- 宿主 README:34 明确：“It changes conversation headings and base text … **while small text keeps a fixed size**”；宿主自己的 UI 组件也普遍用固定 11–14px；`git-review` 用固定 `xxs-12`。
- 字体 family：`--dsh-font-family-text` 会影响 `--dsw-font-family`（界面+会话文本）；`--dsh-font-family-code` 影响代码/等宽。`base.css` 特意说明 code 栈**不保留裸 `monospace`**，否则 Windows CJK 回退 SimSun。

**结论 [判断]**：
1. **不是硬冲突**：宿主字号设置本来只作用于会话内容，侧栏/面板是 chrome，用固定 px 与宿主自身/同级一致；说“插件必须跟随宿主字号”不准确，也不应拿它当 B 的卖点。
2. **但存在真实脱节**：本插件全屏都是 11–12px 中文；用户把会话字号调到 18–22（无障碍/低视力常见）时，正文很大、侧栏很小，体验割裂。最低限：**正文 13、元信息 12、仅数字/ID 可 11**；进阶：让正文/元信息跟随 `--dsh-content-font-size` 做**有上限的**缩放（如 `clamp(13px, calc(var(--dsh-content-font-size, 14px) - 1px), 16px)`），但必须实测 10/14/22 三档下的 420/720/卡片溢出与高度；不做就诚实写“侧栏为固定紧凑字号”。
3. **字体 family 必须修**：普通文本目前继承宿主 `--dsw-font-family`（用户 text font 生效，好）；但 `MONO` 硬编码 `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`（`tokens.ts:41`；`HeroBand.tsx:21`、`CostConsole.tsx:26`、`ReceiptCard.tsx:31` 各自重复），**忽略用户 code font，且含裸 `monospace`**——与宿主 `base.css` 的 Windows CJK 规则相悖。改为 `var(--ds-font-family-code, ...)` / `var(--dsh-font-family-code, ...)`，并复用同一常量，别四处复制。
4. **校验**：用真实宿主 token 加一个对比度回归（浅/深/fallback），并把 13px/12px 的 AA 检查写进测试；现有“≥11px”断言（`v09-client.test.tsx:273,427,501`）应升级为“中文 ≥12、正文 13”的断言，或至少“非 mono 文本 ≥12”。

### 3.4 落地方式与隐藏成本

- 建议新增单一 `typography`（或 `theme.tsx` 内 `TYPE` + `--sw-text-*` 变量）作为唯一来源；在改动到的组件里把 `fontSize` 替换成 token；**不要**为了一个视觉轮把 1,800 行 inline style 全量迁 CSS Modules（宿主指南倾向 CSS Modules，但那是另一个工程；当前 `tsdown` 已支持 `.module.css`，可只把容器查询/响应式规则放进 CSS）。
- 新增一个轻量守卫测试：扫描/渲染后，所有可见非 SVG 文本的字号 ∈ 允许集合（12/13/14/16/20/28；图表例外），且中文无 11px；这能防回归。当前 179 处字面量就是没守卫的结果。
- **高度联动 [实证+待实测]**：当前 11/11.5 → 12/13 会把正文块高度提高约 10–20%；而卡片减高、两行 hero 的压缩也在同一轮。两者会抵消；因此**先定字号底线，再去重内容，最后测高度**，不要先承诺一个“≤300px 卡片”再倒逼字号。`HeroBand` 420 下 2×2 统计、`CostConsole` 的 11px notes 都会因字号上调而增高，必须重测 420/720。

---

## 4. 对 C（其他候选）的逐项挑战

### 4.1 卡片高度：数字口径、根因与副作用

**数字要分开说 [实证]**：
| 口径 | 340 卡 | 300 卡 | 360 卡 |
| --- | --- | --- | --- |
| 插件裸内容（client 报告） | 369px | 410px | — |
| host-framed（CHANGELOG “panel”） | ≈429px | — | ≈429px |
| 卡片外框（CHANGELOG “card wrapper” / 截图实测） | ≈491px / **490px** | — | ≈491px / **490px** |
- 所以“把 369/410 降下来”≠“用户看到的小卡片”；**用户实际看到的是约 490px 高的卡片**（占 420×524 画布的 93%）。验收必须写清是哪一个口径；建议同时定义：**裸内容 ≤ 320px @340、≤300px @300；真实外壳中卡片外框 ≤ 420px**（示例阈值，先实测再定），并附实测截图。
- 340 与 360 卡片**同高 490**：说明宽度不是高度主因，多出来的 20px 什么也没省——内容量/重复行才是主因。高度压缩不能只靠 `@container` 藏东西。
- **死 CSS 确认 [实证]**：`theme.tsx:200-207` 两条容器查询被 `FormationGraph.tsx:1773` 与 `FormationPanel.tsx:974` 的内联 `display` 覆盖；340 截图里图例仍然显示；jsdom 测不到。**建议**：不要加 `!important` 了事；要么把这两处改成 class/CSS 控制（或按容器宽度条件渲染），要么直接**从内容上**移走它们（见下）。
- **`!important` 方案的代价**：CHANGELOG 实测 340→348、300→338，但会隐藏图例（340 默认宽度！）和 300 下的闸门 chips。**四态图例是解码键**；删图例等于让 4 个状态点失去含义，换来 12px 高度，不值得。若必须收，应该把图例改成一行内联文字/更紧凑的 4 项（仍保留文字），而不是 `display:none`。
- **真正该移出卡片的内容 [判断]**（按优先级）：
  1. **迷你 hero 深色条**（~44–48px）：标题/版本/观察时间。删它，同时把“观察 HH:MM / 只读”迁到顶栏 badge 行；`SWARM · v0.9` 直接删。
  2. **计划闸门 chips + 验收 chip**（`FormationPanel.tsx:974-983`，~30–36px 高 + 可能两行）：属于计划层，不是实时摘要；移回侧栏/折叠区；卡片顶栏已有模式（专业模式=强制独立验收+反方）；如需保留，放一个 `验收：强制` 文本即可。
  3. **预算行 + hint**（`FormationPanel.tsx:955-972`，~40px）：当前两行重复（`预算 6–8 · 复杂 8–12 · 上限 16` + `专业模式：复杂 8–12，上限 16；Host 并发 1/8`），后者与 hero/成本卡重复；合并为一行或移侧栏。
  4. **KPI note**（`FormationGraph.tsx:1828-1830`）“子代理累计 Token（含缓存/继承；非计费）”：与成本行/成本口径重复；合并进成本行的可见口径一次（保留“含继承/非计费”）。
  5. 成员 chips（`MiniMemberList`，≤4 个）：保留（名字是卡片的价值），但可压成一行/两个；`+N 未展开` 保留。
- **应保留在卡片**：模式/方向 badge、打开编队（≥32px 高）、观察时间/只读、主理人 + 阶段/席位、4 格 KPI、四态图例（或替代解码）、成本行（总 Token/缓存读/并发 + 一次口径）、回执行（三态条+状态）。这样 340 裸内容有机会落在 ~300–320px，而不是靠藏图例/缩字号；实际数值需真机测。
- **副作用**：① 信息移到侧栏后，卡片单独截图/扫一眼会少“闸门/预算”上下文——但这正是“摘要”与“完整视图”的分工；② 触控：`打开编队` 目前 `minHeight:32`（`FormationPanel.tsx:605`），接近宿主标准；不要为了省高把它压到 28；折叠/重试等按钮也 ≥32；③ 卡片 490px 在更矮的会话面板里会挤掉其他 section/触发滚动——减高本身是功能收益，不只是美观；④ 字号从 11→12/13 会回涨 ~15–25px，不能既升字号又不减内容还承诺 300px。

### 4.2 “420 多列泳道改单列”：先纠正事实

**[实证]** `FORMATION_GRAPH_WIDE_MIN_WIDTH = 560`（`formationGraphModel.ts:50-51, 111-113`）；`chooseFormationLayout` 在 420 返回 `narrow`。截图 `sidebar-narrow.png` 顶部显示：阶段已经是**纵向单列轨道卡**（01、02、03、04 顺序向下），不是四列泳道。420 下仍多列的是：
- 阶段内**席位卡** `repeat(auto-fit, minmax(148px, 1fr))`（`FormationGraph.tsx:605`）→ 约 2 列；
- 机动根成员卡 `minmax(158px,1fr)`（`:724`）→ 约 2 列；
- hero 指标 `minmax(138px,1fr)`（`HeroBand.tsx:359`）→ 2×2；
- KPI `minmax(78px,1fr)`（`FormationPanel.tsx:226`）→ 4 列；
- 成本卡 `minmax(158px,1fr)`（`CostConsole.tsx:247`）→ 2 列；
- 约束卡 `minmax(200px,1fr)`（`FormationPanel.tsx:784`）→ 2 列；
- 回执 `minmax(210px,1fr)`（`ReceiptCard.tsx:209`）→ 1 列（好）。
- 420 默认 fixture 已经 **5,744 CSS px** 高；32 节点默认 **7,394px**、展开 **13,458px**（CHANGELOG 实测）。把席位卡/机动卡全改单列会再增加数百到 1000+px，**是负优化**。
- **[判断] 替代方案**：只对**已归位的席位卡**（内容最长：agent 名、token、模型、父级、继承、嵌套）在 ≤480 做全宽（`grid-column: 1 / -1` 或 CSS 类），计划席/机动成员保持 2 列；hero 指标可改 2×2 紧凑行（label+value 同行）而非单列；KPI 4 列保留；成本卡 2 列保留。先按 13px 正文字号实测卡内换行，再决定，不要整栏单列。

### 4.3 i18n：不应进 0.10

**[实证]**：
- `src/client` 中文串计数 **589 处**（含模型/提示/aria；`formationGraphModel.ts` 130、`planModel.ts` 103、`FormationGraph.tsx` 71、`FormationPanel.tsx` 68、`HeroBand.tsx` 48、`executionModel.ts` 45、`costModel.ts` 33、`receiptModel.ts` 30、`ReceiptCard.tsx` 18、`CostConsole.tsx` 17、`ExecutionCharts.tsx` 13、`PlanCharts.tsx` 7）。
- 侧栏 tab / 会话 section 标题是**硬编码中文**：`index.tsx:218,222,279`，而插件列表元数据 `locale/en.json` 已有英文 “Swarm Formation”；英文宿主里会出现“列表英文、面板标题中文、正文中文”的混合。
- 测试大量用中文 `getByText`/断言（`未归位` 52、`只读` 88、`写域` 37、`含继承` 22、`蜂群编队 / 编队与执行` 16 等）；README 明说“panel UI is currently Chinese-only”（`README.md:33`）。这是**已记录的产品现状**，不是回归。
- **判断**：i18n 是完整的一条产品线（消息目录、宿主 locale 接入、`aria-label`/`title`、日期/数字格式、邮件/错误、测试、双语截图与文档、locale 元数据）；与视觉/字号改版叠加会让 diff、review、QA、截图全部翻倍，还会让“升级后观感”混入语言变量。**单独 0.11**；0.11 同时补 tab/section 标题本地化。若 0.10 必须动，最多把 `locale/*.json` 里 “Aurora 风格”改掉（见 §4.5），不要动面板 i18n。

### 4.4 其他候选：价值/成本排序

| 候选 | 价值 | 成本 | 本轮建议 | 理由/证据 |
| --- | --- | --- | --- | --- |
| **真实外壳浅/深实拍 + 已提交截图/对比度脚本** | 高 | 中 | **Must** | 当前 9 张图是 fixture、浅色 fallback；用户反馈来自真实 UI；`scripts/` 无截图/对比度 harness；fixture 值（`1_310_000` 等）不在仓库；`screenshots.json` 只能查存在性，查不出“过时/错主题” |
| 自动对比度回归（真实 `--dsw-*` 值、浅/深/fallback、420/720/卡 300–360）+ 单次 axe | 高 | 中 | **Should（对比度）/ 一次 axe** | 改色改字号后，现有“固定 hero 色/fallback”测试不足以证明新 UI；无自动 axe/读屏是 0.9.0 已记录的缺口（README:313）；全量 axe CI 可后置 |
| 错误/空态/刷新时间 | 低–中 | 低 | 审计即可 | 已经不少：加载/错误重试/保留旧快照/旧 Host/空回执/非蜂群/无方向/局部目录/32 截断/折叠；“刷新失败，显示上次读取”缺“上次何时”，可顺手补；不要当新功能卖 |
| 复制/导出快照 | 中 | 中 | **延后**（0.10.x/0.11） | 对交接有用（复制回执/摘要 Markdown），但不解决“浮夸/字型”；且要剪贴板、成功态、i18n、测试；与 i18n 一起更顺 |
| 420 整栏单列 | 负–低 | 中 | **放弃** | 见 §4.2；已经单列轨道，全单列拉长页面 |
| 32 节点 docs 截图 | 中（证明力） | 中 | 延后/随 harness | 0.9.0 明确“32 节点 docs 截图未做”；真实外壳 + harness 就绪后顺带 |
| 全量 axe CI / 读屏脚本 | 中 | 高 | 延后 | 先做对比度回归 + 一次 axe；读屏人工验收单独排 |
| 重拍 `mode-selector.png` | 低 | 低 | 不做（除非改模式文案） | 0.9.1 刚在真实隔离 profile 重拍；本次视觉改动不涉及模式下拉 |

**结论**：最有价值的是“**真实外壳验证 + 对比度回归**”和“**脚注/指标去重**”；最像镀金的是“全量 axe CI”“32 节点 docs 截图（无 harness 时）”“复制/导出（本轮）”；i18n 不是镀金但**属于下一轮**。

### 4.5 测试/截图/文档影响被低估（核对清单）

**[实证]** 需要一起动的面：

1. **测试（当前 10 文件 / 275 项，0.9.1 记录；`v09-client.test.tsx` 24 项）**
   - 视觉断言硬编码：`v09-client.test.tsx:695-707` 断言 `SWARM FORMATION · v0.9`、`蜂群编队 / 编队与执行`、`.sw-aurora`、`[data-hero-grid]`、精确 hero 颜色；`:766-806` 断言 `swarmPulse/swarmHalo/swarmDash/swarmAuroraDrift`、halo、flow、活跃边；`:816-847` 在固定深空色上算 4.5:1；`:215` 断言 `SESSION COST`；`:849-935` 断言 `--sw-faint` 55% 混色等。
   - 删装饰/换 hero 主题/合并脚注会直接改这些测试（预计 ≥6–10 条重写，不是“顺手改”）；`smallestFontSize >= 11` 断言（`:273,427,501`）在字号上调后仍过，但若想守 12/13 需新增断言。
   - 文档守卫：`test/docs.test.ts` 约束 README 截图/兄弟链接/版本=CHANGELOG/模式表/成本回执语义/旧 v0.9 材料存在/`preview.svg` 形状/`screenshots.json` ≥9 张等（`:62-79,107-109,249-267,300-322,342-368`）；保留 v0.9 历史材料（`demo/v0.9-*`、`docs/reports/v0.9.0-delivery.md`）并新增 0.10 记录，否则守卫或叙事会断。
   - 注意：`docs.test.ts:249-252` 要求 README 保留 `四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费` 原句与 `主理人 + 子代理会话累计…` 口径；**UI 合并脚注不等于文档删口径**，README 仍要保留。
2. **截图与预览资产（9 张 + preview）**
   - 9 张：`formation-overview.png`、`sidebar-formation.png`、`sidebar-narrow.png`、`session-panel-summary.png`、`session-panel-card-360.png`、`sidebar-plan-expanded.png`、`sidebar-execution-expanded.png`、`legacy-host-fallback.png`、`mode-selector.png`（最后一张除非改模式文案，否则可留）。
   - 8 张组件图全部依赖**未提交的 fixture/harness**：`scripts/` 仅 `check-build.mjs`、`sync-standard.mjs`；CHANGELOG 里记录的 fixture 数值（`1_310_000`、`2_772_566` 等）在仓库内搜不到。下轮要重新造/找 fixture 并重测，成本不在代码 diff 里。
   - `docs/preview.svg` + `docs/DETAIL.md`/`DETAIL.zh.md` 是**插件详情页用户可见**的旧深空示意与 “deep-space hero” 描述（`preview.svg:1-6`；DETAIL 各一行）；改 hero 必须重画/改文案，并满足 `docs.test.ts` 的 640×360、无文字/脚本/动画、<1MiB 等约束。
   - `locale/zh.json:4` 与 `locale/en.json:4` 的插件市场描述写着 “Aurora 风格 / Aurora-style”；去掉 Aurora 后必须同步，否则插件页与 UI 自相矛盾。
3. **文档**
   - README/README.zh 各 338 行：含 Aurora/deep-space/hero/eyebrow 等视觉描述的行分别 **38 / 22 行**（`README.md:18,33,37,41,45,119,148,150,156,175,287,313` 等）；`docs/PLAN.md` 17 行、`ROADMAP.md` 7 行、`CHANGELOG.md` 31 行、`demo/README.md` 9 行、`delivery-summary.md` 1 行；另需新增 0.10 设计说明/交付记录/截图说明，更新 `docs/PUBLISHING.md` 如发版。
   - 粗估：**文档/截图/验证与代码改动量同阶，至少占这轮 1/3 工作量**；只排“改代码 + 跑测试”会以“截图/README 仍是 Aurora”收尾，用户/守卫都会发现。

---

## 5. 推荐的下一轮最小但高价值范围

### 5.1 Must（5 条；每条带验收）

**M1 — 类型系统（直接回应“没有类型规范”）**
- 唯一来源的 6 档（12/13/14/16/20/28，映射宿主 12/13/14/16/20 + 自定义 display 28）+ 3 字重（400/600/700）+ 每档固定行高；中文元信息 ≥12、正文 13；11px 仅保留给等宽 ID/数字（或取消）；数字统一 `tabular-nums`。
- 字体：普通文本继承 `--dsw-font-family`；等宽用宿主 code 字体栈（`--ds-font-family-code`/`--dsh-font-family-code`，去掉裸 `monospace`）；删除重复 mono 定义。
- 落地：`TYPE`/`--sw-text-*` token + 新守卫测试（非 SVG 可见文本字号 ∈ 允许集；中文 ≥12）；改动到的组件替换 raw fontSize；**SVG 图表（PlanCharts/planModel/ExecutionCharts）本轮豁免**，除非单独排期重算几何。
- 验收：`< 12px 中文 = 0`；可见非 SVG 字号种类 ≤6；字重 ≤3；`pnpm typecheck/test/build` 通过；420/720 无横向溢出。
- 依据：§1.1a、§3。

**M2 — 去装饰、去冗余标签、CTA 宿主化、口径合并**
- 删除：极光/网格/顶边渐变线/发光点/5 套 keyframes/glow/入场动画；`SWARM FORMATION · v0.9`、`SWARM · v0.9`、`SESSION COST`、`DELIVERY RECEIPT`、`LEAD`；去掉写死版本号（如需版本从包注入）；4 泳道色；渐变 CTA + 辉光；模式 chip 渐变。
- 保留静态活跃边强调、状态 tint、receipt 三态带（实色 2px 即可）；颜色预算 = accent + green + amber + red + neutral（继承→中性+链接图标+文字；或保留 violet 专表继承，二选一并写入规范）。
- 口径合并：成本卡可见“非计费/四桶/含继承”各 ≤1 次（完整口径留 1 行或 disclosure；aria 保留完整）；Token 构成附近不再重复同一段；hero 的“非计费”可留 1 次或并入；删重复“已派/并发”于成本卡的冗余行（保留 gauge 解码必需项）。
- 验收：全屏循环动画 = 0（仅 hover/focus/非循环过渡）；英文全大写眉题 = 0（除必要缩写如 R/W、AC-1、ID）；同一视图可见“非计费”≤2（建议 1）；`prefers-reduced-motion` 仍然有效；`v09` 视觉测试更新。
- 依据：§1.1b、§2.1–2.3、§2.5。

**M3 — 紧凑 hero（推荐宿主主题；保留决策信息）**
- 跟随宿主主题（或至少宿主自适应）：宿主表面 + 2px accent 线 + 图标 + “蜂群编队”标题；删除 hero 迷你极光/大阴影/英文眉题/版本；模式/方向为中性 chip；**卡片不保留深色迷你 hero**。
- 保留：模式名、方向名（可留 id）、4 摘要（运行中/已归位/总 Token/验收覆盖；plan-only 时按旧逻辑切换 4 项）、方向来源+选择时间、**运行观察时间**（当前 hero 没有；建议补 `runtimeObservedAt`，没有则显示 `—`/说明）、只读、数据来源、`还差`、回执空/旧 Host 说明。
- 目标（建议值，先测再定）：420 hero 高度从 ~365px 降到 **≤260px**（720 从 ~240–280 降到 **≤200px**）；420×800 真实侧栏首屏能看到“编队总览 + 编队图起点”。实现手段：去眉题、收紧 padding/gap、指标 2×2 紧凑（label+value 同行/删重复 notes）、描述 clamp 2 行或移 tooltip/折叠；**不得删 4 摘要或 `还差`**。
- 若保留固定深色：只允许侧栏小号、低饱和、无渐变/动效；必须真实浅/深对比与截图；卡片仍宿主化。
- 验收：真实浅/深外壳 hero 文本对比 ≥4.5:1；420/720 无横向溢出；观察/只读/来源仍可见；`还差` 与回执同源。
- 依据：§1.2、§2.2、§2.4、§1.1b。

**M4 — 会话卡减高 + 响应式规则真正生效（不藏图例、不靠 11px）**
- 删除/迁移：迷你深色 hero（观察时间/只读迁到顶栏）；闸门/验收 chips 回侧栏（或只留一行“验收：强制”）；预算+hint 合并或回侧栏；KPI note 合并到成本口径一次；成员/KPI/回执行保留；`打开编队` 保留且 ≥32px。
- 修掉 `@container` 死规则：改用 CSS class 或条件渲染；**保留图例**（可压成一行内联文字）；如确需隐藏，必须用替代文字解码；不要用 `!important` 藏图例换 12px。
- 目标（口径明确）：裸内容 340 ≤320px、300 ≤300px（建议先测后定）；真实外壳卡片外框 ≤420px；340/360/300 三档均实测（当前 340 与 360 同高 490）。
- 验收：真实外壳 300/340/360/420 截图；卡片不出现横向滚动；触控目标 ≥32px；观察时间/只读/回执/成本仍在；`还差` 不在卡片被丢（卡片没有可接受，卡片无“还差”当前也没有）；无 `display:none` 导致图例消失。
- 依据：§4.1、§4.2。

**M5 — 验证与交付（真实外壳 + 对比度回归 + 文档/截图同步）**
- 提交可重复的截图/对比度 harness（fixture + 脚本，真实 DSH 浅/深 420/720、卡片 300/340/360、至少 12 节点；可选 32 节点）；真实外壳至少一组浅/深侧栏与卡片实拍（用户反馈来自真实 UI；当前全是 fixture）。
- 对比度：真实 `--dsw-*` 值、浅/深/fallback；保留现有 0 低对比结论的**重测**（hero 若换主题尤其必须）；一次 axe-core 扫描（不要求全量 CI）。
- 文档/资产：9 张截图（可保留 `mode-selector`）、`preview.svg` + `DETAIL*`、`locale/*` 去 Aurora、README/README.zh、PLAN、ROADMAP、CHANGELOG（新版本）、demo/README、delivery-summary、新 v0.10 交付报告；保留 v0.9 历史材料；更新 docs guards 与版本指针。
- 验收：`pnpm typecheck/test/build/check-build/sync-standard`；`git diff --check`；文档引用图片存在；真实外壳截图与 fixture 截图对应；`docs.test.ts` 通过；README 不再宣称 Aurora/深空（或明确标注 v0.9 历史）；CHANGELOG/package 版本一致。
- 依据：§4.5、§4.4。

### 5.2 Should（有余力再做，不阻塞 0.10）

- 420 下**已归位席位卡**全宽（`grid-column: 1/-1`），计划/机动仍 2 列；先按 13px 实测。
- 自动对比度测试加入 `pnpm test`（如可无浏览器：用真实 token 值 + 颜色数学；浏览器版作脚本）。
- 卡片/hero 指标再减一层重复（成本卡运行中/已派/归位三连 vs hero/图例）；但保留每个卡片自洽所需项。
- 错误行补“上次成功读取于 HH:MM”。
- 32 节点真实外壳截图（随 harness）。
- 若保留了 violet/teal，考虑进一步收成一个继承色；反之亦然。

### 5.3 明确延后/放弃

- **i18n（面板双语 + tab/section 标题）→ 0.11**：589 处中文串、测试全中文、双语截图/文档；与视觉叠加风险高；单独一轮用宿主 locale 服务做完整版（不要只译标题造成半中半英）。
- **复制/导出快照 → 0.10.x/0.11**：与 i18n 一起更自然；不解决当前两条投诉。
- **420 整栏单列 → 放弃**：已单列轨道；全单列拉长 5.7k–7.4k 页面。
- **全量 CSS Modules 迁移 → 延后**：可与后续组件重构一起；本轮只把响应式/容器规则放进 CSS 或条件渲染。
- **全量 axe CI / 读屏脚本 → 延后**：先做对比度回归 + 一次 axe；先保对比度/语义。
- **SVG 图表字号统一 → 延后**：会牵动 `planModel` 几何/换行/测试，收益在折叠区；本轮豁免并写明。
- **固定深空品牌 hero（作为默认）→ 放弃；仅作为 0.10.1 品牌 A/B 备选**。
- **新增功能（过滤/排序/Stop/控制/大改 IA）→ 不做**：保持只读揭示层定位。

---

## 6. 三个具体替代方案

### 方案 A（推荐）：一版做完“视觉/字体/密度”，但不碰 i18n 与 IA 大改

- **范围**：M1–M5；hero 跟随宿主；卡片去掉迷你 hero 并迁走观察/只读；i18n 明确留 0.11。
- **拆分提交**（便于 review/回滚）：① 类型 token + 字体栈 + 守卫测试（此时页面变高，先测）；② 去装饰/眉题/CTA 宿主化/颜色预算/hero 主题+紧凑化（保留语义）；③ 脚注/指标去重 + 卡片内容迁移/减高 + 420 座椅卡全宽；④ 真外壳 + 对比度 + 截图/文档/preview/locale/CHANGELOG。
- **优点**：一次解决“浮夸 + 字型 + 卡片过高 + 口径重复”，与同级插件/宿主一致；风险可控（语义有清单与测试兜底）。
- **风险/证据**：host-adaptive hero 需换 `HERO.*`→`SW.*` 并重测浅/深（§2.4）；字号上调与卡片减高相抵（§3.4/§4.1）；文档/截图工作量大（§4.5）；必须先在真实外壳里测 420/720/300–360。
- **适用**：正常 0.10 发布窗口；维护者接受“品牌靠字型/图标/accent，而非深空画布”。

### 方案 B（品牌优先）：保留“克制的深色 hero”，只放侧栏，卡片宿主化

- **范围**：M1、M2、M4、M5 + M3 的变体：侧栏 hero 用固定低饱和深色/中性深色小条（无极光/网格/顶边渐变/动效/渐变 CTA；4 摘要 + 还差 + 观察/来源/只读）；卡片无深色迷你 hero。
- **优点**：保留 v0.9 品牌资产与一眼可见的“指挥舱”层级；hero 固定色板的对比度测试可部分复用；对“完全变白、失去辨识度”的担忧更小。
- **风险**：深色宿主（`#232324/#353638` 中性灰）与深蓝 hero 的色差/色相不齐，需描边或改用中性深色；浅色宿主里仍是最大深色块，仍可能被用户归为“浮夸”；`preview.svg` 仍偏深空；与同级插件继续有差异。
- **适用**：维护者明确认为深色 hero 是 Show Your Plugins/品牌识别必需，且愿意接受“与宿主不完全一致”；建议先用真实浅/深外壳盲测再定。

### 方案 C（最小保守）：只做“字体规范 + 去动效/去英文眉题/CTA 宿主化 + 脚注合并”，hero 只缩高度不换底，卡片减高留 0.10.1

- **范围**：M1；M2 的删除项与脚注合并；M5 的最小版（测试 + 截图更新，真外壳可留到补丁）；hero 保留深色但去极光/动效/眉题并收紧（不再承诺 ≤260）；卡片仅删除迷你 hero + 死规则修复，不做完整内容迁移。
- **优点**：改动面最小，直接正面回应用户“字型 + 浮夸”的两个显性点；发布快；风险低。
- **风险**：固定深空仍与宿主/同级不一致；卡片仍约 400–450px（只去掉迷你 hero 与重复行）；用户可能仍觉得“大”。**只有窗口极紧时才选**；若选，必须在 0.10.1 明确排期卡片/hero 主题。
- **不推荐的变体**：只做“降噪”不碰字号——用户明确说字型不规范；删掉装饰后，11px/8 字重的混乱反而更显眼。

> 发布节奏建议：**0.10.0 = 方案 A（或 B）；0.11.0 = i18n（+ 复制/导出）；0.10.x 可做 420 座椅卡/axe/错误时间等小项**。不要把 i18n 塞进 0.10。

---

## 7. 建议写进验收的硬指标（可测）

**文字**
- [ ] 中文可见文本最小 **12px**（mono 数字/ID 可 11，需白名单）；正文（证据/描述/说明）**13px**；正文行高 20。
- [ ] 非 SVG 可见 `fontSize` 种类 ≤6（12/13/14/16/20/28）；字重 ≤3（400/600/700）；行高每档唯一。
- [ ] 至少一个守卫测试：渲染默认视图后，非 SVG 文本字号 ∈ 允许集合；中文无 11px。
- [ ] 所有等宽文本使用同一字体变量，且不含裸 `monospace`；用户 text font 生效。

**视觉/语义**
- [ ] 默认视图无循环动画、无 aurora/grid/glow；`prefers-reduced-motion` 下仍无动画且静态状态可读。
- [ ] 英文全大写眉题 = 0（除 R/W、AC-、ID）；写死版本号 = 0。
- [ ] 四态文字+形状+图例仍可解码；继承文字+图标仍可见；回执三态字形+文字+颜色仍全；W/R + 只读 + 只读边界仍在。
- [ ] 观察时间/只读在侧栏与卡片各至少一处；hero 是否有观察时间按最终决策写清；数据来源仍可查。
- [ ] `还差` 与回执同源；全 covered 且无 gaps 才说满覆盖；旧 Host/空回执/未知不伪造 0。

**体量/响应式**
- [ ] 截图：hero 高度 420 ≤260 / 720 ≤200（或双方约定的目标）；420×800 首屏见到编队图起点。
- [ ] 卡片：裸内容目标（如 340 ≤320、300 ≤300）；真实外壳外框实测（如 ≤420）；300/340/360 三档都测；无 `display:none` 误伤图例。
- [ ] 420/720 无横向溢出；真实浅/深外壳各至少一组侧栏+卡片实拍。

**口径**
- [ ] 成本卡可见“非计费”≤2（建议 1）；“四桶合计/fork 继承”可见各 1 次（完整口径可在 disclosure/aria）；README 仍保留完整口径原句。
- [ ] hero/成本/卡片之间，同一指标不出现 3 次以上同义的重复行（如已派/并发），但每卡仍自洽。

**回归**
- [ ] `pnpm typecheck`、`pnpm test`（含更新后的 v09 视觉断言与 docs guards）、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check`、`git diff --check` 全绿。
- [ ] 对比度：真实浅/深/fallback，可见文本 0 处 <4.5:1；至少一次 axe 扫描结果记录。
- [ ] 文档/资产：9 张截图、`preview.svg`、`DETAIL*`、`locale/*.json`、README/README.zh、PLAN、ROADMAP、CHANGELOG、demo/README、交付报告全部与新 UI 一致；v0.9 历史材料保留。

---

## 8. 我不同意 / 需要主理人修正的点（汇总）

1. **卡片高度的口径与“12px 修复”**：369/410 是**插件裸内容**，不是用户看到的卡片（host-framed ≈429/491，截图 ≈490）。已知的 `!important` 修法只到 348/338，还隐藏四态图例（340 默认宽度）——这是拿语义换高度，不同意。应明确验收口径、先移走计划层内容（迷你 hero/闸门/预算 hint）、保留图例；且 11→13 字号会回涨，别用 11px 换高度。**不接受**“340 卡 ≤360 就算解决”的旧口径。
2. **i18n 不进 0.10**：589 处中文字面量 + 硬编码标题（`index.tsx:218,222,279`）+ 测试/文档/截图全中文联动；与视觉改版同轮会让 review、QA、截图翻倍。**0.11 单独做**，并同时解决 tab/section 标题与 locale 元数据不一致。
3. **“1 强调 + 运行/部分/错误 + 中性”漏了继承/父子；且“绿只表运行中”与现状不符**：violet/teal 承载“含继承（可能重复）/父子血缘”，不能静默删；若收色，用中性+链接图标+文字替代，或保留 1 个继承色，写进规范并改 README/测试（回执“已覆盖”当前也用绿）。另外 **hero 当前没有“观察时间”**（只有方向来源/选择时间，`HeroBand.tsx:245`）；卡片迷你 hero 才是唯一的观察时间/只读载体（`FormationGraph.tsx:1640-1645,1702-1704`）。不要在“保留 hero 观察时间”的名义下删掉卡片迷你 hero 而把时间戳丢了。
4. **字号建议再修**：5–6 档够，但不要做 11/12/13/15/20/32 的新平行体系，也不要让中文（尤其口径/证据）留在 11–11.5px；用宿主 `12/13/14/16/20` + 28 display，正文 13，字重 400/600/700；SVG 图表 11px 作例外（或单独重排）。宿主字号设置是“仅影响会话内容”，所以固定 px **不是硬冲突**，但 11px 在用户调到 18–22 时会明显脱节；mono 硬编码还忽略了用户 code font 且含裸 `monospace`（Windows CJK 风险）。

---

## 9. 证据索引、假设与未知

**核心文件**
- `src/client/formation/theme.tsx:18-45,104-115,166-220`（HERO、阴影、keyframes、容器查询）
- `src/client/formation/HeroBand.tsx:97-100,245,269-293,338-393`（hero 字号、meta、装饰、还差颜色）
- `src/client/formation/CostConsole.tsx:85,236-244,247-259,297-309,368-373`（成本字号、眉题、口径重复）
- `src/client/formation/ReceiptCard.tsx:28-46,110-115,132-160,190-206,277,287-330,368`（回执三态、眉题、脚注）
- `src/client/FormationGraph.tsx:62-64,187-267,349-357,426,433-461,520-605,700-760,1631-1645,1669-1705,1720-1730,1773-1784,1828-1830`（字号常量、继承、LEAD、阶段色、迷你 hero、容器规则覆盖点）
- `src/client/FormationPanel.tsx:141-176,196-200,601-623,659-673,747,840-847,893-900,910-988`（类型、CTA、脚注、aside、闸门）
- `src/client/index.tsx:218,222,279`（硬编码 tab/section 标题）
- `src/client/formation/costModel.ts:22-26`、`formation/receiptModel.ts:50-53`、`formationGraphModel.ts:50-55`、`test/dom/v09-client.test.tsx`、`test/docs.test.ts`、`test/dom/plan-charts.test.tsx:142-145`、`planModel.ts:937-965`、`tokens.ts:41-44`
- `README.md:18,33,37,41,45,119,148-150,156,175,287,313`；`docs/README.zh.md` 对应；`docs/PLAN.md`；`ROADMAP.md`；`CHANGELOG.md`（0.9.0/0.9.1）；`locale/*.json`；`docs/preview.svg`；`docs/DETAIL*.md`；`screenshots.json`
- 截图：`docs/screenshots/formation-overview.png`（1440×4900）、`sidebar-formation.png`（1440×7644）、`sidebar-narrow.png`（840×11488）、`session-panel-summary.png`（840×1048）、`session-panel-card-360.png`（840×1048）
- 宿主（安装版 0.4.0-rc.1，app.asar 内）：`dsh/node_modules/@deepseek-ai/dsh-client-ui-theme/src/theme-settings.ts`（10–22/默认 14、变量名）、`src/client/locales.ts`（“仅影响会话内容的字号”）、`src/styles/base.css`（裸 monospace/CJK 警告、`--ds-font-family-code`）、`src/styles/gradient-shadow-text.css:192,220,234,248`（`--dsw-font-l-20/m-18/s-14/xs-13/xxs-12`）、`src/styles/design-platform.css`（`bg-layer-1/3`、`label-tertiary`、`card-fill` 的浅/深值）、`README.md:28,34,48,92`；同级 `dsh-git-review/src/client/panel.module.css:1-16` 与 `dsh-git-review/README.md`；`dsh-mission-deck/docs/screenshots/ui-demo-v0.10.png`（演示，不是插件实机 UI，仅作方向参考）。

**我的计算口径**
- 字号统计：`grep -rhoE 'fontSize: *[0-9]+(\.[0-9]+)?' src/client`（179 处字面量）；常量展开按 `FormationGraph.tsx` 的 `FONT_META=11/FONT_BODY=12/FONT_TITLE=12.5`、`PlanCharts/ExecutionCharts` 的 `FONT=MIN_FONT_SIZE=11`；字重/行高直接计数；中文串计数为含中文的引号内字面量（589，含 placeholder/aria，非精确 UI 字符串数）；颜色/渐变计数为 `src/client` 的 hex/gradient 文本计数（含 `var()` fallback）。
- 截图测量用 PIL 读取已提交 PNG（2× 像素 ÷2）；卡片边界检测为偏离背景 >25 的列/行；hero 边界为暗区行段（受极光影响，420 约 365 CSS px 属近似值）。
- “可见重复次数”依据截图与源码字符串核对：overview fixture 中「非计费」在 hero note、Token 构成脚注、成本 header pill、短口径、末行 accounting 至少 5 处；「四桶合计/fork」在 Token 构成脚注、短口径、口径 note、accounting、页脚至少 4 处。实际 DOM 文本未自动计数，若有出入以源码/截图为准。

**假设/未验证（[待实测]）**
- 真实 DSH 外壳 420/720 的浅/深观感与高度（本次未启动真实外壳；截图是 fixture fallback）。
- Windows/macOS 上 600/650/660/680 的实际字重映射（未跨平台实测）。
- 宿主 `--dsh-content-font-size` 与插件是否应联动的最终决策（若做，需 10/14/22 三档实测）。
- 新 hero/卡片方案的目标高度数值（我给的 ≤260/≤200/≤320/≤300 是建议阈值，需设计/实现在真实外壳上先测再冻结）。
- axe/读屏/触控目标的实际结果（未运行）。

**我没有做/没有改的**：未修改仓库任何文件；未修改/运行仓库测试；未派子代理；未在真实 DSH 外壳中打开面板。以上“建议”与“判断”已与“实证”分开标注，供主理人决策。
