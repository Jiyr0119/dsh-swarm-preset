# 蜂群编队 v0.10.0 — 产品 / UX 审计与机会规划

- **对象**：`/Users/jonathan/workspaceforme/dsh-swarm-preset`，**v0.9.1**，HEAD `2e584ad`（工作区干净）。
- **范围**：信息架构与文案、真实体验缺口、i18n、可访问性、测试缺口、功能与数据机会、v0.10.0 优先级。**不修改仓库任何文件**；本报告是唯一交付物。
- **方法**：源码逐行核对（`src/client/**`、`src/host/{remote,store,command,tools}.ts`、`src/index.ts`、`test/**`）+ 现有 9 张截图量取 + 0.9.0 交付记录 / README Known limits 的实测数字 + 从 DSH 0.4.0-rc.1 `app.asar` 提取的 `dsh-client-locale` 源码与宿主 CSS/字阶 token（临时提取物已移出共享目录，未改仓库）。**未运行测试、未构建、未起浏览器**；测试数为静态计数。
- **分工**：纯视觉/字号/配色审计与影响面评估由设计线负责（`/tmp/swarm-v10/audit/TYPOGRAPHY.md`、`IMPACT.md`），独立反方评审为 `CHALLENGE.md`；本文只从**结构、内容、交互、i18n、a11y、测试缺口**切入，字阶部分只写“类型系统/宿主 token/重排与测试耦合”，不重复逐项字号测量；与两份报告在结论上交叉核对（卡片高度口径、i18n 延后、axe 范围），分歧处已在文中标注。
- **标记**：【实证】= 仓库/截图/宿主文件可直接复核；【实测】= 来自 0.9.0 交付记录或截图像素量取（量取误差约 ±10 CSS px）；【推断】= 我的判断或估算，不是现状事实。凡“目标值/预计节省/工作量”均为【推断】，需 v0.10 实现后用脚本复测。
- **当前测试基线**：10 files / **275 tests**（静态计数；0.9.0 记录 272，0.9.1 新增 3 项 docs 守卫）；DOM 152；**无 axe、无 Playwright、无浏览器/布局/对比度门禁**（CI 仅 typecheck / test / build+check-build）；真实外壳点击、真实模型 E2E、读屏仍未验证（0.9.0 交付记录 §5/§7）。

---

## 0. 一页结论

### 0.1 四句话

1. **“浮夸 + 搭配不舒服”在结构上的主因是层级被拉平**：默认侧栏 3822 CSS px（720 宽）/ 5744 CSS px（420 宽）里，Hero 之外还有 **3 层重复 KPI**（Hero → 成本面板 → 计划 KPI/约束总览）与 **约 25 行重复口径说明（≈475 CSS px，约 12% 页高）**；每个区块又各带品牌顶边/渐变/光晕，视觉重量平均，用户不知道先看哪里。【实证+实测】
2. **“文字大小没规范”在工程上的根因是绕开了宿主字阶**：插件写了 **179 个 `fontSize:` 数字字面量、12 种字号**（含 11.5 / 12.5 / 13.5 等非宿主刻度），其中 **118 处（66%）是 11–11.5px**；展开 `FONT_META` 等常量后共约 264 处有效引用，**11px 占 146 处（55%）、11–11.5px 占 200 处（76%）**（与 TYPOGRAPHY.md 一致）；而 DSH 宿主已有 11/12/13/14/16/18/20/24 字阶 token 与 `--ds-font-family-code`，插件一个都没用；mono 栈还在 4 处硬编码 `monospace` 尾巴。【实证】
3. **v0.9 的两个招牌（会话成本、交付回执）埋得太深**：720 宽下成本面板从 y≈1509 开始、回执从 y≈2457 开始；420 宽下分别约 y≈2240 / y≈3770（**近 5 屏**）。首屏只能看到 Hero + 编队图上半部；Hero 的 4 个摘要数字掩盖了这一点，但细节必须穿过长图 + 注释 + 时间线才能到达。【实测】
4. **“太浮夸”和“诚实口径/可访问性”存在真实张力**：口径声明不能删光，状态图例也不能为压卡片高度而单纯隐藏（会变成颜色/形状唯一信号）；v0.10 的正确做法是**分层**（结论常显 / 异常就近徽标 / 口径集中在一次折叠或 ⓘ），而不是删减或隐藏。【判断，附必须保留清单】

### 0.2 v0.10.0 Must（6 条，详见 §7）

| # | Must | 直接回应 | 核心验收（可测） |
| --- | --- | --- | --- |
| M1 | **口径分层与去重**（三级信息分层；1 份 Token 口径；保留 §2.2 的 8 类不可删声明；旧 Host 1 条横幅） | 太浮夸/搭配不舒服、首屏过长 | 默认夹具中「非计费」≤2、「四桶合计」≤1、「fork」≤2、「不按 0 计/不计入合计」≤2、「只读」≤2、「旧 Host」≤1（legacy 夹具）；口径全文仍可在 1 次展开内读到 |
| M2 | **信息架构收缩与默认折叠**（删 KPI strip + 约束总览；计划与约束合并默认折叠；时间线 >4 行默认折叠；计划详情去掉重复 StageFlow；修正空态/旧态/文案） | 首屏信息过载、侧栏过长、计划层默认折叠更多 | 720 宽 6 节点默认总高 ≤3000（现 3822）；420 宽 ≤4600（现 5744）；回执顶 ≤1800 / ≤3000；成本顶 ≤1400 / ≤2000；32 节点 420 默认 ≤5800（现 7394）；375/420/560/600/720 无横滚 |
| M3 | **字阶规范与 CJK 可读性**（与设计线联合；落实 TYPOGRAPHY.md：**6 档 12/13/14/16/20/28、3 档字重 400/500/600、行高 1.6/1.5/1.45/1.4/1.3/1.15；11px 退役**；字体/等宽接宿主 token；对比度 ≥4.5 不回退） | 文字大小没规范、搭配不舒服、可读性 | 字阶映射表 + 真实计算样式校验；白名单外无可见文本 <12；正文 13/1.6、辅助 12/1.6；多行中文说明行高 1.6；浅/深/fallback/hero/旧 Host 0 处 <4.5；`smallestFontSize` 假通过修复 |
| M4 | **会话卡收口（≤360）与窄栏可读**（修 container query 被内联 `display` 覆盖；一行文本状态摘要替代 4 项图例；闸门+验收一行；合并预算与提示并修语义；修 `+N 未展开`） | 卡片高度 369/410 的限制、4 泳道阅读性 | 340 宽裸卡 ≤360、含宿主壳 ≤420；300 宽裸卡 ≤360（现 410）；4 阶段 build/ops 在 300/320/340/360 无溢出；四种状态仍有文本；预算数字只出现 1 次 |
| M5 | **刷新/陈旧/暂停感知与「未知」诚实性**（最后读取时间 vs 观察时间 vs 方向更新时间；顶部陈旧/失败条；手动刷新；隐藏暂停提示；Hero 可见「N 未知」；错误码本地化） | 状态刷新与「最后更新时间/暂停」感知、状态未知口径 | 成功显示「更新于 T」；失败显示顶部「刷新失败 · 上次成功 T」并保留数据；恢复后清除；hidden 暂停、visible 立即刷新；unknown>0 时 Hero 显示「N 未知」且不再只有「运行中 0」；中英文错误均可读 |
| M6 | **可访问性底线与守卫**（Token 构成成员图例移出 `role=img`；时间线去重；根节点 `lang`；标题层级；focus/target；jsdom axe + VoiceOver 清单；修复 `smallestFontSize` 假通过） | 可访问性与测试空白 | axe-core（jsdom 结构）0 critical/serious；Token 成员可被读屏获取；时间线每行只读一次；`lang` 正确；4 类控件 focus-visible 实测；`summary`/按钮 target ≥24px；VO 清单完成；对比度基线不回归（Playwright 自动对比度归 S2） |

> 如果下一轮只做 3 件事（§8）：**① 降噪 + IA 折叠（M1+M2）→ ② 字阶规范 + 卡片收口（M3+M4）→ ③ 状态/未知诚实性 + a11y 底线（M5+M6）**。i18n 只做外壳与错误（Should），全量 i18n 延后到 v0.11；Playwright/对比度/真实外壳 harness、复制导出、Mission Deck 入口为 Should/Could（与 CHALLENGE.md 的“最小高价值范围”取舍一致）。

### 0.3 最大风险

**为达标（高度/去重/≤360）而删掉或藏起必要的诚实口径、状态文本或图例，造成“非计费/—≠0/自报/覆盖≠通过/未知”语义回退与可访问性回退。** 其次是范围风险：v0.10 同时启动全量 i18n（480 条中文串、约 300+ key、5 个纯模型返回展示句、~1050 行 DOM 断言含中文）会与降噪/字阶/卡片重排叠加，测试与布局返工失控。缓解：先冻结文案 → 再翻译（v0.11）；把“必须保留口径清单 + 短语计数门槛 + 对比度/axe 门禁”写进验收（§2.2、§5.2、§7）。

---

## 1. 审计基线：页面高度与区块位置（实证 + 实测）

### 1.1 截图与尺寸

| 截图 | 文件尺寸 | CSS 视口 | 说明 |
| --- | --- | --- | --- |
| `sidebar-formation.png` | 1440×7644 | 720×3822 | 6 节点 fixture，默认状态（计划层折叠） |
| `sidebar-narrow.png` | 840×11488 | 420×5744 | 同上，420 宽（窄布局） |
| `sidebar-plan-expanded.png` | 1440×9490 | 720×4745 | 展开「计划层详情」 |
| `sidebar-execution-expanded.png` | 1440×8890 | 720×4445 | 展开「已归位席位执行明细」 |
| `legacy-host-fallback.png` | 1440×4576 | 720×2288 | 旧 Host（无 agentNodes/成本/回执） |
| `session-panel-summary.png` / `session-panel-card-360.png` | 840×1048 | 420×524 容器 | 340 宽卡（截图内整卡约 470 高；0.9 记录裸卡 369、含宿主壳 ≈429，口径差异见 §3.3） |
| `formation-overview.png` / `mode-selector.png` | 1440×4900 / 820×1076 | — | 总览裁切 / 真实外壳模式下拉 |

> 0.9.0 记录的 32 节点实测（README Known limits、交付记录 §4）：**420 宽默认 7394 / 展开 13458，overview 5267**；**720 宽默认 4631 / 展开 7992**；v0.8 同口径 420 overview ≈9942 → 0.9 默认 5267（−47%）。折叠已有效，但**默认仍接近 4 屏（420）**。

### 1.2 默认侧栏区块位置（720 宽，CSS px；0.9.0 记录 + 截图复核）

| 区块 | y 范围（CSS） | 高度 | 备注 |
| --- | --- | --- | --- |
| Hero | 0–279.7 | 280 | 4 个 KPI + 还差 + 品牌行 + 2 行描述 |
| 编队总览 | 279.7–2445.4 | 2166 | 占默认页高 57% |
| ├ 编队网络 | ≈300–930 | 630 | 4 泳道 + 领队 + 图例 |
| ├ 机动/未归位 | 930.5–1158.5 | 228 | 4 张成员卡 |
| ├ 图注释（4 条） | ≈1180–1255 | 75 | 口径/继承/截断/计数基准 |
| ├ Token 构成 | ≈1255–1495 | 240 | 条 + 6 chips + 图例 + 3 条注释 |
| ├ 会话成本 | 1508.9–1875.2 | 366 | 3 列 + 覆盖 + 2 条 notes + 2 条脚注 |
| ├ 舰队时间线 | ≈1880–2360 | 480 | 6 行 + 4 条 note + 2 行 caption |
| 交付回执 | 2457.4–3082.2 | 625 | 6 验收项 + 独立验证 + 2 缺口 + 页脚/脚注 |
| 计划 KPI | 3094.2–3165 | 71 | 4 格，与 Hero/约束总览/模式要求重复 |
| 约束与交付 | 3177–3605.8 | 429 | 约束总览 185 + 4 卡 320，与 KPI 重复 |
| 折叠区（计划详情/执行明细） | 3606–3711 | 105 | 默认两条 summary |
| 页脚（主理人指引/切换提示/边界/数据来源） | 3711–3822 | 111 | 常显 2 段边界说明 + 1 条切换提示 |

**420 宽实测（截图量取）**：总高 5744；成本面板顶部 ≈2240；回执顶部 ≈3770；页脚 ≈5560 后。较 720 高 +50%（hero 370、网络纵排、注释换行更多）。

### 1.3 首屏结论

- 720×800 视口：首屏 = Hero（280）+ 编队图上半部（约 520）。**成本面板在 1.9 屏、回执在 3.1 屏、约束在 4.0 屏**。
- 420×800 视口：首屏 = Hero（约 370）+ 领队与第 1 个阶段卡。**成本在 2.8 屏、回执在 4.7 屏**。
- 缓解项：Hero 已给出 运行中 / 已归位 / 总 Token / 验收覆盖 四个结论与「还差」，所以“关键数字”不在首屏的说法不成立；但**成本拆分、回执明细、口径**需要长距离滚动，且途中反复读到同一批数字与说明。这是“信息过载 + 过长”的真实体感来源。【判断】

---

## 2. 信息架构与文案审计

### 2.1 信息分层原则（建议作为 v0.10 的文案决策规则）

| 层级 | 内容 | 呈现 | 例子 |
| --- | --- | --- | --- |
| L0 结论 | 用户最先要回答的问题 | 常显，不过度折叠 | Hero 4 KPI、「还差 N 项」、网络、成本总 Token、回执覆盖与验收项 |
| L1 影响解读的异常/限定 | 不读会误读的限定 | **就近**内联徽标/一行提示，或显眼横幅 | 非计费、含继承（可能重复）、Token 未知 N、未入图 N、目录部分可读、主理人自报/非自动验收、读取失败/旧 Host |
| L2 定义/来源/边界 | 口径全文、数据来源、只读与无 Stop、提示词约束、时间线算法 | **集中一处**：一个「数据与口径」折叠 + 面板内 ⓘ；默认收起，aria 关联 | 四桶/缓存读/fork 重复/不含主理人/不伪造 0；agentNodes 来源；阶段进度不显示；模式锁定 |

结论：**L1 不能全塞进 L2**（否则诚实性回退）；**L2 不应在多个面板重复常显**（当前正是如此）。本轮所有“合并/折叠/tooltip”都按这一原则落位。

### 2.2 口径声明重复计数（默认 6 节点夹具，720 宽；截图位置按 2× 原图像素）

> 计数为**可见文本**（不含 aria/隐藏列表/折叠内容）；源码行号是渲染来源；截图 y 为 `sidebar-formation.png` 原图 y 的**大致定位（±100px，用于在 2× 原图中查找；不用于像素断言）**。

