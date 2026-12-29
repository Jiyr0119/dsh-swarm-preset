# 蜂群模式插件（Swarm Deck）方案 v0.1

> 2026-12-29 · 当前仓库：`dsh-swarm-preset`（与 `dsh-git-review`、`dsh-mission-deck`、`dsh-write-gate`、`dsh-plugin-starter` 同级）
> 当前阶段：M0（方案 + 模式包 + Demo）；悬浮卡在 M1 接入 DSH。

## 1. 目标

把原来的本地 `swarm` 预设升级成一个可发布、可维护的第三方插件：

1. 一个 npm/仓库级的 **preset pack**：`@jiyr0119/dsh-swarm-preset`；
2. **轻量 / 标准 / 专业**三种内置模式，并支持后续自定义模式；
3. 在会话悬浮面板里显示一张只读的 **蜂群任务卡（Swarm Deck）**：当前模式、派员预算、子智能体列表与活跃情况、验收要求；
4. 有清晰的路线图、升级护栏和发布路径。

### 非目标

- 不重做任务编排；编排继续由 DSH 的 Agent Team / subagent / plan mode 负责。
- 不替代 Mission Deck 的验收、证据、复核账本；只做互补的「谁在干活、按什么模式干活」视图。
- 不依赖 `@michengai/dsh-agency-agents` 这类第三方专家插件。
- 不在同一会话里热切换模式；DSH 当前把 Agent preset 锁定在会话创建时。
- 不强制改用户的默认 preset；要不要把蜂群设为默认由用户自己决定。

## 2. 模式设计

模式不是运行时开关，而是**三个独立的 Agent preset**。用户在新建会话时选择；已有会话保持创建时绑定的 preset 版本。

| id | 显示名 | 定位 | 默认派员 | 复杂任务 | 上限 | 验收要求 |
| --- | --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 快速、低风险、边界清楚 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 日常默认 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 重要、跨模块、高影响、需要审计 | 6–8（至少 6） | 8–12 | 16 | **强制**独立验收 + 反方视角 |

### 共同能力

三个模式复制当前 DSH 0.4 标准预设的同一份能力清单（由 `scripts/sync-standard.mjs` 生成），只替换 persona、名称、描述、顺序和派员说明。标准能力变化由同步脚本负责，不允许手写第二份。

### 模式差异

- 轻量：简单任务直接做；只有需要独立核查才派 1–2 个子代理；不强制复核。
- 标准：当前已落地的蜂群模式，4–6 / 6–10 / 最多 12。
- 专业：实质任务至少 6 个，强制独立验收和一个反方/替代方案视角；最终交付要求证据表。如果宿主安装了 Mission Deck，优先用 `mission_*` 工具冻结验收、记录证据和复核；没有时用最终回复里的证据表。

> 注：目前这些数字是 **persona 约束**，不是 DSH 运行时硬限制。运行时真正生效的是 `subagent.maxActiveSubagents`（当前 profile 为 100，按每棵子代理树计算）。如果未来要做「模式级硬上限」，需要在插件侧做监督或调整 Host 设置，M1 不做。

### 自定义模式（M0 已可用文件级，UI 在 M3 评估）

- 新建 `personas/<id>.md`；
- 在 `modes.json` 加一条（id、名称、描述、顺序、persona 路径、预算、verification）；
- 运行 `node scripts/sync-standard.mjs` 重新生成 `cordis.patch.yml`；
- 重启 DSH，在新会话选择新 preset。

## 3. 会话悬浮卡：Swarm Deck

### 3.1 位置

复用 Mission Deck 同类的宿主/客户端链接入：

- 客户端注册 `conversation.session.panel.section`（会话悬浮面板里的分栏）；
- id 用 `swarm-deck`，order 建议 `1100`（Mission Deck 是 `1000`，所以它排在 Mission Deck 之后）；
- 只对当前 preset 是 `swarm` / `swarm-lite` / `swarm-pro` 的会话显示；其他模式不渲染；
- 不修改会话日志，不新增工具，不启动任何 agent，不联网。

### 3.2 卡片内容（M1 只读）

```
蜂群任务卡   [标准蜂群 / 专业模式]    ● 执行中
模式说明：实质任务 4–6 个互补视角

视角预算     5 个已启用 / 6 个默认预算
子智能体     3 运行中 · 2 已结束
验收要求     建议独立验收 / 专业模式：强制复核 + 反方视角

子智能体
  ● 目标与验收        运行中
  ✓ 证据与研究        已完成
  ● 方案与架构        运行中
  ● 独立验收          运行中
  ○ 安全与风险        等待中

提示：模式数量是主理人的派员建议，不是 DSH 的硬上限。
```

M1 的字段明确如下：

- **模式**：来自会话的 `agentPreset` 投影，映射到 `modes.json` 的名称/说明；
- **预算**：来自 `modes.json` 的 default/complex/max；
- **子代理**：来自 Host 的 `ctx.subagents.listDescendants(sessionId)`；目前能可靠拿到 `id / label / activity / depth / path`，其中 activity 为 `running` 或 `inactive`。不要在没有数据时伪造「已完成/等待中」；
- **状态**：按运行中子代理数显示「执行中 / 空闲 / 没有子智能体」；M1 不推断业务阶段；
- **提示**：说明这是 prompt 预算；真正的并发容量仍是 Host 的 `maxActiveSubagents`。

