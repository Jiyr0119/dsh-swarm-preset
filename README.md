# dsh-swarm-preset / 蜂群模式

> DeepSeek Harness（DSH）的蜂群模式插件：一套可发布、可升级的 Agent preset pack，提供轻量 / 标准 / 专业三种模式，并规划在会话悬浮面板里显示「蜂群任务卡」。

**当前状态：M0 方案 + 模式包 + 交互 Demo。** 这个仓库已经从原 `dsh-workspace-explorer/dsh-swarm-preset` 独立出来；目前可从本地 link 安装 3 个预设，悬浮任务卡（Swarm Deck）在 M1 实现，尚未发布 npm。

## 模式

| 预设 id | 显示名 | 适用任务 | 默认派员 | 复杂任务 | 上限 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 快速、低风险、边界清楚 | 0–2 | 2–4 | 4 |
| `swarm` | 蜂群模式 | 日常默认 | 4–6 | 6–10 | 12 |
| `swarm-pro` | 蜂群 · 专业模式 | 重要、跨模块、高影响、需要审计 | 6–8，至少 6 | 8–12 | 16 |

三个模式共享标准模式的完整能力；差异目前只体现在 persona、派员预算和验收要求上。模式是**独立的 Agent preset**，在新建会话时选择；DSH 当前不支持同一会话内热切换。

`swarm-pro` 额外要求独立验收视角、反方/替代方案视角和证据表；如果宿主装了 Mission Deck，会用它记录验收和证据。

## 安装

尚未发布 npm。发布前可从本地 link 安装（会与旧的 `@local/dsh-swarm-preset` 冲突，先移除旧 bundle）：

```bash
dsh plugin --profile desktop add "link:$PWD"
```

安装后重启 DSH，在新建会话时选择轻量 / 标准 / 专业模式之一。Desktop 也可通过 **Plugins → Add plugin** 安装。

正式发布后计划使用：

```bash
dsh plugin --profile desktop add @jiyr0119/dsh-swarm-preset
```

## 修改模式和升级

- 模式定义在 [`modes.json`](modes.json)，每个模式的提示词在 `personas/<id>.md`。
- 新增自定义模式：复制一个 persona，向 `modes.json` 增加一条，然后运行：

```bash
node scripts/sync-standard.mjs --check
node scripts/sync-standard.mjs
```

同步脚本会从当前安装的 DSH 标准预设重新生成 `cordis.patch.yml`，把 persona、名称、顺序和子代理的 `agentPreset: standard` 写进去。**不要手改 `cordis.patch.yml`**。

每次升级 DSH 后也要先跑 `--check`；如果标准预设改了插件清单，需要同步后再发版。包里的 `engines.dsh` 当前是 `^0.4.0-rc.1`，跨到 0.5 时会被拒绝加载，避免静默坏掉。

## 文件与方案

- [`docs/PLAN.md`](docs/PLAN.md) — 产品方案、数据来源、UI 设计、架构和风险。
- [`ROADMAP.md`](ROADMAP.md) — M0–M4 开发路线图和验收口径。
- [`demo/swarm-deck.html`](demo/swarm-deck.html) — 可独立打开的「蜂群任务卡」交互 Demo（样例数据；不是插件实机 UI）。
- [`demo/swarm-deck.png`](demo/swarm-deck.png) — Demo 预览图。
- `demo/README.md` — Demo 使用说明和与真实 API 的差异。

## 开发状态

- [x] M0：独立项目目录、3 个模式、生成器、方案、路线图、交互 Demo
- [ ] M1：Swarm Deck 只读悬浮卡（读取当前 preset + 子代理列表）
- [ ] M2：专业模式、任务舱可选联动、更多状态
- [ ] M3：自定义模式编辑器 / 发布前打磨
- [ ] M4：npm 发布、Show Your Plugins、升级 CI

本项目不是 DeepSeek 官方插件。LICENSE：MIT。