| 口径 / 声明 | 可见次数 | 位置（file:line → 截图 y） | 建议 |
| --- | ---: | --- | --- |
| **非计费** | **7** | ① `HeroBand.tsx:200`（y≈310）② 图 notes：`formationGraphModel.ts:449` 渲染常量 `:55`（`FormationGraph.tsx:1030-1034`，y≈2135）③ Token 构成 notes：`formationGraphModel.ts:1604` 同常量（y≈2780）④ `CostConsole.tsx:243` 标题 chip（y≈3040）⑤ `CostConsole.tsx:244`（常量 `costModel.ts:22`，y≈3045）⑥ `CostConsole.tsx:372`（常量 `costModel.ts:26`，y≈3740）⑦ `formationGraphModel.ts:1142` 时间线 caption（`FormationGraph.tsx:1336`，y≈4690） | 保留 Hero 1 处 + 成本标题 1 处；其余并入唯一口径 |
| **四桶合计** | **6** | ② 图 notes（y≈2135）③ Token 构成 notes（y≈2780）⑤ 成本标题右注（`CostConsole.tsx:244`，y≈3045）⑥ 口径脚注 `costModel.ts:24` 经 `CostConsole.tsx:369`（y≈3690）⑦ 会计脚注 `costModel.ts:26` 经 `CostConsole.tsx:372`（y≈3740）⑧ 时间线 caption（y≈4690） | 仅保留在唯一口径（折叠）中；常显 0 |
| **fork 继承可能重复** | **6**（另“含继承/可能重复”类合计 12 处） | 同四桶的 6 处；另 `formationGraphModel.ts:420`（y≈2160）、“含继承 1 人（合计可能重复）”chip（y≈2680）、legend“含继承”（y≈2620）、Token 注释（y≈2790）、时间线“继承上下文”徽标（y≈4350）、时间线注释（y≈4560） | 保留：成本/Token 的一行内联「含继承 N 人（可能重复）」+ 口径 1 句 + 成员徽标；删 4 处 note/caption |
| **只读** | **5** | `FormationPanel.tsx:747` 区块 aside（y≈620），“连线 = 归属 · 只读” `FormationGraph.tsx:931`（y≈640），“共享时间轴 · 只读” `FormationGraph.tsx:1271`（y≈3900），“只读聚合…数据只读…” `FormationPanel.tsx:673/894`（y≈7400） | 保留：区块 aside 1 处 + 一句“实时成员/停止看官方「子智能体」”；其余入数据来源折叠 |
| **不显示 0 / 不按 0 计 / 不计入 / 未计入 / 不伪造 0** | **8**（正常态；降级态另有 20+ 条件串） | `FormationGraph.tsx:1500`（未知 chip，y≈2580）；`formationGraphModel.ts:1599` 注释（y≈2720）；`CostConsole.tsx:292` 覆盖行（y≈3510）；`costModel.ts:242/243` 两条 notes（y≈3625/3660）；`CostConsole.tsx:372`“缺失显示 —，不伪造 0”（y≈3740）；`formationGraphModel.ts:441` 与 `:1256` 两处“另有 2 个未入图”（y≈2100/4435） | 正常态：内联「Token 未知 1」「未入图 2」+ 口径里 1 句「— = 不可用，不按 0 计」；降级态：1 条 `—` 图例 + 数据提示；删重复句 |
| **状态未知** | 3（图例 + ext-checker 机动卡 + 时间线行；aria 另 4） | `FormationGraph.tsx:921`（y≈640）；`FormationGraph.tsx:656`（机动卡，y≈1670）；时间线行（y≈4300） | 保留图例 1 处 + 成员行状态；**Hero 补可见「N 未知」**（见 §2.5） |
| **主理人自报 + 证据 · 非自动验收 / 非自动验收 / 覆盖≠通过** | 5–6（其中精确「非自动验收」3 处） | 回执徽标 `ReceiptCard.tsx:139-162`（y≈4970）；图例“覆盖≠通过” `:205`（y≈5080）；回执页脚 `:271`（y≈6060）；回执脚注 `:276-278`（y≈6120）；计划闸门 meta“不自动验收” `FormationPanel.tsx:788`（y≈6520）；模式要求 meta“不是平台门禁” `:791`（y≈6520） | 保留回执徽标 1 处 + 脚注 1 处；删页脚重复；图例“覆盖≠通过”与脚注二选一（建议留图例一行，脚注只保留“未验证不推断通过”） |
| **提示词建议 / 非硬并发 / 提示词约束** | 3–4 | 成本对比句 `costModel.ts:122`（y≈3440）；KPI note `FormationPanel.tsx:772`（y≈6300）；约束卡 meta `:788`（y≈6520）；`planModel.ts:190` 预算说明（折叠） | 保留：计划与约束折叠摘要里 1 处（“提示词约束，不阻断、不自动验收；预算为建议，非硬并发”）+ 成本对比句保留“非硬并发”短句；删 KPI note |
| **模式锁定 / 方向可切换** | 2 | 模式要求卡 `FormationPanel.tsx:802`（y≈6830）；页脚 `:893`（y≈7370） | 保留 1 处（模式要求或方向 pill tooltip）；页脚移入数据/帮助折叠 |
| **模式预算数字（6–8 / 8–12 / 16）** | 4（展开另 1） | 成本对比 `costModel.ts:122`（y≈3440）；KPI 2 格 `FormationPanel.tsx:771-772`（y≈6260）；模式要求描述（y≈6760）；折叠预算说明；卡片 2 处（见 §2.4） | 保留成本对比 1 处 + 计划折叠摘要 1 处；删 KPI 重复 |
| **Host 容量 vs 模式预算** | 4 | 成本列标题 `CostConsole.tsx:342`（y≈3150）；刻度图例“Host 容量 8” `:196`（y≈3430）；对比句“Host 并发 3/8” `costModel.ts:122`（y≈3440）；卡片“并发 1/8” `CostConsole.tsx:414`（与预算行同屏）；折叠预算说明 `planModel.ts:190` | 保留 1 个列标题 + 1 句对比（“Host 容量是硬上限；模式预算/上限是提示词建议，非硬并发”）；图例与预算句合并；卡片“并发 1/8”保留（1 处） |
| **不显示阶段进度/完成度** | 2（另折叠区 2） | 时间线 caption `formationGraphModel.ts:1142`（y≈4690）；页脚 HONEST `FormationPanel.tsx:673/894`（y≈7490）；折叠计划图例“不表示进度” `FormationPanel.tsx:846`；折叠旧聚合 `executionModel.ts:432` | 保留 1 处主视图短句（“只读 · 不显示阶段进度/完成度 · 无 Stop/控制”）+ 数据来源折叠内完整句；删页脚/图例重复 |
| **验收 强制** | 3（另 meter「强制（3/3 级）」1） | KPI `FormationPanel.tsx:773`（y≈6260）；约束总览 `PlanCharts.tsx:660`（y≈6410）；模式要求正文 `FormationPanel.tsx:793`（y≈6580）；`VerificationMeter`（`PlanCharts.tsx:765-790`） | 删 KPI 与约束总览；保留模式要求 1 处 + 计划折叠摘要 1 处 |
| **闸门 3 项 / 写域 W3·R2 / 交付 3 项** | 各 2 | 约束总览 `PlanCharts.tsx:647/678/699`（y≈6400–6460）；卡片标题 `FormationPanel.tsx:788/805/808`（y≈6520 起） | 删约束总览；计数进卡片标题（交付物补计数），写域补 W/R 计数 |
| **旧 Host（旧态）** | **6**（另执行区“不显示 0”1） | Hero 回执 note `HeroBand.tsx:135`；Hero 次行 `:241`；总览 fallback `FormationPanel.tsx:759`；图 notes `formationGraphModel.ts:399-400`；Token 不可用 `FormationGraph.tsx:1405`；时间线不可用 `formationGraphModel.ts:1176`；另执行区“子代理目录不可用…不显示 0” `FormationPanel.tsx:505`（旧态直接展示执行区） | **合并为 1 条横幅**（“旧 Host：仅计划层；成本/回执/编队图不可用，不显示 0”）+ 折叠的“数据与口径”里列明细 |

**必须保留（不可删/不可只藏在折叠里）**——建议作为评审 checklist 与测试断言：

1. Token 合计旁**可见的「非计费」**（或“估算口径”）1 处；成本区域可访问名称含完整会计口径。
2. **一份完整口径**（四桶合计、含缓存读、fork 继承可能重复、总 Token = 主理人 + 已知子代理、缺失显示 —、非计费）可在 1 次展开/ⓘ 内读到；不得只存在于 README。
3. 降级时 **`—` 的语义**（不可用，不按 0 计）可见解释 1 处（就近图例/提示），且 `—` 不被 0 替代。
4. 回执：**主理人自报 + 证据 · 非自动验收** 徽标常显；**「覆盖」≠「通过」** 与 **未验证不推断通过** 各 1 处；`独立验证：待复核` 文案保留。
5. **只读、无 Stop/控制、不显示阶段进度/完成度**：主视图 1 处可见 + 数据来源折叠内完整句；保留“实时成员/停止看官方「子智能体」分栏”。
6. **提示词约束**（闸门/验收不阻断、不自动验收；预算/上限是提示词建议，非硬并发；Host 容量才是硬并发）在计划折叠摘要或卡片内可见 1 处。
7. **模式创建时锁定、方向可切换** 1 处；**状态未知**图例 + 成员状态；**继承**徽标 + 定义 1 处；**旧 Host** 横幅 1 条。
8. 卡片上：**非自动验收** 与 **自报** 语义（当前 present 行只有“非自动验收”，建议补“自报”）；**子代理/总 Token** 口径区分。

### 2.3 数字口径混乱：六个“人数”各指不同集合（实证）

同一个 6 节点夹具里同时出现：**已派 8**（目录行，`HeroBand.tsx:179` / `CostConsole.tsx:346`）、**编队 6 人**（已入图节点，`formationGraphModel.ts:1027`）、**有读数 5/6**（Token 可读，`FormationGraph.tsx:1491`）、**已归位 2/5**（绑定席，`CostConsole.tsx:347`）、**Token 未知 1 人**（`FormationGraph.tsx:1500`）、**未入图 2 个**（`formationGraphModel.ts:441`）、**运行中 3**（`HeroBand.tsx:177`）。卡片上又是：**编队 2 人 / 已派 2 / 归位 1/5 / 子代理 245.5k / 总 Token 885.5k**（`session-panel-summary.png`）。

问题不在数字，而在**同名不同义**：用户看到“已派 8 / 编队 6 / 有读数 5/6 / 未知 1 / 未入图 2”会怀疑哪一个是错的。【实证+判断】

建议术语表（可作为 v0.10 文案规范 + 数据提示中的“数字口径”表）：

| 现用语 | 实际含义 | 数据源 | 建议可见标签 |
| --- | --- | --- | --- |
| 已派 | 目录行数（含无法识别行、超 32 上限） | `subagentCount` | **已派（目录）** 或 **目录 8 行** |
| 编队 N 人 | 已入图的可识别成员数（≤32） | `agentNodes` 去重 | **已入图 6 人** |
| 有读数 x/y | 能读到 tokens 的成员 | `agentNodes[].tokens` | **Token 有读数 5/6**（保留） |
| 已归位 x/y | 绑定到计划席位的席数 | `seatId` 匹配 | **已归位席 2/5** |
| Token 未知 N | 入图但 tokens 为 null | `null` 字段 | **Token 未知 1 人**（保留，不按 0 计） |
| 未入图 N | 目录有、图中无（超限或不可识别） | `subagentCount - nodes` | **未入图 2 人** |
| 子代理 Token | 已知子代理会话累计 | 子代理投影 | **子代理累计（不含主理人）** |
| 总 Token | 主理人 + 已知子代理 | 成本模型 | **总 Token（含主理人）** |

### 2.4 组件级重复：同一信息画了 2–4 遍（实证）

| 重复组 | 出现位置 | 判断与建议 |
| --- | --- | --- |
| 计划 KPI（模板岗位/派员预算/提示词上限/验收） | `FormationPanel.tsx:766-776`；约束总览 `PlanCharts.tsx:613-735`；4 张约束卡 `FormationPanel.tsx:778-812`；Hero（旧 Host/仅计划时 `HeroBand.tsx:138-169`） | **删 KPI strip + 约束总览**；关键数字并入「计划与约束」折叠摘要；`模板岗位` 已由网络阶段/席位数表达；`验收 强制` 只留模式要求 |
| 阵型 | 编队网络（`FormationGraph.tsx:866-1042`，含每席 R/W、模型、强度、绑定） vs 计划详情里的 StageFlow（`FormationPanel.tsx:826-848`，同样 4 阶段/每席 R/W/模型/绑定） vs 席位表（`:850-869`） | 默认计划详情已折叠（影响小）；展开后是三套同源图（plan-expanded 9490 图 = 4745 CSS，比默认 +923）。建议**计划详情删除 StageFlow**，保留预算图 + 席位表 + 读写/模型构成；网络作为唯一阵型图。若保留 StageFlow，则网络应成为可折叠替代，二选一 |
| 成本面板内部 | 总 Token 大数 + 精确数（`CostConsole.tsx:252-260`）→ 拆分句 `:262-264` → 图例 `:282-291`（同值再列一次）；缓存读：环 `:40-90` → 比值 `:301-303` → 主理人/子代理拆分 `:304-306` → “已含在总 Token 内” `:307` → 缓存条 `:316-324` → 图例 `:325-334`；容量：三数 `:344-354` → 刻度图例 `:180-198` → 对比句 `:356` | 大数/环可保留；**删与图例重复的拆分句和 coverage 行**（覆盖信息移到「数据提示」或口径）；“缓存读已含在总 Token 内”移入口径；容量保留三数 + 刻度（图例可简化为“运行中/预算/已派/Host 容量”各一次） |
| 回执内部 | 顶部 pill “部分覆盖 3/6”（`:116-138`）→ 覆盖图例“已覆盖 3 · 部分覆盖 2 · 未覆盖 1 · 覆盖 3/6（50%）”（`:200-206`）→ Hero “验收覆盖 3/6 / 部分覆盖 3/6” + “还差”（`HeroBand.tsx:205-237`）→ 卡片“回执 部分覆盖 3/6” | Hero/卡片 pill 作为摘要保留；回执内**覆盖率百分比可与图例合并**（“覆盖 3/6 · 50%”），状态 pill 保留；页脚“主理人自报…”与脚注合并（见 §2.2） |
| 卡片内部 | 顶部“编队 2 人”（`FormationGraph.tsx:1630`）与 KPI 已派/运行中（`:1793-1797`）；“预算 6–8 · 复杂 8–12 · 上限 16”（`FormationPanel.tsx:955-958`）紧接 hint“专业模式：复杂 8–12，上限 16；Host 并发 1/8”（`:960-971`）；成本行“并发 1/8”（`CostConsole.tsx:414`） | **hint 几乎纯重复**且没说出它想说的“模板 5 岗低于专业常规区间 6–8”（`planModel.ts:249-254` 返回句缺该分句！）。建议：要么合并为一行“专业模式：5 岗低于常规 6–8（不强制补员）· 预算 6–8/8–12/16 · 并发 1/8”，要么删除 hint；预算只出现一次 |
| 阶段头 | `FormationGraph.tsx:456`“01”+`:464`“阶段 01”+`:461`“并行宽 1”+`:467`“计划 1 席”+ 席卡“未归位” `:547` | 数字与席数重复（并行宽 = 该阶段席数）；建议“01 架构 · 并行宽 1 · 已归位 1/2”或“未归位 2”；删“阶段 01”“计划 N 席” |
| 未归位席提示 | `FormationGraph.tsx:566` 每张未归位席卡都显示“尚未绑定真实 agent；归位后显示在此”（legacy 图 5 席 = 5 次；6 节点夹具 2 席 = 2 次；420 宽各占 2 行） | 改为**全图 1 条**（图例或注释）或 seat 状态只保留“未归位”，tooltip 说明 |
| 页脚 | `SWITCH_HINT` `FormationPanel.tsx:893`（与空态 `:721` 重复）+ `HONEST_BOUNDARY` `:894`（与 aside/图注/回执重复）；`数据来源与口径` 折叠 `:895-902` | 页脚改为一个 `details`“数据来源与边界”，默认收起；主视图只留 1 行“只读 · 无 Stop/控制 · 实时成员看官方「子智能体」”；切换方向提示移入方向 pill title 或折叠内 |

