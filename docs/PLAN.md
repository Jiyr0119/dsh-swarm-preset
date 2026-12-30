# 蜂群模式插件方案 v0.4 — 蜂群编队：参考 Agent Hive，保持 DSH 原生

> 2026-12-29 · 修订原因：避免和 Mission Deck（任务舱）重名/重复；官方已经展示子智能体名单与状态，蜂群插件应该展示**不同方向、不同编队、不同闸门**，而不是再做一张“任务卡”或第二份子代理列表。
> v0.4 追加：参考 `ccch1mneyyy/dsh-go` 的 Agent Hive，吸收“独立作答/盲评”和席位级配置；不引入跨设备、自建房间协议或 peer 通信。
> v0.6 修订（2026-12-30）：席位 id 与 5 个模板岗位口径、M1.5 展示升级、M2 只读执行态聚合与席位归位（`swarm_seat`）；交付与验收见 [ROADMAP.md](../ROADMAP.md) 的「0.6.0 — M1.5 展示与执行态聚合」。

## 0. 这次改了什么

- 对外不再使用「蜂群任务卡 / Swarm Deck」；统一叫 **「蜂群编队 / Swarm Formation」**。
- **计划层不列完整子代理名单或运行状态**；从 0.6.0 起，只读执行态聚合仅显示**已归位到当前方向席位的直属子代理名**（名称约定或显式登记），不列未归位名单、不做阶段进度/完成度、不提供 Stop/控制、不读私有日志。实时成员与 Stop 仍由 DSH 原生「子智能体」分栏负责；当前成员也可通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不依赖、不深链）。
- **不重做 Mission Deck** 的验收/证据/复核账本。
- 引入两个独立维度：
  1. **模式（Mode）**：轻量 / 标准 / 专业 —— 派员预算、提示词上限、严格度与模式验收要求；仍是 3 个 Agent preset；
  2. **方向（Direction）**：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答 —— 角色、阵型、交付物、计划闸门、写域和模型策略。
- 每个方向有 **5 个模板岗位**（可拆分/复用），每个 role 都带全局唯一席位 `id` 与**席位级** `model / effort / write`（模型/思考强度/写域）；`swarm_form` 随 playbook 返回，主理人用它来配置 `subagent`，并把 `subagent`/`subagent_fork` 的 `name` 设为席位 id，或在子代理返回 name 后用 `swarm_seat(seat, agent)` 显式登记归位。
- 方向由**运行时可切换的 playbook** 驱动：`/swarm direction <id>` 或 `swarm_form` 工具选择，Host 通过动态 `systemPrompt.section` 注入当轮编队规则。**不需要 3 × 6 = 18 个 preset。**
- 编队可视化展示「方向 / 阵型 / 计划槽位 / 席位矩阵 / 计划闸门 / 写域 / 模型策略」，并在 0.6.0 增加基于官方子代理目录的**只读执行态聚合**（`subagentCount`、`subagentRunning`、`runtimeCapacity`、`seatAssignments`、`runtimeCatalog`、`runtimeObservedAt`）与席位归位；不重复完整名单、阶段进度或完成度。
- 闸门/验收统一称为**计划闸门（提示词约束，不阻断、不自动验收）**与**模式验收要求**，不再暗示运行时强制。

## 1. 产品结构

```
蜂群模式
├── 模式 Mode（会话创建时选择，锁定）
│   ├── swarm-lite  轻量
│   ├── swarm       标准
│   └── swarm-pro   专业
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
- 方向数据在 [`directions.json`](../directions.json)；模式数据在 [`modes.json`](../modes.json)。

### 为什么方向不是另一个 preset

DSH 的 Agent preset 在会话首轮后锁定；而同一个任务中可能需要从“研究”切到“审查”。方向做成 **preset 内的运行时 playbook**，模式保持 preset 层：

- 模式由 `agentPreset` 投影识别（`swarm` / `swarm-lite` / `swarm-pro`）；
- 方向由 Host 按 session 记录，通过动态系统提示段和行为工具生效；
- 这样只有 3 个 preset，却有 3 × 6 种组合；自定义方向也不需要复制标准插件清单。

DSH 0.4 的 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` 支持按 agent 动态渲染段文本（`dsh-tool-agent-team` 已采用同样模式），因此方向 overlay 可行。M1-slim 已在隔离 profile 实测根会话上的注入与切换；子代理/侧会话由 `origin` 排除，单元测试覆盖。

