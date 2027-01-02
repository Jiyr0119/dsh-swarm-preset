# 蜂群模式插件方案 v0.4 — 蜂群编队：参考 Agent Hive，保持 DSH 原生

> 2026-12-29 · 修订原因：避免和 Mission Deck（任务舱）重名/重复；官方已经展示子智能体名单与状态，蜂群插件应该展示**不同方向、不同编队、不同闸门**，而不是再做一张“任务卡”或第二份子代理列表。
> v0.4 追加：参考 `ccch1mneyyy/dsh-go` 的 Agent Hive，吸收“独立作答/盲评”和席位级配置；不引入跨设备、自建房间协议或 peer 通信。
> v0.6 修订（2026-12-30）：席位 id 与 5 个模板岗位口径、M1.5 展示升级、M2 只读执行态聚合与席位归位（`swarm_seat`）；交付与验收见 [ROADMAP.md](../ROADMAP.md) 的「0.6.0 — M1.5 展示与执行态聚合」。
> v0.7 修订（2026-12-30）：A+B 图表升级——计划层图形化（SVG 阶段流、读写/模型构成条、计划 vs 预算尺、约束总览 + 闸门轨 + 验收强度计）与已归位席位执行图表（`seatRuntime`、容量条、归位点阵、席位执行卡、迷你派员时间线、摘要迷你执行行）；交付与验收见 [ROADMAP.md](../ROADMAP.md) 的「0.7.0 — A+B 图表升级」。
> v0.8 修订（2026-12-30）：**编队总览**——全部真实后代（`agentNodes`，≤32，含未归位/嵌套/机动）的只读编队网络、Token 构成、舰队时间线、悬浮卡迷你编队图；侧栏首屏重排为「编队总览 → 计划 KPI → 约束与交付」，旧计划层与已归位席执行图表默认折叠；`swarm_form` 对用户 `/swarm direction` 的优先级改为代码原子强制。交付与验收见 [ROADMAP.md](../ROADMAP.md) 的「0.8.0 — 编队总览（agentNodes）」；0.8.0 已发布 npm（2026-12-30，`v0.8.0`）。
> v0.10 修订（2027-01-02）：**Quiet Precision / 静默精密**——以宿主表面 masthead、6 档字阶/3 字重（≥12px、无英文 eyebrow）、无渐变/无 keyframe 动效/无 violet-teal、绿只表运行中、回执墨/琥珀/红三态取代 Aurora Command；Token 构成与时间线移入默认折叠「运行明细」；计划 KPI 与约束合并；紧凑卡 340/300 ≤360 目标；`docs/preview.svg` 重绘；设计稿归档 `demo/v0.10-quiet-precision/`；可复现视觉 harness `scripts/visual/`。**已发布 npm 0.10.0（2027-01-02；verify-v10 PASS）**；设计规范见 `demo/v0.10-quiet-precision/SPEC.md`，基线/重跑见 `scripts/visual/README.md`。 冻结高度/契约矩阵由 `scripts/visual/shoot.mjs` 评估：720/6 ≤2800、420/6 ≤4600、32@420 ≤5800、首屏四区块 720 ≤1750 / 420 ≤3000、紧凑卡裸 ≤360、含壳 340 ≤420；字体/字重子集、0 字距、0 英文 eyebrow、中文 eyebrow 恰 1 次、绿只 running、回执 covered 墨色、无渐变/keyframes；新 `data-run-details` + 保留 `data-plan-details`/`data-execution-details`/`data-lead-guidance`/`data-source-notes`。 组件已落盘并完成定向收高；最终 harness（20 场景）全部通过冻结高度/契约矩阵（720/6 2500、420/6 3790、32@420 3750、卡 309.7/349.7 裸；32 节点全部展开 6278），最终门禁与 14 张截图已写入 CHANGELOG Verification 与 `docs/reports/v0.10.0-delivery.md`；**已发布 npm 0.10.0 并安装到维护者桌面 profile**。
> v0.9 修订（2026-12-31）：**两档模式 + 成本面板 + 交付回执 + Aurora Command**——移除 `swarm-lite`（不兼容变更：旧 lite 会话在新进程不可恢复，无自动迁移/隐藏 preset）；`swarm` 增加显式分诊，`swarm-pro` 去掉固定人数下限；`swarm_form` 只返回精简确认，playbook 由下一轮提示段注入；快照新增 `leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens` 与 `receipt`；新增 root-only `swarm_receipt`（`<stem>.receipt.json`，自报+证据，非自动验收）；侧栏/卡片 Aurora 视觉升级、前 6/前 8 折叠、单面板 in-flight 去重轮询；`publish.yml` 改为轮询 `npm view` 验证可见性（E409 不再当成功）。交付与验收见 [ROADMAP.md](../ROADMAP.md) 的「0.9.0 — 两档模式、成本面板、交付回执与 Aurora」。

## 0. 这次改了什么

- 对外不再使用「蜂群任务卡 / Swarm Deck」；统一叫 **「蜂群编队 / Swarm Formation」**。
- **只读揭示层，不是编排引擎**；从 0.6.0 起显示**已归位到当前方向席位的直属子代理**的只读聚合；v0.7.0 起为已归位席增加官方公开服务/投影的执行图表（容量、tokens/回合/步骤、最近活动、迷你时间线）；**v0.8.0 起边界改为「只读展示全部真实后代（≤32，含未归位/嵌套/机动）」的编队总览**——编队网络、Token 构成、舰队时间线与悬浮卡迷你编队图。仍不做阶段进度/完成度、不提供 Stop/控制、不直接读私有日志、不依赖 `dsh-context`。实时成员与 Stop 仍由 DSH 原生「子智能体」分栏负责；当前成员也可通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不依赖、不深链）。`seatRuntime` 与已归位席图表仍只覆盖已归位席；tokens/steps 为会话累计，fork 含继承历史并标「继承上下文」，父子可能重复计入、非计费、非成本结论。
- **不重做 Mission Deck** 的验收/证据/复核账本；v0.9.0 的交付回执是插件自有的、主理人自报+引用证据的文件（`<stem>.receipt.json`），不是 Mission Deck 的替代，也不自动判定通过。
- 引入两个独立维度：
  1. **模式（Mode）**：标准（`swarm`，含分诊）/ 专业（`swarm-pro`）—— 分诊与派员预算、提示词上限、严格度与模式验收要求；0.9.0 起为 **2 个 Agent preset**（原轻量 `swarm-lite` 已移除，属不兼容变更）；
  2. **方向（Direction）**：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答 —— 角色、阵型、交付物、计划闸门、写域和模型策略。
- 每个方向有 **5 个模板岗位**（可拆分/复用），每个 role 都带全局唯一席位 `id` 与**席位级** `model / effort / write`（模型/思考强度/写域）；完整 playbook 由下一轮 `swarm-formation:direction` 提示段注入（`swarm_form` 只返回精简确认并指向该段；`/swarm status` 亦打印 playbook），主理人用它来配置 `subagent`，并把 `subagent`/`subagent_fork` 的 `name` 设为席位 id，或在子代理返回 name 后用 `swarm_seat(seat, agent)` 显式登记归位。
- 方向由**运行时可切换的 playbook** 驱动：`/swarm direction <id>` 或 `swarm_form` 工具选择，Host 通过动态 `systemPrompt.section` 注入当轮编队规则。**不需要 2 × 6 = 12 个 preset。**
- 编队可视化展示「方向 / 阵型 / 计划槽位 / 席位矩阵 / 计划闸门 / 写域 / 模型策略」；0.6.0 增加基于官方子代理目录的**只读执行态聚合**（`subagentCount`、`subagentRunning`、`runtimeCapacity`、`seatAssignments`、`runtimeCatalog`、`runtimeObservedAt`）与席位归位；0.7.0 把计划层升级为图表组件（SVG 阶段流、读写/模型构成条、计划 vs 预算尺、约束总览 + 闸门轨 + 验收强度计），并为已归位席增加**席位执行图表**（`seatRuntime`，数据仅来自官方公开服务/投影）；0.8.0 首屏改为**编队总览**（全部后代 `agentNodes` 网络、Token 构成、舰队时间线）与悬浮卡迷你编队图，旧计划层图表与已归位席执行明细保留为默认折叠区；0.9.0 首屏升级为 **Aurora hero + 编队总览（网络 → Token 构成 → 会话成本 → 舰队时间线）+ 交付回执**，新增主理人/子代理 Token 成本字段与 `swarm_receipt` 回执，悬浮卡增加 hero 头、成本行与回执行；不重复阶段进度或完成度。
- 闸门/验收统一称为**计划闸门（提示词约束，不阻断、不自动验收）**与**模式验收要求**，不再暗示运行时强制。
- **发布可见性校验（0.9.0）**：`publish.yml` 的 “Publish to npm” 在 publish 成功或命中 `E409`/已 staged/已 published 冲突后，轮询 `npm view "$PACKAGE@$VERSION" version`（默认 40 次 × 15s，可用仓库变量 `VERIFY_ATTEMPTS`/`VERIFY_INTERVAL` 覆盖）直到版本可见；超时 `::error::` 并失败；非冲突错误原样失败，不再把 E409 当成功。

## 1. 产品结构

```
蜂群模式
├── 模式 Mode（会话创建时选择，锁定）
│   ├── swarm       蜂群模式（默认；分诊：直接/小协作/实质/复杂）
│   └── swarm-pro   蜂群 · 专业模式
└── 方向 Direction（会话内 /swarm 切换的编队 playbook）
    ├── research   研究取证
    ├── build      工程交付
    ├── review     审查审计
    ├── ops        排障应急
    ├── strategy   方案决策
    └── independent 独立作答
```

- **模式**决定：派员预算/提示词上限、模式验收要求、是否要求独立复核/反方、整体深度。
- **方向**决定：岗位槽位（5 个模板岗位）、协作阵型、交付物、计划闸门、写域和模型倾向。
- 例：`专业模式 × 审查审计` = 独立审查面板 + 反方 + 强制裁决；`标准模式 × 工程交付` = 架构、按写域并行实现、集成、独立测试。
- 方向数据在 [`directions.json`](../directions.json)；模式数据在 [`modes.json`](../modes.json)。`modes.json` 的 `"default": "swarm"` 只是包级声明默认值；新会话的实际默认取 profile 的 `agent-preset-registry.selectedDefault`（回退其 `default`），preset 注册表不读取 `modes.json.default`。
- **0.9.0 不兼容变更**：`swarm-lite` 已从 preset/数据/persona/代码/测试中移除。DSH 0.4.0-rc.1 无 fallback/隐藏/废弃 preset 机制：`agentPreset: swarm-lite` 的旧会话在新进程恢复时报 `Unknown agent preset: swarm-lite`（历史可只读打开；空白会话回退 Host 默认；升级前存活的 Agent 重启前不受影响；`isSwarmPreset('swarm-lite') === false`）。若 profile 的 `selectedDefault` 原为 `swarm-lite` 需改为 `swarm`；无自动迁移、无隐藏兼容 preset。本机扫描 1,101 个会话 header，`swarm-lite` 为 0，桌面 profile 为 `selectedDefault: swarm`。