### 2.5 文案与状态缺陷（逐条带证据）

| # | 问题 | 证据 | 建议 |
| --- | --- | --- | --- |
| 1 | **Hero 看不到“状态未知”**：`HeroStat` 的 `detail` 字段在组件里从未渲染或进入 aria（只有 label/value/note），所以 `运行中 0` 可能对应 2 个 unknown 而界面不显示 | `HeroBand.tsx:30, 82-103, 181`；卡片则显示“运行中 0（2 未知）”（`FormationGraph.tsx:1620`） | note 改为“已派 8 · 并发 3/8 · 1 未知”或值显示“3（1 未知）”；删除 dead `detail` 或并入 aria |
| 2 | **`budgetHint` 没说结论**：专业模式 5 岗时卡片显示“专业模式：复杂 8–12，上限 16；Host 并发 1/8”，只是重复预算数字；真正有用的“5 岗低于专业常规区间 6–8（不强制补员）”只在折叠的计划详情里 | `planModel.ts:235-257` vs `:194-202`；`session-panel-summary.png` | 改 hint 文案含“5 岗低于常规 6–8（不强制补员）”，或删除并合并 |
| 3 | **空态自相矛盾**：无成员时机动组显示“无机动成员：所有成员均已归位，或尚未派出额外成员”，同时领队说“当前无子代理 · 仅计划” | `FormationGraph.tsx:706-711`；`formationGraphModel.ts:434, 1025-1027` | execution=empty 且非 ambiguous 时显示“尚无子代理成员；计划席位均未归位” |
| 4 | **错误信息英中混排且不可操作**：`读取编队失败：${error}`，error 来自 remote 的英文技术串（`the swarm formation channel is not available yet` / `the formation snapshot could not be parsed` 等） | `FormationPanel.tsx:1115`；`remote.ts:112-125` | 用 `code`（no-remote/no-session/remote/bad-response/local-error）映射本地化、可操作文案；技术细节放“详情/tooltip” |
| 5 | **折叠打开后仍写“（展开）”** | `FormationPanel.tsx:815, 878, 888, 896`；`sidebar-plan-expanded.png` 顶部“▼ 计划层详情：阵型 / 席位 / 预算（展开）” | 去掉“（展开）”，或按 open 状态切换“展开/收起”；`details` 原生三角已表达状态 |
| 6 | **“旧聚合”是内部术语** | `FormationPanel.tsx:878`“已归位席位执行明细（旧聚合，展开）” | 改为“已归位席位执行明细（旧版聚合，兼容旧 Host）”或直接“已归位席位执行明细”；用户不需要知道聚合版本 |
| 7 | **“+N 未展开”没有展开入口**：卡片成员只显示前 4 个，底部写“+2 未展开”，但卡片内无按钮；`shownMembers` 固定 slice(0,4) | `FormationGraph.tsx:1616-1617, 1829` | 改成“另 2 人见编队总览”或提供可点击展开/滚动到侧栏；不要暗示可展开 |
| 8 | **版本字样写死 v0.9**：Hero 与卡片 hero 各一处；v0.10 会显示错版本 | `HeroBand.tsx:291`；`FormationGraph.tsx:1699`；`data-swarm-v09*` 属性多处 | Hero 版本可从 `package.json` 注入或移除（卡片/侧栏不必展示版本）；v0.10 统一更新 `data-swarm-v10` 或保留兼容选择器（需同步测试） |
| 9 | **卡片 present 回执行缺“自报”**：“回执 部分覆盖 3/6 · 非自动验收”没有“主理人自报”，用户可能把“覆盖”读成验证通过；empty 行则有“主理人自报 + 证据” | `ReceiptCard.tsx:339` vs `:368-382`；`session-panel-summary.png` | present 行改为“回执（自报）部分覆盖 3/6”或保留“主理人自报”短词 |
| 10 | **损坏回执显示为“尚未写”**：磁盘上 malformed receipt 被读成 null → UI 走 empty 态“尚未写交付回执”，掩盖文件损坏 | `src/host/store.ts:110-115, 186-198`；`src/host/remote.ts:632-636`；`receiptModel.ts:52-53, 134-155` | 可选：快照加 `receiptState: 'invalid'` 或 host 写诊断日志；UI 区分“未写/损坏”。属 host 契约小改，放 Should/Could |
| 11 | **已归位席看不到“计划模型 vs 实际模型”的偏差**：已归位席卡只显示真实 `model · effort`（`FormationGraph.tsx:286-322`）；计划模型/强度只在折叠的计划详情表/StageFlow 或未归位席（`:563-566`）出现；用户无法一眼判断主理人是否按计划选了模型/独立模型 | `FormationGraph.tsx:286-322, 557-568`；`FormationPanel.tsx:850-869`；`session-panel-summary.png`（verify-pass 卡只有实际模型，没有“计划：独立模型”） | 席卡在已归位时加一行极短对比（如“计划 独立模型 · 实际 flash”仅在不一致时显示），或在图例/数据提示说明“已归位席显示实际模型，计划配置见计划层”；不要重新引入重复的“计划模型”行 |

### 2.6 建议的 v0.10 侧栏信息架构【推断 + 目标值】

**默认（live）**：

1. **Hero**（≈240–260 CSS；420 宽 ≤340）：版本/品牌行保留（迁移 16 个测试锚点前不改文案）；mode+direction+meta（更新/观察）；阵型标题 + 描述（窄宽可截 2 行）；4 个 KPI（运行中带“N 未知”、已归位、总 Token+非计费、验收覆盖+部分覆盖）；「还差 N 项：…」；数据提示入口（如“1 项提示”）。
2. **编队总览**：header aside“只读 · 官方目录 + 会话投影”；网络（含 1 条未归位说明；机动根 >6 折叠；嵌套树 >3 折叠）；Token 构成（条 + chips + 图例；无注释）；**会话成本**（去重后约 280–300 CSS；口径在标题 ⓘ）；**舰队时间线**（>4 行默认收起为一行 summary：“舰队时间线 · 6 行 · 10:06→10:15”；展开含行 + 2 行内说明 + caption）。
3. **交付回执**：保留摘要/覆盖/验收项/独立验证/缺口；删重复页脚；证据默认全显（验收是核心）；>6 项时只折叠“证据”。
4. **计划与约束**（**默认折叠**）：summary 一行——“模板 5 岗 · 预算 6–8（复杂 8–12）· 上限 16 · 验收 强制 · 闸门 3 项 · 写域 W3/R2 · 交付 3 项 · 提示词约束，不阻断、不自动验收”；展开 = 模式要求 + 闸门 + 写域边界 + 交付物 + 计划 vs 预算 + 席位构成/表/模型策略（**不含 StageFlow**）。
5. **数据来源与边界**（默认折叠）：来源、只读/无 Stop、时间线算法、阶段进度不显示、口径全文、旧 Host 说明、Switch hint；页脚仅一条“只读 · 切换方向 /swarm direction <id>”。
6. 旧 Host：Hero 下 1 条横幅（角色 amber/neutral，不伪造数据）；执行区并入“已归位席位执行明细”默认折叠；其余区块仅计划内容。

**高度估算（6 节点；【推断】，需实测）**：720 默认 3822 → **≈2600–2800**（−27%～−32%）；420 默认 5744 → **≈4000–4300**；回执顶部 720 2457→**≈1600–1750**，420 3770→**≈2700–3000**；成本顶部 720 1509→**≈1350–1400**，420 2240→**≈1950–2050**。32 节点 420 默认 7394 → **≈5600–5900**（再叠加嵌套树/机动组折叠后更低）。节省来自：删/折注释与口径 ~350–400、时间线默认折叠 ~480–600（420 更多）、KPI+约束总览 ~250、页脚/回执重复 ~60–80；420 下注释换行放大节省。

---

## 3. 真实体验缺口

### 3.1 首屏与长度

见 §1.2/§1.3：**默认视图里约 25 行、≈475 CSS px 是解释性文字**（图注释 5 行 + Token 注释 3 行 + 成本 notes/脚注 6 行 + 时间线 notes/caption 6 行 + 回执页脚/脚注 2 行 + 页脚 3 行），约占默认页高 12%。【实测+估算】加上 KPI/约束总览 250px 的重复，**约 700 CSS px（18%）可在不丢信息的前提下收回**。这正是“浮夸/搭配不舒服”在结构层的可操作部分；视觉层的渐变/光晕/极光由设计线处理，本文不重复。

### 3.2 4 泳道与窄栏阅读性（纠正一个常见误读）

- **侧栏 420 宽并不会出现 4 泳道**：`FORMATION_GRAPH_WIDE_MIN_WIDTH = 560`（`formationGraphModel.ts:51`），实测容器宽 = 视口 − 28（根 padding），所以 **视口 <588 就切窄布局纵排**；`sidebar-narrow.png`（420）正是纵排。真正的 4 列只出现在 ≥588 视口。【实证】
- **会话卡无论 300–360 宽，都固定渲染 N 列迷你泳道**：宿主 `dsh-client-ui-session-panel` 的 `.panel` 宽度 `clamp(300px, …, 360px)`（宿主 CSS `host-session-panel.css:68-71`；本次从 app.asar 提取核对）；`MiniFormationGraph` 用 `gridTemplateColumns: repeat(stages.length, minmax(0,1fr))`（`FormationGraph.tsx:1719-1726`）。4 阶段方向（build/ops）在 300 宽时每列约 **63px**（300 − 卡片内边距 16 − 间距 15，除 4）；阶段名 4 个中文字 + 编号约 59px，**贴边但可容纳**；英文名或 5 字阶段名必换行/拥挤，卡片会增高。【实证+推断】
  - 结论：卡片“4 泳道”在 300 宽可读性已到边界；若 v0.10 做 i18n 或加长阶段名，300 宽 4 列会先坏。
- **560–680 的“宽布局”门槛偏低**：视口 600 时容器宽 572，4 列每列 ≈131px，阶段内宽 ≈115px，席卡内容宽 ≈91px；`deepseek/deepseek-v4.1-flash`（28 字符，11px mono ≈185px）要折 **3 行**（720 宽实测 2 行，截图可见）。建议把 `FORMATION_GRAPH_WIDE_MIN_WIDTH` 提到 **660–680**，或在 560–680 用 2×2 网格；至少补 560/600/640 的布局断言。【推断，基于宽度计算 + 720 截图】
- **卡片 4 KPI 固定 4 列**（`FormationGraph.tsx:1791`）：300 宽每格 ≈64px；“运行中 3（2 未知）”会折 2–3 行，推高卡片。可改为 2×2 或把“未知”从 KPI 移到 lead note（lead note 已有“编队 N 人 · 运行中 X（Y 未知）”，KPI 可去重）。
- **移动端/触屏**：宿主支持 `pointer: coarse`；卡片与折叠按钮无 hover 依赖的**可点按**信息：`title` 提示在触屏不显示；状态图例依赖 `@container` 隐藏（当前因 bug 未生效）；`summary` 高约 18px、按钮 32px（触屏推荐 ≥40–44）。见 §3.6。
- **嵌套成员树无折叠**：`NestedAgentTree`（`FormationGraph.tsx:366-392`）总是全展开；32 节点长尾下，每个机动根的嵌套子成员都会撑高（0.9 只折了前 6 个根，根内子成员全显）。建议 >3 个子成员折叠。

### 3.3 会话卡高度（已知 369/410 的真实根因与解法）

- 现状数字【实测/0.9.0 + 截图 + CHALLENGE.md】：裸面板 **340 宽 = 369px、300 宽 = 410px**（这是**裸内容**，不是用户看到的整卡）；含宿主壳按 0.9 记录 340 ≈ **429px**、360 ≈ 491px；按截图整卡量取约 **470–490 CSS px**（口径差异：是否含宿主 section 标题行/外边距）；用户实际感知接近 470–490。0.9 目标曾为 ≤360，未达成（README Known limits 记录为“冻结的取舍”）。
- 根因【实证】：`theme.tsx:202-207` 的 `@container (max-width:361px){ [data-mini-legend]{display:none} }` 与 `(max-width:319px){ [data-chips="gates"]{display:none} }` 被元素**内联** `display:'flex'` 覆盖：`FormationGraph.tsx:1773`（mini legend）与 `FormationPanel.tsx:977`（gates）。所以 300–360 宽时图例与闸门芯片从未真正隐藏，卡片维持 369/410。
- 0.9 实测：给这两条规则加 `!important` 可降到 **340→348 / 300→338**（均 ≤360），但会隐藏状态图例与 300 宽闸门 chips → **颜色/形状成为唯一信号**、触屏/键盘不可读。【0.9.0 记录 + 实证】
- 建议（不靠隐藏来压高）：
  1. 把 4 项图例（运行中/未运行/状态未知/未归位）换成**一行文本状态摘要**：`运行 2 · 未运行 1 · 未知 0 · 未归位 2`（约 180px，可换行 2 行但比 4 项图例+padding 短），既保留文字信号又可读；形状图例只在图内 tooltip/侧栏展开。
  2. 闸门 + 验收并成一行：`闸门 3 · 验收 强制`（+ 可展开/见侧栏）；不是隐藏，而是压缩。
  3. 合并预算行与 hint（修正语义，见 §2.5 #2）；删“另 N 人见编队总览”式废话。
  4. 4 阶段时 KPI 改 2×2 或减为 3 格（已派/归位/子代理）+ lead note 承担运行中/未知。
  5. 目标：**340 宽裸卡 ≤360、含壳 ≤420；300 宽裸卡 ≤360；360 宽 ≤380/含壳 ≤440**；且四态信息以文本形式在 300 宽仍可见；4 阶段 300/320/340/360 无溢出、无截断（长名 20 字符、模型名 40 字符夹具）。【推断目标，需实测】
- 注意：`+N 未展开` 在卡片当前不可展开（§2.5 #7），压高时应顺手改成“见编队”或做真正可展开。

### 3.4 空态、加载、错误、旧 Host 降级

