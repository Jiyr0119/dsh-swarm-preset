# 蜂群编队 · Swarm Formation

[English](https://github.com/Jiyr0119/dsh-swarm-preset/blob/main/README.md) | **中文**

<!-- badges:start -->
[![License](https://img.shields.io/github/license/Jiyr0119/dsh-swarm-preset)](../LICENSE)
[![CI](https://github.com/Jiyr0119/dsh-swarm-preset/actions/workflows/ci.yml/badge.svg)](https://github.com/Jiyr0119/dsh-swarm-preset/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@jiyr0119/dsh-swarm-preset)](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset)
[![npm downloads](https://img.shields.io/npm/dt/@jiyr0119/dsh-swarm-preset)](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.x-4c8dff)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)
<!-- badges:end -->

<p align="center">
  ⭐ 顺手留颗 Star，作者能高兴一整天 &nbsp;·&nbsp; <a href="https://github.com/Jiyr0119/dsh-swarm-preset">行，给你一颗 Star</a>
</p>

> 当前版本 **v0.8.0**（2026-12-30）：**编队总览**——右侧栏首屏改为**编队总览**：只读编队网络（主理人 → 阶段 → 席位 → agent，含已归位、未归位、嵌套与机动成员）、Token 构成条与舰队时间线，悬浮会话卡片改为迷你编队图。仍是只读揭示层，不是编排引擎：计划闸门与模式验收要求仍是提示词约束，不显示阶段进度/完成度、不提供 Stop/控制。v0.8.0 同时把用户 `/swarm direction` 选择变为代码强制：`swarm_form` 只能确认同方向，不能覆盖用户方向。此前的计划层图表与已归位席位执行图表仍保留在下方，默认折叠。详见 [CHANGELOG.md](../CHANGELOG.md)、[ROADMAP.md](../ROADMAP.md) 与[评估报告](reports/swarm-mode-report.html)。

蜂群编队是 DeepSeek Harness（DSH）的插件，把两个独立维度分开：

- **模式（Mode）**：新建会话时选择的 Agent preset——`swarm-lite`、`swarm`、`swarm-pro`。它决定派员预算/提示词上限、默认严格程度和模式验收要求；会话的第一轮开始后 preset 锁定。
- **方向（Direction）**：会话内可切换的编队 playbook——`research`、`build`、`review`、`ops`、`strategy`、`independent`。它定义阵型阶段、岗位槽位（带全局唯一 id 的席位）、计划闸门、交付物、写域，以及每个席位的 `model / effort / write` 建议。

所以蜂群不只是“多开几个子代理”：选中的方向会注入主理人的系统提示，并通过 `swarm_form` 返回完整 playbook 供主理人写 subagent 简报。蜂群编队展示的是**计划层**与**只读执行揭示层**，数据来自 DSH 官方子代理目录与公开会话投影：v0.6.0 起提供已归位席的轻量聚合，v0.7.0 起提供已归位席图表，v0.8.0 起提供**全部真实后代（≤32）的编队总览**——已归位席、未归位直属成员、嵌套后代与机动成员——以网络图、Token 构成与舰队时间线呈现。它仍不重做 DSH 官方「子智能体」分栏或 Mission Deck 的验收/证据账本：实时成员、Stop/续接与详情仍归官方子智能体分栏，当前成员也可以通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不做深链、不依赖）。

设计上只吸收了 Agent Hive（`dsh-go`）的两个点：**独立作答**方向和**席位级配置**。不引入跨设备流、P2P/中继、CRDT 房间、自研 peer 协议、实时蜂巢地图，也不依赖 `dsh-context`。

## 截图

侧栏、总览与摘要截图为 **v0.8.0** 插件组件 + 固定虚构样例渲染（不含真实 session id 或任务文本）；模式选择器来自隔离的 DSH 0.4.0-rc.1 profile 实拍（使用 DSH 自带的 mock 模型）。插件界面目前仅中文（多语言计划在后续版本）；模式选择器下拉菜单展示了本插件新增的三个蜂群 preset。

v0.8.0 截图样例：`swarm-pro` × `build`，观测时间 `2026-12-30T02:15:00Z`——6 个后代节点：**已归位 2**（`build-impl-a`，命名归位、运行中、自有历史；`verify-pass` 登记归位到 `build-verify`、未运行、fork 继承上下文）；**未归位直属 2**（`spike-scout` 运行中、`challenger` 已结束）；**嵌套 2**（`spike-probe` 为 `spike-scout` 子节点、运行中；`ext-checker` 为 `challenger` 子节点，外部任务 → 状态未知、无用量/时间线）；以及 3 个未归位模板席。`subagentCount 8` 而图上有 6 个节点 →「另有 2 个未入图」；`runtimeCapacity {running: 3, limit: 8}`。悬浮卡片样例为 `swarm-pro` × `review`（`review-logic` 已归位/运行中 + `counter-case` 未归位），卡片宽 340px。

![右侧栏「编队总览」](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/formation-overview.png)

***编队总览**（v0.8.0，720px 侧栏裁切）：主理人 → 4 个阶段列 → 席位/agent 卡，含已归位的 `build-impl-a`（运行中）与 `verify-pass`（继承上下文）、机动/未归位分组（直属与嵌套成员）以及未归位模板席；下方为 Token 构成条与舰队时间线（6 行；`ext-checker` 显示状态未知且不补造轨道）。固定样例数据。*

![右侧栏「蜂群编队」完整视图](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*右侧栏「蜂群编队」完整视图（720px 宽预览，v0.8.0）：header → 编队总览 → 计划 KPI → 约束与交付；此前的计划层细节（预算尺、阶段流、构成条、席位表）与已归位席位执行明细在下方默认折叠，末尾为来源/Token 脚注。示例为 `swarm-pro` × `build`；已归位代理名与运行数值为固定样例数据。*

![会话悬浮面板里的编队卡片](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*会话悬浮卡片（v0.8.0，340px 卡片）：模式/方向徽章 +「打开编队」、**迷你编队图**（主理人 → 阶段点阵 → 状态图例 → 成员 chip → KPI 徽章）、预算行与专业模式提示、计划闸门/验收 chips。示例为 `swarm-pro` × `review`。*

![默认 420px 窄右侧栏中的蜂群编队](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-narrow.png)

*窄右侧栏布局（420px 宽侧栏、约 392px 内容宽度——DSH 默认右栏宽度）：编队网络切换为竖向轨道卡片，Token 条、舰队时间线与脚注同样换行、不横向滚动。固定样例数据。*

![三个蜂群模式的模式选择器](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/mode-selector.png)

*新建会话的模式选择器，显示三个蜂群 preset（`swarm-lite`、`swarm`、`swarm-pro`）。*
## 模式

| Preset id | 显示名 | 默认派员 | 复杂任务 | 上限 | 模式验收要求 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 6–8（至少 6） | 8–12 | 16 | **强制独立验收 + 反方** |

这些数字是给主理人的**派员预算 / 提示词上限**，不是运行时硬限制；实际并发仍由 DSH 的 subagent 配置决定。模式在创建会话时选择，不能在已有会话里热切换。

每个方向定义 **5 个模板岗位**（即其阶段中的 5 个 role 槽位），面板会明确说明：模板岗位可以**拆分/复用**，不是硬派员上限；可绑定席位固定为这 5 个模板席，额外派员不入表。模式的数字是要求主理人派出的代理数量，不是岗位数量。面板按模式解释这层关系：`swarm-lite`（模板 5 岗 > 上限 4）建议把岗位合并/复用为 ≤4 个实际派员；`swarm-pro`（模板 5 岗 < 最低 6 个实际派员）建议在 5 个模板岗位之外补充独立验收/反方/交叉检查等第 1 个角色（额外角色不参与席位归位）；`swarm` 的 5 个模板岗位落在 4–6 的标准预算内。**计划闸门**与**模式验收要求**都是给主理人的提示词要求；插件不阻断运行，也不自动验收。

## 方向

| 方向 | 阵型 | 交付物 | 计划闸门（提示词约束） | 写域 |
| --- | --- | --- | --- | --- |
| 研究取证 `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 只读 |
| 工程交付 `build` | 架构 → 并行实现 → 集成 → 验收 | diff、构建/测试结果、接口/回滚说明 | 构建通过、相关测试通过、独立验收 | 按互不重叠模块写域 |
| 审查审计 `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 只读 |
| 排障应急 `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置/回滚、验证结果 | 根因或未证实项、回滚、处置后验证 | 批准前只读，处置限获批写域 |
| 方案决策 `strategy` | 选项（含成本/可行性）→ 反方 → 综合 | 决策矩阵、推荐与假设、下一步验证 | 至少两个可比较选项、假设与证据、反方意见 | 只读 |
| 独立作答 `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 只读 |

`directions.json` 中的每个 role 现在除了席位级 `model`、`effort`、`write`，还带有全局唯一的席位 `id`（规则 `^[a-z][a-z0-9-]{0,31}$`；例如 `research-src-a`、`build-impl-a`、`review-logic`、`independent-answer-a`）。`write` 字段在界面中编码为 **R**（只读）或 **W**（写域），并同时用文字与边框冗余表达。这些值是 **`swarm_form` 返回的建议值**，不是平台强制配置；主理人调用 `subagent` 时使用。表中列出的是每个方向的 **5 个模板岗位**，可拆分/复用（见「模式」）。完整数据见 [directions.json](../directions.json) 与 [modes.json](../modes.json)。

## 安装

从终端修改桌面 profile 前，先完全退出 DSH Desktop：

```sh
dsh plugin --profile desktop add @jiyr0119/dsh-swarm-preset
```

或在 DSH 的**插件 → 添加插件**里安装 npm 包，装好后重启 DSH。

如果桌面 profile 里还装着旧版 `@local/dsh-swarm-preset`，先移除旧 bundle（`dsh plugin --profile desktop remove @local/dsh-swarm-preset`），再安装本包。两个 bundle 都声明 `swarm` preset（`preset-swarm`）；新包还会新增 `swarm-lite`、`swarm-pro` 与 `swarm-formation` Host 行，不能同时启用。

从源码 checkout 安装（使用隔离的 preview profile）：

```sh
pnpm install
pnpm build
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --from-default-profile web --no-open
# 看到启动地址后 Ctrl-C 停掉，然后：
DSH_HOME=/tmp/dsh-swarm-preview dsh plugin --profile preview add "link:$PWD"
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --no-open
```

第一条 preview 命令用 DSH 的 web 模板创建 profile；`--from-default-profile` 只在第一次需要。

## 使用
1. 新建会话，选择轻量/标准/专业三个蜂群模式之一。
2. 用 `/swarm direction research`（或其它方向 id）选择方向；也可以让主理人在实质任务开始时调用 `swarm_form`。用户显式用 `/swarm direction` 指定时，以用户选择为准——由代码强制：`swarm_form` 只能确认同方向，请求不同方向会被拒绝。
3. 派出子代理时把席位归位：把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id（如 `build-impl-a`），或在子代理返回 name 后调用 **`swarm_seat(seat, agent)`** 显式登记。工具会校验席位属于当前方向、且被命名的直属子代理已启动；显式登记优先于同名约定。
4. 打开右侧栏的**蜂群编队**标签页（或用会话卡片里的「打开编队」跳转）。首屏是只读的**编队总览**——编队网络（已归位、未归位、嵌套与机动后代）、Token 构成与舰队时间线——随后是计划 KPI 与约束/交付。此前的计划层图表（预算尺、阶段流、席位表）与已归位席位执行明细（容量条、归位点阵、执行卡、派员时间线）保留在下方折叠区，需要计划细节或逐席投影时再展开。

命令：

- `/swarm` — 显示当前模式、方向、阵型和计划闸门（等价于 `/swarm status`）。
- `/swarm list` — 列出六个方向。
- `/swarm direction <id>` — 切换当前会话的方向；只影响后续模型步骤，不取消或重启已有子代理。这是权威的用户选择：`swarm_form` 只能确认，不能覆盖。
- `/swarm help` — 显示用法。

工具：

- `swarm_form(direction, note?)` — **只对蜂群模式的根主理人可见**（通过 `AgentToolRegistry` 按 Agent 设置可见性）；校验方向、写入当前会话的 journal，并返回包含阶段、席位（含席位 id）、计划闸门、写域和 `leadGuidance` 的完整 playbook。**用户优先由代码原子强制**：`FormationStore.writeFromTool` 把读取、用户来源判断和写入放进同一个 per-session 队列任务。若已存方向是用户用 `/swarm direction` 指定的且与请求方向不同，工具抛出错误并提示使用 `/swarm direction <id>` 切换，journal 不被改动；若方向相同，确认写入并保持 `source: 'user'`（工具未传 note 时保留用户 note）。结果新增 `source`（`'user' | 'tool'`）与 `effect`（确认 / 后续步骤生效）字段。
- `swarm_seat(seat, agent)` — 显式席位归位，**只对蜂群模式的根主理人可见**（root-only；工具体会二次校验调用方、席位属于当前方向、且被命名的代理是官方目录中已启动的直属子代理）；记录指定子代理归位到当前方向的给定席位，绑定写入 `<stem>.seats.json`（`0600`、原子写）；同一席位/同一代理的旧绑定会被替换。显式绑定优先于同名约定，且不会按描述猜测归位。未选择方向或官方目录无法确认该直属子代理时，工具会拒绝，而不是记录未校验的绑定。

`/swarm` 只输出文本，不打开侧栏；完整视图通过会话卡片里的「打开编队」或右侧栏 tab 列表打开。
## 方向如何作用到模型
Host 注册两个按 agent 求值的动态 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）— 对所有蜂群模式根会话生效：模式预算、如何选方向、用户覆盖规则（用户通过 `/swarm direction` 指定的方向是权威的；`swarm_form` 只能确认同方向，不能覆盖不同方向）、计划闸门与席位是提示词要求的提醒，以及席位命名/登记约定。
- `swarm-formation:direction`（order 15010）— 仅在同一根会话已有有效方向时生效：阶段/席位建议（含席位 id）、计划闸门、交付物、写域、模型策略、`leadGuidance` 与命名/登记约定。结尾边界句更新为：编队总览只读展示全部后代（≤32，含未归位/嵌套），不显示阶段进度、不提供停止/控制；实时成员与控制看官方「子智能体」分栏；席位 `model`/`effort` 建议用于 spawn；fork 在标准 preset 下未启用路由字段。

模式来自 DSH 的 `agentPreset` 投影（创建设置 header 仅作为回退）。`subagent` / `side` 来源的会话不会得到这两个段，也看不到 `swarm_form` / `swarm_seat`；它们的指令来自主理人的简报。方向切换在下一个模型步骤以 DSH 系统消息更新送达，不重放旧方向；不会取消或重启已在运行的子代理。

**用户优先是代码强制，不只是提示词。** `/swarm direction` 以 `source: 'user'` 写入 journal；`swarm_form` 经由 `FormationStore.writeFromTool`（同一 per-session 队列任务内完成读 → 判断 → 写），并发的用户命令不会在检查与写入之间被覆盖。不同方向的用户方向会被拒绝且不改 journal；同方向则确认并保持 `source: 'user'` 与用户 note。工具结果新增 `source` 与 `effect`。

**席位建议与平台范围。** `swarm_form` 返回的席位 `model` / `effort` 是给 `subagent` spawn 的建议（对应 subagent 工具的 `provider` / `model` / `reasoning_effort` 路由字段）。`subagent_fork` 在标准 preset 下未启用路由字段；本插件的 preset 也未启用 `interrupt_agent`，Stop/续接属于 DSH 官方 UI 与「子智能体」分栏。
## 界面
v0.8.0 保留两级布局（右侧栏完整视图 + 会话悬浮卡片），并在顶部新增**编队总览**：侧栏首屏为编队总览，此前的计划层图表与已归位席位执行图表移至下方默认折叠区，会话卡片以迷你编队图开头。整个展示只读：它揭示编队与执行态，不编排也不控制代理。

### 右侧栏「蜂群编队」

`sidebar.right.pane.tab`，tab id/kind 为 `dsh-swarm-formation`。区块顺序：

1. **头部** — eyebrow `蜂群编队 / 编队与执行`、模式 × 方向徽章、journal 来源/时间、阵型一行（`架构 → 并行实现 → 集成 → 验收`）、方向描述与可选备注。
2. **编队总览（v0.8.0）** — 由 `snapshot.agentNodes` 驱动（官方目录 + 官方投影，见[运行时数据](#运行时数据agentnodesv080)）：
   - **编队网络**（`FormationNetwork`）— 主理人 chip（编队 N 人 · 运行中 x（未知）· 另有 N 个未入图 / 仅已显示）→ 阶段列（编号、名称、并行宽度、已归位 x/y）→ 席位卡（已归位：agent 名、命名归位/登记归位、状态、token 条 + 数值、回合/步骤、模型 · 强度、**继承上下文** 徽章；未归位模板席：`未归位`、计划模型/强度、写域、「尚未绑定真实 agent；归位后显示在此」）→ **机动 / 未归位** 分组（未归位直属成员 + 嵌套后代；嵌套子节点缩进显示为 `来自 <parent>`）。宽布局（容器 ≥ 560px）为横向阶段列，窄布局切换为竖向轨道卡片。连线只有主理人/阶段/席位/agent/机动/父子，不表达进度。状态为 `运行中`（`running === true`）、`未运行`（`running === false`）、`状态未知`（`running === null`）与 `未归位`（计划席无成员）。`parentId` 在节点集合内 → 归到该父节点；不在集合内时，`depth <= 1` 或 `parentId === null` → 挂主理人；更深的孤儿、自指或成环 → 回退到机动组/主理人并给出明确说明，永不成环。网络显示截断提示（「最多显示 32 个，另有 N 个未入图（当前图 X 个；含超出上限或目录中无法识别的行）」；32 个且无隐藏时提示可能另有成员），`agentNodes` 缺失或目录不可用时显示仅计划的回退说明。
   - **Token 构成**（`TokenShareBar`）— 已归位 / 机动堆叠条 + 独立运行中占比，带数量与百分比；已知合计（「已知合计」）；「有读数 x/y」；未知 Token 读数不计入合计、单独显示、绝不当作 0；继承历史警告（「含继承历史（合计可能重复）」）；口径「已归位 / 机动 · 成员占比 · 非成本结论」。
   - **舰队时间线**（`FleetTimeline`）— 共享轴从最早记录的目录 `createdAt` 到最晚记录终点；存在运行中/无终点成员时到观测时间。每行从成员 `createdAt` 开始；运行中延伸到观测时间；已结束/状态未知取最近回合结束或 `timelineEnd`；无终点仅画起点；缺 `createdAt` 显示「缺少创建时间：未绘制轨道」；缺观测时间时不绘制轨道（绝不用当前时间补造）。带 Token/回合/步骤列与口径句，明确不代表阶段进度或完成度。
   - **说明** — 截断、运行中/归位/Token 计数仅基于已入图成员、完整实时成员与状态看官方「子智能体」分栏、Token 口径与继承说明；`agentNodes` 缺失时本区只显示仅计划说明，不伪造成员、计数或时间线。
3. **计划 KPI** — 模板岗位 / 派员预算 / 提示词上限 / 验收；注明提示词上限是建议、不是硬并发。
4. **约束与交付** — 约束总览四格（闸门/验收/写域/交付 + 小图形）；计划闸门 `GateRail`（`G1`、`G2`…，提示词约束，不显示通过/阻断/归属，不映射阶段流）；模式要求 `VerificationMeter`（可选=1、建议=2、强制=3，是要求强度而非进度）；写域边界与交付物。闸门仍是提示词层；模式不可热切换，方向可切换。
5. **计划层详情（默认折叠 `<details>`）** — v0.7.0 计划层图表：计划 vs 预算尺（lite/pro 提示）、预算口径、SVG 阶段流（宽/窄按容器切换，R/W 编码，`role="img"` + 完整 `aria-label`）、读写与模型构成条、席位表（模型 / 席位 id / 强度 / 写域）与模型策略。内容全部保留，只是不再占据首屏。
6. **已归位席位执行明细（有 `agentNodes` 时折叠；旧 Host 直接可见）** — v0.6.0 只读聚合与 v0.7.0 已归位席图表，仍只覆盖已归位席：KPI 行（已派 / 运行中 / 占用/上限 / 已归位）、容量条、归位点阵、席位执行卡（状态、token 条、回合/步骤、最近活动、当前/下一模型、继承徽章、归位来源）、迷你派员时间线（`createdAt → lastTurnEndedAt`，运行中到观测时间；不补造结束；固定口径句）、观察时间与降级说明。`snapshot.agentNodes` 缺失（旧 Host 或目录不可读）时本区**不折叠**，旧快照仍可直接看到聚合与诚实降级（catalog unavailable/partial、`agents` 缺失、投影缺失 → `—`/说明，绝不显示 `0`）。区内明确提示未归位/机动成员见上方「编队总览」。
7. **脚注区** — 可折叠「主理人指引」；切换提示（`/swarm direction <id>` 只影响后续步骤，不取消/重启已有子代理）；边界句（「编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。」）；可折叠「数据来源与口径」（计划/运行态来源、截断/「另有 N 个未入图」规则、Token 口径）。
8. **回退** — 加载、非蜂群（「当前会话不是蜂群模式」）、未选方向、错误/重试（刷新失败保留旧快照并给重试行）与 overlay 行为保留。面板在固定高度右栏 tab body 内自持纵向滚动容器（`overflow-y: auto`、`overflow-x: hidden`），按容器宽度切换布局而非横向滚动。

### 会话悬浮卡片

`conversation.session.panel.section`，id `swarm-formation`，order 1100：

- 模式/方向徽章与「打开编队」按钮；journal 来源与时间仅保留给读屏（视觉隐藏）。
- **迷你编队图（v0.8.0）** — 紧凑的主理人 → 阶段 → 席位点阵：主理人 chip 显示「编队 N 人 · 运行中 x（未知）· 另有 N 个未入图」；阶段列用状态点表示席位状态；图例（运行中 / 未运行 / 状态未知 / 未归位）；最多 4 个成员 chip（运行中与已归位优先，其余以 `+N 未展开` 表示）；4 个 KPI 徽章（已派 / 运行中 / 归位 / Token）与一句 Token 口径（「子代理累计 Token（含缓存/继承；非计费）」）。旧 Host/目录不可读时显示仅计划回退（不显示 0、不猜测成员）。
- **预算行** — 常规 / 复杂 / 上限，并内联 lite/pro 预算提示。
- **计划闸门与验收** — 闸门 chips + `验收：…` chip。
- **旧 Host 兼容** — `snapshot.agentNodes` 缺失时显示原有的迷你执行行（并发条 + 归位点阵），不依赖节点数据。
- 加载中与非蜂群会话隐藏。overlay 模式下点击「打开编队」会关闭浮层。长脚注与预算尺只在侧栏出现。

### 运行时数据（`agentNodes`，v0.8.0）

`formation(sessionId)` 返回可选的 `agentNodes: AgentNode[]`——全部真实后代子代理（直属或嵌套、已归位或未归位），按**目录顺序**排列，最多 `MAX_AGENT_NODES = 32` 个。未选择方向、目录不可用或旧快照时该字段省略。数据只来自 DSH 官方公开服务与投影；不直接读取私有日志文件，不依赖 `dsh-context`。服务或投影缺失时逐字段 `null`——界面显示 `—`，绝不伪造 `0`。

| 字段 | 含义 | 官方数据源 |
| --- | --- | --- |
| `agentId`、`agentName` | 后代 agent id 与显示名。没有非空 `id` 的行被跳过（仍计入 `subagentCount`）；`agentName` 回退 `name → label → path → **未命名成员**`（固定占位）——可能显示任务描述，但**绝不**把原始 agent/session id 当作显示名 | `subagents.listDescendants` 目录行 |
| `parentId` | 直接父 agent id（depth 1 为根 session id），未知为 `null`。根 session 本身不是节点 | 目录行 `parentId`（depth 1 回退根 id） |
| `depth` | 目录深度（非负整数；缺失/非法回退为 1） | 目录行 `depth` |
| `seatId`、`seatSource` | 当前方向的席位 id 与归位来源（`'name'` / `'tool'`）；不是已归位席时两者均为 `null` | 席位绑定（命名约定 / `swarm_seat`） |
| `running` | 仅当实时 agent 状态为 `running` 时为 `true`；空闲为 `false`；未知或外部行为 `null` | `agents.get(id).status` |
| `live` | 本地宿主是否常驻（live Session、`record.live` 或 live Agent）；未知或外部为 `null` | `sessions.get` / `sessionQuery.filterSessions` / `agents.get` |
| `tokens`、`steps`、`turns` | 四个 `tokenUsage` 桶之和、步骤数、回合数，均为会话累计；fork 子代含继承历史 | `tokenUsage` / `sessionStats` 投影 |
| `durationMs` | `subagentTiming.settledMs` 加上运行中未结束回合的已耗时 | `subagentTiming` 投影 |
| `createdAt`、`lastTurnEndedAt`、`lastTurnCompleted`、`activeSince` | header 创建时间（回退根 `subagentCatalog`）、最近闭合回合结束/完成、当前未结束回合开始 | 会话 headers / `subagentCatalog` / `subagentTiming` |
| `model`、`provider`、`effort` | 当前/下一模型、provider 与思考强度（`modelSelection.next ?? lastUsed`） | `modelSelection` 投影 |
| `inherited`、`inheritedEventCount` | `header.isSeeded` / 观测到的继承前缀与事件数（fork 历史） | 会话 headers / 观测 |
| `timelineEnd` | 最近闭合回合结束时间；运行中且尚无闭合回合时为观测时间；未知为 `null`；绝不由未结束回合的最后事件推导 | `subagentTiming` + 观测时时钟 |

**32 上限的选择优先级。** 后代超过 32 个时，Host 按确定性规则选择：(1) 当前方向的已归位席及其祖先链；(2) 实时状态为 `running` 的后代及其祖先链；(3) 其余节点按目录顺序，连同仍在额度内的缺失祖先。祖先优先于节点本身，避免引入孤儿边（若某席位的祖先链长度超过上限，则保留该席位本身）；输出仍按目录顺序并截断到 32。**截断语义：** `subagentCount > agentNodes.length` 是「另有 N 个未入图」提示——差值包含无法识别的行，因此本身不能证明触到 32 上限；`agentNodes.length === 32` 才是上限信号；`runtimeCatalog: 'partial'` 时计数可能偏小。不新增 `truncated` 字段。

**深读护栏。** 已归位且非 external 的席位在 headers/缓存缺核心投影时，可使用受保护的 `sessionQuery.observeSession(id, { projectionMode: 'none' })` 回退。未归位后代只读 headers 与零 I/O 的 `getProjectionsFromCache`，因此满 32 节点也不会每轮打开 32 个冷会话日志。节点运行态与 `seatRuntime` 来自同一趟 `collectAgentRuntime`，总览与已归位卡口径一致。没有 name/label/path 的成员显示固定占位 **未命名成员**；原始 agent/session id 不会进入网络、时间线、迷你卡或 aria 标签（id 仅作为内部节点 key）。**外部任务**（目录 `mode: 'external'`，无本地 Session/Agent）的 `running`/`live`/用量/时间保持 `null`，界面显示 **状态未知** 且不画轨道——本地缺失不能证明空闲/已结束；不新增 `mode` 字段，客户端也不会从 `null` 猜 external。**严格解析：** `agentNodes` 随快照一起做形状校验；非法条目/列表会拒绝整个快照，没有 `agentNodes` 的旧快照继续工作。

### 席位执行字段（`seatRuntime`，v0.7.0）

`formation(sessionId)` 还会返回可选的 `seatRuntime: SeatRuntime[]`，**只含绑定到当前方向直属子代理的席位**（最多 5 个模板席）。未归位与嵌套成员通过 `agentNodes` 出现在编队总览中，绝不进入这些已归位字段或归位点阵。它与 `agentNodes` 在同一趟采集中从 DSH 官方公开服务/投影读取；服务或投影缺失时对应字段为 `null`——界面显示 `—`，绝不伪造 `0`。

| 字段 | 含义 | 官方数据源 |
| --- | --- | --- |
| `seatId`、`agentId`、`agentName` | 已归位席位 id、绑定的直属子代理 id 与名称 | 席位绑定 + 官方目录 / 会话 headers |
| `running` | 仅当实时 agent 状态为 `running` 时为 `true`；空闲为 `false`；未知/不可用时为 `null` | `agents.get(id).status` |
| `live` | 绑定的子代理是否存活/常驻（live Session、`record.live` 或 live Agent）；未知时为 `null` | `sessions.get` / `sessionQuery.filterSessions` / `agents.get` |
| `tokens` | 四个 `tokenUsage` 桶之和；已归位子会话累计值；不可用时为 `null`；fork 子代理含继承历史 | `tokenUsage` 投影 |
| `steps`、`turns` | 会话累计步骤/回合数；不可用时为 `null` | `sessionStats` 投影 |
| `durationMs` | `subagentTiming.settledMs` 加上运行中未结束回合的已耗时；不可用时为 `null` | `subagentTiming` 投影 |
| `createdAt` | 会话 header 创建时间（epoch ms），回退到根会话的 `subagentCatalog` 投影；不可用时为 `null`；迷你时间线始终从此刻开始 | 会话 headers / 根 `subagentCatalog` 投影 |
| `lastTurnEndedAt`、`lastTurnCompleted` | 最近回合结束时间与是否完成；不可用时为 `null` | `subagentTiming` 投影 |
| `activeSince` | 当前未结束回合的开始时间（`subagentTiming.active.since`，epoch ms）；无未结束回合或不可用时为 `null` | `subagentTiming` 投影 |
| `model`、`provider`、`effort` | 当前/下一模型、provider 与思考强度（`modelSelection.next ?? lastUsed`）；不可用时为 `null` | `modelSelection` 投影 |
| `inherited` | `header.isSeeded`（或观测到的继承前缀）：子代理是否继承父历史（fork）；为 `true` 时显示 **继承上下文** 徽章；未知时为 `null` | 会话 headers / 观测前缀 |
| `inheritedEventCount` | 继承的事件数量；不可用时为 `null` | 会话 headers / 观测 |
| `timelineEnd` | 最近闭合回合结束时间；运行中且尚无闭合回合时为观测时间；未知时为 `null`，不由未结束回合的最后事件推导 | `subagentTiming` + 观测时时钟 |

**fork 继承。** fork 子代理的 `tokenUsage` / `sessionStats` 含继承的父历史，因此其 token/回合计数并非完全属于自己；`inherited` 为 `true` 时执行卡与网络图显示 **继承上下文** 徽章，Token 构成提示父子可能重复计入。迷你时间线仍从子代自己的 `createdAt` 开始。`tokens`、`steps`、`turns`、`durationMs` 是会话累计值，不是阶段或完成度指标。

**兼容。** `seatRuntime` 为增量字段，渲染前做形状校验（解析上限 16 项——正常最多 5 个已归位模板席——每条目要求字段齐全，非法条目/快照按既有严格策略拒绝）。旧 Host 快照没有 `seatRuntime` 时，不渲染席位卡与迷你时间线，v0.6.0 的聚合字段和降级说明继续工作。运行态不可用时已归位图表给降级说明，旧摘要行隐藏/省略。

### 席位归位

- **名称约定（默认）** — 主理人把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id，例如 `build-impl-a`（见 [directions.json](../directions.json) 中的席位 id）。名称匹配当前方向席位的直属子代理自动归位，标记为 **命名归位**。
- **显式登记** — 子代理返回 name 后，主理人调用 **`swarm_seat(seat, agent)`**。该工具仅蜂群根会话可见；工具体会二次校验调用方、席位属于当前方向、且被命名的直属子代理已在官方目录中启动；未选择方向或目录不可读时会拒绝，而不是记录未校验的绑定。绑定保存在方向 journal 旁的 `<stem>.seats.json`（`<DSH_HOME>/swarm-formation/`），文件 `0600`、原子写；文件缺失或损坏视为无绑定。显式绑定标记为 **登记归位**，并优先于同名约定。
- `seatAssignments` 只返回席位属于**当前方向**的绑定。切换方向会清除该会话已保存的**显式**绑定（同方向刷新会保留）。名称约定绑定每次观测都会从目录重算：如果切回旧方向时旧同名子代理仍在目录中，它会再次被绑定；由于子代理名称在会话内唯一，请用新名字启动子代理并调用 `swarm_seat(seat, fresh-name)` 覆盖。
- 归位只是**位置声明**：不代表代理已完成、成功或通过验收。它只把真实后代映射到计划席位，体现在编队网络与已归位卡中；完成与验收证据仍由主理人和 Mission Deck 负责，也不会从归位推导进度百分比。
- **平台命名限制**：在 DSH 0.4.0-rc.1 中，同级子代理名称在会话生命周期内唯一（重复请求会报 `DUPLICATE_AGENT_NAME`）。因此名称归位在每个会话中每个席位 id 最多使用一次；方向切换后或同一方向的新任务需要重新归位时，请用新名字启动子代理，再调用 `swarm_seat(seat, fresh-name)`；显式绑定优先于旧的同名子代理。
- **绑定不检查存活**：官方目录会保留已结束的子代理，所以已结束代理可能一直显示为已归位，直到用新名字重新绑定该席位（`swarm_seat`）或切换方向（会清空显式绑定；切回旧方向时仍在目录中的同名子代理会再次绑定）；目前没有 unbind 命令。`swarm-lite` 把 5 个模板岗位合并/复用为 ≤4 个实际派员时，没有单独命名的模板席位会继续显示「未归位」——这是预期的；未归位的真实成员仍会出现在编队总览的机动组中。

### 边界

- **只读编队总览（0.8.0 边界变化）** — 侧栏与会话卡片现在列出**全部真实后代**（已归位、未归位、嵌套、机动），最多 32 个，含名字、状态与（可读时）Token/模型/强度。它是揭示层，不是编排控制台：**不做阶段进度/完成度**、不做逐工具活动流、不提供改派/Stop/控制，也不是第二套子代理控制台。实时成员、Stop/续接与详情仍归 DSH 官方**子智能体**分栏。`seatAssignments` / `seatRuntime` 与已归位图表仍只覆盖已归位席，不扩展到未归位成员。
- **不重做 Mission Deck 账本** — 蜂群编队不写、不复制 Mission Deck 的验收/证据账本。
- **不直接读私有日志、不提供控制** — 执行数据只来自 DSH 官方公开服务与投影；插件不直接读取私有日志文件、不提供 Stop/控制，也不写 DSH 会话日志。官方 `subagents.listDescendants` 遍历在冷分支上可能自行观察冷父会话；插件自己的深读（`observeSession`）仅限已归位且非 external 的席位，未归位节点只用 headers + 投影缓存。
- **不依赖 `dsh-context`** — 插件不要求、不导入、不深链 `dsh-context`；界面只以文字引导用户通过官方子智能体视图与 `dsh-context` 编队查看当前成员。不增加 peer/room 协议、CRDT 状态或第二套子代理控制台。
- **外部任务保持未知** — 外部目录行没有本地会话，显示为状态未知、用量 `—`、无时间线，绝不显示为空闲/已结束，也不加「外部」徽章（不从缺失推断）。
- **名称与上限** — `agentName` 可能是 `label` 或 `path`（不只是短名）；name/label/path 都没有的成员显示固定占位 **未命名成员**，绝不显示原始 agent/session id（id 仅作内部 key）；没有 id 的目录行不入图；列表上限 32，差值（`subagentCount - 节点数`）以「另有 N 个未入图」呈现，不当作已证明的截断。快照只存在于只读 Remote 响应中，不写入日志或文件。
- **Token 口径** — Token 是平台按子代理的四桶合计（含缓存），会话累计，fork 含继承历史（父子可能重复计入），不含主理人，**不是计费或成本结论**；未知读数不计入合计、不当作 0。
- **非蜂群会话** — 侧栏说明当前会话不是蜂群模式，会话卡片不出现。
- **只读 Remote** — Host 的 `formation(sessionId)` 按 sessionId 授权，返回两个界面共用的快照。计划数据来自插件 journal；执行聚合/节点来自官方目录与席位绑定存储；投影来自官方公开服务；插件不写 DSH 会话日志。
## 数据与架构
- `modes.json`：三个 Agent preset、派员预算与模式验收要求；
- `directions.json`：六个方向的阵型 playbook（阶段、带全局唯一席位 id 的 role 槽位、闸门、交付物、写域、模型策略、主理人指引）；
- `personas/*.md`：每个模式的 persona（由 `scripts/sync-standard.mjs` 生成进 `cordis.patch.yml`）；
- `src/index.ts` 与 `src/host/`：Host——方向 journal、席位绑定存储（`<stem>.seats.json`）、动态提示段、`swarm_form`（经 `FormationStore.writeFromTool` 原子强制用户优先）、`swarm_seat`、`/swarm`、只读 Remote、`collectRuntime`（位于 `src/host/remote.ts`：聚合、席位归位、`agentNodes` 身份/树、上限选择与单趟节点运行态）、`collectAgentRuntime`（位于 `src/host/seat-runtime.ts`：headers、投影缓存、仅已归位非 external 席位的受保护深读、external/null 处理）；`AgentToolRegistry` 可见性；
- `src/client/`：Client——右侧栏 tab（v0.8.0 `FormationNetwork`、`TokenShareBar`、`FleetTimeline`、`MiniFormationGraph` 与 `formationGraphModel.ts` 纯模型；v0.7.0 计划层图表；已归位席执行图表；折叠的计划/执行区）、会话卡片（迷你网络、预算行、闸门/验收 chips、旧 Host 行）、Remote 客户端、轮询与错误/重试；`tokens.ts` 的主题 token 与文本专用对比色；
- `cordis.patch.yml`：生成的 preset 包（三个 `@deepseek-ai/dsh-agent-preset` 行）加 `swarm-formation` Host 行，不要手改。

方向 journal 位于 `<DSH_HOME>/swarm-formation/<安全 session 文件名>-<hash>.json`，席位绑定位于同目录的 `<stem>.seats.json`，文件 `0600`、原子写；两者都不写入会话事件日志。`agentNodes` 与 `seatRuntime` 每次观测时从官方公开服务/投影计算，仅随只读快照返回，插件不缓存、不落盘。当前 6 个方向/3 个模式同时固定在代码（`SWARM_PRESETS`、提示文本和测试）与数据里；新增方向/模式需要同步修改数据、代码常量、测试和文档。
## 开发
```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
```

`sync-standard.mjs --check` 会与本机已安装 DSH 的标准预设比对，因此需要本机有 DSH；CI 只跑 typecheck、测试、构建和构建产物检查，同步检查留作本地发布门禁。发布清单与 GitHub/npm 的精确命令见 [PUBLISHING.md](PUBLISHING.md)。

测试覆盖：方向 journal、选择/切换、命令/工具参数校验（含非蜂群与子代理拒绝）、动态提示段、Remote 解析与快照严格校验、席位 id 与 5 个模板岗位口径、`agentNodes` 身份/树/选择/截断/深读/external 行为、执行态采集与降级、席位归位（`swarm_seat`）、`swarm_form` 用户优先（`writeFromTool`：拒绝、确认、排队竞争、后续用户写入）、Host/Client apply 接线、计划层图表、编队网络/Token 构成/舰队时间线/迷你网络（含未知、继承、孤儿/成环、截断与旧 Host 回退）、已归位席执行图表、会话切换隔离、轮询、错误重试、overlay 行为，以及发布文档守卫。测试数量会随覆盖增长：当前数量以 `pnpm test` 实际输出为准。截图来源与样例见上文「截图」一节（`docs/screenshots/`）。
## 已知限制（v0.8.0）
- **32 节点上限与选择策略是已知优化取舍** — `agentNodes` 上限 32，按优先级填充（已归位席 + 祖先 → 运行中 + 祖先 → 目录顺序）；上限不能在界面配置；`subagentCount > agentNodes.length` 只表示「另有 N 个未入图」（无法识别的行也计入）；32 节点满载视觉尚未渲染（样例 6 节点；DOM 测试覆盖 32/截断逻辑）。
- **轮询与目录成本** — 侧栏与会话卡片各自每 2.5s 轮询 `formation(sessionId)`（页面隐藏时暂停）；`subagents.listDescendants` 在冷父会话上可能内部观察会话（DSH 的 prepared-session 缓存默认 5 条），因此很冷/很深的树仍可能每轮产生成本。插件对未归位节点不做自身深读（仅 headers + 零 I/O 投影缓存），Host 侧不缓存 `agentNodes`，也未在大型真实会话中做性能剖析。
- **侧栏长度与组件体量** — 首屏为编队总览 + 计划 KPI + 约束/交付；此前的计划层图表与已归位席执行图表默认折叠，全部展开后侧栏仍然较长（`FormationGraph.tsx` 约 1500 行、`formationGraphModel.ts` 约 1600 行；纯模型有单元测试，组件用固定样例做 DOM 测试）。折叠区首次展开可能带来布局跳动。
- **尚未端到端运行** — 真实模型调用 `swarm_form` / `swarm_seat`（含对用户方向的拒绝路径）、真实目录下嵌套/外部/fork 的 `agentNodes` 采集、真实 DSH 外壳内点击界面（截图为组件 + 固定样例渲染）、side 会话与重启恢复、降级故障注入仍未端到端执行；0.5.0 的隔离实测使用不会调用工具的 mock LLM，v0.6.0–v0.8.0 路径由单元、接线与 DOM 测试配合固定样例覆盖。
- **无障碍与主题** — 布局改进属于结构性改进（ARIA 标签、网络/迷你网络/时间线的 `role="img"` 标签、文字+边框/纹理冗余、按容器宽度切换、换行而不横向滚动）。`tokens.ts` 把**文本**色与填充/线条/点色分开：`textGreen` / `textAmber` / `textAccent` / `textFaint` 使用 `color-mix(55% 语义色, 45% label-primary)`，让小字保留色相同时跟随宿主主题——此前直接用填充 token 作文字时，在真实浅色 DSH 主题下对比度可低至约 2.1–4.1:1。实现方对比度核验报告：文本变体在真实浅色主题约 4.8–7.4:1、深色主题 ≥8.7:1；浅色回退在白色/表面色上为 AA（faint `#656d76` ≈ 5.3:1、muted `#57606a` ≈ 6.1:1）。填充、条、点、边框仍用原 `COLORS.*` token。仓库仍无自动化 axe 或读屏审计；截图使用浅色回退画布（非真实 DSH 浅/深主题）。
- **未测量/不宣称** — tokenizer 精确 token 计数（Token 为平台四桶合计）、对照或受控试验、真实桌面 profile 的视觉验证。安装到桌面 profile 是手动步骤（见 docs/PUBLISHING.md）；0.8.0 已从 npm 安装到维护者的桌面 profile，其他 profile 不受影响。本机桌面 profile 可能带有自己的旧 `@local/dsh-swarm-preset` bundle 与 `selectedDefault`/Team 设置，它们不是包默认值。
- **数据来源限制** — `agentName` 可能回退到 `label`、`path` 或固定占位 **未命名成员**（绝不回退原始 id）；无 id 的行计入但不入图；外部行显示状态未知、无用量/时间线、无外部徽章；缺失字段显示 `—` 而非 `0`；并非每种部分服务失败都保证逐字段原因行；`runtimeCatalog: 'partial'` 时计数可能偏小。旧 Host 无 `agentNodes` 时保留仅计划总览与旧聚合块；无 `seatRuntime` 时不渲染席位卡与迷你时间线。
- **此前遗留范围** — `swarm_status()` 尚未实现（`/swarm` 和只读 Remote 提供等价信息）；还没有输入框 dock、方向编辑器、多语言（界面仅中文）、模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口或 pro 证据表/额外 gate。`fork`/`side` 会继承父 preset 的静态 persona 与历史（动态段与工具已抑制）；fork 的 token/回合计数按设计含继承历史（仅徽章与重复计数警告，不做扣减）。
- **席位归位限制** — DSH 0.4.0-rc.1 中子代理名称在会话生命周期内唯一，席位 id 作为 `name` 每个会话只能用一次；需要重新归位时用新名字并调用 `swarm_seat(seat, fresh-name)`。绑定不检查存活：已结束子代理可能一直显示为已归位，直到重新绑定或切换方向；目前没有 unbind 命令。
- **提示词层约束** — 计划闸门与模式验收要求是提示词约束（不阻断、不自动验收）。模式不能热切换；方向切换只影响后续步骤，不取消/重启已有子代理。不是编排运行时、验证账本、实时蜂巢地图或跨设备 Agent Hive；不增加 peer/room 协议、CRDT 状态或第二套子代理控制台；不依赖 `dsh-context`，深链未实现（仅文字引导）。本 preset 未启用 Stop/控制或 `interrupt_agent`。
## 评估报告
v0.8.0 的设计、实现与验证记录——包括从「只列已归位席」到「全部后代（≤32）只读总览」的边界变化、`AgentNode` 契约、Token 口径分析、用户优先修复与剩余缺口——汇总在独立评估报告中：

- [蜂群模式评估报告（v0.8.0）](reports/swarm-mode-report.html)

报告为自包含 HTML（无外部请求），随仓库与 npm 包放在 `docs/reports/` 下。
## 其他 DSH 插件（@jiyr0119）

GitHub · npm：

- [任务舱 · Mission Deck](https://github.com/Jiyr0119/dsh-mission-deck) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-mission-deck) — 会话级任务卡：冻结验收、记录证据、stale 检查、校验关闭
- [工作区浏览器 · Workspace Explorer](https://github.com/Jiyr0119/dsh-workspace-explorer) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-workspace-explorer) — 右侧栏文件树、搜索、@ 引用与冲突检查编辑
- [Git 审阅 · Git Review](https://github.com/Jiyr0119/dsh-git-review) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-git-review) — 右侧栏逐文件 diff 与 hunk 暂存
- [服务控制台 · Service Console](https://github.com/Jiyr0119/dsh-service-console) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-service-console) — 发现本地服务与端口，安全检查/停止/重启
- [写入闸门 · Write Gate](https://github.com/Jiyr0119/dsh-write-gate) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-write-gate) — write/edit/apply_patch 执行前的人工批准
- [插件起步模板 · Plugin Starter](https://github.com/Jiyr0119/dsh-plugin-starter) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-plugin-starter) — 原生 Host/Client 插件脚手架、构建与测试工具

## License

MIT © 2026 Jiyr0119