## 2. 模式（Mode）

| id | 显示名 | 默认派员 | 复杂任务 | 上限 | 模式验收要求 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 6–8，至少 6 | 8–12 | 16 | **强制独立验收 + 反方** |

三个 preset 仍共享标准能力清单；`swarm-lite` / `swarm` / `swarm-pro` 的差异是 persona、派员预算/提示词上限和模式验收要求。数量仍是**提示词预算 / 上限**（不是硬并发），运行时的硬容量仍是 Host 的 `subagent.maxActiveSubagents`。

**模板岗位 vs 派员预算**：每个方向有 5 个模板岗位（见 §3），可拆分/复用，不是硬席位上限。面板显式解释这层关系：`swarm-lite`（模板 5 岗 > 上限 4）建议把岗位合并/复用为 ≤4 个实际派员；`swarm-pro`（模板 5 岗 < 最低 6 个实际派员）建议在模板之外补充独立验收/反方/交叉检查等第 1 个角色（额外角色不参与席位归位）；`swarm` 的 5 个模板岗位落在 4–6 的标准预算内。这样避免“5 个岗位 vs 至少 6 人”的表面矛盾。**计划闸门**与**模式验收要求**是提示词要求（不阻断、不自动验收），不是运行时强制。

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

实际子代理由 DSH 的 Agent Team / subagent 创建，官方「子智能体」分栏展示实时名单与状态；Swarm Formation 默认不重复完整名单，只读执行态聚合仅在席位旁显示**已归位**的直属子代理名（名称约定或显式登记），不列未归位名单、不做阶段进度/完成度、不提供 Stop/控制。

## 4. 运行时行为

### 4.1 用户/主理人如何选方向

- **用户**：输入 `/swarm direction research`（`/swarm` 无参数显示当前状态，`/swarm list` 列出方向，`/swarm help` 显示用法）；只影响当前会话的编队，不改 preset，不影响其他会话。
- **主理人**：调用 `swarm_form(direction, note?)` 工具获取当前方向的 playbook，并写入当前会话的编队状态。没有用户指定时，主理人按任务选择默认方向，并在最终回复里说明。
- **主理人派员时**：把 `subagent` / `subagent_fork` 的 `name` 设为席位 id（默认名称约定），或在子代理返回 name 后调用 `swarm_seat(seat, agent)` 显式登记；显式登记优先。归位只是位置声明，不代表完成或验收。
- 方向可以随新任务切换；已派出的子代理不会被自动重启/取消。切换后，后续步骤的提示段使用新方向，执行态只显示属于当前方向席位的绑定。模式仍不可热切换。

### 4.2 动态系统提示段

Host 侧注册两个按 agent 求值的 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）：仅当会话 preset 为 `swarm` / `swarm-lite` / `swarm-pro` 且是根会话时渲染，说明模式预算/提示词上限、如何选择方向和用户覆盖规则，并说明计划闸门与席位配置是提示词/计划要求、按方向席位 id 命名或调用 `swarm_seat` 登记的约定；
- `swarm-formation:direction`（order 15010）：在同一范围内、且当前会话已有有效方向时渲染，包含 `leadGuidance`、槽位/席位（含席位 id）、计划闸门、写域、模型策略和命名/登记约定；
- spawn 子代理使用 `standard` preset，不会注入这两个段；fork/side 会话会继承父 preset 和历史，但 `origin` 为 `subagent` / `side` 时同样不注入，`swarm_form` 与 `swarm_seat` 也不会出现在它们的工具列表中（静态 persona 与继承历史仍是后续要评估的边界）；
- 方向切换后，下一次组装发送新段（DSH 发送 replacement/系统消息更新）；不会重放旧指令。M1-slim 实测：`review → build` 后新的 `system/message` 只包含 build 的方向内容；v0.6.0 只调整提示文本（席位 id、计划闸门与命名/登记约定），注入机制未变。