| 状态 | 现状 | 问题 | 建议 |
| --- | --- | --- | --- |
| 加载（侧栏） | 仅一行“正在读取蜂群编队…”（`FormationPanel.tsx:991-993`） | 从 0 到 3800px 的布局跳变；无骨架/无最小高度；与“首屏”体验冲突 | 加轻量骨架（Hero 块 + 2 个卡片轮廓，`aria-busy`/保留 `role=status` 文本）；骨架高度接近真实首屏，避免 CLS |
| 加载（卡片） | 返回 null（`:1100-1104`） | 非蜂群会话不闪烁是合理取舍；但蜂群会话卡片会晚出现、顶开面板 | 可接受；若做，仅在已知会话为 swarm 时显示 1 行“读取编队…”；不要对所有会话显示骨架 |
| 错误（首次） | 顶部 `role=alert` “读取编队失败：<英文技术串>” + 重试（`:1114-1116`） | 英中混排、不可操作；无法区分“插件未挂载/会话无权限/快照损坏” | 按 `code` 映射 5 类可操作中文/英文文案；技术细节放 details；保留重试（`aria-label` 说明重试对象） |
| 刷新失败（已有数据） | 保留旧数据；错误条渲染在**整页最底部**（`:905`）/卡片底部（`:984`）；文案“刷新失败，显示上次读取。” | 侧栏用户看不到（在 3800px 底部）；无“上次成功时间”，无法判断有多旧 | 错误条移到 Hero 下/页首**粘性**位置；文案“刷新失败 · 显示 10:15 的数据”；保留重试；≥3 次失败可提示“自动重试中” |
| 未选方向 | 标题 + 说明 + 6 个方向 Badge + 切换/来源脚注（`:698-725`） | 基本合格；方向 Badge 不可点、用户仍需手输命令 | 保持只读；可加“复制 /swarm direction build”（Could）；脚注折叠 |
| 非蜂群会话 | “当前会话不是蜂群模式”+ 说明（`:684-697`） | 合格；卡片隐藏 | 保持 |
| 旧 Host（无 agentNodes/成本/回执） | 6 条分散的“旧 Host/不可用/不显示 0”；执行态直接展开（不折叠）；Hero 与 KPI、模式要求三处重复计划数字 | 信息不丢但像“报错页”；且执行区常显增加约 600px（legacy 页高 2288） | 1 条横幅 + 计划 KPI 并入折叠 + 执行明细默认折叠；后续按“降级矩阵”统一生成提示 |
| 目录部分可读 | 执行态一行 note + 图 notes + 可能“不显示 0”；正常态也常显口径 | 异常被淹没在口径里 | 归入“数据提示（N）”徽标 + 图例“部分可读”chip；严重级别见 §2.1 |
| 回执空态 | 回执卡“尚未写交付回执”+ 说明 + 脚注；Hero 另有一句；卡片一行 | 合格，但 Hero + 回执 + 卡片三处都讲同一件事 | 保留回执卡空态；Hero 仅“尚未写回执 · 非自动验收”短句；卡片一行；脚注入数据与口径 |
| 回执损坏 | 读成 null → 显示“尚未写”（§2.5 #10） | 误导（文件在但坏） | 可选：`receiptState:'invalid'` + 文案“回执无法读取，请重新生成” |

### 3.5 长文本 / 长模型名 / 长成员名（总体稳健，残留风险在 4 列与英文）

- **已做对**（证据）：成员名/角色名/模型名普遍 `wordBreak: break-word` + `overflowWrap: anywhere`（`FormationGraph.tsx:349, 308-318, 554-555` 等）；阶段流 SVG 用 `wrapSvgText` 永不截断、按 `/ - · ,` 断行（`planModel.ts:653-720, 947`）；Hero 标题/描述 anywhere（`HeroBand.tsx:346-347`）；回执验收项/证据/摘要 anywhere + `pre-wrap`（`ReceiptCard.tsx:178, 310, 314`）；卡片成员名 `maxWidth:104` 省略 + title 全文（`FormationGraph.tsx:1581-1584`）；表格 `wordBreak: break-word`；0.9 的 32 节点长名实测无横滚（420/720）。【实证】
- **残留风险**：
  1. 卡片 4 列 mini（§3.2）：英文/5 字阶段名最先坏；300 宽 4 阶段仅 ~63px/列。
  2. 成员 chip 省略号 + title：触屏/键盘无法看全文（`FormationGraph.tsx:1563, 1582`）；应让 chip 可聚焦或提供可展开列表。
  3. 560–680 宽布局模型名折 3 行（§3.2）。
  4. `seatId` 使用 `wordBreak: break-all`（`FormationGraph.tsx:555`）会把 `build-integrate` 从中间断开；可改 `overflowWrap:anywhere` 优先按 `- /` 断。
  5. 超长无空格模型名（例如 80+ 字符）未在夹具覆盖；`wrapSvgText` 会按字符切分、高度增长；需要一条 40+/80+ 字符夹具进布局测试。
  6. 长英文 i18n 文案会显著拉高所有区域（见 §4.4）。

### 3.6 键盘、折叠状态记忆、复制/导出

- **键盘**：原生 `button` / `summary` / `details`（共 12 处）无 `onKeyDown`/`tabIndex` 自造键盘逻辑，这是正确做法；`aria-expanded`/`aria-controls` 完整（`FormationGraph.tsx:1014-1015, 1282-1283`）；`role="alert"`/`role="status"` 存在；`focus-visible` 规则在 `theme.tsx:160-165`。**缺口**：无真实浏览器键盘遍历测试；`focusRing` 导出 `outline:'none'`（`theme.tsx:118-120`）是未使用的危险 API（应删）；折叠按钮 32px、summary ≈18px（触屏/移动不舒适）；卡片内只有 1 个焦点目标（打开编队），成员/点/时间线行只能靠 `title` 悬停；`title` 在触屏不可用（`FormationGraph.tsx:1474, 1563, 1761` 等）。
- **折叠状态记忆**：`details` 是原生非受控；侧栏 tab 注册带 `keepMounted: true`（`src/client/index.tsx:217`），切 tab 保留滚动与展开；页面刷新/关闭再开丢失；`mobileExpanded`/`timelineExpanded` 在组件卸载后重置；卡片无折叠状态。**结论**：主要场景（切 tab）已满足；刷新记忆价值低 → Could（`sessionStorage` 存两个 details + 两个 fold；按 sessionId 键；注意 `keepMounted` 与存储同步）。
- **复制/导出**：全仓库无 `clipboard`/`Blob`/`download`（grep 0 命中）。当前只能手选或截图。机会见 §6（Should：复制 Markdown 摘要；Could：导出快照 JSON/回执）。需警惕复制内容含成员名/模型/Token，不应含 sessionId/本地路径；确认用 `aria-live` 提示“已复制”。
- **折叠按钮可达性**：`mobile` 折叠按钮放在图外（正确，`role=img` 外）；时间线折叠按钮在头部（在 `role=group` 外）；`aria-controls` 指向的 `div` 存在；折叠时被隐藏的成员只存在于隐藏可读列表（网络）/不存在（时间线被折叠行仍在隐藏可读列表）——修复时间线重复时需保留“折叠时完整数据仍可读”。【实证】

### 3.7 状态刷新、最后更新时间与“暂停”感知

**现状三个时间语义混用**：

| 时间 | 来源 | 显示位置 | 问题 |
| --- | --- | --- | --- |
| 方向更新时间 `snapshot.updatedAt` | 写方向 journal 的时间（`src/host/store.ts:291`） | 侧栏 Hero “用户选择 · 12/30 10:00”（`HeroBand.tsx:245, 339`）；卡片仅 title/sr-only（`FormationPanel.tsx:921-933`） | 不是数据刷新时间；在 Hero 最显眼处，易被读成“最后更新” |
| 观察时间 `runtimeObservedAt` | Host 每轮读目录/投影的时间（`src/host/remote.ts:574, 652`） | 卡片“观察 10:15”（`FormationGraph.tsx:1702-1704`）；侧栏折叠执行区的“观察时间”（`FormationPanel.tsx:547`）；时间线轴尾 | 侧栏默认视图中**不显示**；只有卡片显示 |
| 客户端读取时间 | 2.5s 轮询成功时刻（`FormationPanel.tsx:1054-1067`） | **不存在** | 无“更新于”，无陈旧判断 |

**其他缺口**：轮询每 2.5s；`document.visibilityState === 'hidden'` 时暂停、可见立即读（`:1055-1060`），但 UI 无“已暂停/自动刷新”提示；无手动刷新按钮（只有出错时的“重试”）；失败时保留旧快照且错误条在底部；无失败次数/退避；侧栏与卡片各自轮询（README：无跨面板共享），两面板都开时读次数翻倍；`setInterval` 在上次未返回时跳过（正确）。

**建议（M5）**：
- 在 Hero meta 与卡片头部统一显示：**“更新于 HH:MM:SS”**（客户端成功读取时间）；“观察 HH:MM”（Host 观察）；方向时间降级到 tooltip/数据来源（“方向选择于 12/30 10:00”）。
- 失败/陈旧：Hero 下粘性条“刷新失败 · 上次成功 10:15 · 重试”；`document.hidden` 时卡片/侧栏显示小字“已暂停（页面隐藏时）”；恢复后清空。
- 手动「刷新」按钮（`aria-label="刷新编队数据"`；键盘可达）；可同时做一个轻度“自动刷新 2.5s”title。
- 暂停/停止边界：**不新增 Stop/控制**；只做刷新暂停感知（与“只读揭示层”一致）。
- 失败退避：连续失败 3 次后 5s/10s，成功恢复 2.5s；避免错误风暴（可选）。
- 共享轮询（Should/性能）：客户端按 `sessionId` 共享 in-flight + 短 TTL（如 1s）的读缓存/订阅，卡片与侧栏共用一次 Remote 调用；注意快照对象与错误状态同步，避免两面板显示不一致。当前无共享，Host 每 2.5s 可能做两次目录遍历 + 两次 token 读取。【实证+判断】

### 3.8 “状态未知”与计数诚实性

- 卡片：lead note“运行中 1”、KPI“运行中 1”；若存在 unknown，KPI 写成“运行中 0（2 未知）”（`FormationGraph.tsx:1620`），lead note 也带“（N 未知）”（`:1630`）——**卡片是诚实的**。
- 侧栏 Hero：只有“运行中 3”，无 unknown（`HeroBand.tsx:175-182`，dead `detail`）；图例与成员卡有“状态未知”，但首屏 KPI 没有。**这是首屏最可能被误读的数字**（见 §2.5 #1）。
- 其他计数：graph summary 的“状态未知 N”只在 aria（`formationGraphModel.ts:1065`），时间线行有；Token 构成 chips 有 unknown；成本覆盖有“1 个 Token 未知”。
- 建议：Hero note 加未知；`Token 构成` 中“运行中 3 人”是否包含 unknown 要明确（当前 `stats.running` 不含 unknown，但两者并列不说明）；“已归位”与“已派”关系用一句话在数据提示里说明（§2.3 表）。

### 3.9 结构层“浮夸”观察（视觉细节交给设计线）

- 每个区块都自带品牌化装饰：Hero（渐变 + 极光层 + 网格 + 顶边 hairline + 4 个 stat scale，`HeroBand.tsx:262-284`）、卡片 mini hero（`:1675-1696`）、成本顶边 2px 渐变（`CostConsole.tsx:236`）、回执顶边 4px 三色带（`ReceiptCard.tsx:108-112`）、每个阶段列顶边 2px 渐变（`FormationGraph.tsx:596`）、运行席左 3px 渐变 + 光晕 + 脉冲（`:527-535`、`:1076`、`:1175`）、总线流动虚线（`:790-806`）、hover 阴影/发光（`theme.tsx:166-196`）、`.sw-rise` 入场（`:192`）。结构上造成**每个区块视觉重量接近、主次被拉平**：源码中 `gradient` 声明 70 处（linear 53 / radial 8 / repeating 8 / conic 1）、5 组 keyframes/动画（pulse / halo / dash / aurora / rise，`theme.tsx:166-196`），默认视图同时可见约 15+ 处渐变/光晕/顶边（Hero 4 层极光 + 网格 + 顶边、成本顶边、回执顶边、4 个阶段顶边、运行席左条/光晕/脉冲、总线流动等）——这是“浮夸”的工程来源。【实证，具体去留由设计线定】
- 结构建议（非视觉裁决）：保留 Hero 作为唯一深色/品牌面；**其余区块去掉各自的顶边渐变与光晕**，只保留“运行中”一个强调色（或仅剩一条）；把装饰预算集中到 Hero 与“运行中/失败”状态；`min-height`/静态色块替代脉冲；这样即使不动颜色也立刻降一层噪。与设计线 IMPACT.md 的“去/弱化无限动效与彩虹渐变/光晕”方向一致，但需由设计线决定具体值。
- 结构建议：Hero 品牌行“SWARM FORMATION · v0.9 · 蜂群编队 / 编队与执行”与 tab 标题“蜂群编队”重复，且窄宽占 1 行；如保留文案（16 个测试锚点），可把其视觉权重降到 meta 级，或迁移锚点到 `data-*` 后删除英文/版本。**迁移 16 个 `findByText('蜂群编队 / 编队与执行')` 是改动前置条件**（见 IMPACT.md）。

---

## 4. i18n 审计

### 4.1 现状（实证）

- **已双语**：插件列表/详情 `locale/zh.json`、`locale/en.json`（title/description/detail），README 中英，`docs/DETAIL.md` 英文 / `DETAIL.zh.md` 中文；`package.json` exports `./locale/*.json`。0.9.1 新增。
- **仅中文**：面板与卡片全部可见文案、aria、状态/错误前缀；`src/client/index.tsx` 的 tab 标题/引导描述/会话面板 label（`:218, 222-223, 254, 279`）；`src/host/command.ts` 25 条 `/swarm` 输出；`src/host/tools.ts` 13 条工具描述/错误；`src/host/prompt.ts` 13 条提示段（usagePrompt 中文 831 字符）；`src/shared.ts` 10 条（部分为校验/模式文案）。
- **日期/数字**：5 处硬编码 `toLocaleString('zh-CN')`（`FormationPanel.tsx:126`、`HeroBand.tsx:39`、`receiptModel.ts:74`、`FormationGraph.tsx:1351`、`executionModel.ts:323`）；`costModel.ts:261` 用 `en-US` 千分位。
- **`lang`**：根节点无 `lang`（grep 无 `lang=`）；DSH locale 只同步 `<html lang>`，默认英文环境（`FALLBACK_LOCALE='en'`，`dsh-client-locale` 源码）下插件中文会被英文语音引擎朗读——**读屏可访问性问题，不只是 i18n 问题**。【实证】
- **meta 与主体不一致**：英文插件详情说“the panel UI is currently Chinese-only”，所以当前对外是诚实的；但英文用户在英文 UI 里打开插件会看到整块中文，且当前无 `lang="zh-CN"` 兜底。

### 4.2 规模（静态统计；含中文的字符串字面量，去重后）

