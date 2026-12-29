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

> 当前版本 **v0.5.0**（2026-12-29）：M1-slim 已实现，并在隔离的 DeepSeek Harness 0.4.0-rc.1 profile 中实测；详见 [CHANGELOG.md](../CHANGELOG.md) 与 [ROADMAP.md](../ROADMAP.md)。

蜂群编队是 DeepSeek Harness（DSH）的插件，把两个独立维度分开：

- **模式（Mode）**：新建会话时选择的 Agent preset——`swarm-lite`、`swarm`、`swarm-pro`。它决定提示词预算、默认严格程度和验收要求；会话的第一轮开始后 preset 锁定。
- **方向（Direction）**：会话内可切换的编队 playbook——`research`、`build`、`review`、`ops`、`strategy`、`independent`。它定义阵型阶段、岗位槽位、必须闸门、交付物、写域，以及每个席位的 `model / effort / write` 建议。

所以蜂群不只是“多开几个子代理”：选中的方向会注入主理人的系统提示，并通过 `swarm_form` 返回完整 playbook 供主理人写 subagent 简报。真正的子代理名单和运行状态仍由 DSH 官方「子智能体」分栏负责，验收/证据仍由 Mission Deck 负责；蜂群编队展示的是**计划层**，不复制这两套账本。

设计上只吸收了 Agent Hive（`dsh-go`）的两个点：**独立作答**方向和**席位级配置**。不引入跨设备流、P2P/中继、CRDT 房间、自研 peer 协议或实时蜂巢地图。

## 截图

以下截图来自隔离的 DSH 0.4.0-rc.1 profile，运行本插件并使用 DSH 自带的 mock 模型。插件界面目前仅中文（多语言计划在后续版本）；模式选择器下拉菜单展示了本插件新增的三个蜂群 preset。