M2 再考虑：专业模式的复核状态、Mission Deck 的验收摘要（可选联动）、「下一步」派生。M1 不重复 Mission Deck 已经展示的验收/证据账本。

### 3.3 数据来源（已核对 0.4.0-rc.1）

- `agentPreset` 投影定义在 `@deepseek-ai/dsh-agent-preset-registry/src/session.ts`（key 为 `agentPreset`，值为 string | null；冷会话可经 `sessionQuery.observeSession` 读取 projections）；如果投影不可用，回退 `session.header.agentPreset`。
- 子代理目录：`ctx.subagents.listDescendants(sessionId)`，接口在 `@deepseek-ai/dsh-subagent`。Mission Deck 的 `src/host/adapters.ts` 已经用同一接口读子代理，并只保留 `kind: 'child'`。
- 会话悬浮面板 slot 的实现参考 Mission Deck 的 `src/client/index.tsx`（`conversation.session.panel.section`）。
- 模式元数据来自本包 `modes.json`；不依赖 DSH 私有字段。

### 3.4 读取方式

- Host 侧提供只读 Remote：`swarmDeck.snapshot(sessionId)`；
- 客户端只在悬浮面板可见时轮询（建议 2.5–3 秒），不可见不轮询；
- 当前会话不是蜂群模式时隐藏卡片，不显示假数据；
- 数据不可用时显示「读取失败 + 重试」，不能把空列表当作「没有子代理」。

## 4. 架构

### 4.1 包职责

- **Preset 层**：`cordis.patch.yml`（生成物）声明三个 `@deepseek-ai/dsh-agent-preset`；
- **Host 层**（M1）：读取 session/preset/subagents，导出 `swarmDeck.snapshot`；
- **Client 层**（M1）：注册悬浮面板分栏，渲染只读卡片；
- **生成层**：`scripts/sync-standard.mjs` 从安装内标准预设生成 preset 声明；`modes.json` 和 `personas/*.md` 是唯一手写来源。

包可以同时包含 preset 声明与 Host/Client 插件；M0 目前只有 preset 声明。M1 会在 `cordis.patch.yml` 增加 Host row，并按 `dsh.client` 加载客户端。

### 4.2 目标目录

```
dsh-swarm-preset/
├── package.json
├── modes.json
├── cordis.patch.yml          # 生成物
├── personas/
│   ├── swarm-lite.md
│   ├── swarm.md
│   └── swarm-pro.md
├── scripts/
│   └── sync-standard.mjs
├── src/                      # M1
│   ├── index.ts              # Host remote / snapshot
│   ├── shared.ts             # 模式与快照类型
│   └── client/
│       ├── index.tsx         # session panel section
│       └── SwarmCard.tsx
├── test/                     # M1
├── docs/
│   ├── PLAN.md
│   └── UI-DESIGN.md          # M1 细化
├── demo/
│   ├── swarm-deck.html
│   └── README.md
├── README.md
├── ROADMAP.md
└── LICENSE
```

### 4.3 发布

- 包名：`@jiyr0119/dsh-swarm-preset`（npm 查询 404，当前可用）；
- 当前 `private: true`，M4 发布时移除并补 `repository`/`homepage`；
- 仓库计划独立为 `Jiyr0119/dsh-swarm-preset`，不再放在 `dsh-workspace-explorer` 里；
- 发布前必须跑 `sync-standard.mjs --check`、安装到隔离 profile、验证三个 preset 的 roster 与卡片。

## 5. 风险与护栏

| 风险 | 护栏 |
| --- | --- |
| DSH 0.4 标准预设增删插件，副本漂移 | `sync-standard.mjs --check`；升级前先检查；`engines.dsh` 防止跨大版本静默加载 |
| 多模式复制后出现 N 份标准清单 | 全部从标准预设生成，模式只改 persona/元数据 |
| 子代理继承「主理人」prompt | 每个模式的 spawn 子代理固定 `agentPreset: standard`；persona 加子代理边界；fork 仍继承，靠边界声明 |
| 卡片重复 Mission Deck 内容 | Swarm Deck 只显示模式/预算/子代理；不写验收/证据账本 |
| API 变化（`listDescendants` / slot） | M1 加适配器与降级；不可用就隐藏卡片或显示错误，不伪造 |
| 用户以为每轮能热切模式 | README 和卡片提示：模式是独立 preset，新会话选择 |
| 用户误以为数字是硬上限 | 卡片明确写「提示词预算」；实际并发看 Host 设置 |

## 6. 待确认

1. 三个模式名称和预算是否认可：轻量 0–2 / 标准 4–6 / 专业 6–8（复杂 8–12，最多 16）？
2. M1 卡片是否只显示模式与子代理，还是也要在 M2 显示 Mission Deck 的验收摘要？
3. 自定义模式是先文件级（M0 已支持）还是 M3 一定要做设置页编辑器？
4. 发布时使用 `@jiyr0119/dsh-swarm-preset` 作为包名、独立 GitHub 仓库是否确认？