| 文件 | 字面量 | 其中模板句 | 备注 |
| --- | ---: | ---: | --- |
| `src/client/FormationPanel.tsx` | 60 | 11 | 区块标题、口径常量、空态/错误、卡片预算/闸门 |
| `src/client/FormationGraph.tsx` | 59 | 24 | 网络/时间线/Token 构成/卡片/图例/aria |
| `src/client/formation/HeroBand.tsx` | 41 | 10 | Hero 文案/统计/还差 |
| `src/client/formation/CostConsole.tsx` | 14 | 8 | 成本面板与迷你行 |
| `src/client/formation/ReceiptCard.tsx` | 12 | 5 | 回执与迷你行 |
| `src/client/ExecutionCharts.tsx` | 8 | 4 | 旧聚合图表 |
| `src/client/PlanCharts.tsx` | 7 | 2 | 计划图表/图例 |
| `src/client/index.tsx` | 2 | 0 | tab 标题/描述/label（共 5 处，2 个去重串） |
| `src/client/formationGraphModel.ts` | 108 | 56 | 图/时间线/Token 的 notes、aria、状态文本 |
| `src/client/planModel.ts` | 80 | 50 | 约束/预算/阶段流/图例/aria |
| `src/client/formation/costModel.ts` | 32 | 18 | 口径、notes、对比句、降级原因 |
| `src/client/formation/executionModel.ts` | 31 | 15 | 旧聚合时间线/容量/状态 |
| `src/client/formation/receiptModel.ts` | 26 | 11 | 回执状态/空态/脚注/aria |
| **客户端合计** | **480** | **214** | 去重后；跨文件重复短标签（运行中/未运行/状态未知/未归位/只读等）未合并 |
| `src/host/command.ts` | 25 | — | `/swarm` 输出（若本地化命令输出） |
| `src/host/tools.ts` | 13 | — | 工具描述/错误（通常保持英文/中文单语给模型） |
| `src/host/prompt.ts` | 13 | — | 提示段；当前中文（uses 831 字符） |
| `src/shared.ts` | 10 | — | `/swarm` 状态展示文本（与 command.ts 同属命令输出） |

**折算**：全量面板本地化约 **300–350 个消息 key**（模板句各 1 key，短标签跨文件合并；若逐字面量不做合并则 ~480）；其中约 **277 条（58%）来自 5 个纯模型**（`planModel`/`formationGraphModel`/`executionModel`/`costModel`/`receiptModel` 直接把展示句和 aria 拼成字符串）。宿主内置支持 8 种语言（zh/en/ja/es/fr/de/ru/pt）；插件基线只需 **zh + en**（平台要求两种基线 locale 都有字典），其他语言可后续。

### 4.3 技术路径（基于 DSH 0.4.0-rc.1 源码提取，实证）

1. **声明服务**：`src/client/index.tsx` 当前 `export const inject = ['slots']`（`:69`）→ 改为 `['slots', 'locale']`；`package.json` 的 `dsh.client.inject` 加 `@deepseek-ai/dsh-client-locale`（内置 UI 插件均如此，如 `dsh-client-ui-plan` 同时列 locale 与 ui-slots）；devDependencies 加 `@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-client-ui-slots`（npm 均 0.4.0-rc.2 可安装；版本对齐 rc），或对第三方包用结构化本地类型避免新依赖（代价：失去类型校验，不推荐长期）。
2. **注册字典**：`ctx.effect(() => ctx.locale.register('swarmFormation', { zh, en }), 'swarm-formation: dictionaries')`；`zh` 为 key 全集，`en` 用 `satisfies Record<SwarmFormationKey, string>` 保证完整（内置插件模式，见 `dsh-client-ui-plan/src/client/locales.ts`）。`LocaleNamespaceMap` 模块扩展声明 key 类型。
3. **槽位组件取 `t`**：`slots.register({..., locale: 'swarmFormation'}, Component)` 会自动注入 `t`（`PropsLocale<'swarmFormation'>`；`register-slot.ts:75` 已支持 `locale?: string` 并透传，无需改 helper）；`FormationPanel` 内把 `t` 向下传，或纯模型改为接收 `t`/返回结构化片段。tab `title: () => t('panel.title')`、`label: () => t('panel.title')`、guide `description` 用 `ctx.locale.bind('swarmFormation')` 的 `t`（内置 `ui-plan`/`session-panel` 同模式）。`registerSlot` 的 keyed/list 槽位都会把 `locale` 传给平台。
4. **元数据**：`locale/{zh,en}.json` 已由平台读取；`ctx.locale.resolveText` 用于 `LocalizedText`（目前不需要）；可选加 `ja` 等语言包 `ctx.locale.addLanguage`，不建议本轮。
5. **纯模型展示句是主要重构点**：5 个模型返回最终展示串（`notes`、`ariaLabel`、`costModel.ariaLabel`、覆盖句、状态文本等）。三条路线：
   - A. 模型函数增加 `t` 参数（或 `locale` + 字典），最小侵入但所有调用点/测试要传；约 277 条逐条替换。
   - B. 模型改为返回结构化数据（计数/状态/原因码），由组件用 `t` 组装；更干净、可测、未来支持多语言/语气，但改动最大、测试断言大面积重写（现有 ~1050 行中文 DOM 断言，见 §4.4）。
   - C. 只本地化组件层 + 模型上层拼接（保留中文模型内部文案，组件对可见句做替换）；不推荐，会残留中文 aria/notes。
   建议 **A 的渐进版**：先 dedupe（§2）把 277 条降到约 150–180 条，再按组件→模型分批接 `t`；`t` 缺失时回退中文（保证现有测试可渐进迁移）。
6. **日期/数字**：`when/formatClockOf` 传 locale（`t` 之外用 `ctx.locale.getSnapshot().active` 或 `document.documentElement.lang`）；`Intl.DateTimeFormat(locale, {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})`；`toLocaleString(locale)`。`<html lang>` 由平台维护；在面板根加 `lang={activeLocale === 'zh' ? 'zh-CN' : activeLocale}` 或用平台 `<html lang>` 继承（过渡期全中文 UI 应强制 `lang="zh-CN"`，见 M6）。
7. **CSS**：颜色/间距继续用宿主 `--dsw-*` token；`<html lang>` 可用于 `:lang(zh)` 的 CJK 断行/行高微调（`overflow-wrap:anywhere` 对中文安全、对英文易在词中折断；英文下可改 `overflow-wrap:break-word` + `hyphens:auto`）；字体用 `--dsw-font-family` 与 `--ds-font-family-code`（见 §5.1）；mono 不写 `monospace` 尾巴。宿主 `--dsh-content-font-size`（默认 14，可调）与 `--dsh-content-font-delta` 是否适用于侧栏 UI 需设计线确认；按 TYPOGRAPHY.md 建议：借宿主字号/字体栈，自建 `--sw-type-*` 语义层（12/13/14/16/20/28），不要用 11.5/12.5/13.5。
8. **Host 侧（可选、后置）**：`/swarm` 命令输出可跟随活动 locale（需在 Host 侧读取 locale 设置或会话语言）；工具描述/提示段建议保持单语（模型理解优先、避免 prompt 膨胀）；本轮不纳入验收。

### 4.4 工作量与风险（判断）

| 方案 | 范围 | 估算 | 风险 |
| --- | --- | --- | --- |
| **v0.10 grounded（建议）** | 外壳字符串：tab 标题/描述、session 面板 label、加载/空态/错误/重试/刷新、错误码映射、`lang`、日期 locale 参数；约 20–35 key；纯模型仍中文 | **0.5–1 人日**（不含设计/复核） | 低：不改模型与现有断言；新增 zh/en 字典与测试；`dsh.client.inject` + devDeps 小改；需验证英文 shell 下不会出现半英半中割裂（过渡期面板主体仍中文，但 `lang` 正确） |
| **全量面板 i18n** | 480 字面量 → 300–350 key；5 个模型；所有 aria/notes/状态；布局回归；测试迁移 | **3–5 人日** + 翻译/审校 0.5–1 人日 + 复核；若走路线 B 再加 1–2 人日 | 高：① 英文平均长 30–80%，卡片 300 宽、4 列 mini、hero、预算行会增高/换行，与“卡片 ≤360”目标冲突；② ~1050 行中文 DOM 断言需改（formation-graph 336、panel 383、v09 161、plan-charts 97、execution-charts 75）；③ 模型字符串重构易引入中英混排/占位符错误；④ 0.9 记录称真实英文外壳尚未验证；⑤ docs 守卫与截图重拍成本 |
| **8 语言全量** | 再加 ja/es/fr/de/ru/pt | 不推荐本轮 | 高；无需求证据；维护成本线性上升 |

**建议**：**v0.10 不做全量 i18n**。先做 §2 文案去重（否则翻译两遍）、做 grounded 外壳本地化与 `lang`；把全量 i18n 放 **v0.11**（在 copy freeze 之后），并配一组“英文布局夹具”（300/340/420/720 + 4 阶段 + 长模型名）再启动翻译。理由：480 条中文串中大量是即将被删/合并的口径句；先翻译再删是浪费；英语布局风险应与卡片/窄栏改造同批验证，而非在 v0.10 挤在一起。

---

## 5. 可访问性审计

### 5.1 现状与具体问题（实证）

| 主题 | 现状（证据） | 结论/建议 |
| --- | --- | --- |
| **11px 小字与 CJK** | 179 个数字字号字面量中 118 个为 11–11.5（66%）；展开常量后 264 处有效引用中 11px 146 处（55%）、11–11.5 200 处（76%）（TYPOGRAPHY.md 口径）；图/时间线/成本/回执的大量多行说明都是 11px + 行高 1.45–1.55（如 `FormationGraph.tsx:1031, 1331, 1543`；`CostConsole.tsx:363, 368, 371`；`ReceiptCard.tsx:276`）；字体未接宿主字阶（§3 开头），`MONO` 硬编码 4 处 | 属于设计线字阶问题（规范见 TYPOGRAPHY.md：6 档 12/13/14/16/20/28、3 档字重、行高 1.6/1.5/1.45/1.4/1.3/1.15、11px 退役）；结构侧建议：**删/合并多行 11px 说明**（M1/M2 后自然减少），正文 13/1.6、辅助 12/1.6；字体接 `--dsw-font-family`，等宽统一 token 接 `--ds-font-family-code`（M3） |
| **颜色非唯一信号** | 状态：形状（实心/空心/虚线环/方点）+ 文本；回执：✓/◐/○ + 文本 + 色；Token：实心/斜纹 + 「已归位/机动」文本；继承：紫色 + 「继承」文本；运行：光环 + 文本「运行中」 | **总体成立**；风险点：① 卡片窄宽图例被隐藏（当前被内联覆盖未生效；`!important` 修法会真隐藏）→ 形状无解释；② mini 阶段列“实线=有写域、虚线=只读”在卡片内无图例（`FormationGraph.tsx:1744`）；③ 回执顶部 4px 色带是纯装饰（aria-hidden 可接受）；④ 成本刻度条依赖颜色 + 图例（有数值文本，可接受） |
| **focus visible** | `theme.tsx:160-165` 对 `button/summary/a` 定义 2px outline；未使用/危险导出 `focusRing = {outline:'none'}`（`:118-120`）；无真实浏览器验证 | 删 `focusRing`；所有可交互控件必须命中；**新增**卡片/折叠/重试/刷新/复制/标记（若做）的 focus 验证；在浅/深底上 outline 对比 ≥3:1；不要只依赖宿主 reset |
| **reduced motion** | `theme.tsx:208-220` 禁用 animation/transition，`swarmPulse/halo/flow` 置静态；测试断言样式含 `prefers-reduced-motion`（`formation-graph.test.tsx:902-904, 1300`；`v09-client.test.tsx:766-775`）；0.9 实测 125 元素 `animationName` 全 none | 保留；新增交互（复制 toast、折叠过渡、骨架 shimmer）必须纳入；加 Playwright `emulateMedia({reducedMotion:'reduce'})` 实测 `getAnimations()` 为空 |
| **`role=img` + 可读列表** | 网络：`role=img` 摘要 + 隐藏 `<ul>` 完整成员（`FormationGraph.tsx:935-937, 1019, 1029, 814-854`），设计正确；**Token 构成**：`role=img` 包住条形、chips 与成员图例（`:1443-1541`；notes 在 `:1542-1544` 外），而 aria-label 只有汇总、**不含成员名/各成员 Token**（`formationGraphModel.ts:1612`）→ 读屏拿不到成员级 Token（视觉用户能看到 legend）；**时间线**：每行 `role=img` + 完整 aria-label（`FormationGraph.tsx:1073-1075`），**又**有一份隐藏完整行列表（`:1327-1329`）→ 每行读两遍（测试 `formation-graph.test.tsx:1052, 1106` 同时断言两者）；Token/时间线行还有超长 `title`（悬停巨型 tooltip） | **M6 必修**：① Token：只让条形 `role=img`，把 chips/图例（以及 notes 的归属）移出为真实列表（或把成员加入 aria-label）；② 时间线：二选一——推荐行改为真实文本 `<li>`（去掉 `role=img` 与 `title`），折叠时仅对隐藏行保留可读列表；或删隐藏列表、保留行 aria-label（但需在 group 说明“折叠 N 行”）。保留网络/回执的现有模式（正确） |
| **卡片内信息可达** | 成员 chip、seat 点、时间线行详情依赖 `title`（触屏不可见）；卡片 `role=img` 的 aria-label 含全部成员（`FormationGraph.tsx:1638`），读屏可得；但**键盘/触屏视觉用户**只能看 KPI/图例，单成员状态与 title 不可达；300 宽若图例隐藏则更糟 | 卡片成员改为文本状态（如 chip 内“机动 · 运行中”）或可聚焦按钮/可展开列表；图例文本摘要常显（M4）；避免 title-only |
| **`lang`** | 根节点无 `lang`；默认英文 shell 下中文面板无语言标注（§4.1） | 过渡期根节点 `lang="zh-CN"`；全量 i18n 后动态；`aria-label` 中英文混排的项也要一致 |
| **标题层级/landmark** | 区块有 `aria-label`，Hero 为 `<header>`；标题：编队总览 `h3`（`FormationPanel.tsx:747`）→ 网络/Token/成本/时间线 `h4`；**回执 `h4`（`ReceiptCard.tsx:114`）在顶层、无 h3 父级**；KPI/约束区无 heading（`section aria-label` 代替）；4 个约束卡 `h3`；卡片标题 `h4` | 统一：Hero 之上由宿主提供 h1/h2；本面板顶层区块（编队总览、交付回执、计划与约束、数据来源）用 `h2` 或 `h3`，子图用下一级；回执升为顶层级别；不依赖视觉字号改 heading |
| **触控目标** | `summary` 18px 高（`summaryStyle` 12px×1.5，无 padding，`FormationPanel.tsx:651-657`）；折叠按钮/重试/打开编队 minHeight 32（`FormationGraph.tsx:77`；`FormationPanel.tsx:605`）；`ghostButton` ≈22px（`:588-599`） | WCAG 2.2 AA 2.5.8 最小 24×24（部分靠间距例外可过）；触屏建议 summary ≥32、按钮 ≥36–40、CTA ≥40；或做 `@media (pointer:coarse)` 放大。补 Playwright 测量 |
| **对比度** | 0.9 独立像素审计：浅/深/fallback/卡片/旧 Host/hero 全 0 处 <4.5（真实浅 min 4.92/4.79，深 4.60/4.70，卡片 4.92/5.51/6.80，hero 4.79–4.92）；但 hero `faint #a8b8dc` 在极光/文本移动后解析最坏 3.75（README；0.9 未移动） | 保留现有 ink 体系；**任何布局/配色改动都要重跑**；新增状态（陈旧条、暂停、focus ring、骨架、复制 toast、英文 longer）纳入；把脚本从 `/tmp` 迁到仓库 |
| **读屏重复/漏读** | 见上：时间线重复、Token 漏成员；网络正确；回执覆盖条 `role=img` + 下方列表正确；KPI listitem aria 重复 label/value/note（可接受） | 修复后做 VoiceOver 清单（§5.3） |

### 5.2 对比度与可访问性“不回退”的工程护栏

