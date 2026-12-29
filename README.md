# dsh-swarm-preset / 蜂群模式 · 蜂群编队

DeepSeek Harness（DSH）的蜂群模式插件：把“模式（强度）”和“方向（编队 playbook）”分开，让蜂群不只是“多叫几个子代理”，而是按工作方向组织角色、阵型、写域、验收闸门和席位级的模型/努力/写域配置。

参考过 `ccch1mneyyy/dsh-go` 的 Agent Hive：吸收“独立作答/各想各的”和席位配置；不引入跨设备、P2P、CRDT 房间或自建 peer 协议。

**当前状态：M1-slim 已实现，并在隔离的 DSH 0.4.0-rc.1 profile 中实测。** 包含 Host 方向运行时（`swarm_form`、`/swarm`、动态提示段、只读 Remote）、右侧栏「蜂群编队」视图和会话悬浮摘要；尚未发布 npm，也没有切换桌面 profile。M1 的完整验收项与 M2 增强见 [ROADMAP.md](ROADMAP.md)。

> 不叫“蜂群任务卡”：子智能体名单/状态由 DSH 官方分栏负责，验收/证据由 Mission Deck 负责。本插件只做 **蜂群编队（Swarm Formation）**。

## 两个维度

### 模式（创建会话时选择，锁定）

| 预设 id | 显示名 | 默认派员 | 复杂任务 | 上限 | 验收 |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | 蜂群 · 轻量模式 | 0–2 | 2–4 | 4 | 可选 |
| `swarm` | 蜂群模式 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 6–8，至少 6 | 8–12 | 16 | **强制独立验收 + 反方** |

### 方向（会话内 `/swarm direction <id>` 切换）

| 方向 | 阵型 | 交付物 | 必须闸门 | 写域 |
| --- | --- | --- | --- | --- |
| 研究取证 `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 只读 |
| 工程交付 `build` | 架构 → 并行实现 → 集成 → 测试 | diff、构建/测试结果、接口/回滚说明 | 构建、测试、独立验收 | 按互不重叠模块写域 |
| 审查审计 `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 只读 |
| 排障应急 `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置/回滚、验证结果 | 根因或未证实项、回滚、处置后验证 | 批准前只读 |
| 方案决策 `strategy` | 选项 → 成本/可行性 → 反方 → 综合 | 决策矩阵、推荐、下一步验证 | 至少两个选项、反方意见 | 只读 |
| 独立作答 `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 只读 |

方向是 **playbook**，不是新的 preset：模式负责预算/严格度，方向负责角色槽位、阵型、写域和闸门。这样 3 个 preset 可以组合 6 个方向，不用复制 18 份标准插件清单。每个 role 还带 `model / effort / write` 席位配置（建议值，`swarm_form` 会随 playbook 返回，主理人用来配置 `subagent`）。

完整数据见 [`directions.json`](directions.json)，模式定义见 [`modes.json`](modes.json)，每个模式的 persona 在 `personas/<id>.md`。

## 蜂群编队的两级可视化（M1-slim 已实现）

**主视图：右侧栏「蜂群编队」标签页**（`sidebarRightTabs.register` + `sidebar.right.pane.tab`）。空间足够展示完整编队，不只是文字：

- 模式 × 方向、阵型阶段与计划岗位槽位（横向阶段列 + 角色节点）；
- 计划槽位数 / 模式预算 / 上限；模式验收要求（例如专业模式显示“强制独立验收 + 反方”）；
- 交付物、必须闸门、写域、模型策略；
- **席位配置表**：每个岗位的模型 / 思考强度 / 写域（来自 `directions.json` 的 role 字段）；
- 不展示子代理名字/状态，不复制 Mission Deck 的验收账本。

**摘要：会话悬浮面板里的「蜂群编队」分栏**（`conversation.session.panel.section`，order 1100，排在 Mission Deck 之后）。只显示模式/方向、阵型一行、计划槽位数/模式预算/上限、关键闸门、验收要求，以及「打开编队」；点击打开右侧栏完整视图（overlay 模式下同时关闭浮层）。加载中和非蜂群会话不占位；侧栏对非蜂群会话显示“当前会话不是蜂群模式”。

可选 M2：输入框 dock 一行显示「方向 · 模式预算」。

子代理实时名单和状态由官方「子智能体」分栏负责；验收/证据由 Mission Deck 负责。方向切换由 Host 的 journal 记录，并通过动态 `systemPrompt.section` 注入 `leadGuidance`；模式仍不可热切换。

### M1-slim 范围

