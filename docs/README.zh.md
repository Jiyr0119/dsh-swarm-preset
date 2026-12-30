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

> 当前版本 **v0.6.0**（2026-12-30）：M1.5 展示升级 + M2 只读执行态聚合与席位归位。仍是计划层：计划闸门与模式验收要求均为提示词约束，不是运行时强制。详见 [CHANGELOG.md](../CHANGELOG.md) 与 [ROADMAP.md](../ROADMAP.md)。

蜂群编队是 DeepSeek Harness（DSH）的插件，把两个独立维度分开：

- **模式（Mode）**：新建会话时选择的 Agent preset——`swarm-lite`、`swarm`、`swarm-pro`。它决定派员预算/提示词上限、默认严格程度和模式验收要求；会话的第一轮开始后 preset 锁定。
- **方向（Direction）**：会话内可切换的编队 playbook——`research`、`build`、`review`、`ops`、`strategy`、`independent`。它定义阵型阶段、岗位槽位（带全局唯一 id 的席位）、计划闸门、交付物、写域，以及每个席位的 `model / effort / write` 建议。

所以蜂群不只是“多开几个子代理”：选中的方向会注入主理人的系统提示，并通过 `swarm_form` 返回完整 playbook 供主理人写 subagent 简报。蜂群编队展示的是**计划层**；从 v0.6.0 起，还会基于 DSH 官方子代理目录返回轻量的**只读执行态聚合**，把计划席位与实际派出的代理对应起来。它不重做 DSH 官方「子智能体」分栏或 Mission Deck 的验收/证据账本：实时成员与 Stop/续接仍归官方子智能体分栏，当前成员也可以通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不做深链、不依赖）。

设计上只吸收了 Agent Hive（`dsh-go`）的两个点：**独立作答**方向和**席位级配置**。不引入跨设备流、P2P/中继、CRDT 房间、自研 peer 协议、实时蜂巢地图，也不依赖 `dsh-context`。

## 截图

侧栏与悬浮摘要截图由 v0.6.0 插件组件配合固定样例数据渲染（侧栏：`swarm-pro` × `build`，带只读执行态聚合；摘要：`swarm-pro` × `review`）。模式选择器截图来自隔离的 DSH 0.4.0-rc.1 profile，使用 DSH 自带的 mock 模型。插件界面目前仅中文（多语言计划在后续版本）；模式选择器下拉菜单展示了本插件新增的三个蜂群 preset。