1. **Token 纪律**：文本只用 ink / 实色；fill 只用于点、条、边、光晕；新增文本色必须过 4.5（小字）或 3.0（大字 ≥18.66px/14px bold）。禁止 gradient text、禁止给文本加 opacity。`tokens.ts` 已有 `textGreen/textAmber/textAccent/textFaint/textRed/textTeal/textViolet`；v09 把 violet/green 50%、lane ink 45%、`--sw-faint` 55% 是刚过线配置——**不要再降低混合比例**。
2. **自动对比度脚本（进仓库）**：用 Playwright 注入真实 DSH 浅/深 token + fallback，对可见文本节点做前景/背景采样（含 color-mix 结果），断言所有可见文本 ≥4.5，并输出最差 10 项到交付记录；同步跑 axe 的 `color-contrast` 规则。0.9 的脚本在 `/tmp` 已丢失（IMPACT.md），v0.10 必须落库。
3. **axe**：`axe-core` 在 jsdom 对结构/命名/角色有效（`color-contrast` 需禁或忽略）；在 Playwright 真实 Chromium 跑完整规则。覆盖主要状态（默认、计划展开、执行展开、卡片 300/340/360、旧 Host、无方向、错误、32 节点）与浅/深主题；目标 0 critical/serious；`region`、`heading-order`、`aria-allowed-attr`、`list` 等需清零或记录豁免。
4. **读屏**：VoiceOver 脚本清单（macOS，Chrome/Safari）：① 打开侧栏 → 读 Hero/摘要顺序；② 网络：摘要一次 + 成员可读列表（不重复成员）；③ 时间线：每行一次；④ Token 构成：成员名/Token 可读；⑤ 卡片：状态文本 + 回执/成本；⑥ 旧 Host：只有一条降级提示；⑦ 错误/重试可聚焦并播报；记录“实际播报顺序 vs 期望”表。读屏是 0.9 遗留缺口，v0.10 至少做一轮人工记录。
5. **键盘**：Playwright `Tab` 遍历所有可交互元素，断言顺序、focus ring 可见（`outlineWidth≥2px`）、Enter/Space 触发、`aria-expanded` 变化、`aria-controls` 目标存在；折叠后焦点不丢（当前按钮保留在原位，正确）；打开侧栏后焦点处理（CTA 点击后仍留在卡片按钮/打开 tab，可接受；若做 scroll-to，需管理焦点）。
6. **真实外壳 E2E**：见 §5.3；至少 1 次隔离 profile 真实点击 + 1 次真实桌面外壳人工点击（记录步骤/截图）。

### 5.3 测试缺口与补法（axe / 读屏 / 真实外壳 E2E）

| 层级 | 现状 | 建议（v0.10 可落地） | 成本 |
| --- | --- | --- | --- |
| 组件 DOM 测试 | 275 项；大量 aria/文案断言；`smallestFontSize` 只读内联 px，字阶 token 化后会返回 Infinity 假通过；无 `body≥12` 断言 | 修 helper：读 computed style（Playwright）或明确 token 映射表；加 `body/说明 ≥12` 断言；新增短语计数/高度/可达性断言；迁移 16 个 `findByText` 锚点到 `data-*` | 0.5–1 人日 |
| axe | 无 | 加 `axe-core`/`jest-axe`（jsdom 结构）+ Playwright `@axe-core/playwright`（含对比度）；主要状态夹具（§5.2 #3）；CI 可先非阻塞，local gate 必须过 | 0.5 人日 + 规则豁免梳理 |
| 布局/视觉 | 无仓库脚本；0.9 用 `/tmp` ad-hoc，已丢失 | 在 `scripts/` 或 `test/e2e/` 建 Playwright harness：构建后加载 `lib/client.js` + 槽位/DSH token stub（或独立 fixture 页），测 300/320/340/360/375/420/560/600/640/720、6/32 节点、长名、浅/深、reduced-motion、键盘、target size、对比度、axe；产出截图与 JSON 指标（高度/区块 y/横滚）；接入 CI（可选 job） | 1–1.5 人日 |
| 真实 DSH 外壳 | 仅 `mode-selector.png` 实拍；v0.9 未做真实会话点击；v0.10 前仍为空 | 两层：① 隔离 profile + 已发布/npm pack 版本，脚本/人工打开新会话（mock LLM 或真实发送）→ 打开侧栏、点击折叠、切 tab、刷新、深浅主题、英文 shell；② 桌面 app 人工 10 项清单（含旧 Host 夹具/无 agent 空会话/错误注入），记录截图与结果。不要宣称“真实模型 E2E”除非真的调用 | 0.5–1 人日（可复用 0.9 隔离 profile 经验） |
| 读屏 | 无 | VoiceOver 人工清单（§5.2 #4），至少覆盖默认/卡片/旧 Host；记录问题单 | 0.3–0.5 人日 |
| 对比度 | `/tmp` 脚本已丢失 | Playwright 脚本落库 + 交付记录引用仓库路径 | 含在布局 harness |

> 注：0.9 交付记录已明确这些是“未验证”项。若 v0.10 继续全部跳过，用户对“可访问性”的信任仍无证据支撑。建议的最小组合：**jsdom axe + 一轮人工 VoiceOver + 对比度基线复核**进 v0.10（M6/S2 边界）；Playwright 布局/键盘/真实外壳脚本放 S2 同轮或收尾前完成。与 CHALLENGE.md“全量 axe 延后、优先视觉/字体/密度一个主题”的取舍一致——但**结构修复（Token 漏读、时间线重复、`lang`、focusRing）成本低，不应随 axe 一起延后**。

---

## 6. 功能与数据机会（价值 / 成本 / 风险 / 是否属于一轮）

评分：价值/成本/风险均为 高/中/低；"属于一轮" = 是否适合放进 v0.10（Must/Should/Could/Defer）。每条给证据或依据。