- 已做：三模式 preset、六方向数据、方向 journal、`swarm_form`（只对蜂群模式根会话可见）、`/swarm`、动态提示段、只读 `formation(sessionId)`、右侧栏完整视图、会话悬浮摘要、模式验收展示、测试与隔离 profile 安装验证。
- 未做（留给 M2/M3）：`swarm_status()` 工具、输入框 dock、方向编辑器、Mission Deck 联动、多语言 locale、子代理汇总人数（当前 Remote 返回 `subagentCount: null`）、子代理实时状态（不获取、不伪造）。
- 未做端到端验证：真实子代理/side 会话的工具与提示段排除（有单元和接线测试）、真实模型调用 `swarm_form`（隔离实测使用不会调用工具的 mock LLM）、重启/恢复后的提示段和工具可见性、`swarm_form` 降级路径的故障注入。
- 模式不能热切换；方向切换只影响后续模型步骤，不取消或重启已在运行的子代理。

## 安装/开发

尚未发布 npm。**建议先在隔离的 `DSH_HOME` 和 profile 中验证，不要直接改桌面 profile。** 先构建：

```bash
pnpm install
pnpm build
```

隔离 profile 示例（目录和 profile 名可改；`--from-default-profile` 首次会从 web 模板创建 profile，看到启动地址后 Ctrl-C 停掉即可）：

```bash
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --from-default-profile web --no-open
DSH_HOME=/tmp/dsh-swarm-preview dsh plugin --profile preview add "link:$PWD"
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --no-open
```

安装后重启 DSH，在新建会话选择轻量/标准/专业模式之一。用 `/swarm direction research`（或让主理人调用 `swarm_form`）选择方向；右侧栏的「蜂群编队」和会话面板里的摘要会展示当前编队。

如果之后要安装到桌面 profile（本轮未执行），先移除旧的 `@local/dsh-swarm-preset`，再执行 `dsh plugin --profile desktop add "link:$PWD"`；桌面 profile 与旧 bundle 的冲突需要先处理。

开发检查：

```bash
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
```

## 修改模式与方向

```bash
node scripts/sync-standard.mjs --check
node scripts/sync-standard.mjs
```

- 同步脚本从当前安装的 DSH 标准预设重新生成三个模式的 preset 声明；不手改 `cordis.patch.yml`。
- 改方向/岗位/闸门：编辑 `directions.json`（Host/UI 直接读取）；当前 6 个方向的清单与测试是固定的，新增方向需要同步更新代码常量、测试和文档。
- 新增模式：复制 persona，向 `modes.json` 加条目，再跑同步；同时要更新 `SWARM_PRESETS`（`src/shared.ts`）、相关测试和文档，否则新模式不会被 Host 识别为蜂群模式。
- 每次升级 DSH 先跑 `--check`；`engines.dsh` 当前是 `^0.4.0-rc.1`，0.5 会被拒绝加载。

## 文件

- [`docs/PLAN.md`](docs/PLAN.md) — 完整方案 v0.4（方向、席位配置、动态提示段、两级可视化、架构、风险）。
- [`ROADMAP.md`](ROADMAP.md) — M0–M4 路线图与验收口径。
- [`src/index.ts`](src/index.ts) / [`src/host/`](src/host) / [`src/client/`](src/client) — Host 与 Client 实现。
- [`test/`](test) — Host、Remote 客户端与面板 DOM 测试。
- [`directions.json`](directions.json) — 六个方向的编队 playbook（含席位级 model/effort/write）。
- [`demo/swarm-formation-sidebar.html`](demo/swarm-formation-sidebar.html) — 右侧栏完整编队视图 Demo（样例数据；不是插件实机 UI）。
- [`demo/swarm-formation.html`](demo/swarm-formation.html) — 会话悬浮面板摘要 Demo。
- [`demo/swarm-formation-sidebar.png`](demo/swarm-formation-sidebar.png) / [`demo/swarm-formation.png`](demo/swarm-formation.png) — 预览图。
- [`demo/README.md`](demo/README.md) — Demo 说明和 M1-slim 边界。

## 状态

- [x] M0：独立项目、3 个模式、6 个方向、生成器、方案、路线图、编队 Demo
- [x] M1-slim：方向运行时 + `swarm_form` / `/swarm` + 动态提示段 + 右侧栏编队视图 + 悬浮摘要（隔离 profile 实测）
- [ ] M1 完整验收：降级路径、子代理汇总人数与更多边界验证
- [ ] M2：专业实践增强、Mission Deck 可选联动
- [ ] M3：自定义方向打磨、发布前体检
- [ ] M4：npm 发布、Show Your Plugins、升级 CI

本项目不是 DeepSeek 官方插件。LICENSE：MIT。
