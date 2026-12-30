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

> 当前版本 **v0.7.1**（2026-12-30）：A+B 图表升级（v0.7.1 修复右侧栏面板纵向滚动）——计划层图形化（SVG 阶段流、读写/模型构成条、计划 vs 预算尺、计划闸门轨与验收强度计）与已归位席位执行图表（容量条、归位点阵、席位执行卡、迷你派员时间线、摘要迷你执行行）。仍是计划层：计划闸门与模式验收要求均为提示词约束，不是运行时强制；不显示阶段进度/完成度、不列未归位名单、不提供 Stop/控制。详见 [CHANGELOG.md](../CHANGELOG.md) 与 [ROADMAP.md](../ROADMAP.md)。

蜂群编队是 DeepSeek Harness（DSH）的插件，把两个独立维度分开：

- **模式（Mode）**：新建会话时选择的 Agent preset——`swarm-lite`、`swarm`、`swarm-pro`。它决定派员预算/提示词上限、默认严格程度和模式验收要求；会话的第一轮开始后 preset 锁定。
- **方向（Direction）**：会话内可切换的编队 playbook——`research`、`build`、`review`、`ops`、`strategy`、`independent`。它定义阵型阶段、岗位槽位（带全局唯一 id 的席位）、计划闸门、交付物、写域，以及每个席位的 `model / effort / write` 建议。

所以蜂群不只是“多开几个子代理”：选中的方向会注入主理人的系统提示，并通过 `swarm_form` 返回完整 playbook 供主理人写 subagent 简报。蜂群编队展示的是**计划层**；从 v0.6.0 起，还会基于 DSH 官方子代理目录返回轻量的**只读执行态聚合**，把计划席位与实际派出的代理对应起来；v0.7.0 起计划层改为图形化，执行态部分新增**已归位席位执行图表**（容量条、归位点阵、席位执行卡与迷你派员时间线），数据取自 DSH 官方公开服务/投影。它不重做 DSH 官方「子智能体」分栏或 Mission Deck 的验收/证据账本：实时成员与 Stop/续接仍归官方子智能体分栏，当前成员也可以通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不做深链、不依赖）。

设计上只吸收了 Agent Hive（`dsh-go`）的两个点：**独立作答**方向和**席位级配置**。不引入跨设备流、P2P/中继、CRDT 房间、自研 peer 协议、实时蜂巢地图，也不依赖 `dsh-context`。

## 截图

侧栏与摘要截图为 v0.7.0 插件组件 + 固定样例数据渲染（侧栏：`swarm-pro` × `build`，含已归位席位执行图表；摘要：`swarm-pro` × `review`）；模式选择器来自隔离的 DSH 0.4.0-rc.1 profile 实拍（使用 DSH 自带的 mock 模型）。插件界面目前仅中文（多语言计划在后续版本）；模式选择器下拉菜单展示了本插件新增的三个蜂群 preset。

