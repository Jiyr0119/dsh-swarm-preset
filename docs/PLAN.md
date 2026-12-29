# 蜂群模式插件方案 v0.4 — 蜂群编队：参考 Agent Hive，保持 DSH 原生

> 2026-12-29 · 修订原因：避免和 Mission Deck（任务舱）重名/重复；官方已经展示子智能体名单与状态，蜂群插件应该展示**不同方向、不同编队、不同闸门**，而不是再做一张“任务卡”或第二份子代理列表。
> v0.4 追加：参考 `ccch1mneyyy/dsh-go` 的 Agent Hive，吸收“独立作答/盲评”和席位级配置；不引入跨设备、自建房间协议或 peer 通信。

## 0. 这次改了什么

- 对外不再使用「蜂群任务卡 / Swarm Deck」；统一叫 **「蜂群编队 / Swarm Formation」**。
- **不再列出子智能体名字与运行状态**。那部分由 DSH 原生「子智能体」分栏负责。
- **不重做 Mission Deck** 的验收/证据/复核账本。
- 引入两个独立维度：
  1. **模式（Mode）**：轻量 / 标准 / 专业 —— 预算、严格度；仍是 3 个 Agent preset；
  2. **方向（Direction）**：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答 —— 角色、阵型、交付物、验收闸门、写域和模型策略。
- 每个方向 role 都带**席位级** `model / effort / write`（模型/思考强度/写域），M1-slim 的 `swarm_form` 已随 playbook 返回，主理人用它来配置 `subagent`。
- 方向由**运行时可切换的 playbook** 驱动：`/swarm direction <id>` 或 `swarm_form` 工具选择，Host 通过动态 `systemPrompt.section` 注入当轮编队规则。**不需要 3 × 6 = 18 个 preset。**
- 编队可视化只展示「方向 / 阵型 / 计划槽位 / 席位配置 / 闸门 / 写域 / 模型策略」，并可显示一个来自官方子代理目录的**汇总人数**；不重复名单和状态。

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

- **模式**决定：派员预算、验收严格度、是否强制独立复核/反方、整体深度。
- **方向**决定：岗位槽位、协作阵型、交付物、验收闸门、写域和模型倾向。
- 例：`专业模式 × 审查审计` = 独立审查面板 + 反方 + 强制裁决；`标准模式 × 工程交付` = 架构、按写域并行实现、集成、独立测试。
- 方向数据在 [`directions.json`](../directions.json)；模式数据在 [`modes.json`](../modes.json)。

### 为什么方向不是另一个 preset

DSH 的 Agent preset 在会话首轮后锁定；而同一个任务中可能需要从“研究”切到“审查”。方向做成 **preset 内的运行时 playbook**，模式保持 preset 层：

- 模式由 `agentPreset` 投影识别（`swarm` / `swarm-lite` / `swarm-pro`）；
- 方向由 Host 按 session 记录，通过动态系统提示段和行为工具生效；
- 这样只有 3 个 preset，却有 3 × 6 种组合；自定义方向也不需要复制标准插件清单。