> 可行性依据：`dsh-tool-agent-team` 用 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` + `agent/created` / `session/event` 同步每个 agent 的工具和提示段；`dsh-plan-mode` 也按 agent/session 动态处理。M1-slim 已写最小实现，并在隔离 profile 验证根会话注入、方向切换与 `swarm_form` 的按 Agent 可见性；完整验收记录见 [ROADMAP.md](../ROADMAP.md) 的“M1-slim 实施状态”。

### 4.3 Host 状态与工具

- 每个 session 的编队状态保存在插件自己的 journal（例如 `<DSH_HOME>/swarm-formation/<session>.json`），不写会话日志；字段：`direction`、`updatedAt`、`source`（user/tool）、`note`。
- **席位绑定存储**：`<stem>.seats.json`（与 journal 同目录），记录显式登记的 `seat → agent` 绑定；文件 `0600`、临时文件 + rename 原子写；损坏或缺失视为无绑定。显式登记优先于同名约定。
- **只读 Remote**：`swarm.formation(sessionId)` 返回模式、方向 playbook、可用方向/模式列表、计划所需数据，以及执行态聚合字段：`subagentCount`、`subagentRunning`、`runtimeCapacity {running, limit}`、`seatAssignments`（只含已归位到当前方向席位的直属子代理）、`runtimeCatalog`（`ok`/`partial`/`unavailable`）、`runtimeObservedAt`。计划槽位数由客户端从方向的 `stages` 计算。
- **官方数据源**：`ctx.subagents.listDescendants`（child 计数（含下级/已结束）与成员名/常驻信息）、`ctx.agents.get(id).status`（真正在跑 turn 的运行中数量）、`ctx.subagents.capacityOf`（占用/上限）。由 `src/host/remote.ts` 的 `collectRuntime` helper 统一采集；目录部分或全部不可读时按 `runtimeCatalog` 诚实降级（不可用显示 `—`，不显示 0、不伪造；部分可读时注明计数可能偏小）；不读私有日志、不返回未归位名单。
- **快照契约**：客户端解析时对运行态字段做形状/数值校验（容量为非负有限数；`seatAssignments` 上限 64 项），非法快照整体拒绝而不是部分接受；旧 Host 仅含 `subagentCount` 时不渲染执行态块。非蜂群会话保持 legacy 形态（不调用运行态服务）。
- 工具：
  - `swarm_form(direction, note?)`：通过 `AgentToolRegistry` 只对蜂群模式根 Agent 可见；返回方向 playbook（含每个席位的 id / model / effort / write）；写入当前会话方向。声明 `host: 'independent'`；
  - `swarm_seat(seat, agent)`：显式席位归位，只对蜂群模式根 Agent 可见（root-only，工具体二次校验调用方与当前方向席位）；写入 `<stem>.seats.json`；显式绑定优先；
  - `swarm_status()`：M1-slim 起未实现，0.6.0 仍未实现；等价信息由 `/swarm` 命令和只读 Remote 提供。
- 新命令：`/swarm`（无参数显示状态）、`/swarm status`、`/swarm list`、`/swarm direction <id>`、`/swarm help`；命令只打印文本，不打开侧栏；子代理/侧会话与非蜂群会话拒绝修改方向。
- 不新增编排动作、不创建 Agent Team 任务、不修改 Mission Deck；不提供 Stop/控制、不做阶段进度/完成度、不自动验收。

### 4.4 可视化：计划层 + 只读执行态（v0.6）

v0.6.0 在两级可视化（右侧栏完整视图 + 会话悬浮摘要）上重排信息层级：

1. **右侧栏完整视图（主视图）**
   - 用 `sidebarRightTabs.register` 声明 `蜂群编队` tab，内容由 `sidebar.right.pane.tab` 渲染；
   - **头部**：eyebrow `蜂群编队 / 计划层`，模式 × 方向；
   - **KPI 条**：模板岗位 / 派员预算 / 提示词上限 / 验收（模式要求），随后是预算口径说明（模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；并按 lite/pro/standard 说明 5 个模板岗位与预算/上限的关系）；
   - **编号阶段流**：阶段按序编号（`01`、`02`…）、并行宽度 ×N、每个席位的读写（R/W）编码（`W 写域` / `R 只读`，文字 + 边框/纹理冗余；实线可写、虚线只读，其他写域保留原文）；席位节点显示席位 id，未绑定时显示「未归位」；
   - **席位矩阵**：每个席位的模型 / 强度 / 写域、模型分布摘要与建议配置（来自 `directions.json` 的 role 字段与席位 id）、模型策略；
   - **约束块**：计划闸门（要求；提示词约束，不阻断、不自动验收）/ 模式要求（模式验收；提示词/流程要求，不是平台门禁）/ 写域边界 / 交付物；
   - **主理人指引**：可折叠（`<details>`）；
   - **执行态聚合**：已派（含下级/已结束）、运行中、占用/上限、已归位 x/y（已绑定模板席 / 5 个带 id 模板席；额外角色不参与归位）；已归位代理显示为 `已归位 · <agent 名>` 并标注「命名归位」/「登记归位」；显示 `观察时间`；目录不可用时执行态指标显示 `—` 并注明「子代理目录不可用，仅显示计划编队（不显示 0）」；同时切换方向会清除旧方向的显式席位绑定；仅部分可读时注明计数可能偏小；
   - **数据来源脚注与切换提示**：脚注列明计划层与执行态来源，提示“方向切换只影响后续步骤”，并重申不伪造未归位名单、进度或完成度；
   - 窄栏自动换行、不横向滚动；字号/等宽 id/`scope="col"`/ARIA 标签/文字+边框冗余等无障碍改进；会话没有方向/不是蜂群模式时显示说明而不是假数据；保留加载、错误重试与 overlay 行为；
   - 打开方式：会话悬浮摘要里的「打开编队」按钮，或右侧栏的 tab 列表；`/swarm` 只打印状态/切换方向，不打开侧栏。
2. **会话悬浮面板摘要（轻量入口）**
   - `conversation.session.panel.section`（id `swarm-formation`，order 1100，排在 Mission Deck 之后）；
   - 显示：模式/方向、当前阵型一行、迷你阶段条（按各阶段席位数按比例分段、标出含 W 的阶段）、读写汇总（`计划 N 席 · 只读 x · 写域 y`）、预算行/条（常规/复杂/上限 + 预算带与计划席位刻度 + lite/pro 提示）、journal 来源与时间、关键计划闸门、模式验收要求、切换提示，以及「打开编队」；加载中和非蜂群会话不占位（隐藏）；overlay 模式下打开完整视图会关闭浮层；
   - 不复制完整图表、不列未归位名单。
3. **输入框 dock（可选，M2/M3，未做）**
   - 一行显示「方向 · 模式预算」，点击打开侧栏；避免再占一个大面板。

**边界**：官方「子智能体」分栏继续负责实时成员名单、运行状态、点击进入、Stop/续接；本插件的视图只在席位旁显示**已归位到当前方向席位的直属子代理名**，不列未归位名单、不做阶段进度/完成度百分比、不提供 Stop/控制、不读私有日志、不依赖 `dsh-context`（只文字引导看官方子智能体与 `dsh-context` 编队，无深链）。数据缺失时显示原因，不伪造；摘要隐藏非蜂群会话，侧栏显示“当前会话不是蜂群模式”。

### 4.4.1 席位归位的平台边界

- DSH 0.4.0-rc.1 中同级子代理名称在会话生命周期内唯一（重复请求报 `DUPLICATE_AGENT_NAME`），所以名称约定在每个会话中每个席位 id 最多使用一次；需要重新归位时用新名字启动子代理并调用 `swarm_seat(seat, fresh-name)`，显式绑定优先于旧的同名子代理。
- 绑定不检查存活：官方目录保留已结束 child，已结束代理可能继续显示为已归位，直到用新名字重新绑定或切换方向（切换方向清除显式绑定；切回旧方向时仍在目录中的同名 child 会再次被名称约定绑定）；目前没有 unbind 命令。
- `swarm-lite` 把 5 个模板岗位合并/复用为 ≤4 个实际派员时，未单独命名的模板席继续显示「未归位」，这是预期行为。
- 无障碍与响应式改进是结构性的（更大字号、ARIA 标签、R 写域文字+边框冗余、换行不横滚）；仓库没有自动化布局测试或 WCAG 对比度/axe 审计。

### 4.5 与 Mission Deck 的边界

- Mission Deck：验收标准、证据、复核、交付结论。
- 蜂群编队：工作方向、岗位槽位、阵型、写域、模型倾向、计划闸门。
- M2 可选（0.6.0 未做）：如果 Mission Deck 可用，在侧栏/摘要里显示一个只读跳转/摘要（例如“任务舱：5/8 已覆盖”），但**不写它的 journal、不复制它的完整卡**。

## 5. 专业蜂群的额外做法

除了“多派几个人”：

1. **阵型而非人数**：research 的扇出-核查-汇总、review 的独立面板-反方-裁决、ops 的取证-假设-处置-验证、independent 的独立作答-差异审计-综合；不同方向的并行/串行关系不同。
2. **工作契约**：每个槽位有输入、输出、写域；build 的实现 A/B 写域互不重叠，避免并行写坏。
3. **独立验收与反方**：pro 模式把“独立验收 + 反方”列为模式验收要求与计划闸门（提示词约束，不阻断、不自动验收），不是可选“客气检查”。
4. **证据闸门**：research 要来源可追溯；review 要严重度 + 裁决；ops 要回滚与验证；strategy 要比较选项与成本。
5. **席位匹配**：每个 role 带唯一席位 id 与模型/思考强度/写域；只读侦察可用轻量模型，核查/裁决用独立模型，实现用主模型。模型选择仍是主理人的建议，不硬编码 provider；主理人可用席位 id 命名子代理或 `swarm_seat` 显式登记，以便只读执行态把代理显示在对应席位旁。
6. **运行时方向**：方向不是锁死的 preset；`/swarm direction` 可以在同一会话新任务中改变编队，`systemPrompt.section` 动态生效。
7. **自定义方向**：M1-slim 的方向和模式清单在 `directions.json` / `modes.json` 中，但 `SWARM_PRESETS`、默认方向提示和测试仍按当前 6 个方向/3 个模式固定；新增方向/模式需要同步修改代码常量、测试和文档。设置页编辑器留到 M3。
8. **专业模式作为放大器**：pro 不重复一套方向，而是对任何方向加严：至少 6 个、强制独立验收 + 反方（模式验收要求与计划闸门，提示词层）；最终证据表仍是 M2 待做项。

## 6. 架构

### 6.1 组件

- **Preset pack**：生成的 `cordis.patch.yml`，三个 `@deepseek-ai/dsh-agent-preset`；
- **Host**：方向 journal、席位绑定存储（`<stem>.seats.json`）、`swarm_form`、`swarm_seat`、`/swarm`、动态 `systemPrompt.section`、只读 Remote、`collectRuntime` 执行态聚合 helper（`src/host/remote.ts`）；
- **Client**：右侧栏 `蜂群编队` tab（主视图：KPI / 编号阶段流 / 席位矩阵 / 约束块 / 执行态聚合）+ `conversation.session.panel.section` 摘要（入口：迷你阶段条 / 读写汇总 / 预算 / 来源时间 / 切换提示）；
- **Data**：`modes.json`、`directions.json`（含席位 id）、`personas/*.md`。

### 6.2 数据来源

| 数据 | 来源 |
| --- | --- |
| 当前模式 | `agentPreset` 投影（`dsh-agent-preset-registry`） |
| 子代理总数 `subagentCount` | 官方 `ctx.subagents.listDescendants(sessionId)` 的 child 行（含下级与已结束；`kind: 'diagnostic'` 行单独计数，不计入）；目录不可用时为 `null` 并降级 |
| 运行中 `subagentRunning` | 官方 `ctx.agents.get(id).status === 'running'`（真正在跑 turn；不把常驻内存当运行中）；`agents` 不可用时为 `null` |
| 占用/上限 `runtimeCapacity {running, limit}` | 官方 `ctx.subagents.capacityOf(rootAgent)`；不可用时为 `null` |
| 已归位明细 `seatAssignments` | 官方 `listDescendants` 中的直属子代理名 + 绑定存储（显式 `swarm_seat` 优先，其次 `name = 席位 id`）；只含当前方向席位的直属子代理，附 `source: 'name' | 'tool'` 与 `boundAt` |
| 执行态可用性 `runtimeCatalog` | `ok`：目录可读；`partial`：目录仅部分可读（部分分支不可读 / diagnostic 行），计数可能偏小；`unavailable`：目录不可读（界面显示 `—`，不显示 0、不伪造） |
| 观测时间 `runtimeObservedAt` | Host 观测时时钟（ISO 8601） |
| 方向/槽位/席位 id/闸门/写域/席位配置 | 插件 `directions.json` + 当前会话方向 journal |
| 模式预算/验收要求 | `modes.json` |
| 计划槽位数 | 客户端从方向的 `stages[].roles` 计算（每方向 5 个模板岗位，可拆分/复用） |
| 席位绑定 | `subagent` / `subagent_fork` 的 `name` = 席位 id，或 `swarm_seat(seat, agent)`（root-only；校验当前方向席位与官方目录中的直属子代理）；`<stem>.seats.json`，`0600` 原子写；显式优先；缺失/损坏视为无绑定 |
| 动态提示 | `ctx.systemPrompt.section({ text: ({agent}) => ... })` |
| UI slot | `sidebar.right.pane.tab`、`conversation.session.panel.section` |

> 私有日志、未归位名单、阶段进度/完成度、token/步数归属、Stop/控制均不读取或不提供；不依赖 `dsh-context`（只文字引导）。

### 6.3 目录

```
dsh-swarm-preset/
├── package.json
├── modes.json
├── directions.json
├── cordis.patch.yml
├── personas/{swarm-lite,swarm,swarm-pro}.md
├── scripts/sync-standard.mjs
├── scripts/check-build.mjs
├── src/
│   ├── index.ts
│   ├── shared.ts
│   ├── host/{store,data,prompt,tools,command,remote}.ts
│   │   # store: 方向 journal + seats 文件；remote: 只读 Remote + collectRuntime 执行态聚合
│   └── client/{index.tsx,FormationPanel.tsx,remote.ts,register-slot.ts}
├── test/                     # host / runtime 聚合 / seats / client Remote / DOM 面板 / apply wiring / docs 守卫
├── docs/PLAN.md
├── ROADMAP.md
├── demo/{swarm-formation,swarm-formation-sidebar}.html
├── tsconfig*.json
├── tsdown.config.ts
├── vitest.config.ts
└── README.md
```

## 7. 路线图（详见 ROADMAP.md）

- **M0**：3 个模式、6 个方向、生成器、方案 v0.4、编队 Demo；
- **M1**：方向 journal + `swarm_form` + `/swarm` + 动态提示段 + 侧栏完整编队视图 + 会话悬浮摘要（0.5.0 M1-slim 已交付）；
- **M1.5**：侧栏/摘要视觉升级、数据口径修正（席位 id / 5 个模板岗位 / 计划闸门口径）、只读执行态聚合、席位归位（0.6.0 已做）；
- **M2**：专业实践增强、Mission Deck 可选联动、模型/写域提示、状态细化（0.6.0 部分完成：执行态聚合、席位归位、显式 `swarm_seat`；模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、pro 证据表/额外 gate 仍未做）；
- **M3**：自定义方向打磨、发布前体检；
- **M4**：npm + 独立 GitHub 仓库 + Show Your Plugins + 升级 CI（0.6.0 由 `v0.6.0` tag 触发发布，发布后由维护者记录）。

## 8. 风险与护栏

| 风险 | 护栏 |
| --- | --- |
| 名字/功能与 Mission Deck 重复 | 不叫任务卡；不做验收/证据账本；只做编队、写域、计划闸门、模型策略；Mission Deck 联动仍未做 |
| 与官方子代理分栏重复 | 默认不列名单/状态；执行态只读聚合仅在席位旁显示已归位到当前方向席位的直属子代理名（名称约定/显式登记），不列未归位名单、不做阶段进度/完成度、不提供 Stop/控制；实时成员与 Stop 归官方分栏 |
| 归位被误读为完成/验收 | 归位只是位置声明；UI 标「命名归位/登记归位」；不推导进度百分比；完成与验收仍归主理人与 Mission Deck |
| 执行态目录不可用/部分可用 | `runtimeCatalog` 标 `ok`/`partial`/`unavailable`，各字段独立校验（未读到为 `null`）；数据缺失显示原因，不显示 0、不伪造 |
| 方向动态提示段行为不确定 | M1-slim 已实测根会话注入、方向切换、标准会话无蜂群段；子代理/侧会话与重启恢复仍主要为代码/单测级验证；`swarm_form` 始终返回完整 playbook，可作为降级数据源；`swarm_seat` 在官方目录不可读时拒绝登记而不是记录未校验绑定 |
| fork/side 继承父 preset 的静态 persona 和历史 | 动态段与 `swarm_form` / `swarm_seat` 已按 `origin` 排除；静态 persona 与继承历史在 M1-slim 未改，后续评估中性措辞或 fork 隔离 |
| 方向切换后旧子代理仍在跑 | 明确不取消旧子代理；只影响后续步骤；UI 标注切换提示；执行态只显示当前方向席位的绑定 |
| DSH 0.4 标准预设漂移 | `sync-standard.mjs --check`；`engines.dsh` |
| 用户误以为数量是硬限制 | 面板写“模板岗位 / 派员预算 / 提示词上限”，明确 5 个模板岗位可拆分/复用及 lite/pro 与预算的关系；实际并发看 Host 设置 |
| 用户误以为计划闸门是运行时强制 | 统一称“计划闸门（提示词约束，不阻断、不自动验收）”“模式验收要求”；UI 与文档不宣称自动验收 |
| 依赖 `dsh-context` 或深链 | 不依赖、不导入、不做深链；仅文字引导看官方子智能体与 `dsh-context` 编队 |

## 9. 参考 DSH Go Agent Hive 的取舍

参考了 `https://github.com/ccch1mneyyy/dsh-go` 的 `docs/design/agent-hive.md`。当前借鉴仍停留在**计划/提示词层 + 官方公开目录上的只读聚合**，不宣称机制化：

**吸收：**

- **独立作答 / 各想各的**：加入 `independent` 方向（作答 A/B/C 互不可见 → 差异审计 → 综合）；
- **席位级配置**：role 带 `model / effort / write`，不再只给整个方向一句泛泛的模型策略；0.6.0 进一步给每个席位全局唯一 `id`，并允许按名称约定或 `swarm_seat` 把代理归位到席位；
- **人类控制权**：权限和审批仍归 DSH 原生；Agent 不能替人审批；插件不提供 Stop/控制；
- **复核是流程的一部分**：review/ops/build 方向都有明确的独立裁决/验证/测试入口；pro 的独立验收 + 反方是模式验收要求与计划闸门（提示词约束）；
- **观测但不接管**：0.6.0 只读取 DSH 官方公开的 `listDescendants` / `agents.get(id).status` / `capacityOf`，展示已派、运行中、占用/上限与已归位；不构造控制面。

**不吸收：**

- 不实现跨设备、P2P/中继、CRDT 房间日志、流协议；
- 不实现自建 `peers/send/wait/read/work` 协议，DSH 原生 Agent Team / subagent / send_message 已负责通信；
- 不实现“无固定总管”；DSH 原生仍是主理人根 Agent + 子代理；
- 不实现实时蜂巢地图：DSH 官方公开数据只提供计数/成员名/运行状态/容量，不提供“正在调用哪个工具/第几步”；0.6.0 不显示阶段进度、完成度百分比或逐工具视图，也不伪造；
- 不实现机制化闸门/自动验收：计划闸门与模式验收要求仍是提示词约束，不阻断、不自动验收；
- 不依赖、不导入、不深链 `dsh-context`：仅文字引导用户看官方子智能体与 `dsh-context` 编队。

因此我们的插件是 **preset 侧的“编队与席位”计划层 + 官方目录上的轻量只读聚合**，不是第二个 Agent Hive；跨设备/跨引擎是 DSH Go 的产品范围。

## 10. 决策与待确认

**已决定（M1-slim 已实现）**

- 方向默认由主理人通过 `swarm_form` 自动选择，用户可用 `/swarm direction <id>` 覆盖；usage 段已写明这一点。
- 动态提示段已实现并在隔离 profile 验证；`swarm_form` 的返回值始终包含完整 playbook，保留为降级数据源（故障注入路径尚未单独测试）。
- 非蜂群会话：摘要隐藏，侧栏显示“当前会话不是蜂群模式”；`/swarm` 与 `swarm_form` / `swarm_seat` 拒绝非蜂群/子代理修改方向或登记席位；非蜂群会话不调用执行态服务。
- M1-slim 曾将 `subagentCount` 固定为 `null`；该限制已在 0.6.0 改为官方聚合（见下）。

**已决定（0.6.0 / M1.5）**

- `subagentCount` 不再固定 `null`：改为官方 `ctx.subagents.listDescendants` 聚合，并配套 `subagentRunning`（`ctx.agents.get(id).status`）、`runtimeCapacity`（`ctx.subagents.capacityOf`）、`seatAssignments`、`runtimeCatalog`、`runtimeObservedAt`；目录不可用时诚实降级（不显示 0、不伪造）。
- 席位归位采用「名称约定（`subagent` / `subagent_fork` 的 `name` = 席位 id）+ 显式 `swarm_seat(seat, agent)`」，显式优先；绑定存 `<stem>.seats.json`（`0600` 原子写）；`swarm_seat` 仅蜂群根会话可见，并校验当前方向席位与官方目录中的直属子代理。
- 执行边界从「不列任何名字」改为「只显示已归位到当前方向席位的直属子代理名，不列未归位名单」；不做阶段进度/完成度、不提供 Stop/控制、不读私有日志。
- `dsh-context` 只做文字引导：不依赖、不导入、不做深链。
- 计划闸门/模式验收要求统一为提示词约束（不阻断、不自动验收）；每个方向 5 个模板岗位可拆分/复用，模式数字为派员预算/提示词上限。

**仍待确认**

1. 六个方向是否合适：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答？是否还需要“产品设计/内容创作”等方向？
2. M2 余项优先顺序：模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、pro 证据表/额外 gate，先做哪项？（原“是否显示子代理汇总人数”已在 0.6.0 决定为只读聚合。）