### 为什么方向不是另一个 preset

DSH 的 Agent preset 在会话首轮后锁定；而同一个任务中可能需要从“研究”切到“审查”。方向做成 **preset 内的运行时 playbook**，模式保持 preset 层：

- 模式由 `agentPreset` 投影识别（`swarm` / `swarm-pro`）；
- 方向由 Host 按 session 记录，通过动态系统提示段和行为工具生效；
- 这样只有 2 个 preset，却有 2 × 6 种组合；自定义方向也不需要复制标准插件清单。

DSH 0.4 的 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` 支持按 agent 动态渲染段文本（`dsh-tool-agent-team` 已采用同样模式），因此方向 overlay 可行。M1-slim 已在隔离 profile 实测根会话上的注入与切换；子代理/侧会话由 `origin` 排除，单元测试覆盖。

## 2. 模式（Mode）

| id | 显示名 | 分诊 / 实质任务预算 | 默认派员 | 复杂任务 | 上限 | 模式验收要求 |
| --- | --- | --- | --- | --- | --- | --- |
| `swarm` | 蜂群模式 | 直接 0 · 小协作 1–2（上限 4）· 实质 4–6 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 直接 0 · 实质 6–8（不为凑数） | 6–8 | 8–12 | 16 | **强制独立验收 + 反方** |

两个 preset 仍共享标准能力清单；`swarm` / `swarm-pro` 的差异是 persona、分诊/派员预算/提示词上限和模式验收要求。**`swarm` 分诊**：直接回答/单文件/单命令/明确小改 → 0 个子代理；小协作（独立核查或 1–2 个互补工作包）→ 1–2 个（上限 4）；实质任务 → 4–6；复杂任务 → 6–10（最多 12），保留至少一个独立验收/反方视角，不重复派同质成员凑数。**`swarm-pro` 不再设固定人数下限**：实质 6–8、复杂 8–12（最多 16），保留至少一个独立验收与一个反方/替代方案视角，小任务可少派并说明理由。数量仍是**提示词预算 / 上限**（不是硬并发），运行时的硬容量仍是 Host 的 `subagent.maxActiveSubagents`。

**模板岗位 vs 派员预算**：每个方向有 5 个模板岗位（见 §3），可拆分/复用，不是硬席位上限。面板显式解释这层关系（均为中性提示，不是强制）：`swarm-pro` 的 5 个模板岗位低于 6–8 常规区间时，可按任务规模在模板之外增派独立验收/反方/交叉检查等视角（不强制补员；额外角色不参与席位归位）；`swarm` 的 5 个模板岗位落在 4–6 区间内；**不再有轻量合并提示，也没有“至少 6 / 补至 6”措辞**。**计划闸门**与**模式验收要求**是提示词要求（不阻断、不自动验收），不是运行时强制。

**预算 vs Host 容量**：模式上限可能高于 Host 的 `subagent.maxActiveSubagents`（硬并发），此时上限不可达；会话成本面板用中性的「Host 并发容量 vs 模式预算」仪表（运行中/已派/归位 x/y 对照模式常规/复杂区间与 Host 容量）如实显示，而不是当成通过/失败裁决。

**模式默认值**：新会话取 profile 的 `agent-preset-registry.selectedDefault`（回退 `default`）；`modes.json` 的 `default` 仅作声明。`swarm-lite` 移除后若 `selectedDefault` 悬空为 `swarm-lite`，新建会话报 `agent-preset/not-found`（无 Host 回退），升级前须改为 `swarm`。

## 3. 方向（Direction）

| 方向 | 阵型 | 交付物 | 计划闸门（提示词约束） | 写域 |
| --- | --- | --- | --- | --- |
| **研究取证** `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 全部只读 |
| **工程交付** `build` | 架构 → 并行实现 → 集成 → 验收 | diff、构建/测试结果、接口与回滚说明 | 构建通过、相关测试通过、独立验收 | 按互不重叠模块写域 |
| **审查审计** `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 全部只读 |
| **排障应急** `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置与回滚、验证结果 | 根因或未证实项、回滚方案、处置后验证 | 批准前只读，处置限指定写域 |
| **方案决策** `strategy` | 选项（含成本/可行性）→ 反方 → 综合 | 决策矩阵、推荐与假设、下一步验证 | 至少两个可比较选项、假设与证据、反方意见 | 全部只读 |
| **独立作答** `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 全部只读 |

完整的岗位槽位、交付物、写域、模型策略和 `leadGuidance` 在 `directions.json`。`swarm_form` 工具返回该方向的结构化 playbook，Host 的系统提示段把 `leadGuidance` 注入根会话。`directions.json` 中每个 role 都带全局唯一席位 `id`（规则 `^[a-z][a-z0-9-]{0,31}$`，六个方向共 30 个；例如 `research-src-a`、`build-impl-a`、`review-logic`、`independent-answer-a`）；席位 id 同时是推荐给 `subagent` 的 `name`，用于把实际代理归位到计划席位。

### 角色槽位（计划层）

方向定义的是**计划槽位**，不是实际 agent 名单。每个方向有 **5 个模板岗位**，可拆分/复用；模式给的是派员预算/提示词上限，不是岗位上限：

- research：来源侦察 ×2（`research-src-a`/`research-src-b`）、事实核查（`research-fact-check`）、反方（`research-devil`）、综合（`research-synth`）；
- build：架构 / 接口（`build-arch`）、实现 A/B（`build-impl-a`/`build-impl-b`）、集成与构建（`build-integrate`）、独立测试（`build-verify`）；
- review：逻辑/兼容（`review-logic`）、安全（`review-security`）、性能/成本（`review-perf`）、反方/替代方案（`review-devil`）、独立裁决（`review-verdict`）；
- ops：现象/时间线（`ops-timeline`）、日志/指标（`ops-logs`）、假设反驳（`ops-hypothesis`）、处置/回滚（`ops-mitigate`）、处置后验证（`ops-verify`）；
- strategy：选项 A/B（`strategy-option-a`/`strategy-option-b`）、成本/可行性（`strategy-cost`）、反方/风险（`strategy-devil`）、综合决策（`strategy-synth`）；
- independent：作答 A/B/C（`independent-answer-a`/`independent-answer-b`/`independent-answer-c`）、差异/反方（`independent-diff`）、综合（`independent-synth`）。

每个 role 在 `directions.json` 里还有 `model`、`effort`、`write` 三个席位字段。例如 build 的实现 A 是 `主模型 / high / 写域：backend/**`，独立测试是 `独立模型 / high / 只读`。目前它们是**建议配置**，由主理人在调用 `subagent` 时使用；不是 DSH 运行时强制。`write` 在界面中编码为 R（只读）/ W（写域），并辅以文字与边框冗余。

实际子代理由 DSH 的 Agent Team / subagent 创建，官方「子智能体」分栏展示实时名单与状态；Swarm Formation 仍不做第二套实时成员/控制台：**0.6.0–0.7.0** 的只读执行态聚合只在席位旁显示**已归位**的直属子代理名（名称约定或显式登记）；**0.8.0 起**改为**只读展示全部真实后代（≤32，含已归位/未归位/嵌套/机动）的编队总览**（编队网络、Token 构成、舰队时间线），并保留已归位席的容量条、归位点阵、席位执行卡与迷你派员时间线（仅用官方公开服务/投影；缺失逐字段 `null`，fork 继承标「继承上下文」）。不做阶段进度/完成度、不提供 Stop/控制、不直接读私有日志；实时成员与 Stop 仍归官方分栏。

## 4. 运行时行为

### 4.1 用户/主理人如何选方向

- **用户**：输入 `/swarm direction research`（`/swarm` 无参数显示当前状态，`/swarm list` 列出方向，`/swarm help` 显示用法）；只影响当前会话的编队，不改 preset，不影响其他会话。用户选择是**权威方向**，由代码强制：`swarm_form` 只能确认同方向，不能覆盖不同方向。
- **主理人**：调用 `swarm_form(direction, note?)` 工具获取当前方向的 playbook，并写入当前会话的编队状态。没有用户指定时，主理人按任务选择默认方向，并在最终回复里说明。若用户已通过 `/swarm direction` 指定了不同方向，`swarm_form` 会拒绝并提示用户用 `/swarm direction <id>` 切换（`writeFromTool` 在同一 per-session 队列任务内完成读 → 检查 → 写，避免与并发命令竞态）；同方向则确认并保持 `source: 'user'`。
- **主理人派员时**：把 `subagent` / `subagent_fork` 的 `name` 设为席位 id（默认名称约定），或在子代理返回 name 后调用 `swarm_seat(seat, agent)` 显式登记；显式登记优先。归位只是位置声明，不代表完成或验收；归位后的席位会进入编队网络与已归位席执行图表（容量条、席位卡、迷你时间线），其中 tokens/steps/turns 是会话累计值。未归位/嵌套的真实后代也会出现在编队总览的机动组中。
- **席位建议的平台范围**：席位 `model` / `effort` 建议用于 `subagent` spawn（`provider` / `model` / `reasoning_effort` 路由字段）；`subagent_fork` 在标准 preset 下未启用路由字段；本 preset 未启用 `interrupt_agent`，Stop/续接属于 DSH 官方 UI。
- 方向可以随新任务切换；已派出的子代理不会被自动重启/取消。切换后，后续步骤的提示段使用新方向，执行态只显示属于当前方向席位的绑定。模式仍不可热切换。

### 4.2 动态系统提示段

Host 侧注册两个按 agent 求值的 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）：仅当会话 preset 为 `swarm` / `swarm-pro` 且是根会话时渲染，说明模式预算/提示词上限与模板岗位关系、如何选择方向和用户覆盖规则（用户方向以用户为准，`swarm_form` 不能覆盖，只能确认同方向）、计划闸门与席位配置是提示词/计划要求、按方向席位 id 命名或调用 `swarm_seat` 登记的约定，以及交付前用 `swarm_receipt` 写回执的要求（自报+证据、非自动验收）。该段保持紧凑：中文/英文测试用例分别 831 / 844 字符（旧 742 / 770），断言 ≤1200；`directionPrompt` ≤875 不变；
- `swarm-formation:direction`（order 15010）：在同一范围内、且当前会话已有有效方向时渲染，包含 `leadGuidance`、槽位/席位（含席位 id）、计划闸门、写域、模型策略和命名/登记约定；结尾边界句更新为：编队总览只读展示全部后代（≤32，含未归位/嵌套）、不显示阶段进度、不提供停止/控制、实时成员与控制看官方「子智能体」分栏、席位 model/effort 建议用于 spawn、fork 在标准 preset 下未启用路由字段；
- spawn 子代理使用 `standard` preset，不会注入这两个段；fork/side 会话会继承父 preset 和历史，但 `origin` 为 `subagent` / `side` 时同样不注入，`swarm_form` / `swarm_seat` / `swarm_receipt` 也不会出现在它们的工具列表中（静态 persona 与继承历史仍是后续要评估的边界）；
- 方向切换后，下一次组装发送新段（DSH 发送 replacement/系统消息更新）；不会重放旧指令。M1-slim 实测：`review → build` 后新的 `system/message` 只包含 build 的方向内容；v0.6.0 只调整提示文本（席位 id、计划闸门与命名/登记约定），注入机制未变。

> 可行性依据：`dsh-tool-agent-team` 用 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` + `agent/created` / `session/event` 同步每个 agent 的工具和提示段；`dsh-plan-mode` 也按 agent/session 动态处理。M1-slim 已写最小实现，并在隔离 profile 验证根会话注入、方向切换与 `swarm_form` 的按 Agent 可见性；完整验收记录见 [ROADMAP.md](../ROADMAP.md) 的“M1-slim 实施状态”。

### 4.3 Host 状态与工具

- 每个 session 的编队状态保存在插件自己的 journal（例如 `<DSH_HOME>/swarm-formation/<session>.json`），不写会话日志；字段：`direction`、`updatedAt`、`source`（user/tool）、`note`。
- **席位绑定存储**：`<stem>.seats.json`（与 journal 同目录），记录显式登记的 `seat → agent` 绑定；文件 `0600`、临时文件 + rename 原子写；损坏或缺失视为无绑定。显式登记优先于同名约定。
- **交付回执存储（0.9.0）**：`<stem>.receipt.json`（与 journal 同目录，`{ version: 1, receipt }`），同一 `0600`/原子写/每会话队列；只保留最新一份（`swarm_receipt` 覆盖旧回执）；缺失或畸形读作“无回执”。
- **只读 Remote**：`swarm.formation(sessionId)` 返回模式、方向 playbook、可用方向/模式列表、计划所需数据，以及执行态聚合字段：`subagentCount`、`subagentRunning`、`runtimeCapacity {running, limit}`、`seatAssignments`（只含已归位到当前方向席位的直属子代理）、`runtimeCatalog`（`ok`/`partial`/`unavailable`）、`runtimeObservedAt`；0.7.0 新增可选的 `seatRuntime: SeatRuntime[]`（只含已归位席，≤5）；0.8.0 新增可选的 `agentNodes: AgentNode[]`（全部真实后代，≤32：`agentId`/`agentName`/`parentId`/`depth`/`seatId`/`seatSource`/`running`/`live`/`tokens`/`steps`/`turns`/`durationMs`/`createdAt`/`lastTurnEndedAt`/`lastTurnCompleted`/`activeSince`/`model`/`provider`/`effort`/`inherited`/`inheritedEventCount`/`timelineEnd`）。`seatRuntime` 字段：`seatId`/`agentId`/`agentName`、`running`(bool|null)、`live`(bool|null)、`tokens`、`steps`、`turns`、`durationMs`、`createdAt`(epoch ms)、`lastTurnEndedAt`、`lastTurnCompleted`、`activeSince`(epoch ms，未结束回合开始时间)、`model`/`provider`/`effort`、`inherited`、`inheritedEventCount`、`timelineEnd`。计划槽位数由客户端从方向的 `stages` 计算。**0.9.0 新增**：可选 `leadTokens`/`leadCacheReadTokens`（根会话 live `tokenUsage` 四桶和/缓存读，读不到为 `null`，不读根日志）、`childrenCacheReadTokens`（所选 `agentNodes` 缓存读之和；任一未知/无方向/目录不可读但非空且无节点为 `null`，`ok` 且无后代为 `0`），以及 `receipt: DeliveryReceipt | null`（`summary`、`acceptance[{criterion,evidence,status}]`、`verification`、`gaps`、`createdAt`、`direction`）；成本字段与 `agentNodes` 同出现规则（无方向/旧快照省略）。
- **官方数据源**：聚合来自 `ctx.subagents.listDescendants`（child 计数（含下级/已结束）与成员名/常驻信息）、`ctx.agents.get(id).status`（真正在跑 turn 的运行中数量）、`ctx.subagents.capacityOf`（占用/上限），由 `src/host/remote.ts` 的 `collectRuntime` helper 统一采集。`seatRuntime` 只对已归位席采集，来源为官方 `sessionProjections`（`tokenUsage`/`sessionStats`/`subagentTiming`/`modelSelection`；live 会话用 `getProjections`，冷 header 用 `getProjectionsFromCache`，每次同一显式 key 列表）、`sessions.get`/`sessionQuery.filterSessions`（会话 headers）、`agents.get(id).status`（running）、根会话 `subagentCatalog` 投影（`createdAt` 回退），必要时使用 `sessionQuery.observeSession(id, { projectionMode: 'none' })` 回退（0.8.0 起仅已归位且非 external 的席位允许深读；未归位节点只读 headers + 零 I/O 投影缓存）；服务/投影缺失时逐字段 `null`，不伪造 0。`tokens` 为四个 `tokenUsage` 桶之和；`durationMs` 为 `settledMs` 加上运行中未结束回合的已耗时；`activeSince` 来自 `subagentTiming.active.since`；`timelineEnd` 为 `lastTurnEndedAt ?? (running ? 观测时间 : null)`（运行中席位在 UI 中一律画到观测时间，即使上一回合已有结束时间），绝不从 `active` 的最后事件或当前时钟推导。`createdAt`/`lastTurnEndedAt` 等时间戳为 epoch ms；fork 子代理的 `tokenUsage`/`sessionStats` 含继承父历史，`inherited=true`（`header.isSeeded` 或观测到继承前缀）时 UI 标「继承上下文」，timeline 仍从子代 `createdAt` 开始。目录部分或全部不可读时按 `runtimeCatalog` 诚实降级（不可用显示 `—`，不显示 0、不伪造；部分可读时注明计数可能偏小）；不直接读私有日志。**0.8.0 `agentNodes`**：全部可识别后代按目录顺序输出，上限 `MAX_AGENT_NODES = 32`；超过时按「已归位席 + 祖先链 → 运行中 + 祖先链 → 目录顺序（连同仍在额度内的祖先）」选择并保持目录顺序；无方向或目录不可用时省略。身份：无 id 行跳过（仍计入 `subagentCount`）；`agentName` 回退 `name → label → path → 固定占位「未命名成员」`（绝不回退原始 agent/session id；id 仅作内部 key）；`depth` 非法回退 1；`parentId` 空时 depth 1 取根 session id；重复 id 取首行。`external`（`mode: 'external'`，无本地 Session/Agent）的 `running`/`live`/用量/时间保持 `null`（状态未知），不新增 `mode` 字段。`subagentCount > agentNodes.length` 只表示「另有 N 个未入图」，`agentNodes.length === 32` 才是上限信号。`agentNodes` 与 `seatRuntime` 由同一趟 `collectAgentRuntime` 生成。**0.9.0 成本与回执**：根 `tokenUsage` 经一次受保护 `getProjections(root, ['tokenUsage'])` 读取（仅 live 会话；服务/投影缺失 → `leadTokens`/`leadCacheReadTokens` 为 `null`）；`childrenCacheReadTokens` 在选中节点全部有缓存读时才求和，否则 `null`；`receipt` 由 `FormationStore.readReceipt` 读取（异常按 `null`）。成本字段与回执都只来自官方公开投影与插件自有文件，不读私有日志。
- **快照契约**：客户端解析时对运行态字段做形状/数值校验（容量为非负有限数；`seatAssignments` 上限 64 项；`seatRuntime` 为可选数组、解析上限 16 项、每条目要求字段齐全且类型合法；`agentNodes` 为可选数组、解析上限 32 项、每条目要求字段齐全且类型合法（`seatId` 需匹配 `SEAT_ID_PATTERN`，`seatId`/`seatSource` 同为空或同有值）；非法条目/快照按既定严格策略拒绝）；旧 Host 仅含 `subagentCount` 时不渲染执行态块，旧 Host 无 `seatRuntime` 时不渲染席位卡/时间线（聚合 KPI/降级保持），旧 Host 无 `agentNodes` 时编队总览显示仅计划回退并直接展示旧聚合块（不折叠）。0.9.0 解析器另校验：`leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens` 为可选的非负整数或 `null`；`receipt` 可选可空，存在时做整体严格校验（summary 非空≤2000、acceptance 1–12 项且 criterion≤300/evidence≤1000/status 合法、verification 为 string|null≤1000、gaps 0–12 条每条≤300、createdAt 字符串、direction 为 string|null），畸形则拒绝整个快照；旧 Host 无成本字段时不渲染成本面板/成本行，无 `receipt` 字段时不渲染回执区（hero `—` + 旧 Host 说明），新 Host `receipt: null` 显示「尚未写交付回执」空态（不显示 0/0）。非蜂群会话保持 legacy 形态（不调用运行态服务）。
- 工具：
  - `swarm_form(direction, note?)`：通过 `AgentToolRegistry` 只对蜂群模式根 Agent 可见；**0.9.0 起返回精简确认** `{ ok, source, direction: { id, name, description, formation }, updatedAt, note, effect, playbook }`（`playbook` 为固定说明：完整 playbook 已注入下一轮系统提示段）；不重复返回 `stages`/`gates`/`writePolicy`/`writeScopes`/`modelPolicy`/`outputs`/`leadGuidance`；写入当前会话方向。声明 `host: 'independent'`；0.8.0 起经 `FormationStore.writeFromTool` 原子校验用户优先：不同方向的用户方向会抛错（journal 不动），同方向确认并保持 `source: 'user'`；结果含 `source` 与 `effect`；
  - `swarm_seat(seat, agent)`：显式席位归位，只对蜂群模式根 Agent 可见（root-only，工具体二次校验调用方与当前方向席位）；写入 `<stem>.seats.json`；显式绑定优先；席位 id 来自系统提示段中的 playbook 或 `/swarm status`；
  - `swarm_receipt(summary, acceptance, verification?, gaps?)`（0.9.0）：交付回执，只对蜂群模式根 Agent 可见（root-only + 工具体校验 origin/preset，子代理/侧会话/非蜂群拒绝）；校验字段/上限/未知字段/空文本；写入 `<stem>.receipt.json` 并覆盖旧回执；不改变方向或子代理，不自动判定通过；结果与快照 `receipt` 一致；
  - `swarm_status()`：M1-slim 起未实现，0.6.0–0.9.0 仍未实现；等价信息由 `/swarm` 命令和只读 Remote 提供。
- 新命令：`/swarm`（无参数显示状态）、`/swarm status`、`/swarm list`、`/swarm direction <id>`、`/swarm help`；命令只打印文本，不打开侧栏；子代理/侧会话与非蜂群会话拒绝修改方向。
- 不新增编排动作、不创建 Agent Team 任务、不修改 Mission Deck；不提供 Stop/控制、不做阶段进度/完成度、不自动验收。执行图表与编队总览是只读的会话累计指标，不是控制面或完成度指标。回执是主理人自报+证据（“覆盖 ≠ 通过”），不是验证账本。

### 4.4 可视化：编队总览（v0.8）+ 成本/回执（v0.9）+ 计划层图形 + 已归位席位执行图表（v0.7）

**v0.10.0 信息层级（当前实现，Quiet Precision）**：右侧栏首屏为宿主表面 masthead（短 accent 基线、中文 eyebrow `蜂群编队 / 编队与执行`、方向/模式/来源/观察、20px 编队标题、描述、四事实、还差行）→ 编队总览（仅 `FormationNetwork`；`机动 / 未归位` 组默认折叠：外层展开显示前 6 个机动根 + 内层「展开其余 N 个机动成员」控件，全部展开 30 人时实测 6278px）→ 会话成本 → 交付回执 → 默认折叠运行明细（Token 构成 + 舰队时间线）→ 常显计划与约束（4 卡 2×2 + BudgetNote）→ 折叠的计划层详情 / 执行明细 / 主理人指引 / 数据来源。悬浮卡为 QP 紧凑卡：首行品牌 + 实色「打开编队」CTA → meta（方向 · 模式 · 观察时间）→ 20px 编队标题 → 四事实 → 4 阶段归位轨 → 成本/回执行 → 还差摘要 → 页脚自报 + 只读快照；无深色迷你 hero/图例/chips。旧 Host 省略成本/回执行与自报徽标，不伪造 0。v0.9.0 的 Aurora 顺序见下段历史说明。

**v0.9.0 信息层级（历史；v0.10.0 已由 Quiet Precision 取代）**：右侧栏首屏为 **Aurora Hero**（`HeroBand`：标题、静态模式 pill × 方向、来源/时间、阵型与描述、4 个同源摘要——运行中/已归位/总 Token/验收覆盖、「还差：…」（gaps + 所有非 covered 项；全 covered 且无 gaps 才显示满覆盖））→ **编队总览**（`FormationNetwork` 编队网络 → `TokenShareBar` Token 构成 → `SessionCostPanel` 会话成本 → `FleetTimeline` 舰队时间线）→ **交付回执**（`ReceiptCard`）→ 计划 KPI → 约束与交付；随后是默认折叠的「计划层详情：阵型 / 席位 / 预算」与「已归位席位执行明细（旧聚合）」（有 `agentNodes` 时折叠；旧 Host 无 `agentNodes` 时旧执行聚合直接可见）；末尾为脚注区。悬浮卡为：深色迷你 hero 头（标题/模式 pill/观察时间/「打开编队」CTA）→ `MiniFormationGraph`（主理人 chip、阶段点阵、状态图例、≤4 成员 chip、4 格 KPI）→ 成本行（总 Token / 缓存读 / 并发 / 非计费）→ 回执行（三态条 + 部分覆盖 x/y 或尚未生成）→ 预算行 → 闸门/验收 chips；旧 Host 显示旧迷你执行行并省略成本/回执行。旧 Host 无成本字段时不渲染成本面板/成本行（保留子代理口径 `TokenShareBar`）；无 `receipt` 字段时不渲染回执区（hero `—` + 旧 Host 说明）；`receipt: null` 空态不显示 0/0。

**编队总览（0.8.0）**：
- **网络**：主理人 → 阶段列（宽 ≥560px；窄版竖向轨道卡）→ 席位（已归位 agent 卡：状态/agent 名/命名归位/登记归位/token 条/turns/steps/模型·强度/继承徽章；未归位模板席：`未归位` + 计划配置）→ 机动/未归位组（直属 + 嵌套，嵌套缩进显示 `来自 <parent>`）。状态：`运行中`（running=true）/`未运行`（false）/`状态未知`（null）/`未归位`（计划席无成员）。`parentId` 命中节点 → 归到该父；父不在节点集合时 depth≤1 或 null → 挂主理人；更深孤儿/自指/成环 → 回退机动组或主理人并说明，永不成环。显示截断提示（另有 N 个未入图）与仅计划回退；连线不表达进度。
- **Token 构成**：已归位/机动堆叠 + 运行中；已知合计；未知不计入合计、不按 0；继承重复警告；非成本结论。
- **舰队时间线**：共享轴；起点=目录 `createdAt`；运行中延伸到观测时间；已结束/未知取最近回合结束或 `timelineEnd`；无终点仅起点；缺 `createdAt`/观测时间不补造、不用当前时钟；非阶段进度/完成度。
- **数据**：`agentNodes`（见 §4.3/§6.2）；无方向/目录不可用/旧 Host 时仅计划回退并说明，不显示 0 或猜测成员。
- **测试**：`test/dom/formation-graph.test.tsx` 覆盖网络/Token/时间线/迷你图/截断/未知/继承/回退/轮询；`test/host.test.ts` 覆盖选择/优先级/深读/external/解析；`test/dom/panel.test.tsx` 覆盖首屏顺序、折叠与旧 Host 可见性。

v0.7.0 的 A+B 升级与 v0.6.0 的数据口径保留如下（历史实现说明；其中「不列未归位名单」已被 0.8.0 的只读全部后代总览取代，已归位席执行图表仍保留在折叠区）。v0.7.0 在两级可视化（右侧栏完整视图 + 会话悬浮摘要）上做 A+B 图表升级，v0.6.0 的信息层级与数据口径保留。A 只用 `directions.json` / `modes.json` / 会话 journal 数据；B 只读 DSH 官方公开服务/投影。

1. **右侧栏完整视图（主视图）**
   - 用 `sidebarRightTabs.register` 声明 `蜂群编队` tab，内容由 `sidebar.right.pane.tab` 渲染；
   - **头部与 KPI 条（0.8.0 起 eyebrow 为 `蜂群编队 / 编队与执行`；KPI 在编队总览之后、约束与交付之前）**：模式 × 方向；KPI 条（模板岗位 / 派员预算 / 提示词上限 / 验收）与预算口径说明（模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；lite/pro/standard 与 5 个模板岗位的关系）；
   - **A 计划层图形**（仅用现有计划数据；0.8.0 起整组位于默认折叠的「计划层详情：阵型 / 席位 / 预算」）：
     - **SVG 阶段流**：宽布局横向阶段列（编号 `01`/`02`…、阶段名、`×N` 并行宽度、席位节点）+ 阶段间连线/扇出分支/汇流；窄布局按容器宽度切换为竖向轨道卡片，不横向滚动；节点保留 R/W 编码（W 写域实线/斜纹 + 文字，R 只读虚线 + 文字，其他写域保留原文）与已归位/未归位显示；`role="img"` 完整 `aria-label`；
     - **读写构成条**：W/R/other 堆叠条 + 数值/百分比图例；
     - **模型分布条**：主模型/独立模型/轻量/其他堆叠条 + 数量/百分比，「其他」保留原模型名；
     - **计划 vs 预算尺**：0..max 轨道、常规/复杂区间带、计划/模板席位标记；lite 溢出/pro 低于下限给中性提示；保留原预算口径说明；
     - **约束/闸门可视化**：约束总览四格（闸门/验收/写域/交付 + 小图形）；计划闸门 `GateRail`（G1/G2… + 琥珀菱形 + 文本，不显示通过/阻断/归属）；模式要求 `VerificationMeter`（可选=1/建议=2/强制=3，要求强度非进度）；写域边界/交付物保留。明确口径：闸门无阶段/席位归属，不映射阶段流，不显示通过状态；
   - **B 已归位席位执行图表**（只对已归位席，≤5；数据仅来自官方公开服务/投影；0.8.0 起位于默认折叠的「已归位席位执行明细（旧聚合）」，旧 Host 无 `agentNodes` 时直接可见）：
     - 容量条（running/limit + 运行中指示）；归位点阵（x/y 模板席）；席位执行卡（状态 running/未运行/状态未知；token 条相对已归位席最大值 + 数值；回合/步骤；最近活动：本轮开始/最近回合结束/`—`；当前/下一模型；继承徽章；来源 命名归位/登记归位）；迷你派员时间线（`createdAt → lastTurnEndedAt`，running 时 → observedAt；无结束仅起点；固定口径句；不伪造结束时间）；降级说明（catalog unavailable/partial、`agents` 缺失、投影缺失、旧 Host 无 `seatRuntime`）；
     - 缺失逐字段 `null`、UI 显示 `—`，不伪造 0；fork 子代理 `tokens`/`steps` 含继承历史，`inherited=true` 标「继承上下文」，时间线仍从子代 `createdAt` 开始；
   - **主理人指引**：可折叠（`<details>`），位于脚注区；
   - **只读聚合（0.6.0 保留）**：已派（含下级/已结束）、运行中、占用/上限、已归位 x/y（已绑定模板席 / 5 个带 id 模板席；额外角色不参与归位）；已归位代理显示为 `已归位 · <agent 名>` 并标注「命名归位」/「登记归位」；显示 `观察时间`；目录不可用时执行态指标显示 `—` 并注明「子代理目录不可用，仅显示计划编队（不显示 0）」；同时切换方向会清除旧方向的显式席位绑定；仅部分可读时注明计数可能偏小；
   - **数据来源脚注与切换提示**：脚注列明计划层与执行态来源（官方子代理目录聚合 + 已归位席官方投影 + `agentNodes`），提示“方向切换只影响后续步骤”，并重申不伪造成员、进度或完成度；来源明细可折叠；
   - **无障碍与响应式**：按容器宽度切换宽/窄阶段流、不横向滚动；SVG 带 `role="img"` 与完整 aria-label；字号/等宽 id/`scope="col"`/文字+边框/斜纹冗余；会话没有方向/不是蜂群模式时显示说明而不是假数据；保留加载、错误重试与 overlay 行为；旧 Host 无 `seatRuntime` 时不渲染席位卡/时间线，聚合 KPI/降级保持；
   - 打开方式：会话卡片里的「打开编队」按钮，或右侧栏的 tab 列表；`/swarm` 只打印状态/切换方向，不打开侧栏。
2. **会话悬浮面板摘要（轻量入口，0.8.0 起为迷你编队图 + 预算行 + 闸门/验收 chips）**
   - `conversation.session.panel.section`（id `swarm-formation`，order 1100，排在 Mission Deck 之后）；
   - 保留 0.6.0 内容：模式/方向、当前阵型一行、迷你阶段条（按各阶段席位数按比例分段、标出含 W 的阶段）、读写汇总（`计划 N 席 · 只读 x · 写域 y`）、预算行/条（常规/复杂/上限 + 预算带与计划席位刻度 + lite/pro 提示）、journal 来源与时间、关键计划闸门、模式验收要求、切换提示，以及「打开编队」；
   - 0.7.0 的 **一行迷你执行概览**（并发条 + 归位点阵；无名字/token/时间线；unavailable 隐藏）在 0.8.0 起仅用于旧 Host（无 `agentNodes`）兼容；
   - 加载中和非蜂群会话不占位（隐藏）；overlay 模式下打开完整视图会关闭浮层；
   - 不复制完整图表或长脚注；旧 Host 不伪造成员。
3. **输入框 dock（可选，M2/M3，未做）**
   - 一行显示「方向 · 模式预算」，点击打开侧栏；避免再占一个大面板。

**v0.9.0 视觉、成本与回执（历史；v0.10.0 已由 Quiet Precision 取代）**：
- **Aurora Command**：只有 hero 与卡片迷你 hero 头固定深空深色，其余卡片跟随宿主浅/深主题；文字一律实色（禁渐变文字）；状态色 fill/ink 分离（`tokens.ts` 增 `textRed`/`textTeal`/`textViolet`）；运行点脉冲、运行卡光环、激活连线流动、hero 极光漂移；动效只动 `transform`/`opacity`/`stroke-dashoffset`，`prefers-reduced-motion` 全关但保留静态形状/文字冗余；`:focus-visible`；可见字号 ≥11px；按容器宽度（720/420/300–360）切换、不横向滚动。
- **会话成本**（`SessionCostPanel` + `formation/costModel.ts`）：总 Token = 主理人 + 已知子代理；主理人/子代理分段条、四桶条、缓存读占比环、Host 并发容量 vs 模式预算仪表（刻度轴 0–Host 容量，无容量时 0–模式上限；不可读时不绘制）；常显口径「四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费」；未知显示 `—`/`x/y`，不伪造 0；旧 Host 无成本字段时不渲染。
- **交付回执**（`ReceiptCard` + `formation/receiptModel.ts`）：三态（✓ 已覆盖 / ◐ 部分覆盖 / ○ 未覆盖，形状+文字+颜色冗余）+ 分段条 + 逐项证据 + `verification`（含未验证项）+ 缺口 + 方向/时间；常显徽标「主理人自报 + 证据 · 非自动验收」；空态「尚未写交付回执」不显示 0/0；旧 Host 无字段不渲染；hero 验收覆盖与回执同源；畸形回执拒绝整个快照；只保留最新一份。
- **折叠**：机动/未归位根成员 >6 显示前 6（`展开其余 N 个机动成员`/`收起机动成员（保留前 6 个）` + 状态行「当前显示 x/y 个机动根成员」）；舰队时间线 >8 行显示前 8（`展开其余 N 行`/`收起至前 8 行` + 「已折叠 N 行」）；控件为 `role="img"` 之外的原生 button，带 `aria-expanded`/`aria-controls`；可读列表始终列出全部；折叠状态为 React state，轮询不重置。
- **轮询**：侧栏与卡片各自 2.5s 轮询；**每个面板内部 in-flight 去重**——上一次读取未返回时跳过下一 tick（同面板并发读取 ≤1），不做跨面板共享轮询；隐藏暂停、切会话隔离、失败重试与保留旧快照保留。
- **文件拆分**：`formation/theme.tsx`（`--sw-*` tokens、GraphStyle/keyframes/reduced-motion）、`HeroBand.tsx`、`CostConsole.tsx` + `costModel.ts`、`ReceiptCard.tsx` + `receiptModel.ts`；`FormationGraph.tsx` / `FormationPanel.tsx` / `formationGraphModel.ts` 保持原位。
- **兼容/降级**：旧 Host 缺 `agentNodes`/成本字段/`receipt` 仍严格解析并诚实降级；`swarm-lite` 已移除（见 §1 不兼容变更）。

**边界（0.8.0 更新）**：官方「子智能体」分栏继续负责实时成员名单、运行状态、点击进入、Stop/续接；本插件的编队总览**只读展示全部真实后代（≤32，含已归位/未归位/嵌套/机动）**，不做阶段进度/完成度百分比、不提供 Stop/控制、不直接读私有日志、不依赖 `dsh-context`（只文字引导看官方子智能体与 `dsh-context` 编队，无深链）。官方目录遍历在冷分支上可能自行观察会话；插件自身深读仅限已归位且非 external 的席位。`seatRuntime` 与已归位席执行图表仍只读取已归位席的官方公开服务/投影，得到会话累计 tokens/steps/turns 与派员时间线，不是阶段进度、完成度或逐工具活动流；fork 继承历史以徽章与 token 重复计入警告标注（父子可能重复计入、非计费、非成本结论）。external 行显示状态未知、无用量/时间线，不显示为空闲/已结束。数据缺失时显示原因或 `—`，不伪造；摘要隐藏非蜂群会话，侧栏显示“当前会话不是蜂群模式”。（0.7.0 及以前「只显示已归位席、不列未归位名单」的旧边界已由 0.8.0 取代。）

### 4.4.1 席位归位的平台边界

- DSH 0.4.0-rc.1 中同级子代理名称在会话生命周期内唯一（重复请求报 `DUPLICATE_AGENT_NAME`），所以名称约定在每个会话中每个席位 id 最多使用一次；需要重新归位时用新名字启动子代理并调用 `swarm_seat(seat, fresh-name)`，显式绑定优先于旧的同名子代理。
- 绑定不检查存活：官方目录保留已结束 child，已结束代理可能继续显示为已归位，直到用新名字重新绑定或切换方向（切换方向清除显式绑定；切回旧方向时仍在目录中的同名 child 会再次被名称约定绑定）；目前没有 unbind 命令。
- 没有单独命名的模板席继续显示「未归位」，这是预期行为（模板岗位可拆分/复用；原轻量模式已移除，不再有轻量合并提示）。
- 无障碍与响应式改进是结构性的（更大字号、ARIA 标签、阶段流 `role="img"`、读写文字+边框/斜纹冗余、按容器宽度切换布局、换行不横滚）；0.8.0 另将文本色与填充/线条/点色分离：`textGreen`/`textAmber`/`textAccent`/`textFaint` 用 `color-mix(55% 语义色, 45% label-primary)`，避免真实浅色主题下直接用填充 token 作小字时对比度不足（实现方核验：真实浅色约 4.8–7.4:1、深色 ≥8.7:1；浅色回退 faint ≈5.3:1、muted ≈6.1:1）；仓库仍没有自动化 WCAG 对比度/axe 审计，截图用浅色回退画布。0.9.0 的 Aurora Command 追加结构化无障碍：hero/成本/回执地标与 `aria-label`、回执三态与状态形状冗余、折叠控件在图形之外并带 `aria-expanded`/`aria-controls`、`:focus-visible`、reduced-motion 总开关、可见字号 ≥11px；verify-v09 独立像素采样（12:08，两轮 P1 修复后）0 处可见文本 <4.5：真实浅 min 4.92（420）/4.79（720）、真实深 4.60（12 节点）/4.70（32 节点）、fallback 4.91、卡片 4.92/5.51/6.80、旧 Host 4.91、hero 4.79–4.92；hero faint 解析最坏 3.75（未移动，移动需重审）；`--sw-faint` 55% 混色、violet/green 50%、lane ink 45%。
- 0.7.0 的执行图表只覆盖已归位席（≤5）；0.8.0 起另以 `agentNodes` 提供全部后代（≤32）的只读总览，并且只对已归位且非 external 的席位做 `observeSession` 深读（未归位节点只读 headers + 零 I/O 投影缓存）。`tokens`/`steps`/`turns`/`durationMs` 是会话累计值（fork 含继承历史、父子可能重复），不是阶段进度或完成度；缺失字段为 `null`/`—`，不伪造 0；没有结束时间时不补造。
- 0.9.0 成本/回执边界：成本面板只汇总 DSH 公开投影能提供的 Token（主理人根 `tokenUsage` + 所选子代理四桶），子代理侧可能因 32 上限/无法识别行而不完整，fork 继承可能重复计入，非计费、非成本结论；`childrenCacheReadTokens` 任一子节点未知即为 `null`；Host 容量是硬并发上限，模式的 max 可能不可达。回执是主理人自报+证据（覆盖 ≠ 通过），不验证证据、不阻断或自动接受交付，只保留最新一份，不是 Mission Deck 账本。

### 4.5 与 Mission Deck 的边界

- Mission Deck：验收标准、证据、复核、交付结论。
- 蜂群编队：工作方向、岗位槽位、阵型、写域、模型倾向、计划闸门。
- M2 可选（0.6.0 与 0.7.0 均未做）：如果 Mission Deck 可用，在侧栏/摘要里显示一个只读跳转/摘要（例如“任务舱：5/8 已覆盖”），但**不写它的 journal、不复制它的完整卡**。

## 5. 专业蜂群的额外做法

除了“多派几个人”：

1. **阵型而非人数**：research 的扇出-核查-汇总、review 的独立面板-反方-裁决、ops 的取证-假设-处置-验证、independent 的独立作答-差异审计-综合；不同方向的并行/串行关系不同。
2. **工作契约**：每个槽位有输入、输出、写域；build 的实现 A/B 写域互不重叠，避免并行写坏。
3. **独立验收与反方**：pro 模式把“独立验收 + 反方”列为模式验收要求与计划闸门（提示词约束，不阻断、不自动验收），不是可选“客气检查”。
4. **证据闸门**：research 要来源可追溯；review 要严重度 + 裁决；ops 要回滚与验证；strategy 要比较选项与成本。
5. **席位匹配**：每个 role 带唯一席位 id 与模型/思考强度/写域；只读侦察可用轻量模型，核查/裁决用独立模型，实现用主模型。模型选择仍是主理人的建议，不硬编码 provider；主理人可用席位 id 命名子代理或 `swarm_seat` 显式登记，以便只读聚合把代理显示在对应席位旁，并为其提供已归位席执行图表（容量条、执行卡、迷你时间线；tokens/steps 为会话累计，fork 含继承历史）。
6. **运行时方向**：方向不是锁死的 preset；`/swarm direction` 可以在同一会话新任务中改变编队，`systemPrompt.section` 动态生效。
7. **自定义方向**：M1-slim 的方向和模式清单在 `directions.json` / `modes.json` 中，但 `SWARM_PRESETS`、默认方向提示和测试仍按当前 6 个方向/2 个模式固定；新增方向/模式需要同步修改代码常量、测试和文档。设置页编辑器留到 M3。
8. **专业模式作为放大器**：pro 不重复一套方向，而是对任何方向加严：实质 6–8、复杂 8–12（不为凑数）、强制独立验收 + 反方（模式验收要求与计划闸门，提示词层）；回执（`swarm_receipt`）由主理人自报 + 证据，不自动验收，也不等于最终证据表。
9. **成本与回执（0.9.0）**：会话成本面板把主理人 + 子代理 Token（四桶、含缓存读、fork 可能重复、非计费）与 Host 容量 vs 模式预算放到同一视图；交付回执卡以三态（已覆盖/部分覆盖/未覆盖）+ 证据 + 独立验证/未验证项呈现主理人回执；二者都不阻断、不自动判定。

## 6. 架构

### 6.1 组件

- **Preset pack**：生成的 `cordis.patch.yml`，两个 `@deepseek-ai/dsh-agent-preset`（`swarm` / `swarm-pro`）；
- **Host**：方向 journal、席位绑定存储（`<stem>.seats.json`）、交付回执存储（`<stem>.receipt.json`）、`swarm_form`（`writeFromTool` 原子用户优先；精简确认）、`swarm_seat`、`swarm_receipt`、`/swarm`、动态 `systemPrompt.section`、只读 Remote、`collectRuntime`（`src/host/remote.ts`：执行态聚合、席位归位、`agentNodes` 身份/树、32 上限选择、单趟节点运行态、主理人/子代理成本字段与快照回执），以及 `collectAgentRuntime`（`src/host/seat-runtime.ts`：headers/投影缓存/仅已归位非 external 席位的受保护深读/根 `tokenUsage` 读取；同时派生 `seatRuntime` 与节点运行态）；
- **Client**：右侧栏 `蜂群编队` tab（v0.9.0 首屏：`HeroBand` → 编队总览 [编队网络 / Token 构成 / `SessionCostPanel` 会话成本 / 舰队时间线] → `ReceiptCard` 交付回执 → 计划 KPI → 约束与交付；折叠区：计划层详情与已归位席执行明细；脚注区）+ `conversation.session.panel.section` 卡片（迷你 hero 头 + 迷你编队图 / 成本行 / 回执行 / 预算行 / 闸门与验收 chips / 旧 Host 迷你执行行）；`FormationGraph.tsx`、`formationGraphModel.ts`、`FormationPanel.tsx` 保持原位，v0.9 新模块位于 `src/client/formation/{theme.tsx,HeroBand.tsx,CostConsole.tsx,costModel.ts,ReceiptCard.tsx,receiptModel.ts}`；
- **Data**：`modes.json`、`directions.json`（含席位 id）、`personas/*.md`。

### 6.2 数据来源

| 数据 | 来源 |
| --- | --- |
| 当前模式 | `agentPreset` 投影（`dsh-agent-preset-registry`）；新会话默认取 profile 的 `selectedDefault`（回退 `default`），`modes.json.default` 仅声明 |
| 子代理总数 `subagentCount` | 官方 `ctx.subagents.listDescendants(sessionId)` 的 child 行（含下级与已结束；`kind: 'diagnostic'` 行单独计数，不计入）；目录不可用时为 `null` 并降级 |
| 运行中 `subagentRunning` | 官方 `ctx.agents.get(id).status === 'running'`（真正在跑 turn；不把常驻内存当运行中）；`agents` 不可用时为 `null` |
| 占用/上限 `runtimeCapacity {running, limit}` | 官方 `ctx.subagents.capacityOf(rootAgent)`；不可用时为 `null` |
| 已归位明细 `seatAssignments` | 官方 `listDescendants` 中的直属子代理名 + 绑定存储（显式 `swarm_seat` 优先，其次 `name = 席位 id`）；只含当前方向席位的直属子代理，附 `source: 'name' | 'tool'` 与 `boundAt` |
| 执行态可用性 `runtimeCatalog` | `ok`：目录可读；`partial`：目录仅部分可读（部分分支不可读 / diagnostic 行），计数可能偏小；`unavailable`：目录不可读（界面显示 `—`，不显示 0、不伪造） |
| 观测时间 `runtimeObservedAt` | Host 观测时时钟（ISO 8601） |
| 后代节点 `agentNodes` | 全部真实后代（≤32，按目录顺序；选择优先级见 §4.3）：`AgentNode[]`；身份/树规则、external 未知、`subagentCount > agentNodes.length` = 另有未入图提示；无方向/目录不可用/旧 Host 时省略 |
| 席位执行 `seatRuntime` | 仅对已归位席（≤5）：`SeatRuntime[]`，字段见 §4.3；与 `agentNodes` 同一趟采集；旧 Host 无此字段时 UI 不渲染席位卡/时间线 |
| 席位执行 / 节点运行态数据源 | 官方 `sessionProjections`（`tokenUsage`/`sessionStats`/`subagentTiming`/`modelSelection`；`getProjections` / `getProjectionsFromCache`）、`sessions.get`/`sessionQuery.filterSessions`（会话 headers）、`agents.get(id).status`（running）、根 `subagentCatalog`（`createdAt` 回退）；必要时 `sessionQuery.observeSession(id, { projectionMode: 'none' })` 回退（仅已归位且非 external 的席位；未归位节点只读 headers + 零 I/O 投影缓存）；服务/投影缺失逐字段 `null`，不伪造 0 |
| fork/时间线口径 | fork 子代理的 `tokenUsage`/`sessionStats` 含继承父历史，`inherited=true` 标「继承上下文」，Token 构成提示父子可能重复、非计费、非成本结论；迷你时间线从子代 `createdAt` 到 `lastTurnEndedAt`（running 时到 observedAt）；舰队时间线共享轴从最早 `createdAt` 到最晚记录终点/观测时间，无终点仅起点、缺时间不补造、不用当前时钟；时间戳为 epoch ms |
| 方向/槽位/席位 id/闸门/写域/席位配置 | 插件 `directions.json` + 当前会话方向 journal |
| 模式预算/验收要求 | `modes.json` |
| 成本字段（0.9.0） | `leadTokens`/`leadCacheReadTokens` 来自根会话 live `tokenUsage` 投影的一次受保护 `getProjections` 读取（不读根日志）；`childrenCacheReadTokens` 为所选 `agentNodes` 缓存读之和（任一未知即 `null`）；与 `agentNodes` 同出现规则；缺失显示 `—`，不伪造 0；总 Token = 主理人 + 已知子代理，非计费 |
| 交付回执（0.9.0） | root-only `swarm_receipt` 写入 `<stem>.receipt.json`（`0600` 原子写、每会话队列、只留最新）；快照 `receipt: DeliveryReceipt | null`；`summary`≤2000、`acceptance` 1–12 项（criterion≤300/evidence≤1000/status）、`verification`≤1000、`gaps`≤12×≤300；主理人自报 + 证据，不自动判定通过；缺失字段=旧 Host（不渲染回执区），`null`=新 Host 未写（空态，不显示 0/0） |
| 计划槽位数 | 客户端从方向的 `stages[].roles` 计算（每方向 5 个模板岗位，可拆分/复用） |
| 席位绑定 | `subagent` / `subagent_fork` 的 `name` = 席位 id，或 `swarm_seat(seat, agent)`（root-only；校验当前方向席位与官方目录中的直属子代理）；`<stem>.seats.json`，`0600` 原子写；显式优先；缺失/损坏视为无绑定 |
| 动态提示 | `ctx.systemPrompt.section({ text: ({agent}) => ... })` |
| UI slot | `sidebar.right.pane.tab`、`conversation.session.panel.section` |

> 不直接读私有日志；阶段进度/完成度与 Stop/控制不提供。编队总览只读展示全部真实后代（≤32，含未归位/嵌套/机动）；`seatRuntime`/已归位图表仍只覆盖已归位席。tokens/steps/turns 为会话累计（fork 含继承历史、父子可能重复、非计费、非成本结论）；v0.9.0 成本面板另含主理人根 `tokenUsage` 四桶与缓存读，总 Token = 主理人 + 已知子代理，子代理侧可能不完整（32 上限/未知）；回执为主理人自报+证据、非自动验收；这些都不是阶段进度或完成度；不依赖 `dsh-context`（只文字引导）。官方目录遍历在冷分支上可能自行观察会话；插件自身深读仅限已归位且非 external 的席位。

### 6.3 目录

```
dsh-swarm-preset/
├── package.json
├── modes.json
├── directions.json
├── cordis.patch.yml
├── personas/{swarm,swarm-pro}.md
├── scripts/sync-standard.mjs
├── scripts/check-build.mjs
├── src/
│   ├── index.ts
│   ├── shared.ts
│   ├── host/{store,data,prompt,tools,command,remote}.ts
│   │   # store: 方向 journal + seats + receipt 文件；remote: 只读 Remote + collectRuntime 执行态/成本聚合 + seatRuntime + receipt
│   └── client/{index.tsx,FormationPanel.tsx,FormationGraph.tsx,formationGraphModel.ts,remote.ts,register-slot.ts}
│       # 0.7.0 图表组件与 seat-runtime 展示 helper 保持原位；0.9.0 新模块：formation/{theme.tsx,HeroBand.tsx,CostConsole.tsx,costModel.ts,ReceiptCard.tsx,receiptModel.ts}
├── test/                     # host / runtime 聚合 / seatRuntime / 成本与回执 / charts / seats / client Remote / DOM 面板（含 v09-client）/ apply wiring / docs 守卫
├── docs/PLAN.md
├── ROADMAP.md
├── demo/{v0.9-visual-mock,v0.8-formation-graph-mock,swarm-formation,swarm-formation-sidebar}.html
├── tsconfig*.json
├── tsdown.config.ts
├── vitest.config.ts
└── README.md
```

## 7. 路线图（详见 ROADMAP.md）

- **M0**：3 个模式（0.9.0 起为 2 个）、6 个方向、生成器、方案 v0.4、编队 Demo；
- **M1**：方向 journal + `swarm_form` + `/swarm` + 动态提示段 + 侧栏完整编队视图 + 会话悬浮摘要（0.5.0 M1-slim 已交付）；
- **M1.5**：侧栏/摘要视觉升级、数据口径修正（席位 id / 5 个模板岗位 / 计划闸门口径）、只读执行态聚合、席位归位（0.6.0 已做）；
- **M1.5+ / 0.7.0**：A+B 图表升级——计划层图形化（SVG 阶段流 / 构成条 / 预算尺 / 约束与闸门可视化）+ 已归位席位执行图表（`seatRuntime`、容量条 / 归位点阵 / 执行卡 / 迷你时间线、摘要迷你执行行）；代码已实现，本地门禁通过（150/150 测试、build/check-build/sync-standard、pack 62 文件），发布记录以 M4 为准；
- **0.8.0**：编队总览（`agentNodes` ≤32、编队网络 / Token 构成 / 舰队时间线 / 迷你编队图、侧栏首屏重排与折叠、`swarm_form` 用户优先代码强制）；已发布 npm（2026-12-30，`v0.8.0`）；
- **M2**：专业实践增强、Mission Deck 可选联动、模型/写域提示、状态细化（0.6.0 + 0.7.0 + 0.8.0 部分完成：执行态聚合、席位归位、显式 `swarm_seat`、已归位席位执行图表、全部后代只读编队总览；模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、pro 证据表/额外 gate 仍未做）；
- **M3**：自定义方向打磨、发布前体检；
- **M4**：npm + 独立 GitHub 仓库 + Show Your Plugins + 升级 CI（0.6.0 已由 `v0.6.0` tag 触发发布；0.7.0 已由 `v0.7.0` tag 触发发布；0.8.0 已由 `v0.8.0` tag 触发发布）。

## 8. 风险与护栏

| 风险 | 护栏 |
| --- | --- |
| 名字/功能与 Mission Deck 重复 | 不叫任务卡；不做验收/证据账本；只做编队、写域、计划闸门、模型策略；Mission Deck 联动仍未做 |
| 与官方子代理分栏重复 / 第二套控制台 | 0.8.0 只读展示全部真实后代（≤32，含未归位/嵌套/机动）的编队网络、Token 构成与时间线；不做阶段进度/完成度、不提供 Stop/控制、不提供改派或活动流；实时成员、Stop 与详情仍归官方分栏；`seatRuntime` 仍只覆盖已归位席（≤5） |
| 32 上限/截断被误读 | 上限固定 32；`subagentCount > agentNodes.length` 只表示「另有 N 个未入图」（含无法识别行），不当作精确截断；`agentNodes.length === 32` 才是上限信号；选择优先级写死并测试（已归位席+祖先 → 运行中+祖先 → 目录顺序） |
| 轮询/冷目录成本 | 侧栏与悬浮卡各自 2.5s 轮询（页面隐藏暂停）；未归位节点只读 headers + 零 I/O 投影缓存，深读仅限已归位非 external 席位；官方 `listDescendants` 在冷分支上可能自行观察会话（缓存默认 5），Host 不缓存 `agentNodes`，未在大型真实会话中 profiling |
| 外部任务被误读为空闲/结束 | `mode: 'external'` 的 `running`/`live`/用量/时间为 `null` → 界面「状态未知」、无时间线；不从 `null` 推断 external，不新增 `mode` 字段 |
| 用户方向被工具覆盖 | `/swarm direction` 写 `source: 'user'`；`swarm_form` 经 `writeFromTool` 在同一 per-session 队列任务内完成读→检查→写；不同方向拒绝并提示 `/swarm direction`（journal 不动）；同方向确认保持 `source: 'user'`；含单元/排队竞争/后续用户写入测试 |
| 归位被误读为完成/验收 | 归位只是位置声明；UI 标「命名归位/登记归位」；不推导进度百分比；完成与验收仍归主理人与 Mission Deck |
| 执行图表/编队总览被误读为进度/完成度或成本 | tokens/steps/turns/duration 是会话累计值；fork 含继承历史并标「继承上下文」，Token 构成提示父子可能重复、非计费、非成本结论；时间线只画 `createdAt` 到已知结束/观测时间，无结束仅起点、不补造、不用当前时钟；未知 Token 不计入合计、不按 0；不推导阶段进度或完成度百分比 |
| 执行态目录不可用/部分可用 | `runtimeCatalog` 标 `ok`/`partial`/`unavailable`，各字段独立校验（未读到为 `null`）；数据缺失显示原因，不显示 0、不伪造 |
| 投影/服务缺失或旧 Host | `seatRuntime`/`agentNodes` 为可选字段，逐字段 `null`/`—` 并给降级说明（catalog unavailable/partial、`agents` 缺失、投影缺失）；旧 Host 无 `agentNodes` 时编队总览仅计划回退、旧聚合块直接可见；旧 Host 无 `seatRuntime` 时不渲染席位卡/时间线；旧 Host 的迷你执行行保留；不可用时不显示 0、不伪造 |
| 方向动态提示段行为不确定 | M1-slim 已实测根会话注入、方向切换、标准会话无蜂群段；子代理/侧会话与重启恢复仍主要为代码/单测级验证；`swarm_form` 始终返回完整 playbook，可作为降级数据源；`swarm_seat` 在官方目录不可读时拒绝登记而不是记录未校验绑定；`swarm_form` 对用户方向的拒绝路径为单测/接线级，未做真实模型 E2E |
| fork/side 继承父 preset 的静态 persona 和历史 | 动态段与 `swarm_form` / `swarm_seat` 已按 `origin` 排除；静态 persona 与继承历史在 M1-slim 未改，后续评估中性措辞或 fork 隔离；fork 子代理的 tokens/回合包含继承历史，0.7.0 以「继承上下文」徽章明示而不做扣减 |
| 方向切换后旧子代理仍在跑 | 明确不取消旧子代理；只影响后续步骤；UI 标注切换提示；执行态只显示当前方向席位的绑定 |
| DSH 0.4 标准预设漂移 | `sync-standard.mjs --check`；`engines.dsh` |
| 用户误以为数量是硬限制 | 面板写“模板岗位 / 派员预算 / 提示词上限”，明确 5 个模板岗位可拆分/复用及 lite/pro 与预算的关系；实际并发看 Host 设置 |
| 用户误以为计划闸门是运行时强制 | 统一称“计划闸门（提示词约束，不阻断、不自动验收）”“模式验收要求”；UI 与文档不宣称自动验收 |
| 依赖 `dsh-context` 或深链 | 不依赖、不导入、不做深链；仅文字引导看官方子智能体与 `dsh-context` 编队 |

## 9. 参考 DSH Go Agent Hive 的取舍

参考了 `https://github.com/ccch1mneyyy/dsh-go` 的 `docs/design/agent-hive.md`。当前借鉴仍停留在**计划/提示词层 + 官方公开目录/投影上的只读聚合**，不宣称机制化：

**吸收：**

- **独立作答 / 各想各的**：加入 `independent` 方向（作答 A/B/C 互不可见 → 差异审计 → 综合）；
- **席位级配置**：role 带 `model / effort / write`，不再只给整个方向一句泛泛的模型策略；0.6.0 进一步给每个席位全局唯一 `id`，并允许按名称约定或 `swarm_seat` 把代理归位到席位；
- **人类控制权**：权限和审批仍归 DSH 原生；Agent 不能替人审批；插件不提供 Stop/控制；
- **复核是流程的一部分**：review/ops/build 方向都有明确的独立裁决/验证/测试入口；pro 的独立验收 + 反方是模式验收要求与计划闸门（提示词约束）；
- **观测但不接管**：0.6.0 读取 DSH 官方公开的 `listDescendants` / `agents.get(id).status` / `capacityOf`；0.7.0 对已归位席读取官方 `sessionProjections` 与 `sessions`/`sessionQuery`/`agents` 公开能力，展示已派、运行中、占用/上限、已归位以及会话累计 tokens/回合/步骤与派员时间线；不构造控制面。

**不吸收：**

- 不实现跨设备、P2P/中继、CRDT 房间日志、流协议；
- 不实现自建 `peers/send/wait/read/work` 协议，DSH 原生 Agent Team / subagent / send_message 已负责通信；
- 不实现“无固定总管”；DSH 原生仍是主理人根 Agent + 子代理；
- 不实现实时蜂巢地图：DSH 官方公开数据只提供计数/成员名/运行状态/容量与会话累计投影，不提供“正在调用哪个工具/阶段进度”；0.6.0–0.8.0 都不显示阶段进度、完成度百分比或逐工具视图，也不伪造；0.8.0 的编队总览是只读编队网络/Token 构成/舰队时间线，不等于实时蜂巢地图，也不提供控制；
- 不实现机制化闸门/自动验收：计划闸门与模式验收要求仍是提示词约束，不阻断、不自动验收；
- 不依赖、不导入、不深链 `dsh-context`：仅文字引导用户看官方子智能体与 `dsh-context` 编队。

因此我们的插件是 **preset 侧的“编队与席位”计划层 + 官方公开数据上的只读编队总览（全部后代 ≤32）与已归位席执行图表**，不是第二个 Agent Hive；跨设备/跨引擎是 DSH Go 的产品范围。

## 10. 决策与待确认

**已决定（M1-slim 已实现）**

- 方向默认由主理人通过 `swarm_form` 自动选择，用户可用 `/swarm direction <id>` 覆盖；usage 段已写明这一点。
- 动态提示段已实现并在隔离 profile 验证；`swarm_form` 的返回值始终包含完整 playbook，保留为降级数据源（故障注入路径尚未单独测试）。
- 非蜂群会话：摘要隐藏，侧栏显示“当前会话不是蜂群模式”；`/swarm` 与 `swarm_form` / `swarm_seat` 拒绝非蜂群/子代理修改方向或登记席位；非蜂群会话不调用执行态服务。
- M1-slim 曾将 `subagentCount` 固定为 `null`；该限制已在 0.6.0 改为官方聚合（见下）。

**已决定（0.6.0 / M1.5）**

- `subagentCount` 不再固定 `null`：改为官方 `ctx.subagents.listDescendants` 聚合，并配套 `subagentRunning`（`ctx.agents.get(id).status`）、`runtimeCapacity`（`ctx.subagents.capacityOf`）、`seatAssignments`、`runtimeCatalog`、`runtimeObservedAt`；目录不可用时诚实降级（不显示 0、不伪造）。
- 席位归位采用「名称约定（`subagent` / `subagent_fork` 的 `name` = 席位 id）+ 显式 `swarm_seat(seat, agent)`」，显式优先；绑定存 `<stem>.seats.json`（`0600` 原子写）；`swarm_seat` 仅蜂群根会话可见，并校验当前方向席位与官方目录中的直属子代理。
- 执行边界从「不列任何名字」改为「只显示已归位到当前方向席位的直属子代理名，不列未归位名单」（0.6.0/0.7.0 口径；0.8.0 起改为只读展示全部后代 ≤32，见下）；不做阶段进度/完成度、不提供 Stop/控制、不直接读私有日志。
- `dsh-context` 只做文字引导：不依赖、不导入、不做深链。
- 计划闸门/模式验收要求统一为提示词约束（不阻断、不自动验收）；每个方向 5 个模板岗位可拆分/复用，模式数字为派员预算/提示词上限。

**已决定（0.7.0 / A+B 图表升级）**

- A 计划层图形化仍只使用现有 `directions.json` / `modes.json` / 会话 journal 数据，不新增计划数据源；SVG 阶段流按容器宽度切换宽/窄布局且不横向滚动，`role="img"` + 完整 aria-label；R/W 用文字 + 实线/虚线/斜纹冗余。
- 闸门口径保持诚实：`GateRail` 只显示 G1/G2… 编号、琥珀菱形与文本，**不显示通过/阻断/归属，不映射阶段流**（闸门无阶段/席位归属）；`VerificationMeter` 的 1/2/3 是要求强度（可选/建议/强制），不是进度；预算尺保留原预算口径与中性提示（0.7.0 当时含 lite/pro 提示；0.9.0 起去掉 lite 与 pro 下限措辞）。
- B 执行图表只针对**已归位席**（≤5）；数据只来自 DSH 官方公开服务/投影（`sessionProjections`、`sessions.get`/`sessionQuery.filterSessions`、`agents.get(id).status`，必要时 `sessionQuery.observeSession` 回退）；不直接读私有日志、不依赖 `dsh-context`。（0.7.0 的「不列未归位名单」已由 0.8.0 的只读全部后代总览取代。）
- 缺失语义：服务/投影缺失时逐字段 `null`，UI 显示 `—` 并给降级说明，**不伪造 0**；旧 Host 无 `seatRuntime` 时不渲染席位卡/时间线，v0.6.0 聚合 KPI/降级保持；摘要迷你执行行在运行态 unavailable 时隐藏。
- 执行指标口径：`tokens`/`steps`/`turns`/`durationMs` 为已归位子代理的**会话累计值**，fork 含继承父历史并在 `inherited=true` 时标「继承上下文」；迷你时间线从子代 `createdAt` 到 `lastTurnEndedAt`（running 时到观测时间），无结束仅起点、不补造结束；这些都不是阶段进度或完成度，且仍不提供 Stop/控制。
- 摘要只新增一行迷你执行概览（并发条 + 归位点阵；无名字/token/时间线）；M2 其余项（模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、pro 证据表/额外 gate）未包含在 0.7.0。

**已决定（0.8.0 / 编队总览）**

- 产品边界从「只显示已归位席、不列未归位名单」改为「只读展示全部真实后代（≤32，含未归位/嵌套/机动）」：编队网络 + Token 构成 + 舰队时间线；`seatAssignments`/`seatRuntime` 与已归位席图表保持原口径。仍不做阶段进度/完成度、Stop/控制、逐工具活动流或第二套子代理控制台；实时成员与 Stop 归官方「子智能体」分栏。
- `AgentNode` 契约（`MAX_AGENT_NODES = 32`）：身份回退 `name → label → path → 固定占位「未命名成员」`（原始 agent/session id 不进入显示文本/aria，仅作内部 key）；无 id 行跳过但计入 `subagentCount`；`parentId` 不在节点集合时 depth≤1/null 挂主理人，更深孤儿/自指/成环回退机动组或主理人并说明；选择优先级「已归位席+祖先 → 运行中+祖先 → 目录顺序」；输出保持目录顺序。
- 深读护栏：仅已归位且非 external 的席位可用 `observeSession` 深读；未归位节点只读 headers + 零 I/O 投影缓存；`external` 保持 `null` → 状态未知；不新增 `mode` 字段；`agentNodes` 与 `seatRuntime` 同一趟 `collectAgentRuntime` 生成。
- 截断语义：`subagentCount > agentNodes.length` 只表示「另有 N 个未入图」（含无法识别行），不证明触到 32 上限；`agentNodes.length === 32` 才是上限信号；不新增 `truncated` 字段。
- Token 口径：四桶合计（含缓存读）、会话累计、fork 含继承历史（父子可能重复）、不含主理人、非计费、非成本结论；未知读数不计入合计、不按 0；Token 构成/网络/时间线/迷你卡共用口径句。
- 侧栏信息层级：header → 编队总览 → 计划 KPI → 约束与交付 → 默认折叠「计划层详情：阵型 / 席位 / 预算」→ 有 `agentNodes` 时折叠「已归位席位执行明细（旧聚合）」/ 旧 Host 直接可见 → 脚注区；eyebrow `蜂群编队 / 编队与执行`；悬浮卡精简为迷你编队图 + 预算行 + 闸门/验收 chips + 打开编队，旧 Host 用旧迷你执行行。
- 用户优先代码强制：`/swarm direction` 为权威；`FormationStore.writeFromTool` 原子读→检查→写；不同方向的用户方向由 `swarm_form` 拒绝并提示 `/swarm direction`（journal 不动），同方向确认保持 `source: 'user'`；结果 `source`/`effect`；`usagePrompt`/工具描述同步。
- 席位配置平台范围写入文档：席位 model/effort 建议用于 `subagent` spawn；`subagent_fork` 在标准 preset 下未启用路由字段；本 preset 未启用 `interrupt_agent`（Stop 属官方 UI）。
- 截图用 v0.8 组件 + 固定 `agentNodes` 样例重渲（`sidebar-formation.png` 720px、`sidebar-narrow.png` 420px、`session-panel-summary.png` 340px 卡片、新增 `formation-overview.png`）；`mode-selector.png` 保留旧实拍；`demo/v0.8-formation-graph-mock.html` 与设计规范作为设计参考，不冒充实机 UI。

**已决定（0.9.0 / 两档模式、成本面板、交付回执与 Aurora）**

- **两档模式与分诊**：移除 `swarm-lite`（不兼容变更：旧 lite 会话在新进程不可恢复；无 fallback/隐藏 preset；`isSwarmPreset` 为 false；升级说明要求检查 `selectedDefault`），保留 `swarm`（增加直接/小协作/实质/复杂分诊）与 `swarm-pro`（6–8 / 8–12 / 上限 16，不再设固定人数下限、不为凑数）；`cordis.patch.yml` 只注册两个 preset；`modes.json.default` 仅声明，实际默认在 profile `selectedDefault`。
- **`swarm_form` 精简**：结果只含 `{ok, source, direction{id,name,description,formation}, updatedAt, note, effect, playbook}`；完整 playbook 由下一轮提示段注入；用户优先/原子写不变；`usagePrompt` 加一行回执要求，保持紧凑（中文/英文 831/844 字符，旧 742/770；断言 ≤1200）。
- **成本字段与面板**：`leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens` 与 `agentNodes` 同出现规则；根 `tokenUsage` 仅读 live 投影、缺失为 `null`；子代理缓存读任一未知即 `null`；总 Token = 主理人 + 已知子代理；口径「四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费」；Host 容量 vs 模式预算为中性仪表；旧 Host 无字段时不渲染成本面板/成本行。
- **交付回执**：root-only `swarm_receipt` → `<stem>.receipt.json`（`0600` 原子写、每会话队列、只留最新）；快照 `receipt` 可选可空且严格校验；卡片三态 + 证据 + 独立验证/未验证项 + 缺口；常显「主理人自报 + 证据 · 非自动验收」；空态不显示 0/0；旧 Host 无字段不渲染；不是 Mission Deck 账本。整体状态按计数推导：全 covered → `covered`（已覆盖 c/t）；全 uncovered → `uncovered`（未覆盖 u/t，不再出现「未覆盖 0/N」）；其余 → `partial`（部分覆盖 c/t，含全 partial）；空验收项 → `none`；hero 与卡片同源；「还差」= gaps + 所有非 covered 项（部分覆盖/未覆盖），仅全 covered 且无 gaps 时显示满覆盖。
- **Aurora 视觉/折叠/轮询/拆文件**：hero 固定深空、其余跟随主题；实色文字 + fill/ink 分离；32 节点+长名浏览器实测（verify-v09，26 机动根/32 时间线行/auto 高）：420 默认 7394px 总页 / overview 5267，展开 13458 / 11330（−45.1%）；720 默认 4631 / 3206，展开 7992 / 6566（−42.1%）；无横向溢出；动效仅 transform/opacity/stroke-dashoffset，reduced-motion 关闭；网络 >6 根成员折叠前 6、时间线 >8 行折叠前 8（原生 button + `aria-expanded`/`aria-controls`，可读列表完整，轮询不重置）；每面板 in-flight 去重轮询（2.5s tick 在上次未返回时跳过；不做跨面板共享）；新模块在 `src/client/formation/`，旧大文件保持原位。
- **悬浮卡高度取舍（维持冻结）**：裸面板 340 宽 = 369px、300 宽 = 410px（含宿主壳同口径 340 ≈ 429px；v0.8 同口径 359px；360 宽同为 429/491）；不宣称 ≤360。根因：mini 图例/闸门在窄宽的 `@container` 隐藏规则被元素内联 `display` 覆盖；实测两行规则加 `!important` 可降至 340→348px、300→338px（均 ≤360），但会在默认窄宽隐藏图例/闸门（300 宽隐藏闸门 chips），本版不做该取舍（lead 决定维持冻结），作为已知限制记录；「打开编队」CTA 仍在首行；旧 Host 回退省略成本/回执行。
- **发布工作流**：`publish.yml` 在 publish 成功或 E409/已 staged/已 published 冲突后轮询 `npm view` 直到版本可见（默认 40×15s，可用 `VERIFY_ATTEMPTS`/`VERIFY_INTERVAL` 覆盖）；超时 `::error::` + exit 1；非冲突错误原样失败；保持 OIDC、不写 `NODE_AUTH_TOKEN`、不改其他步骤。
- **文档/截图**：README 中英、PLAN、ROADMAP、PUBLISHING、demo README、CHANGELOG 更新；v0.8.0 评估报告加历史横幅；组件图重渲 8 张（最终 12:08，基于 12:05 源码），`mode-selector.png` 发布后隔离 profile 实拍；`demo/v0.9-visual-mock.html` 作为设计参考（非实机 UI）。
- **独立验收**：verify-v09 两轮共 4 个 P1（P1-A 浅色 faint、P1-B 回执 overall/「还差」、P1-C 深色 violet、P1-D mini 阶段号/绿色边）全部修复后第三轮 **PASS**（2026-12-31，12:08；证据 `/tmp/swarm-v09/verify/ACCEPTANCE.md`）；10 files / 272 tests、typecheck 0、对比度 0 低。

**仍待确认**

1. 六个方向是否合适：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答？是否还需要“产品设计/内容创作”等方向？
2. M2 余项优先顺序：模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、回执历史/diff 或独立评审裁决，先做哪项？（“是否显示子代理汇总人数”已在 0.6.0 决定为只读聚合；已归位席执行图表已在 0.7.0 完成；主理人自报回执已在 0.9.0 完成，但它不是自动验收/证据表。）
3. fork 子代理的 tokens/回合包含继承历史，0.7.0 仅以「继承上下文」徽章提示，0.8.0 增加 Token 构成中的重复计入警告，0.9.0 成本面板延续该口径；后续是否需要扣除或分列继承部分？
4. 32 节点上限与选择优先级（已归位席+祖先 → 运行中+祖先 → 目录顺序）、双面板 2.5s 轮询与 `listDescendants` 冷目录成本（0.9.0 已加单面板 in-flight 去重与根 `tokenUsage` 读取）、`FormationGraph.tsx`/`formationGraphModel.ts` 体量是否需要在 0.9.x 调整（Host 缓存、可配置上限或降频、跨面板共享轮询）？
5. 外部任务是否需要独立徽章与可选 `mode` 字段（当前冻结不加，显示状态未知）；32 节点满载截图、真实深色主题外壳视觉、回执/成本真实模型端到端与 axe 审计是否纳入后续验收？