![右侧栏「蜂群编队」完整视图](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*右侧栏「蜂群编队」视图（v0.6.0）：计划层 KPI 条、编号阶段流与 W/R 编码、席位矩阵、约束块，以及只读执行态聚合（已派 / 运行中 / 占用上限 / 已归位）。示例为 `swarm-pro` × `build`，已归位代理名为固定样例数据。*

![会话悬浮面板里的「蜂群编队」摘要](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*会话悬浮摘要（v0.6.0）：模式/方向、阵型一行、迷你阶段条、读写汇总、预算条、关键闸门、模式验收要求和「打开编队」按钮。示例为 `swarm-pro` × `review`。*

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
2. 用 `/swarm direction research`（或其它方向 id）选择方向；也可以让主理人在实质任务开始时调用 `swarm_form`。用户显式用 `/swarm direction` 指定时，以用户选择为准。
3. 派出子代理时把席位归位：把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id（如 `build-impl-a`），或在子代理返回 name 后调用 **`swarm_seat(seat, agent)`** 显式登记。工具会校验席位属于当前方向、且被命名的直属子代理已启动；显式登记优先于同名约定。
4. 打开右侧栏的**蜂群编队**标签页（或用会话悬浮摘要里的「打开编队」跳转），查看当前计划与只读执行态（已派、运行中、占用/上限、已归位 x/y（仅 5 个模板席位；额外派员不入表））。

命令：

- `/swarm` — 显示当前模式、方向、阵型和计划闸门（等价于 `/swarm status`）。
- `/swarm list` — 列出六个方向。
- `/swarm direction <id>` — 切换当前会话的方向；只影响后续模型步骤，不取消或重启已有子代理。
- `/swarm help` — 显示用法。

工具：

- `swarm_form(direction, note?)` — **只对蜂群模式的根主理人可见**（通过 `AgentToolRegistry` 按 Agent 设置可见性）；校验方向、写入当前会话的 journal，并返回包含阶段、席位（含席位 id）、计划闸门、写域和 `leadGuidance` 的完整 playbook。
- `swarm_seat(seat, agent)` — 显式席位归位，**只对蜂群模式的根主理人可见**（root-only；工具体会二次校验调用方、席位属于当前方向、且被命名的代理是官方目录中已启动的直属子代理）；记录指定子代理归位到当前方向的给定席位，绑定写入 `<stem>.seats.json`（`0600`、原子写）；同一席位/同一代理的旧绑定会被替换。显式绑定优先于同名约定，且不会按描述猜测归位。未选择方向或官方目录无法确认该直属子代理时，工具会拒绝，而不是记录未校验的绑定。

`/swarm` 只输出文本，不打开侧栏；完整视图通过会话摘要里的「打开编队」或右侧栏 tab 列表打开。

## 方向如何作用到模型

Host 注册两个按 agent 求值的动态 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）— 对所有蜂群模式根会话生效：模式预算、如何选方向、用户覆盖规则、计划闸门与席位是提示词要求的提醒，以及席位命名/登记约定。
- `swarm-formation:direction`（order 15010）— 仅在同一根会话已有有效方向时生效：阶段/席位建议（含席位 id）、计划闸门、交付物、写域、模型策略、`leadGuidance` 与命名/登记约定。

模式来自 DSH 的 `agentPreset` 投影（创建设置 header 仅作为回退）。`subagent` / `side` 来源的会话不会得到这两个段，也看不到 `swarm_form` / `swarm_seat`；它们的指令来自主理人的简报。方向切换在下一个模型步骤以 DSH 系统消息更新送达，不重放旧方向；不会取消或重启已在运行的子代理。

## 界面

v0.6.0 保留两级布局（右侧栏完整视图 + 会话悬浮摘要），并升级视觉层级与数据口径。

### 右侧栏「蜂群编队」

`sidebar.right.pane.tab`，tab id/kind 为 `dsh-swarm-formation`：

- **头部** — eyebrow `蜂群编队 / 计划层` 与当前模式 × 方向。
- **KPI 条** — 模板岗位 / 派员预算 / 提示词上限 / 验收（模式要求），随后是解释 5 个模板岗位与 lite/pro/标准预算关系的预算口径说明。
- **编号阶段流** — 阶段按序编号（`01`、`02`…）、每阶段并行宽度 ×N，以及每个席位的读写（R/W）编码：`W 写域` / `R 只读`，用文字 + 边框/纹理冗余表达（实线可写、虚线只读，其他写域保留原文）。每个席位节点还显示席位 id，未绑定代理前显示 `未归位`。
- **席位矩阵** — 每个席位的模型 / 强度 / 写域、模型分布摘要与建议配置，以及模型策略。
- **约束块** — 计划闸门（提示词约束，不阻断、不自动验收）、模式要求（模式验收，不是平台门禁）、写域边界与交付物。
- **主理人指引** — 可折叠。
- **执行态聚合（只读）** — 已派（含下级/已结束）、运行中、占用/上限、已归位 x/y（已绑定模板席 / 5 个带 id 的模板席；模板之外的额外角色不参与归位）；已归位代理显示在对应席位旁，格式为 `已归位 · <agent 名>`，并标明 **命名归位**（按名称约定）或 **登记归位**（显式登记）；同时显示 `观察时间`。目录不可用时执行态指标显示 `—` 并注明目录不可用（绝不显示 `0`，即使原始快照仍读到了容量）；仅部分可读时注明计数可能偏小。只显示已归位席位的代理名：**不列未归位名单**、不做阶段进度/完成度百分比、不提供 Stop/控制、不读私有日志。
- **数据来源与切换提示** — 脚注列明计划数据来源（`directions.json`、`modes.json`、会话 journal）与执行态来源（官方子代理目录聚合，仅计数与已归位席），提示“方向切换只影响后续步骤”，并重申不伪造未归位名单、进度或完成度。
- 窄栏自动换行、不横向滚动；KPI 大字号、等宽 id、`scope="col"` 表头、ARIA 标签与文字/边框冗余提升无障碍。保留加载、非蜂群、错误重试与 overlay 行为：非蜂群会话显示说明而不是伪造编队；Remote 挂载失败可重试。

### 会话悬浮摘要

`conversation.session.panel.section`，id `swarm-formation`，order 1100：

- 紧凑摘要：模式/方向、阵型一行、**迷你阶段条**（按各阶段席位数按比例分段的编号条，标出含 W 的阶段）、**读写汇总**（`计划 N 席 · 只读 x · 写域 y`）、**预算行/条**（常规/复杂/上限，轨道标出常规预算带与计划席位刻度；lite/pro 相关时给预算提示）、**journal 来源与时间**（user/tool + 时间）、关键计划闸门、模式验收要求、**切换提示**（方向切换不取消/重启已有子代理）与**打开编队**。
- 加载中与非蜂群会话隐藏。overlay 模式下点击「打开编队」会关闭浮层。

### 执行态聚合（只读）

`formation(sessionId)` 读取 DSH 官方公开数据源，返回：

| 字段 | 含义 | 官方数据源 |
| --- | --- | --- |
| `subagentCount` | 子代理总数（目录中所有非 diagnostic 行），包含下级与已结束的 child——不是活跃 worker 数；目录不可用时为 `null` | `ctx.subagents.listDescendants` |
| `subagentRunning` | 实时状态为 `running`（真正在跑 turn）的子代理数量；`agents` 服务不可用时为 `null` | `ctx.agents.get(id).status` |
| `runtimeCapacity` | `{ running, limit }`：已占用槽位与宿主上限；容量服务或根 live agent 不可用时为 `null`。仅目录不可读时它仍可能存在；目录不可用状态下界面把全部执行态指标显示为 `—` | `ctx.subagents.capacityOf` |
| `seatAssignments` | 只含已归位到当前方向席位的**直属**子代理（每项含 `seatId`、`agentId`、`agentName`、`source: 'name' \| 'tool'`、`boundAt`） | 下级列表 + 席位绑定存储 |
| `runtimeCatalog` | `'ok'`：目录读取正常；`'partial'`：目录仅部分可读（部分分支不可读 / diagnostic 行），计数可能偏小；`'unavailable'`：目录不可读 | 目录读取（`listDescendants` 行与 diagnostics） |
| `runtimeObservedAt` | 本次聚合的观测时间（ISO 8601，界面显示为 `观察时间`） | Host 观测时时钟 |

聚合由 `src/host/remote.ts` 中的 `collectRuntime` helper 采集；每个官方读取都独立做 duck-typed 与异常保护，单个服务不可用只会让对应字段为 `null` / `partial` / `unavailable`，不会破坏整个快照。快照进入渲染前会做形状校验；旧 Host 不返回运行态字段时，不渲染执行态块。目录不可用时，界面**诚实降级**：执行态指标（包括占用/上限，即使原始快照仍读到了容量）显示 `—` 并注明目录不可用，不显示 `0`、不伪造计数；仅部分可读时也会说明。目录可用时，占用与运行中数量只表示观测值，不承诺派员一定被接受。执行态聚合只读：不跟踪阶段进度/完成度、不把 token/步数归到席位、不提供 Stop/控制、不读私有日志。

### 席位归位

- **名称约定（默认）** — 主理人把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id，例如 `build-impl-a`（见 [directions.json](../directions.json) 中的席位 id）。名称匹配当前方向席位的直属子代理自动归位，标记为 **命名归位**。
- **显式登记** — 子代理返回 name 后，主理人调用 **`swarm_seat(seat, agent)`**。该工具仅蜂群根会话可见；工具体会二次校验调用方、席位属于当前方向、且被命名的直属子代理已在官方目录中启动；未选择方向或目录不可读时会拒绝，而不是记录未校验的绑定。绑定保存在方向 journal 旁的 `<stem>.seats.json`（`<DSH_HOME>/swarm-formation/`），文件 `0600`、原子写；文件缺失或损坏视为无绑定。显式绑定标记为 **登记归位**，并优先于同名约定。
- `seatAssignments` 只返回席位属于**当前方向**的绑定。切换方向会清除该会话已保存的**显式**绑定（同方向刷新会保留）。名称约定绑定每次观测都会从目录重算：如果切回旧方向时旧同名子代理仍在目录中，它会再次被绑定；由于子代理名称在会话内唯一，请用新名字启动子代理并调用 `swarm_seat(seat, fresh-name)` 覆盖。
- 归位只是**位置声明**：不代表代理已完成、成功或通过验收。完成与验收证据仍由主理人和 Mission Deck 负责；只读聚合不会从归位推导进度百分比。
- **平台命名限制**：在 DSH 0.4.0-rc.1 中，同级子代理名称在会话生命周期内唯一（重复请求会报 `DUPLICATE_AGENT_NAME`）。因此名称归位在每个会话中每个席位 id 最多使用一次；方向切换后或同一方向的新任务需要重新归位时，请用新名字启动子代理，再调用 `swarm_seat(seat, fresh-name)`；显式绑定优先于旧的同名子代理。
- **绑定不检查存活**：官方目录会保留已结束的子代理，所以已结束代理可能一直显示为已归位，直到用新名字重新绑定该席位（`swarm_seat`）或切换方向（会清空显式绑定；切回旧方向时仍在目录中的同名子代理会再次绑定）；目前没有 unbind 命令。另外，`swarm-lite` 把 5 个模板岗位合并/复用为 ≤4 个实际派员时，没有单独命名的模板席位会继续显示「未归位」——这是预期的，不是错误。

### 边界

- **不重做 Mission Deck 账本** — 蜂群编队不写、不复制 Mission Deck 的验收/证据账本。
- **不做实时蜂巢地图** — 没有逐工具/逐步骤视图，没有阶段进度或完成度百分比。实时成员、Stop/续接与详情仍归 DSH 官方**子智能体**分栏。
- **不依赖 `dsh-context`** — 插件不要求、不导入、不深链 `dsh-context`；界面只以文字引导用户通过官方子智能体视图与 `dsh-context` 编队查看当前成员。不增加 peer/room 协议、CRDT 状态或第二套子代理控制台。
- **非蜂群会话** — 侧栏说明当前会话不是蜂群模式，摘要不出现。
- **只读 Remote** — Host 的 `formation(sessionId)` 按 sessionId 授权，返回两个界面共用的快照。计划数据来自插件 journal；执行态聚合来自官方目录与席位绑定存储；插件不写 DSH 会话日志。

## 数据与架构

- `modes.json`：三个 Agent preset、派员预算与模式验收要求；
- `directions.json`：六个方向的阵型 playbook（阶段、带全局唯一席位 id 的 role 槽位、闸门、交付物、写域、模型策略、主理人指引）；
- `personas/*.md`：每个模式的 persona（由 `scripts/sync-standard.mjs` 生成进 `cordis.patch.yml`）；
- `src/index.ts` 与 `src/host/`：Host——方向 journal、席位绑定存储（`<stem>.seats.json`）、动态提示段、`swarm_form`、`swarm_seat`、`/swarm`、只读 Remote，以及读取官方子代理目录的 `collectRuntime` helper（位于 `src/host/remote.ts`）；`AgentToolRegistry` 可见性；
- `src/client/`：Client——右侧栏 tab（M1.5 布局与执行态聚合）、会话摘要、Remote 客户端、轮询与错误/重试；
- `cordis.patch.yml`：生成的 preset 包（三个 `@deepseek-ai/dsh-agent-preset` 行）加 `swarm-formation` Host 行，不要手改。

方向 journal 位于 `<DSH_HOME>/swarm-formation/<安全 session 文件名>-<hash>.json`，席位绑定位于同目录的 `<stem>.seats.json`，文件 `0600`、原子写；两者都不写入会话事件日志。当前 6 个方向/3 个模式同时固定在代码（`SWARM_PRESETS`、提示文本和测试）与数据里；新增方向/模式需要同步修改数据、代码常量、测试和文档。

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

测试覆盖：方向 journal、选择/切换、命令/工具参数校验（含非蜂群与子代理拒绝）、动态提示段、Remote 解析、席位 id 与 5 个模板岗位口径、执行态采集与降级、席位归位（名称约定、显式覆盖、权限/原子写）、`swarm_seat` 的 root-only 校验、Host/Client apply 接线、M1.5 侧栏/摘要渲染、会话切换隔离、轮询、错误重试、overlay 行为，以及发布文档守卫；当前测试数量以 `pnpm test` 实际输出为准。截图来源见上文「截图」一节（`docs/screenshots/`）。

## 已知限制（v0.6.0）

- `swarm_status()` 尚未实现；`/swarm` 和只读 Remote 提供等价信息。
- 还没有输入框 dock、方向编辑器、Mission Deck 联动或多语言；插件界面目前仅中文。
- 执行态是只读聚合：不显示阶段进度或完成度、不提供 Stop/控制、不列未归位子代理或单代理 token/步数，也不读取私有日志；`seatAssignments` 只覆盖当前方向席位上已归位的直属子代理。
- 真实模型调用 `swarm_form` / `swarm_seat`、side 会话、重启恢复与降级故障注入仍未做端到端运行；0.5.0 的隔离实测使用不会调用工具的 mock LLM，v0.6.0 的执行态聚合目前由单元与接线测试覆盖。
- `fork`/`side` 会话会继承父 preset 的静态 persona 和历史；动态提示段与 `swarm_form` / `swarm_seat` 已对它们抑制，但继承的静态 persona 仍是已知边界。
- 模式不能热切换；方向切换只影响后续步骤，不取消/重启已有子代理。
- DSH 0.4.0-rc.1 的子代理名称在会话生命周期内唯一，席位 id 作为 `name` 每个会话只能用一次；需要重新归位时用新名字并调用 `swarm_seat(seat, fresh-name)`。绑定不检查存活：已结束子代理可能一直显示为已归位，直到重新绑定或切换方向；目前没有 unbind 命令。
- 无障碍与响应式改进属于结构性改进（更大字号、ARIA 标签、读写文字+边框冗余、换行而不横向滚动）。窄栏换行由 DOM/样式断言覆盖，并在开发期间用无头浏览器预览做过人工检查；仓库尚无自动化布局测试或 WCAG 对比度/axe 审计。
- 如果只是 `agents` 或容量服务不可用而目录正常，受影响的指标会显示 `—` 且没有单独的原因行；目录状态提示只覆盖目录失败。
- 计划闸门与模式验收要求是提示词约束（不阻断、不自动验收）。不是编排运行时、验证账本、实时蜂巢地图或跨设备 Agent Hive；不增加 peer/room 协议、CRDT 状态或第二套子代理控制台；不依赖 `dsh-context`，深链未实现（仅文字引导）。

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