![右侧栏「蜂群编队」完整视图](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*右侧栏「蜂群编队」：模式 × 方向、模式验收、预算/上限、阵型阶段、闸门、交付物、写域、模型策略和席位表。示例为 `swarm-pro` × `review`（显示“强制独立验收 + 反方”）。*

![会话悬浮面板里的「蜂群编队」摘要](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*会话悬浮摘要：模式/方向、阵型一行、计划槽位、预算/上限、关键闸门、验收要求和「打开编队」按钮。*

![三个蜂群模式的模式选择器](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/mode-selector.png)

*新建会话的模式选择器，显示三个蜂群 preset（`swarm-lite`、`swarm`、`swarm-pro`）。*

## 模式

| Preset id | 显示名 | 默认派员 | 复杂任务 | 上限 | 验收要求 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 6–8（至少 6） | 8–12 | 16 | **强制独立验收 + 反方** |

这些数字是给主理人的**提示词预算**，不是运行时硬限制；实际并发仍由 DSH 的 subagent 配置决定。模式在创建会话时选择，不能在已有会话里热切换。

## 方向

| 方向 | 阵型 | 交付物 | 必须闸门 | 写域 |
| --- | --- | --- | --- | --- |
| 研究取证 `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 只读 |
| 工程交付 `build` | 架构 → 并行实现 → 集成 → 验收 | diff、构建/测试结果、接口/回滚说明 | 构建通过、相关测试通过、独立验收 | 按互不重叠模块写域 |
| 审查审计 `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 只读 |
| 排障应急 `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置/回滚、验证结果 | 根因或未证实项、回滚、处置后验证 | 批准前只读，处置限获批写域 |
| 方案决策 `strategy` | 选项（含成本/可行性）→ 反方 → 综合 | 决策矩阵、推荐与假设、下一步验证 | 至少两个可比较选项、假设与证据、反方意见 | 只读 |
| 独立作答 `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 只读 |

`directions.json` 中的每个 role 还带席位级 `model`、`effort`、`write`。这些是 **`swarm_form` 返回的建议值**，不是平台强制配置；主理人调用 `subagent` 时使用。完整数据见 [directions.json](../directions.json) 与 [modes.json](../modes.json)。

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
3. 打开右侧栏的**蜂群编队**标签页，或用会话悬浮摘要里的「打开编队」查看当前计划。

命令：

- `/swarm` — 显示当前模式、方向、阵型和闸门（等价于 `/swarm status`）。
- `/swarm list` — 列出六个方向。
- `/swarm direction <id>` — 切换当前会话的方向；只影响后续模型步骤，不取消或重启已有子代理。
- `/swarm help` — 显示用法。

工具：

- `swarm_form(direction, note?)` — **只对蜂群模式的根主理人可见**（通过 `AgentToolRegistry` 按 Agent 设置可见性）；校验方向、写入当前会话的 journal，并返回包含阶段、席位、闸门、写域和 `leadGuidance` 的完整 playbook。

`/swarm` 只输出文本，不打开侧栏；完整视图通过会话摘要里的「打开编队」或右侧栏 tab 列表打开。

## 方向如何作用到模型

Host 注册两个按 agent 求值的动态 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）— 对所有蜂群模式根会话生效：模式预算、如何选方向、用户覆盖规则，以及“不列实时子代理名单”的提醒。
- `swarm-formation:direction`（order 15010）— 仅在同一根会话已有有效方向时生效：阶段/席位建议、闸门、交付物、写域、模型策略和 `leadGuidance`。

模式来自 DSH 的 `agentPreset` 投影（创建设置 header 仅作为回退）。`subagent` / `side` 来源的会话不会得到这两个段，也看不到 `swarm_form`；它们的指令来自主理人的简报。方向切换在下一个模型步骤以 DSH 系统消息更新送达，不重放旧方向；不会取消或重启已在运行的子代理。

## 界面

- **右侧栏「蜂群编队」**（`sidebar.right.pane.tab`，tab id/kind 为 `dsh-swarm-formation`）：完整的计划视图，展示模式 × 方向、模式预算/上限与验收要求、阵型阶段列与岗位节点、计划槽位数、闸门、交付物、写域、模型策略和席位表；不列子代理名字/状态，也不复制 Mission Deck 的账本。
- **会话悬浮摘要**（`conversation.session.panel.section`，id `swarm-formation`，order 1100）：模式/方向、阵型一行、计划槽位/预算/上限、关键闸门、验收要求和「打开编队」；加载中与非蜂群会话隐藏。overlay 模式下点击「打开编队」会关闭浮层。
- **非蜂群会话**：侧栏说明当前会话不是蜂群模式，摘要不出现。
- **子代理名字/状态**：交给 DSH 官方「子智能体」分栏。

Host 的只读 `formation(sessionId)` Remote 按 sessionId 授权，返回两个界面共用的快照；数据来自插件 journal，插件不写 DSH 会话日志。

## 数据与架构

- `modes.json`：三个 Agent preset、预算与验收要求；
- `directions.json`：六个方向的阵型 playbook（阶段、岗位槽位、闸门、交付物、写域、模型策略、主理人指引）；
- `personas/*.md`：每个模式的 persona（由 `scripts/sync-standard.mjs` 生成进 `cordis.patch.yml`）；
- `src/index.ts` 与 `src/host/`：Host——方向 journal、动态提示段、`swarm_form`、`/swarm`、只读 Remote、`AgentToolRegistry` 可见性；
- `src/client/`：Client——右侧栏 tab、会话摘要、Remote 客户端、轮询与错误/重试；
- `cordis.patch.yml`：生成的 preset 包（三个 `@deepseek-ai/dsh-agent-preset` 行）加 `swarm-formation` Host 行，不要手改。

方向 journal 位于 `<DSH_HOME>/swarm-formation/<安全 session 文件名>-<hash>.json`，文件 `0600`、目录 `0700`、临时文件 + rename 原子写；不写入会话事件日志。当前 6 个方向/3 个模式同时固定在代码（`SWARM_PRESETS`、提示文本和测试）与数据里；新增方向/模式需要同步修改数据、代码常量、测试和文档。

## 开发

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
```

`sync-standard.mjs --check` 会与本机已安装 DSH 的标准预设比对，因此需要本机有 DSH；CI 只跑 typecheck、测试、构建和构建产物检查，同步检查留作本地发布门禁。发布清单与 GitHub/npm 的精确命令见 [docs/PUBLISHING.md](PUBLISHING.md)。

测试覆盖：方向 journal、选择/切换、命令/工具参数校验（含非蜂群与子代理拒绝）、动态提示段、Remote 解析、Host/Client apply 接线、面板渲染、会话切换隔离、轮询、错误重试和 overlay 关闭等；截图保存在 `docs/screenshots/`。

## 已知限制（v0.5.0）

- `swarm_status()` 尚未实现；`/swarm` 和只读 Remote 提供等价信息。
- 还没有输入框 dock、方向编辑器、Mission Deck 联动或多语言；插件界面目前仅中文。
- `subagentCount` 为 `null`；不获取、不伪造子代理名字或实时状态。
- 真实子代理/side 会话和重启恢复有代码、单元与接线测试，但未做端到端运行；隔离实测使用不会调用工具的 mock LLM，因此真实模型调用 `swarm_form` 与降级/失败路径尚未验证。
- `fork`/`side` 会话会继承父 preset 的静态 persona 和历史；动态提示段与 `swarm_form` 已对它们抑制，但继承的静态 persona 仍是已知边界。
- 模式不能热切换；方向切换只影响后续步骤，不取消/重启已有子代理。
- 不是编排运行时、验证账本或跨设备 Agent Hive；不增加 peer/room 协议、CRDT 状态或第二套子代理控制台。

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