![右侧栏「蜂群编队」完整视图](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*右侧栏「蜂群编队」视图（720px 宽预览，v0.7.0）：计划层图表——带 W/R 编码的 SVG 阶段流、读写与模型构成条、计划 vs 预算尺、约束总览、计划闸门轨与验收强度计——以及已归位席位执行图表（容量条、归位点阵、含 token 条与继承徽章的席位执行卡、迷你派员时间线）。示例为 `swarm-pro` × `build`，已归位代理名与运行数值为固定样例数据。*

![会话悬浮面板里的「蜂群编队」摘要](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*会话悬浮摘要（v0.7.0）：模式/方向、阵型一行、迷你阶段条、读写汇总、预算条、关键闸门、模式验收要求、一行迷你执行概览（并发条 + 归位点阵）和「打开编队」按钮。示例为 `swarm-pro` × `review`。*

![默认 420px 窄右侧栏中的蜂群编队](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-narrow.png)

*窄右侧栏布局（420px 宽侧栏、约 392px 内容宽度——DSH 默认右栏宽度）：阶段流切换为竖向轨道卡片，其余图表同样换行、不横向滚动。固定样例数据。*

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
4. 打开右侧栏的**蜂群编队**标签页（或用会话悬浮摘要里的「打开编队」跳转），查看图形化计划与只读执行态：聚合计数（已派、运行中、占用/上限、已归位 x/y，仅 5 个模板席位；额外派员不入表），以及仅针对已归位席位的容量条、归位点阵、席位执行卡（tokens、回合/步骤、最近活动、当前/下一模型）与迷你派员时间线。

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

v0.7.0 保留两级布局（右侧栏完整视图 + 会话悬浮摘要），在 v0.6.0 数据口径之上加入 A（计划层图形化）与 B（已归位席位执行图表）升级。

### 右侧栏「蜂群编队」

`sidebar.right.pane.tab`，tab id/kind 为 `dsh-swarm-formation`：

- **头部** — eyebrow `蜂群编队 / 计划层` 与当前模式 × 方向。
- **KPI 条与预算口径（保留）** — 模板岗位 / 派员预算 / 提示词上限 / 验收（模式要求），随后是解释 5 个模板岗位与 lite/pro/标准预算关系的预算口径说明；v0.6.0 的聚合 KPI 行与诚实降级保持。
- **计划层图形化（A，0.7.0）** — 仅使用 `directions.json`、`modes.json` 与会话 journal 数据：
  - **SVG 阶段流** — 宽布局横向阶段列（`01`、`02`…；阶段名；`×N` 并行宽度；席位节点）+ 阶段间连线、扇出分支与汇流；窄布局按容器宽度切换为竖向轨道卡片，不横向滚动。节点保留 R/W 编码（`W 写域` 实线/斜纹、`R 只读` 虚线，均带文字；其他写域保留原文），未绑定代理前显示 `未归位`。SVG 带 `role="img"` 与完整 `aria-label`。
  - **读写构成条** — W/R/other 堆叠条 + 数值/百分比图例。
  - **模型分布条** — 主模型 / 独立模型 / 轻量 / 其他：堆叠条 + 数量/百分比；「其他」保留原模型名。
  - **计划 vs 预算尺** — 0..max 轨道、常规/复杂区间带与计划/模板席位标记；lite 溢出与 pro 低于下限给中性提示；保留原预算口径说明。
  - **约束总览与闸门** — 约束总览四格（闸门/验收/写域/交付 + 小图形）；计划闸门 `GateRail`（`G1`、`G2`… + 琥珀菱形 + 文本，不显示通过/阻断/归属）；模式要求 `VerificationMeter`（可选=1、建议=2、强制=3，是要求强度而非进度）。写域边界与交付物保留。闸门无阶段/席位归属，不映射阶段流，也不显示通过状态。
- **已归位席位执行图表（B，0.7.0）** — 只为绑定到当前方向直属子代理的席位渲染（最多 5 个模板席；不列未归位名单）：
  - **容量条** — 占用/上限（`running/limit`）+ 运行中指示；
  - **归位点阵** — 已归位 x / 5 个模板席；
  - **席位执行卡** — 状态 running / 未运行 / 状态未知；token 条相对已归位席最大值 + 数值；回合与步骤；最近活动（本轮开始 / 最近回合结束 / `—`）；当前/下一模型；fork 继承父历史时显示 **继承上下文** 徽章；来源 命名归位 / 登记归位；
  - **迷你派员时间线** — `createdAt → lastTurnEndedAt`，running 时 → 观测时间；无结束时间仅画起点、不补造结束；固定口径句说明约定；
  - **降级说明** — catalog unavailable/partial、`agents` 缺失、投影缺失、旧 Host 无 `seatRuntime` 均保持诚实的 `—`/说明；缺失值绝不伪造为 `0`。
- **只读聚合（v0.6.0 保留）** — 已派（含下级/已结束）、运行中、占用/上限、已归位 x/y（已绑定模板席 / 5 个带 id 的模板席；模板之外的额外角色不参与归位）；已归位代理显示在对应席位旁，格式为 `已归位 · <agent 名>`，并标明 **命名归位**（按名称约定）或 **登记归位**（显式登记）；同时显示 `观察时间`。目录不可用时执行态指标显示 `—` 并注明目录不可用（绝不显示 `0`，即使原始快照仍读到了容量）；仅部分可读时注明计数可能偏小。只显示已归位席位的代理名：**不列未归位名单**、不做阶段进度/完成度百分比、不提供 Stop/控制、不读私有日志。
- **主理人指引** — 可折叠。
- **数据来源与切换提示** — 脚注列明计划数据来源（`directions.json`、`modes.json`、会话 journal）与运行态来源（官方子代理目录聚合 + 已归位席官方投影），提示“方向切换只影响后续步骤”，并重申不伪造未归位名单、进度或完成度。
- 布局使用 SVG/按容器宽度切换、自动换行与断词而非横向滚动；KPI 大字号、等宽 id、`scope="col"` 表头、ARIA 标签与文字/边框/纹理冗余提升无障碍（尚无自动化 WCAG 对比度/axe 审计）。保留加载、非蜂群、错误重试与 overlay 行为：非蜂群会话显示说明而不是伪造编队；Remote 挂载失败可重试。

### 会话悬浮摘要

`conversation.session.panel.section`，id `swarm-formation`，order 1100：

- 紧凑摘要：模式/方向、阵型一行、**迷你阶段条**（按各阶段席位数按比例分段的编号条，标出含 W 的阶段）、**读写汇总**（`计划 N 席 · 只读 x · 写域 y`）、**预算行/条**（常规/复杂/上限，轨道标出常规预算带与计划席位刻度；lite/pro 相关时给预算提示）、**journal 来源与时间**（user/tool + 时间）、关键计划闸门、模式验收要求、**切换提示**（方向切换不取消/重启已有子代理）与**打开编队**。
- **迷你执行概览（v0.7.0）** — 一行紧凑的并发条 + 归位点阵（无名字、token、时间线）；运行态不可用时隐藏，是摘要中唯一的执行内容。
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

聚合由 `src/host/remote.ts` 中的 `collectRuntime` helper 采集；每个官方读取都独立做 duck-typed 与异常保护，单个服务不可用只会让对应字段为 `null` / `partial` / `unavailable`，不会破坏整个快照。快照进入渲染前会做形状校验；旧 Host 不返回运行态字段时，不渲染执行态块。目录不可用时，界面**诚实降级**：执行态指标（包括占用/上限，即使原始快照仍读到了容量）显示 `—` 并注明目录不可用，不显示 `0`、不伪造计数；仅部分可读时也会说明。目录可用时，占用与运行中数量只表示观测值，不承诺派员一定被接受。执行态聚合只读：不跟踪阶段进度/完成度、不提供 Stop/控制、不读私有日志。v0.7.0 的 `seatRuntime` 图表仅为已归位席增加会话累计的 tokens/steps/turns（见下）；这些数值不是阶段或完成度指标。

### 席位执行字段（`seatRuntime`，v0.7.0）

`formation(sessionId)` 还会返回可选的 `seatRuntime: SeatRuntime[]`，只含绑定到当前方向直属子代理的席位（最多 5 个模板席；绝不包含未归位名单）。只对已归位席位采集，数据只来自 DSH 官方公开服务/投影；不读私有日志，不依赖 `dsh-context`。服务或投影缺失时，对应字段为 `null`——界面显示 `—`，绝不伪造 `0`。

| 字段 | 含义 | 官方数据源 |
| --- | --- | --- |
| `seatId`、`agentId`、`agentName` | 已归位席位 id、绑定的直属子代理 id 与名称 | 席位绑定 + 官方目录 / 会话 headers |
| `running` | 仅当实时 agent 状态为 `running` 时为 `true`；空闲为 `false`；未知/不可用时为 `null` | `agents.get(id).status` |
| `live` | 绑定的子代理是否存活/常驻（live Session、`record.live` 或 live Agent）；未知时为 `null` | `sessions.get` / `sessionQuery.filterSessions` / `agents.get` |
| `tokens` | 四个 `tokenUsage` 桶之和（未缓存输入、输出、缓存读、缓存写）；已归位子会话累计值；不可用时为 `null`；fork 子代理含继承历史 | `tokenUsage` 投影 |
| `steps` | 会话累计步骤数；不可用时为 `null` | `sessionStats` 投影 |
| `turns` | 会话累计回合数；不可用时为 `null` | `sessionStats` 投影 |
| `durationMs` | `subagentTiming.settledMs` 加上运行中未结束回合的已耗时；不可用时为 `null` | `subagentTiming` 投影 |
| `createdAt` | 会话 header 创建时间（epoch ms），回退到根会话的 `subagentCatalog` 投影；不可用时为 `null`；迷你时间线始终从此刻开始 | 会话 headers / 根 `subagentCatalog` 投影 |
| `lastTurnEndedAt` | 最近回合结束时间（epoch ms）；无回合结束或不可用时为 `null` | `subagentTiming` 投影 |
| `lastTurnCompleted` | 最近回合是否完成；不可用时为 `null` | `subagentTiming` 投影 |
| `activeSince` | 当前未结束回合的开始时间（`subagentTiming.active.since`，epoch ms）；无未结束回合或不可用时为 `null` | `subagentTiming` 投影 |
| `model`、`provider`、`effort` | 当前/下一模型、provider 与思考强度（`modelSelection.next ?? lastUsed`；effort 为 `reasoningEffort`）；不可用时为 `null` | `modelSelection` 投影 |
| `inherited` | `header.isSeeded`（或观测到的继承前缀）：子代理是否继承父历史（fork）；为 `true` 时显示 **继承上下文** 徽章；未知时为 `null` | 会话 headers / 观测前缀 |
| `inheritedEventCount` | 继承的事件数量（live Session 或观测）；不可用时为 `null` | 会话 headers / 观测 |
| `timelineEnd` | 迷你时间线绘制的终点：`lastTurnEndedAt ?? (running ? 观测时间 : null)`；running 的席位在 UI 中一律画到观测时间（即使上一回合已有结束时间）；未知时为 `null`，不由未结束回合的最后事件推导 | `subagentTiming` + 观测时时钟 |

**数据源与降级。** 官方 `sessionProjections`（`tokenUsage`、`sessionStats`、`subagentTiming`、`modelSelection`；live 会话用 `getProjections`，冷 header 用 `getProjectionsFromCache`，每次使用同一显式 key 列表）、`sessions.get` / `sessionQuery.filterSessions`（会话 headers）、`agents.get(id).status`（running），以及根会话的 `subagentCatalog` 投影作为 `createdAt` 回退；投影不可读时，采集器可使用受保护的 `sessionQuery.observeSession(id, { projectionMode: 'none' })` 回退。只读取已归位席。服务/投影缺失按字段降级为 `null` 并给说明（catalog unavailable/partial、`agents` 缺失、投影缺失），v0.6.0 的聚合 KPI 行与降级说明保留。

**fork 继承。** fork 子代理的 `tokenUsage` / `sessionStats` 含继承的父历史，因此其 token/回合计数并非完全属于自己；`inherited` 为 `true` 时执行卡显示 **继承上下文** 徽章。迷你时间线仍从子代自己的 `createdAt` 开始，并使用子代自己的回合结束时间或观测时间。`tokens`、`steps`、`turns`、`durationMs` 是会话累计值，不是阶段或完成度指标。

**兼容。** `seatRuntime` 为增量字段，渲染前做形状校验（解析上限 16 项——正常最多 5 个已归位模板席——每条目要求字段齐全，非法条目/快照按既有严格策略拒绝）。旧 Host 快照没有 `seatRuntime` 时，不渲染席位卡与迷你时间线，v0.6.0 的聚合字段和降级说明继续工作。运行态不可用时执行图表给降级说明，摘要的迷你执行行隐藏。

### 席位归位

- **名称约定（默认）** — 主理人把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id，例如 `build-impl-a`（见 [directions.json](../directions.json) 中的席位 id）。名称匹配当前方向席位的直属子代理自动归位，标记为 **命名归位**。
- **显式登记** — 子代理返回 name 后，主理人调用 **`swarm_seat(seat, agent)`**。该工具仅蜂群根会话可见；工具体会二次校验调用方、席位属于当前方向、且被命名的直属子代理已在官方目录中启动；未选择方向或目录不可读时会拒绝，而不是记录未校验的绑定。绑定保存在方向 journal 旁的 `<stem>.seats.json`（`<DSH_HOME>/swarm-formation/`），文件 `0600`、原子写；文件缺失或损坏视为无绑定。显式绑定标记为 **登记归位**，并优先于同名约定。
- `seatAssignments` 只返回席位属于**当前方向**的绑定。切换方向会清除该会话已保存的**显式**绑定（同方向刷新会保留）。名称约定绑定每次观测都会从目录重算：如果切回旧方向时旧同名子代理仍在目录中，它会再次被绑定；由于子代理名称在会话内唯一，请用新名字启动子代理并调用 `swarm_seat(seat, fresh-name)` 覆盖。
- 归位只是**位置声明**：不代表代理已完成、成功或通过验收。完成与验收证据仍由主理人和 Mission Deck 负责；只读聚合不会从归位推导进度百分比。只有已归位席会进入 `seatRuntime` 执行图表；归位点阵与执行卡不覆盖未归位席。
- **平台命名限制**：在 DSH 0.4.0-rc.1 中，同级子代理名称在会话生命周期内唯一（重复请求会报 `DUPLICATE_AGENT_NAME`）。因此名称归位在每个会话中每个席位 id 最多使用一次；方向切换后或同一方向的新任务需要重新归位时，请用新名字启动子代理，再调用 `swarm_seat(seat, fresh-name)`；显式绑定优先于旧的同名子代理。
- **绑定不检查存活**：官方目录会保留已结束的子代理，所以已结束代理可能一直显示为已归位，直到用新名字重新绑定该席位（`swarm_seat`）或切换方向（会清空显式绑定；切回旧方向时仍在目录中的同名子代理会再次绑定）；目前没有 unbind 命令。另外，`swarm-lite` 把 5 个模板岗位合并/复用为 ≤4 个实际派员时，没有单独命名的模板席位会继续显示「未归位」——这是预期的，不是错误。

### 边界

- **不重做 Mission Deck 账本** — 蜂群编队不写、不复制 Mission Deck 的验收/证据账本。
- **不做实时蜂巢地图** — 没有逐工具/逐步骤视图，没有阶段进度或完成度百分比。v0.7.0 执行图表只读取已归位席的官方会话投影，不是逐工具活动流或第二套控制台。实时成员、Stop/续接与详情仍归 DSH 官方**子智能体**分栏。
- **不读私有日志、不提供控制** — 执行图表只来自 DSH 官方公开服务/投影；插件不读取私有日志文件、不提供 Stop/控制，也不写 DSH 会话日志。
- **不依赖 `dsh-context`** — 插件不要求、不导入、不深链 `dsh-context`；界面只以文字引导用户通过官方子智能体视图与 `dsh-context` 编队查看当前成员。不增加 peer/room 协议、CRDT 状态或第二套子代理控制台。
- **非蜂群会话** — 侧栏说明当前会话不是蜂群模式，摘要不出现。
- **只读 Remote** — Host 的 `formation(sessionId)` 按 sessionId 授权，返回两个界面共用的快照。计划数据来自插件 journal；执行态聚合来自官方目录与席位绑定存储；已归位席图表来自官方公开服务与投影；插件不写 DSH 会话日志。

## 数据与架构

- `modes.json`：三个 Agent preset、派员预算与模式验收要求；
- `directions.json`：六个方向的阵型 playbook（阶段、带全局唯一席位 id 的 role 槽位、闸门、交付物、写域、模型策略、主理人指引）；
- `personas/*.md`：每个模式的 persona（由 `scripts/sync-standard.mjs` 生成进 `cordis.patch.yml`）；
- `src/index.ts` 与 `src/host/`：Host——方向 journal、席位绑定存储（`<stem>.seats.json`）、动态提示段、`swarm_form`、`swarm_seat`、`/swarm`、只读 Remote、读取官方子代理目录的 `collectRuntime` helper（位于 `src/host/remote.ts`），以及只对已归位席从官方会话投影/headers 采集 `seatRuntime`、逐字段 `null` 回退的 seat-runtime helper；`AgentToolRegistry` 可见性；
- `src/client/`：Client——右侧栏 tab（A 计划层图表组件：SVG 阶段流、读写与模型构成条、计划 vs 预算尺、约束总览、闸门轨与验收强度计）、B 已归位席位执行图表（容量条、归位点阵、席位执行卡、迷你派员时间线）与 seat-runtime 展示 helper、会话摘要（含迷你执行行）、Remote 客户端、轮询与错误/重试；
- `cordis.patch.yml`：生成的 preset 包（三个 `@deepseek-ai/dsh-agent-preset` 行）加 `swarm-formation` Host 行，不要手改。

方向 journal 位于 `<DSH_HOME>/swarm-formation/<安全 session 文件名>-<hash>.json`，席位绑定位于同目录的 `<stem>.seats.json`，文件 `0600`、原子写；两者都不写入会话事件日志。A 图表在客户端用同一份计划快照绘制（不新增计划数据源）；B 图表消费 Host 侧仅从 DSH 官方公开服务/投影采集的可选 `seatRuntime` 字段。当前 6 个方向/3 个模式同时固定在代码（`SWARM_PRESETS`、提示文本和测试）与数据里；新增方向/模式需要同步修改数据、代码常量、测试和文档。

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

测试覆盖：方向 journal、选择/切换、命令/工具参数校验（含非蜂群与子代理拒绝）、动态提示段、Remote 解析、席位 id 与 5 个模板岗位口径、执行态采集与降级、席位归位（名称约定、显式覆盖、权限/原子写）、`swarm_seat` 的 root-only 校验、Host/Client apply 接线、A 计划层图形（宽/窄阶段流、R/W 编码、构成条/模型条、预算尺、闸门轨与验收强度计）、B 席位执行采集与图表（`seatRuntime` 逐字段 `null`、投影来源、fork 继承、容量条、归位点阵、执行卡、时间线、旧 Host 省略、摘要迷你执行行）、会话切换隔离、轮询、错误重试、overlay 行为，以及发布文档守卫。测试数量会随覆盖增长：当前数量以 `pnpm test` 实际输出为准。截图来源见上文「截图」一节（`docs/screenshots/`）。

## 已知限制（v0.7.0）

- `swarm_status()` 尚未实现；`/swarm` 和只读 Remote 提供等价信息。
- 还没有输入框 dock、方向编辑器、多语言、模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口或 pro 证据表/额外 gate；这些 M2/M3 项不属于 0.7.0。插件界面目前仅中文。
- 执行图表只覆盖**已归位席**（最多 5 个模板席，绑定到当前方向席位的直属子代理），绝不列出未归位子代理。`tokens`、`steps`、`turns`、`durationMs` 是已归位子代理的**会话累计值**；fork 子代理的计数含继承的父历史（显示 **继承上下文** 徽章），时间线仍从子代自己的 `createdAt` 开始。这些数值不是阶段进度或完成度指标，图表也不读取私有日志。
- 执行态仍是只读：不显示阶段进度或完成度百分比、不提供 Stop/控制、不列实时成员名单（仍归 DSH 官方子智能体分栏）；`seatAssignments` / `seatRuntime` 只覆盖当前方向席位上已归位的直属子代理。
- 真实模型调用 `swarm_form` / `swarm_seat`、真实子代理的 `seatRuntime` 采集（tokens/回合/时间线与 fork 继承）、真实带投影 Host 的端到端、side 会话、重启恢复与降级故障注入仍未做端到端运行；0.5.0 的隔离实测使用不会调用工具的 mock LLM，v0.6.0/v0.7.0 的执行与图表路径由单元、接线与 DOM 测试配合固定样例覆盖。
- `fork`/`side` 会话会继承父 preset 的静态 persona 和历史；动态提示段与 `swarm_form` / `swarm_seat` 已对它们抑制，但继承的静态 persona 仍是已知边界。fork 子代理的 token/回合计数按设计包含继承历史（仅显示徽章，不做扣减）。
- 模式不能热切换；方向切换只影响后续步骤，不取消/重启已有子代理。
- DSH 0.4.0-rc.1 的子代理名称在会话生命周期内唯一，席位 id 作为 `name` 每个会话只能用一次；需要重新归位时用新名字并调用 `swarm_seat(seat, fresh-name)`。绑定不检查存活：已结束子代理可能一直显示为已归位，直到重新绑定或切换方向；目前没有 unbind 命令。
- 无障碍与布局改进属于结构性改进（更大字号、ARIA 标签、阶段流 `role="img"` 标签、读写文字+边框/纹理冗余、按容器宽度切换布局、换行而不横向滚动）。仓库仍无自动化 WCAG 对比度/axe 审计；DOM/样式断言之外的布局行为靠人工验证。
- 字段缺失时显示 `—` 而不是 `0`；原因已知时（catalog unavailable/partial、`agents` 服务缺失、投影缺失、旧 Host 无 `seatRuntime`）会显示降级说明。并非每种部分服务失败都保证有逐字段原因行；运行态不可用时摘要的迷你执行行隐藏。
- 旧 Host 快照没有 `seatRuntime` 时，不渲染席位卡与迷你时间线；v0.6.0 的聚合 KPI 行及其降级说明保留。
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