| 机会 | 价值 | 成本 | 风险 | 判断 | 说明与证据 |
| --- | --- | --- | --- | --- | --- |
| **阶段/成员按需展开**：机动组 >6 根折叠（已有）、嵌套树 >3 折叠、机动组整体可折叠、时间线默认折叠 | 高 | 低 | 低 | **Must（M2）** | 32 节点 420 默认 7394；0.9 折叠已 −45%；嵌套树当前全展开（`FormationGraph.tsx:366-392`）；时间线 6 行≈480 CSS【实证】 |
| **计划层默认折叠更多**：KPI+约束+计划详情合并为 1 个默认收起 details | 高 | 低 | 低 | **Must（M2）** | 约束区常显 500 CSS（KPI 71 + 约束 429），其中 ~250 是纯重复；与“首屏过长”直接相关【实证+估算】 |
| **成本口径说明**：1 份口径 + ⓘ | 高 | 低 | 中（删过头） | **Must（M1）** | 6 份重复；必须保留清单见 §2.2；风险用短语计数 + 口径断言守住 |
| **上次刷新/观察时间/陈旧/手动刷新/暂停提示** | 高 | 低 | 低 | **Must（M5）** | 三时间语义混用（§3.7）；错误条在底部（`:905`）；卡片“观察 HH:MM”只在一处 |
| **异常提示聚合（数据提示 N）** | 高 | 中 | 低 | **Must（M1/M5）** | 目录部分可读/未知 Token/未入图/继承/旧 Host 当前散落 6+ 处；三级分层（§2.1） |
| **会话卡 ≤360 + 窄栏** | 高 | 中 | 中 | **Must（M4）** | 369/410；container 规则被内联覆盖；隐藏图例有 a11y 代价；文本摘要替代【实证】 |
| **复制摘要 / 导出回执** | 中 | 低 | 低 | **Should（S3）** | 无 clipboard/导出（grep 0）；实现：复制 Markdown 摘要（Hero 4 数 + 成本 + 回执），可选导出回执 JSON（已存于 `~/.dsh/swarm-formation/*.receipt.json`）；不含 sessionId；`aria-live` 提示 |
| **共享轮询/去重** | 中 | 中 | 中 | **Should（S6）** | 两面板独立 2.5s（README）；无跨面板共享；共享 in-flight + 短 TTL；需保证两面板错误/快照一致 |
| **32 节点长尾**：嵌套折叠、宽布局阈值 560→660/680 或 2×2、长名/英文夹具 | 中 | 低–中 | 低 | **Should（S4）** | 560–680 计算拥挤（§3.2）；嵌套树无折叠；32 节点截图仍缺（0.9 遗留） |
| **触控/键盘可达**：summary/按钮 ≥32、卡片成员文本化、title 替代 | 中 | 低–中 | 低 | **Should（S5）** | 宿主 `pointer:coarse`；卡片 title-only；summary 18px |
| **i18n 外壳 + 错误码 + lang** | 中 | 低 | 低 | **Should（S1）** | 20–35 key；英文用户至少能看懂 tab/空态/错误；全量 i18n 延后（§4.4） |
| **回执证据折叠（>6 项）** | 低–中 | 低 | 中（隐藏证据） | **Could** | 回执 6 项就 625 CSS；真实回执可能 8–10 项；默认全显更安全，可仅折叠“证据”保留判定 |
| **成员搜索/筛选** | 低–中 | 中 | 中（多控件） | **Could/Defer** | 上限 32 节点、内置方向每阶段 ≤3 席；搜索价值低；若做仅在 >16 时提供“只显示运行中/异常”切换；证据：`MAX_AGENT_NODES=32`、directions.json |
| **折叠状态记忆** | 低 | 低 | 低 | **Could** | `keepMounted: true` 已覆盖切 tab；刷新记忆价值低；`sessionStorage` 按 sessionId |
| **方向命令复制/空态引导** | 低–中 | 低 | 低 | **Could** | 空态只展示 Badge（`:714-718`）；复制 `/swarm direction <id>` 或显示命令文本；保持只读（不直接切方向） |
| **写域冲突提示** | 低（当前） | 中 | 中（误报） | **Defer** | 6 个内置方向里只有 build 有 2 个写席（backend/**、frontend/**），ops 1 个；其余全只读——**当前几乎不会触发**；且“集成/构建产物”语义重叠难静态判定；等自定义方向（M3）或运行期写域证据再做 |
| **回执历史 / diff** | 中 | 中–高 | 中 | **Defer（v0.11+）** | 现只存最新（`store.ts` 覆盖写；README）；需改存储格式（append/版本化）、快照（数组）、工具语义、迁移旧文件、UI 对比；回执通常只写 1–2 次/会话；价值集中在评审迭代；不属一轮 |
| **回执与任务舱口径对照** | 中 | 中 | 中（两套覆盖语义） | **Defer（v0.11）** | 回执是主理人自报；Mission Deck 是实测证据/自动绑定 HEAD/复核账本；两者覆盖数不可直接相加或比较。若做，只在数据提示里并列说明差异并互相链接，不合并数字 |
| **Mission Deck 只读联动** | 中 | 低（仅入口）/ 高（数据联动） | 中（跨插件耦合、口径混淆） | **Could（仅入口）/ Defer（数据联动，v0.11）** | **已安装证据**：desktop profile 有 `@jiyr0119/dsh-mission-deck@0.10.1`（`~/.dsh/profiles/desktop/package.json:6`），与 `@jiyr0119/dsh-swarm-preset@0.9.1` 同 profile、同作者；其 Host 暴露只读 Remote `jiyr0119MissionDeck.snapshot/team`，侧栏 tab kind = `mission-deck`（`src/shared.ts:14,17`），有“当前任务”卡片/悬浮摘要。**低风险做法**：在回执/数据来源旁加“打开任务舱”只读入口（`sidebarRight.openTab('mission-deck')`，不可用则隐藏）+ 一句“任务舱另有独立验收账本，本回执不是其账本”。**不建议本轮做数据摘要合并**：两个覆盖口径（回执覆盖 vs 任务舱证据覆盖）并排会制造新的数字混淆，且增加跨插件版本耦合与双轮询；等 v0.11 统一口径后再做 |
| **模型策略 brief 导出 / 自定义方向** | 中 | 中–高 | 中 | **Defer** | ROADMAP M2/M3 未做；与 UI 降噪无直接关系；不属本轮 |
| **独立验证裁决/评审账本** | 中 | 高 | 高（语义风险） | **Defer** | 超出“自报”边界，会改变产品信任模型；ROADMAP M2 未做 |

**不做清单（本轮明确延后）**：全量面板 i18n（v0.11）、回执历史/diff、Mission Deck 数据联动（v0.10 只做入口 Could）、写域冲突、成员搜索、折叠记忆、模型 brief 导出、自定义方向、8 语言包、Stop/控制、阶段进度/完成度（与产品边界冲突，永不）。

---

## 7. v0.10.0 优先级清单（建议）

> 验收口径写成可执行断言/脚本；证据点 = 现有证据 + v0.10 要产出的新证据。工作量为【推断】。

### Must（直接回应用户：降噪 + 字体规范 + 可读性/密度 + 卡片高度）

#### M1 口径分层与去重（降噪）
- **做什么**：按 §2.1 三级分层；把 6 份 Token 口径合并为 1 份（折叠/ⓘ + 成本区 aria）；删除重复 notes/caption/脚注/页脚；旧 Host 合并 1 条横幅；`—` 图例 1 处；保持“必须保留”8 项；补“自报”到卡片 present 回执；修 `budgetHint` 语义或删；修空态文案；删“（展开）”“旧聚合”；版本字样 v0.9 处理。
- **验收口径**：
  1. 默认 6 节点夹具：`非计费` 可见出现 ≤2；`四桶合计` ≤1；`fork` ≤2；`可能重复` ≤2；`不按 0 计|不计入合计|未计入总` ≤2；`只读` ≤2；`非自动验收` ≤2；`覆盖」≠「通过` =1；`强制` ≤2 且不存在 `aria-label="计划 KPI"` / `[data-overview]` 节点。
  2. legacy 夹具：`旧 Host` ≤1；`不可用|不显示 0` 合并后 ≤2；执行区默认折叠。
  3. 折叠/口径内仍能找到：四桶/缓存读/fork 可能重复/不含主理人/非计费/总=主理人+已知子代理/—≠0/自报/覆盖≠通过/未验证不推断通过/只读无 Stop/阶段进度不显示/提示词约束/模式锁定（测试逐条断言，防删过头）。
  4. 无信息丢失：所有当前口径语义在 DOM/aria 某处存在；截图对照。
- **证据点**：§2.2 计数表 → 更新后的 DOM 短语计数测试 + 新截图；§2.4 重复表逐项关闭。
- **估算**：0.5–1 人日（含测试）。

#### M2 信息架构收缩与默认折叠
- **做什么**：删计划 KPI strip 与约束总览；合并“计划与约束”为一个默认 `details`（summary 携带关键数字 + 提示词约束 1 句）；时间线 >4 行默认折叠（保留展开按钮 + 完整可读）；成本移到时间线前；计划详情删除 StageFlow；删每席未归位提示/阶段重复文案；页脚合并为“数据来源与边界”折叠；空态/旧态文案修正；旧态执行区折叠；保留 4 个约束卡内容与交付物计数。
- **验收口径**：
  1. 720 宽 6 节点默认总高 ≤3000（现 3822）；420 ≤4600（现 5744）；32 节点 420 默认 ≤5800（现 7394），overview ≤4300（现 5267）；成本顶 720 ≤1400 / 420 ≤2000；回执顶 720 ≤1800 / 420 ≤3000。
  2. 视口 375/420/560/600/640/720 无横向溢出（`scrollWidth==clientWidth`）；`beyondViewport=0`。
  3. 区块顺序 DOM 断言：Hero → 编队总览（网络→机动→Token→成本→时间线）→ 回执 → 计划与约束（closed）→ 数据来源（closed）；默认折叠项：时间线（>4）、计划、数据来源；所有折叠内容 1 次点击可达。
  4. 关键数字仍可见：Hero 4 KPI、还差、成本总 Token、回执覆盖；计划摘要含 5 岗/预算/上限/验收/闸门/写域/交付。
- **证据点**：新 Playwright 布局脚本 JSON + 截图（360/420/720/32 节点）；旧高度数字对比；DOM 顺序/`open` 断言。
- **估算**：1–1.5 人日（含布局脚本基础）。

#### M3 字阶规范与 CJK 可读性（与设计线联合）
- **做什么**：按 **TYPOGRAPHY.md** 落地：6 档字号 **12/13/14/16/20/28**；3 档字重 **400/500/600**；行高 **1.6（正文/辅助）/1.5（标签/表格/chip）/1.45（卡片）/1.4（区块）/1.3（展示）/1.15（KPI）**；**11px 退役**（仅极端 ASCII 等宽元数据可例外并登记白名单）；字体继承 `--dsw-font-family`，等宽统一 token 接 `--ds-font-family-code`（含 CJK 回退、去裸 `monospace`）；容器宽度/间距用“删层级”而非缩字；SVG StageFlow 几何常量与测试 helper 同步（IMPACT.md §1.2/§6）；保留 4.5 对比度。
- **验收口径**：
  1. 字阶映射表（token/用途/字号/行高/字重）落 `tokens.ts` 或 CSS 变量；真实计算样式扫描：白名单外无可见文本 <12；无 11.5/12.5/13.5 残留；正文 13/辅助 12 的角色映射逐类核对；字重仅 400/500/600。
  2. 多行中文说明（≥2 行）行高 = 1.6；正文/辅助不再以 11px 多行段落出现（配合 M1 后自然减少）。
  3. `smallestFontSize` helper 修复（读 computed/class 或以 token 表断言）；新增“正文 ≥13 / 辅助 ≥12”断言并实际生效；SVG 重排后 420/720/32 节点高度重测。
  4. 对比度：浅/深/fallback/卡片/hero/旧 Host 0 处 <4.5；新状态纳入；最差值记录。
- **证据点**：设计线字阶规范与 IMPACT.md；字阶扫描脚本输出；Playwright computed styles + 对比度 JSON；更新后的测试。
- **估算**：2.5–4 人日（设计线主责；本文只列结构/测试耦合）——与 IMPACT.md 的“最高性价比切片”一致。
- **依赖**：Hero 结构/文案改动前先迁移 16 个 `findByText` 锚点；截图 8 张重拍 + docs 守卫同步（IMPACT.md §1.4/§6）。

#### M4 会话卡收口与窄栏可读
- **做什么**：把 `[data-mini-legend]`/`[data-chips="gates"]` 的 `display` 移入 CSS（或 `!important`）并把内容替换为文本摘要：一行“运行 X · 未运行 Y · 未知 Z · 未归位 W”（必要时 2 行），闸门/验收一行“闸门 3 · 验收 强制”；合并预算与 hint（修语义：含“5 岗低于常规 6–8（不强制补员）”或删除）；KPI 4 列在 300 宽改 2×2 或 3 格；修 `+N 未展开`（可展开或改文案）；4 阶段 300 宽阶段名/点布局保护；不做“隐藏图例换高度”。
- **验收口径**：
  1. 实测裸卡高：340 ≤360（现 369）、300 ≤360（现 410）；含宿主壳 340 ≤420（现 ≈429）；360 宽 ≤380 / 含壳 ≤440。
  2. 300/320/340/360 × 4 阶段（build/ops）+ 长名 + 未知状态：无横滚/无截断；四态信息以文本存在（不是仅颜色/形状）；`闸门`/`验收` 文本存在；预算数字出现 1 次。
  3. `+N 未展开` 要么可点击展开、要么文案改为不可展开的“另 N 人见编队”；`title` 不再是唯一信息源（触屏/键盘可达）。
  4. 卡片 CTA 仍在首行；旧 Host 卡片不显示成本/回执行（现有行为保留）。
- **证据点**：容器查询根因对照（`theme.tsx:202-207` vs 内联 `display`）；0.9 的 348/338 对照；新 Playwright 卡高/溢出测量 + 截图；卡片 300/340/360 夹具测试。
- **估算**：0.5–1 人日 + 设计线协同。

#### M5 刷新/陈旧/暂停感知与「未知」诚实性
- **做什么**：状态增加 `lastFetchedAt`（成功读取时刻）与失败计数；Hero meta/卡片头统一“更新于 HH:MM:SS · 观察 HH:MM”（方向时间移 tooltip/数据来源）；失败/陈旧条置顶（保留数据 + 上次成功时间 + 重试）；手动刷新按钮；`document.hidden` 暂停提示（“已暂停 · 页面可见时自动刷新”，不新增 Stop）；Hero 可见“N 未知”（修 dead `detail` 或并入 note）；错误码映射中英文可操作文案（`remote.ts` 5 类 code）；空态/旧 Host 文案一并（若未在 M2）。
- **验收口径**：
  1. 成功：显示“更新于 T”；Host 观察时间与方向时间语义不混用（tooltip/数据来源可查）。
  2. 轮询失败：顶部出现“刷新失败 · 上次成功 T”且旧数据保留；重试成功清除；连续失败不丢数据；错误条在 720/420 首屏可见（不在页底）。
  3. hidden → 暂停提示（或明确标注自动刷新暂停）；visible → 立即读取并更新“更新于”。
  4. unknown>0 时 Hero 可见“N 未知”，与卡片 KPI/lead note 一致；unknown=0 时不显示噪声。
  5. 错误：no-remote/no-session/remote/bad-response/local-error 均有非技术、可操作文案（中/英），技术细节在详情；`role=alert` 可播报。
- **证据点**：新增 fake-timer DOM 测试（成功/失败/恢复/隐藏/未知）；截图（成功、失败、隐藏）；错误映射表。
- **估算**：0.5–1 人日。

#### M6 可访问性底线与守卫
- **做什么**：Token 构成：`role=img` 只包条形（或 aria 含成员），成员图例移出为真实列表；时间线：行改真实文本（去 `role=img`/`title`）或删隐藏列表，折叠时保留隐藏行可读；根 `lang`；统一 heading 层级（回执顶层不再 h4 逃逸）；删 `focusRing outline:none`；summary/按钮 target ≥24（触屏 ≥32–40）；卡片状态文本化（与 M4 合并）；加 `axe-core`/`jest-axe`（jsdom 结构）+ 可访问性树断言 + focus/target/reduced-motion 断言；修复 `smallestFontSize` 假通过；VO 人工清单。**Playwright 真实浏览器 axe/对比度/键盘/布局 harness 与真实外壳点击放 S2**（与 CHALLENGE.md 的“全量 axe 延后”边界一致；若 S2 同轮落地则并入本项验收）。
- **验收口径**：
  1. axe-core（jsdom 结构）主要状态夹具 0 critical/serious；真实浏览器 axe/对比度由 S2 覆盖（若落地则 0 处 <4.5、0 critical/serious）。
  2. Token 成员名/Token 出现在可访问性树；时间线每行读一次（自动化断言：行 aria-label 与隐藏列表不得同时存在同一内容；或列表仅含折叠行）。
  3. `lang` 正确（过渡 zh-CN；动态后随 locale）；heading 顺序无跳级；所有按钮/summary 有可访问名称；focus-visible 在真实 Chromium 计算样式 ≥2px（S2）；target ≥24 或间距例外成立；`prefers-reduced-motion` 下 `getAnimations()` 为空（S2）。
  4. VoiceOver 清单完成（默认/卡片/旧 Host/错误）并记录结果；0.9 对比度基线（0 处 <4.5）不回归，新增状态在 S2 中复测。
- **证据点**：jsdom axe 报告、可访问性树断言、VO 记录；真实浏览器/对比度证据由 S2 产出；现有 0.9 对比度基线作对照。
- **估算**：0.5–1 人日（jsdom axe + 结构修复 + VO）；若含 Playwright 全套另 0.5–1 人日（S2 共用）。

### Should

| # | 项 | 验收口径 | 证据点 | 估算 |
| --- | --- | --- | --- | --- |
| S1 | **i18n 外壳 + 错误码 + lang**：`inject` 加 `locale`；`dsh.client.inject` 加 locale；字典 zh/en（约 20–35 key）；tab 标题/描述、session label、loading/empty/error/retry、错误码映射、日期 locale 参数；面板主体仍中文并标 `lang="zh-CN"`；README/插件描述同步“面板主体仍中文，外壳已本地化；全量 v0.11” | 字典 zh/en key 全集一致；英文 shell 下 tab/空态/错误为英文，主体中文 `lang=zh-CN`；无中英混排错位；测试覆盖两语言外壳；无 CJK 泄漏到英文壳 | `dsh-client-locale` 提取源码；内置 `ui-plan`/`session-panel` 模式；`index.tsx` 5 处硬编码 | 0.5–1 人日 |
| S2 | **把布局/axe/对比度/真实外壳脚本落库并接 CI**：`scripts/` 或 `test/e2e/`；Playwright harness 加载 `lib/client.js` + token/槽位 stub；输出高度/区块 y/横滚/字号/对比度/axe/keyboard/reduced-motion；可复现 8 张 docs 截图（替代丢失的 `/tmp` 脚本）；隔离 profile 真实点击脚本/清单；CI 可选 job（不阻塞或仅 PR 标签触发） | CI 可复现：脚本 exit 0/1；交付记录引用仓库内路径；8 图可重拍；32 节点截图可补；真实外壳点击记录 | IMPACT.md：0.9 脚本已丢失、CI 无浏览器门禁；仓库无测试脚本；CHALLENGE.md 亦指出 harness 未入库 | 1–1.5 人日 |
| S3 | **复制摘要 / 导出回执**：复制 Markdown 摘要（Hero KPI + 成本 + 回执 + 关键提示），可选下载回执 JSON；`aria-live` 成功提示；不含 sessionId/本地路径；无权限问题 | 点击复制成功提示可播报；内容含 4 数 + 回执状态/项 + 成本口径短句；300–360 卡片不新增行/超 360；导出仅在侧栏（或菜单） | grep：无 clipboard/download/Blob；回执已在磁盘 | 0.5 人日 |
| S4 | **32 节点长尾**：嵌套树 >3 折叠；机动组整体可折叠；宽布局阈值 560→660/680 或 2×2；长名/40+ 字符模型夹具；补 32 节点截图 | 420 默认 ≤5800；560/600/640 无 3 行模型挤压（或 2×2）；嵌套深度 3 高度可控；32 节点截图 + 夹具进测试 | 0.9 32 节点数据；560–680 计算；NestedAgentTree 无折叠 | 0.5–1 人日 |
| S5 | **触控与键盘可达**：summary ≥32 高、按钮 ≥36–40、`pointer:coarse` 放大；卡片成员状态文本；实线/虚线写域说明进卡片/图例或 tooltip 替代 | Playwright coarse pointer 下 target 测量；卡片成员状态文本存在；折叠按钮/重试/刷新均可 Tab 到达并 Enter/Space 触发 | 宿主 `pointer:coarse` 规则；卡片 title-only；summary 18px | 0.5 人日 |
| S6 | **共享轮询/退避**：按 sessionId 共享 in-flight + 1s TTL 或订阅；连续失败退避 5s/10s；两面板状态一致 | 两面板同时挂载时 2.5s 窗口内 Remote 调用 ≤1；失败 3 次后间隔递增；恢复后回到 2.5s；无重复/错位 | `FormationPanel.tsx:1018-1067`；README“无跨面板共享” | 0.5–1 人日 |
| S7 | **回执损坏与旧 Host 明细**：`receiptState:'invalid'`（可选）或至少 host 日志 + 数据提示；旧 Host 明细入折叠 | 损坏回执显示“无法读取”而非“尚未写”；旧 Host 仅 1 条横幅 + 折叠明细；有单测 | `store.ts:110-115, 186-198`；`remote.ts:632-636` | 0.3–0.5 人日（含 host 小改） |

### Could

- 回执证据 >6 项时折叠“证据”（保留判定与摘要）；先测真实回执长度再决定。
- 折叠状态记忆（`sessionStorage`，按 sessionId；只存 2 个 details + 2 个 fold）。
- 空态复制 `/swarm direction <id>`；方向 pill tooltip 显示切换命令。
- 成本精确数/坐标轴 tooltip 增强；时间线行 hover 详情改为可聚焦 popover（替代巨型 `title`）。
- “数据提示”可点击定位到对应成员（如“未知 1”跳到该成员卡）。
- **Mission Deck 只读入口**：`sidebarRight.openTab('mission-deck')` + 一句“任务舱另有独立验收账本，本回执不是其账本”（不可用则隐藏；不读取/不合并其覆盖数字）。

### Defer（明确不进 v0.10）

- 全量面板 i18n（v0.11；先 copy freeze + 英文布局夹具）。
- 回执历史/diff（需 host 存储/快照/工具改造；v0.11+ 评估）。
- Mission Deck 数据联动（desktop profile 已安装 0.10.1，但两份账本口径不同；v0.10 只做“打开任务舱”入口 + 说明，数据摘要/口径对照放 v0.11）。
- 写域冲突提示（内置方向无重叠写域；等自定义方向/运行期写证据）。
- 成员搜索/筛选（≤32 上限；如需，仅 >16 时加“运行中/异常”过滤）。
- 模型策略 brief 导出、自定义方向编辑、独立评审裁决账本。
- Stop/控制、阶段进度/完成度（产品边界；不做）。

---

## 8. 如果下一轮只做 3 件事（推荐）

1. **降噪 + 信息架构折叠（M1 + M2）**：把口径/注释/重复 KPI/约束总览收成“1 份口径 + 3 级分层 + 1 个默认折叠的计划区 + 默认折叠的时间线”，删除多余文案而非缩小字号。验收：短语计数 + 高度/区块位置（720 ≤3000、420 ≤4600、回执顶 ≤1800/≤3000）。
   - 理由：这是用户“太浮夸/搭配不舒服/首屏过载”的结构根因，且不依赖设计线最终配色；风险最低、收益最大。
2. **字阶规范 + 会话卡收口（M3 + M4）**：落实 TYPOGRAPHY.md 六档字阶（12/13/14/16/20/28）/三档字重/行高、11px 退役，字体接宿主 token；同时修 container query 覆盖、用文本状态摘要替代图例换高度、合并预算/hint。验收：字阶映射 + 计算样式 + 对比度 0 低；卡片 340 ≤360 / 300 ≤360 且四态文本不丢。
   - 理由：直接回应“文字大小没规范”和“369/410 卡片高度”；需与设计线同一批次，避免视觉改了卡片没改/卡片压了字阶没跟。
3. **状态/未知诚实性 + 可访问性底线（M5 + M6）**：Hero 未知数、更新/观察/陈旧/暂停/刷新、错误本地化；修 Token 成员漏读、时间线重复、`lang`、标题层级、focus/target；jsdom axe + VO 清单；对比度/Playwright/真实外壳 harness 作为 S2 同批或紧随其后。验收：fake-timer 状态测试 + jsdom axe 0 + VO 清单 + 对比度基线不回归（S2 落地后自动复测）。
   - 理由：这是插件“只读、诚实、可访问”的信任底线；0.9 把 axe/读屏/真实外壳测试留成空白，v0.10 若继续不做，用户对“降噪后是否还诚实/可用”无证据。
- **第 4 件（若有余量）**：S1 i18n 外壳 + 错误码 + lang（0.5–1 人日）；全量 i18n 留 v0.11。

---

## 9. 风险、依赖与反模式

1. **最大风险：口径/图例/状态文本被“优化掉”**。反模式：为压高度直接把图例/闸门 `display:none`（重演 0.9 `!important` 的取舍）；删“非计费/不按 0 计/自报”只在 README 保留；把旧 Host 多状态合并成一句“不可用”导致不知哪块缺失。→ 缓解：§2.2 必须保留清单 + DOM 短语计数测试 + VO/axe + 截图评审。
2. **文案锚点与文档守卫返工**：`蜂群编队 / 编队与执行` 被 16 个 `findByText` 当就绪锚点；`SWARM FORMATION · v0.9`、`SESSION COST`、keyframes、色值被测试写死（IMPACT.md §0.2/§1）；`docs.test.ts` 25 项卡截图/README/preview/demo/版本；8 张组件图需重拍，v0.9 重渲脚本已丢失（IMPACT.md）。→ 缓解：先迁锚点到 `data-*`、建可复现渲染脚本（S2）、把 docs 守卫清单纳入 DoD；截图与交付记录同一脚本产出。
3. **i18n 范围失控**：480 条中文串、约 277 条在纯模型、~1050 行 DOM 中文断言；英文更长会把 300/340/420 布局顶坏；与卡片 ≤360 目标冲突。→ 缓解：v0.10 只做外壳（S1）；copy freeze 后再全量（v0.11）；英文布局夹具先行。
4. **高度/密度回弹**：M1/M2 删掉的内容若在别处以“提示/脚注/tooltip”形式加回来，高度回弹。→ 缓解：把高度/短语计数/区块位置写成脚本门禁；任何新增文案进“数据提示/口径”前先过 L1/L2 判定。
5. **“状态未知”仍被误读**：只修 Hero 未知数不够；成本/Token/运行中的“已知合计/运行中”与 unknown 的关系还需一句“口径”说明（§2.3 表）。→ 在数据提示中加入“数字口径”表（5–7 行），不要散落。
6. **真实外壳未验证**：jsdom 不能证明真实 DSH 的字阶/容器宽/深色主题/滚动/焦点表现；0.9 的“真实外壳点击/真实模型 E2E/读屏/axe”仍未做。→ v0.10 至少：Playwright harness + 隔离 profile 真实点击 + VO 人工；真实模型 E2E 单列（需真实调用三工具 + 收据）。
7. **性能**：默认两面板 2.5s 独立轮询 + 每次根 token 读取（README）；v0.10 加共享轮询/退避（S6），新增的布局骨架/复制/刷新不要引入额外轮询。
8. **依赖顺序**：设计线字阶/配色定稿 → M3/M4 视觉落位；Hero 文案/结构变更 → 先迁 16 锚点；截图重渲 → 依赖 M1–M4 冻结；docs/CHANGELOG/ROADMAP/README 守卫 → 收尾统一过（IMPACT.md §1.4）；发布按 PUBLISHING 流程。

---

## 10. 证据索引

### 10.1 源码（repo 相对路径，行号以 HEAD `2e584ad` 为准）

- **Hero**：`src/client/formation/HeroBand.tsx:30, 82-103, 135, 173-217, 181, 200, 220-243, 245, 291, 339, 346-347`
- **侧栏与口径常量**：`src/client/FormationPanel.tsx:670-673, 684-725, 742-776, 778-812, 814-871, 873-905, 910-988, 1018-1067, 1100-1116`
- **成本**：`src/client/formation/CostConsole.tsx:40-90, 93-205, 236-375, 382-417`；`src/client/formation/costModel.ts:22-26, 102-125, 174-200, 238-247, 261, 264-272`
- **回执**：`src/client/formation/ReceiptCard.tsx:50-53, 108-168, 183-207, 268-278, 322-385`；`src/client/formation/receiptModel.ts:50-53, 130, 153-154, 183-196`
- **图/时间线/Token/卡片**：`src/client/FormationGraph.tsx:62-69, 270-392, 432-571, 573-749, 814-854, 866-1042, 1048-1345, 1395-1547, 1553-1834`；`src/client/formationGraphModel.ts:49-55, 399-442, 1053-1088, 1142, 1253-1266, 1330, 1596-1612`
- **计划/图**：`src/client/planModel.ts:190-202, 235-257, 526, 615-720, 814-820, 860-900, 947-970`；`src/client/PlanCharts.tsx:300-312, 365-470, 613-735, 737-790`
- **执行旧聚合**：`src/client/ExecutionCharts.tsx:41-190, 192-345, 367-475, 510-626`；`src/client/executionModel.ts:285-298, 432`
- **主题/样式**：`src/client/formation/theme.tsx:18-45, 71-102, 118-120, 126-221, 225`；`src/client/tokens.ts:11-44`
- **入口/注册**：`src/client/index.tsx:69, 86-293`（`:217` keepMounted；`:218/222-223/254/279` 中文硬编码）；`src/client/register-slot.ts:68-77, 199-221`
- **Remote 错误**：`src/client/remote.ts:112-125`
- **Host**：`src/host/store.ts:110-115, 145-147, 186-214, 291`；`src/host/remote.ts:313, 574, 632-666`；`src/host/command.ts:30, 47`；`src/host/prompt.ts:94-120`
- **测试**：`test/docs.test.ts`（25 项）；`test/dom/formation-graph.test.tsx:1040-1112`（时间线行 role=img + 可读列表双断言）；`test/dom/formation-graph.test.tsx:888-900`（网络可读列表）；`test/dom/v09-client.test.tsx:766-775`（reduced-motion）；`test/dom/panel.test.tsx:421`（body≥12 注释但实际只断言 ≥11）

### 10.2 截图（docs/screenshots；y 为原图像素，2× → CSS 减半）

- `sidebar-formation.png`（1440×7644）：Hero y 0–560；网络 y 600–1860；机动 y 1861–2317；图注释 y 2360–2510；Token 构成 y 2510–2990；成本 y 3000–3750；时间线 y 3760–4720；回执 y 4905–6145；KPI y 6190–6320；约束 y 6320–7210；折叠/页脚 y 7210–7644。
- `sidebar-narrow.png`（840×11488）：Hero 0–740；成本顶 ≈4480；回执顶 ≈7540；总高 11488。
- `sidebar-plan-expanded.png`（1440×9490）：底部“计划层详情（展开）”仍显示“（展开）”；阶段流与网络重复。
- `legacy-host-fallback.png`（1440×4576）：Hero/KPI/模式要求三处重复；6 处旧 Host/不可用提示；执行区直接展开。
- `session-panel-summary.png` / `session-panel-card-360.png`（840×1048）：340 宽卡；预算行与 hint 连续重复；图例 4 项；成本行“并发 1/8”再出现。
- 对照：`formation-overview.png`、`sidebar-execution-expanded.png`、`mode-selector.png`。

### 10.3 实测数字与记录

- 0.9.0 交付记录 §4：侧栏区块 y；32 节点 420/720 默认/展开高度；对比度 0 低（浅 4.92/4.79、深 4.60/4.70、fallback 4.91、卡片 4.92/5.51/6.80、旧 Host 4.91、hero 4.79–4.92）；reduced-motion 125 元素；轮询 3.1s 稳定。
- README Known limits：卡片 369/410/429；`!important` 348/338 取舍；轮询/无共享；32 节点上限与截断；无 axe/读屏/真实外壳；`swarm-lite` 不兼容；回执非自动验收/无历史；写域/模型策略/自定义方向未做；Mission Deck 无账本。
- Mission Deck（desktop profile 已安装 0.10.1）：`~/.dsh/profiles/desktop/package.json:6`；`~/.dsh/profiles/desktop/node_modules/@jiyr0119/dsh-mission-deck/src/shared.ts:14,17`（`TAB_KIND='mission-deck'`、`MISSION_NAMESPACE='jiyr0119MissionDeck'`）；`src/host/remote.ts:79-94`（只读 `snapshot`/`team`）；`src/host/adapters.ts:33-100`（读取 `storages/swarm-board`、tower、context、subagents——注意它读的是 **swarm-board**，与 `swarm-formation` 目录无关）。
- IMPACT.md（设计线）：测试 275；179 字号字面量/12 值/118 处 <12；16 个 eyebrow 锚点；docs 25 项守卫；截图 9 张 13.94 MiB；`lib/client.js` 465,261 B 无预算；/tmp 重渲脚本已丢失。
- TYPOGRAPHY.md（设计线）：12 个数值字号 + 1 相对字号；展开常量后 264 处有效引用中 11px 146 处（55.3%）、11–11.5 200 处（75.8%）；8 种字重（非标准 550/650/660/680 占 43%）；13 种行高 + 3 种 SVG px；排版 token 0 个；字号下限定义 4 处各自为政；宿主字阶/字体 token 抽取。
- CHALLENGE.md（独立反方）：同意批评有事实基础；建议最小高价值范围=视觉/字体/密度一个主题，i18n 单独 0.11，复制/导出与全量 axe 延后；指出卡片“死 CSS”、裸卡 369/410 vs 截图约 490、hero 观察时间/只读迁移、harness 未入库。
- DSH 宿主提取（`app.asar`，0.4.0-rc.1）：`dsh-client-locale` README/源码（`ctx.locale.register/bind/resolveText`、`addLanguage`、`PropsLocale`、`LocaleFace`、`FALLBACK_LOCALE='en'`、8 种内置 locale）；`dsh-client-ui-slots` `locale?: string`/`PropsLocale`；`dsh-client-ui-plan`、`dsh-client-ui-session-panel` 的字典注册与 `t` 用法；`package.json dsh.client.inject` 列 locale；`dsh-client-ui-session-panel` 面板 `width: clamp(300px, …, 360px)`；宿主字阶 token `--dsw-font-xxxs-11/xxs-12/xs-13/s-14/m-18/l-20/xl-24`、`--dsw-font-family`、`--ds-font-family-code`、`--dsh-content-font-size`/`--dsh-code-font-size` 与 delta。
- 临时提取物与裁剪图：`/tmp/ux-scout-aux/`（不随报告交付；共享目录只保留本报告）。

### 10.4 推断清单（不是现状事实）

- 所有“目标高度/节省比例/回执顶位置/卡片目标值”均为基于截图与区块高度的估算，需 v0.10 实测。
- 560–680 宽“模型名折 3 行”为按宽度与 720 实测外推；未在 560/600/640 实拍。
- i18n key 数（300–350）、工作量（0.5–1 / 3–5 人日）为估算；英文文案长度影响布局为经验判断，无英文实拍。
- 用户对英文 UI 的需求强度无数据（无遥测/反馈）；建议基于“插件已双语 + 发行在 npm”的定位，而非量化需求。
- Mission Deck 的“回执 vs 任务舱”口径混淆风险、入口价值为判断（安装与 API 已实证）；写域冲突价值、成员搜索价值为判断（附内置方向与上限证据）。
- 真实读屏/axe/键盘/触控表现未实测（0.9 遗留）；本文只基于代码与既有像素审计。

---

## 附录 A：建议的验收测试片段（可直接落成脚本/断言）

**A1 短语计数（DOM 文本，默认 6 节点夹具）**

```text
visibleText(root) = 所有可见文本节点拼接（排除 aria/隐藏列表/折叠内容；或按需全量）
断言：
  count(visible, "非计费") <= 2
  count(visible, "四桶合计") <= 1
  count(visible, "fork") <= 2
  count(visible, "可能重复") <= 2
  count(visible, /不按 0 计|不计入合计|未计入总/) <= 2
  count(visible, "只读") <= 2
  count(visible, "非自动验收") <= 2
  count(visible, "「覆盖」≠「通过」") === 1
  count(visible, "强制") <= 2  // 且不存在计划 KPI strip / 约束总览节点
legacy 夹具：
  count(visible, "旧 Host") <= 1
  count(visible, /不可用|不显示 0/) <= 2
反删除断言（口径/折叠内必须存在）：
  "四桶合计", "含缓存读", "fork", "可能重复", "不含主理人", "非计费",
  "不伪造 0"/"不按 0 计", "主理人自报", "非自动验收", "覆盖」≠「通过",
  "未验证项不推断通过", "无 Stop/控制", "不代表阶段进度或完成度",
  "提示词建议，非硬并发", "模式在会话创建时锁定"
```

**A2 高度与区块位置（Playwright + 夹具）**

```text
viewport=720, fixture=6 nodes:
  totalHeight <= 3000; costTop <= 1400; receiptTop <= 1800
  order: hero < overview < receipt < plan < sources
  plan/open=false; sources/open=false; timeline/open=false (rows>4)
viewport=420: totalHeight <= 4600; costTop <= 2000; receiptTop <= 3000
viewport=420, fixture=32 nodes: defaultTotal <= 5800; overview <= 4300
375/420/560/600/640/720: documentElement.scrollWidth === clientWidth
card: 340 bare <= 360, shell <= 420; 300 bare <= 360; no overflow 4-stage long-name
```

**A3 刷新/未知（fake timers）**

```text
t0 success -> text "更新于" matches clock
t0+2.5s failure -> top alert "刷新失败" + "上次成功" + old data retained
retry success -> alert cleared, updated time changes
document.hidden -> paused indicator (or ARIA/title) ; visible -> immediate read
unknown=2 -> hero visible "2 未知"; card "运行中 0（2 未知）"
error code no-remote -> localized actionable text (zh/en), no raw English in zh
```

**A4 可访问性**

```text
axe(container, { rules: { 'color-contrast': off (jsdom) } }) -> 0 critical/serious
playwright axe + color-contrast -> 0 critical/serious
Token 构成: getByText(memberName) in accessibility tree; role=img label includes summary
时间线: each row announced once (rows not role=img + hidden list, or vice versa)
root lang === 'zh-CN' (interim) / active locale
focus: Tab through [CTA, fold buttons, details summaries, retry, refresh, copy] ->
       computed outlineWidth >= 2px and outlineStyle != none for each
targets: summary >= 24 high (prefer 32); buttons >= 24 (prefer 36-40)
reducedMotion: page.getAnimations() empty
```

**A5 字阶/对比度（M3）**

```text
all visible text: computed fontSize in {12,13,14,16,20,28} (whitelist-only exception: ASCII mono micro <= 11)
body/caveat 13/1.6; label/aux 12/1.6; no 11.5/12.5/13.5; font weights in {400,500,600}
multi-line CJK caveat: lineHeight/fontSize >= 1.6
mono elements: computed fontFamily includes host code stack; no bare "monospace" tail
contrast: every visible text >= 4.5 on light/dark/fallback/card/hero/legacy; worst 10 logged
```

---

*报告完。未修改仓库；本报告写入 `/tmp/swarm-v10/audit/NEXT-ROUND.md`，临时裁剪图与宿主提取物在 `/tmp/ux-scout-aux/`。*