DSH 0.4 的 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` 支持按 agent 动态渲染段文本（`dsh-tool-agent-team` 已采用同样模式），因此方向 overlay 可行。M1-slim 已在隔离 profile 实测根会话上的注入与切换；子代理/侧会话由 `origin` 排除，单元测试覆盖。

## 2. 模式（Mode）

| id | 显示名 | 默认派员 | 复杂任务 | 上限 | 验收要求 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 6–8，至少 6 | 8–12 | 16 | **强制独立验收 + 反方** |

三个 preset 仍共享标准能力清单；`swarm-lite` / `swarm` / `swarm-pro` 的差异是 persona、预算和验收要求。数量仍是**提示词预算**，运行时的硬容量仍是 Host 的 `subagent.maxActiveSubagents`。

## 3. 方向（Direction）

| 方向 | 阵型 | 交付物 | 必须闸门 | 写域 |
| --- | --- | --- | --- | --- |
| **研究取证** `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 全部只读 |
| **工程交付** `build` | 架构 → 并行实现 → 集成 → 验收 | diff、构建/测试结果、接口与回滚说明 | 构建通过、相关测试通过、独立验收 | 按互不重叠模块写域 |
| **审查审计** `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 全部只读 |
| **排障应急** `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置与回滚、验证结果 | 根因或未证实项、回滚方案、处置后验证 | 批准前只读，处置限指定写域 |
| **方案决策** `strategy` | 选项（含成本/可行性）→ 反方 → 综合 | 决策矩阵、推荐与假设、下一步验证 | 至少两个可比较选项、假设与证据、反方意见 | 全部只读 |
| **独立作答** `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 全部只读 |

完整的岗位槽位、交付物、写域、模型策略和 `leadGuidance` 在 `directions.json`。M1-slim 的 `swarm_form` 工具返回该方向的结构化 playbook，Host 的系统提示段把 `leadGuidance` 注入根会话。

### 角色槽位（计划层）

方向定义的是**计划槽位**，不是实际 agent 名单：

- research：来源侦察 ×2、事实核查、反方、综合；
- build：架构、实现 A、实现 B、集成、独立测试；
- review：逻辑/兼容、安全、性能/成本、反方、裁决；
- ops：现象/时间线、日志/指标、假设反驳、处置/回滚、验证；
- strategy：选项 A、选项 B、成本/可行性、反方、综合；
- independent：独立作答 A/B/C、差异/反方、综合。

每个 role 在 `directions.json` 里还有 `model`、`effort`、`write` 三个席位字段。例如 build 的实现 A 是 `主模型 / high / 写域：backend/**`，独立测试是 `独立模型 / high / 只读`。目前它们是**建议配置**，由主理人在调用 `subagent` 时使用；不是 DSH 运行时强制。

实际子代理由 DSH 的 Agent Team / subagent 创建，官方「子智能体」分栏展示；Swarm Formation 不重复展示姓名和运行状态。

## 4. 运行时行为

### 4.1 用户/主理人如何选方向

- **用户**：输入 `/swarm direction research`（`/swarm` 无参数显示当前状态，`/swarm list` 列出方向，`/swarm help` 显示用法）；只影响当前会话的编队，不改 preset，不影响其他会话。
- **主理人**：调用 `swarm_form(direction, note?)` 工具获取当前方向的 playbook，并写入当前会话的编队状态。没有用户指定时，主理人按任务选择默认方向，并在最终回复里说明。
- 方向可以随新任务切换；已派出的子代理不会被自动重启/取消。切换后，后续步骤的提示段使用新方向。模式仍不可热切换。

### 4.2 动态系统提示段

Host 侧注册两个按 agent 求值的 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）：仅当会话 preset 为 `swarm` / `swarm-lite` / `swarm-pro` 且是根会话时渲染，说明模式预算、如何选择方向和用户覆盖规则；
- `swarm-formation:direction`（order 15010）：在同一范围内、且当前会话已有有效方向时渲染，包含 `leadGuidance`、槽位/席位、闸门、写域和模型策略；
- spawn 子代理使用 `standard` preset，不会注入这两个段；fork/side 会话会继承父 preset 和历史，但 `origin` 为 `subagent` / `side` 时同样不注入，`swarm_form` 也不会出现在它们的工具列表中（静态 persona 与继承历史仍是后续要评估的边界）；
- 方向切换后，下一次组装发送新段（DSH 发送 replacement/系统消息更新）；不会重放旧指令。M1-slim 实测：`review → build` 后新的 `system/message` 只包含 build 的方向内容。

> 可行性依据：`dsh-tool-agent-team` 用 `ctx.systemPrompt.section({ text: ({ agent }) => ... })` + `agent/created` / `session/event` 同步每个 agent 的工具和提示段；`dsh-plan-mode` 也按 agent/session 动态处理。M1-slim 已写最小实现，并在隔离 profile 验证根会话注入、方向切换与 `swarm_form` 的按 Agent 可见性；完整验收记录见 [ROADMAP.md](../ROADMAP.md) 的“M1-slim 实施状态”。

### 4.3 Host 状态与工具

- 每个 session 的编队状态保存在插件自己的 journal（例如 `<DSH_HOME>/swarm-formation/<session>.json`），不写会话日志；字段：`direction`、`updatedAt`、`source`（user/tool）、`note`。
- 只读 Remote：`swarm.formation(sessionId)` 返回模式、方向 playbook、可用方向列表和模式列表；计划槽位数由客户端从方向的 `stages` 计算。`subagentCount` 在 M1-slim 固定返回 `null`（M2 再评估汇总人数，不返回名字）。
- 新增工具：
  - `swarm_form(direction, note?)`：通过 `AgentToolRegistry` 只对蜂群模式根 Agent 可见；返回方向 playbook（含每个席位的 model/effort/write）；写入当前会话方向。声明 `host: 'independent'`；
  - `swarm_status()`：M1-slim 未实现；等价信息由 `/swarm` 命令和只读 Remote 提供。
- 新命令：`/swarm`（无参数显示状态）、`/swarm status`、`/swarm list`、`/swarm direction <id>`、`/swarm help`；命令只打印文本，不打开侧栏；子代理/侧会话与非蜂群会话拒绝修改方向。
- 不新增编排动作、不创建 Agent Team 任务、不修改 Mission Deck。

### 4.4 可视化：侧栏完整视图 + 会话悬浮摘要

当前版本有可视化，但上一版只规划了会话悬浮面板里的精简视图。v0.3 改成**两级可视化**；v0.4 在侧栏补上**席位配置表**：

1. **右侧栏完整视图（主视图）**
   - 用 `sidebarRightTabs.register` 声明 `蜂群编队` tab，内容由 `sidebar.right.pane.tab` 渲染；
   - 展示：模式 × 方向、阵型阶段与计划岗位槽位、核心槽位数/模式预算/上限、交付物、必须闸门、写域、模型策略；
   - 侧栏内附**席位表**：每个岗位的模型/思考强度/写域（来自 `directions.json` 的 role 字段）；
   - 右侧栏空间足够展示横向阵型图（阶段列 + 岗位节点 + 箭头），而不是只有几行文字；
   - 会话没有方向/不是蜂群模式时显示说明而不是假数据；侧栏同时显示模式预算和验收要求（如专业模式的“强制独立验收 + 反方”）；
   - 打开方式：会话悬浮摘要里的「打开编队」按钮，或右侧栏的 tab 列表；`/swarm` 只打印状态/切换方向，不打开侧栏。
2. **会话悬浮面板摘要（轻量入口）**
   - `conversation.session.panel.section`（id `swarm-formation`，order 1100，排在 Mission Deck 之后）；
   - 只显示：模式/方向、当前阵型一行、计划槽位数/模式预算/上限、关键闸门、验收要求，以及「打开编队」；加载中和非蜂群会话不占位（隐藏）；
   - 不复制完整图表、不列子代理名单/状态。
3. **输入框 dock（可选，M2）**
   - 一行显示「方向 · 模式预算」，点击打开侧栏；避免再占一个大面板。

官方「子智能体」分栏继续负责名称、运行状态、点击进入、Stop/续接；本插件的任何视图都不重复名单与状态。数据缺失时显示原因，不伪造；摘要隐藏非蜂群会话，侧栏显示“当前会话不是蜂群模式”。

### 4.5 与 Mission Deck 的边界

- Mission Deck：验收标准、证据、复核、交付结论。
- 蜂群编队：工作方向、岗位槽位、阵型、写域、模型倾向、验收闸门。
- M2 可选：如果 Mission Deck 可用，在侧栏/摘要里显示一个只读跳转/摘要（例如“任务舱：5/8 已覆盖”），但**不写它的 journal、不复制它的完整卡**。

## 5. 专业蜂群的额外做法

除了“多派几个人”：

1. **阵型而非人数**：research 的扇出-核查-汇总、review 的独立面板-反方-裁决、ops 的取证-假设-处置-验证、independent 的独立作答-差异审计-综合；不同方向的并行/串行关系不同。
2. **工作契约**：每个槽位有输入、输出、写域；build 的实现 A/B 写域互不重叠，避免并行写坏。
3. **独立验收与反方**：pro 模式强制，作为方向 playbook 的一部分，不是可选“客气检查”。
4. **证据闸门**：research 要来源可追溯；review 要严重度 + 裁决；ops 要回滚与验证；strategy 要比较选项与成本。
5. **席位匹配**：每个 role 带模型/思考强度/写域；只读侦察可用轻量模型，核查/裁决用独立模型，实现用主模型。模型选择仍是主理人的建议，不硬编码 provider。
6. **运行时方向**：方向不是锁死的 preset；`/swarm direction` 可以在同一会话新任务中改变编队，`systemPrompt.section` 动态生效。
7. **自定义方向**：M1-slim 的方向和模式清单在 `directions.json` / `modes.json` 中，但 `SWARM_PRESETS`、默认方向提示和测试仍按当前 6 个方向/3 个模式固定；新增方向/模式需要同步修改代码常量、测试和文档。设置页编辑器留到 M3。
8. **专业模式作为放大器**：pro 不重复一套方向，而是对任何方向加严：至少 6 个、强制独立验收 + 反方、最终证据表。

## 6. 架构

### 6.1 组件

- **Preset pack**：生成的 `cordis.patch.yml`，三个 `@deepseek-ai/dsh-agent-preset`；
- **Host**：方向 journal、`swarm_form`、`/swarm`、动态 `systemPrompt.section`、只读 Remote；
- **Client**：右侧栏 `蜂群编队` tab（主视图）+ `conversation.session.panel.section` 摘要（入口）；
- **Data**：`modes.json`、`directions.json`、`personas/*.md`。

### 6.2 数据来源

| 数据 | 来源 |
| --- | --- |
| 当前模式 | `agentPreset` 投影（`dsh-agent-preset-registry`） |
| 子代理数量 | M1-slim 未实现；Remote 返回 `subagentCount: null`。M2 可评估 `ctx.subagents.listDescendants(sessionId)` 的 `kind: 'child'` 行，仅计数 |
| 方向/槽位/闸门/写域/席位配置 | 插件 `directions.json` + 当前会话方向 journal |
| 模式预算/验收要求 | `modes.json` |
| 计划槽位数 | 客户端从方向的 `stages[].roles` 计算 |
| 动态提示 | `ctx.systemPrompt.section({ text: ({agent}) => ... })` |
| UI slot | `sidebar.right.pane.tab`、`conversation.session.panel.section` |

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
│   └── client/{index.tsx,FormationPanel.tsx,remote.ts,register-slot.ts}
├── test/                     # host / client Remote / DOM 面板 / apply wiring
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
- **M1**：方向 journal + `swarm_form` + `/swarm` + 动态提示段 + 侧栏完整编队视图 + 会话悬浮摘要；
- **M2**：专业实践增强、Mission Deck 可选联动、模型/写域提示、状态细化；
- **M3**：自定义方向打磨、发布前体检；
- **M4**：npm + 独立 GitHub 仓库 + Show Your Plugins + 升级 CI。

## 8. 风险与护栏

| 风险 | 护栏 |
| --- | --- |
| 名字/功能与 Mission Deck 重复 | 不叫任务卡；不做验收/证据账本；只做编队、写域、闸门、模型策略 |
| 与官方子代理分栏重复 | 不列名字/状态；只显示计划槽位；汇总人数 M1-slim 返回 `null`，待 M2 再评估 |
| 方向动态提示段行为不确定 | M1-slim 已实测根会话注入、方向切换、标准会话无蜂群段；子代理/侧会话与重启恢复仍主要为代码/单测级验证；`swarm_form` 始终返回完整 playbook，可作为降级数据源 |
| fork/side 继承父 preset 的静态 persona 和历史 | 动态段与 `swarm_form` 已按 `origin` 排除；静态 persona 与继承历史在 M1-slim 未改，后续评估中性措辞或 fork 隔离 |
| 方向切换后旧子代理仍在跑 | 明确不取消旧子代理；只影响后续步骤；UI 标注切换时间 |
| DSH 0.4 标准预设漂移 | `sync-standard.mjs --check`；`engines.dsh` |
| 用户误以为数量是硬限制 | 面板写“计划槽位 / 提示词预算”，实际并发看 Host 设置 |

## 9. 参考 DSH Go Agent Hive 的取舍

参考了 `https://github.com/ccch1mneyyy/dsh-go` 的 `docs/design/agent-hive.md`：

**吸收：**

- **独立作答 / 各想各的**：加入 `independent` 方向（作答 A/B/C 互不可见 → 差异审计 → 综合）；
- **席位级配置**：role 带 `model / effort / write`，不再只给整个方向一句泛泛的模型策略；
- **人类控制权**：权限和审批仍归 DSH 原生；Agent 不能替人审批；
- **复核是流程的一部分**：review/ops/build 方向都有明确的独立裁决/验证/测试入口。

**不吸收：**

- 不实现跨设备、P2P/中继、CRDT 房间日志、流协议；
- 不实现自建 `peers/send/wait/read/work` 协议，DSH 原生 Agent Team / subagent / send_message 已负责通信；
- 不实现“无固定总管”；DSH 原生仍是主理人根 Agent + 子代理；
- 不实现实时蜂巢地图：DSH `listDescendants` 只给运行/非运行，不提供“正在调用哪个工具/第几步”，我们不伪造。

因此我们的插件是 **preset 侧的“编队与席位”**，不是第二个 Agent Hive；跨设备/跨引擎是 DSH Go 的产品范围。

## 10. 决策与待确认

**已决定（M1-slim 已实现）**

- 方向默认由主理人通过 `swarm_form` 自动选择，用户可用 `/swarm direction <id>` 覆盖；usage 段已写明这一点。
- 动态提示段已实现并在隔离 profile 验证；`swarm_form` 的返回值始终包含完整 playbook，保留为降级数据源（故障注入路径尚未单独测试）。
- M1-slim 不显示子代理汇总人数（Remote 返回 `subagentCount: null`），子代理名单/状态继续完全交给官方分栏。
- 非蜂群会话：摘要隐藏，侧栏显示“当前会话不是蜂群模式”；`/swarm` 与 `swarm_form` 拒绝非蜂群/子代理修改方向。

**仍待确认**

1. 六个方向是否合适：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答？是否还需要“产品设计/内容创作”等方向？
2. M2 是否要在「蜂群编队」显示子代理汇总人数（不列名字），还是完全交给官方分栏？
