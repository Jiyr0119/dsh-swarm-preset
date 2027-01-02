# Swarm Mode / 蜂群编队 路线图

> 产品结构：模式（Mode）× 方向（Direction）。模式是会话创建时选择的 Agent preset；方向是会话内可切换的编队 playbook。官方子智能体分栏和 Mission Deck 的职责不重复。

## 总览

| 里程碑 | 目标 | 状态 |
| --- | --- | --- |
| M0 | 独立项目、3 个模式、6 个方向定义（含席位配置）、生成器、方案 v0.4、编队 Demo | ✅ 已完成（0.9.0 起为 2 个模式：`swarm` / `swarm-pro`） |
| M1 | 方向运行时 + `swarm_form`/`/swarm` + 动态提示段 +「蜂群编队」面板 | ✅ M1-slim（核心已实测） |
| M1.5 | 侧栏/摘要视觉升级、数据口径修正、只读执行态聚合、席位归位（0.6.0） | ✅ 已做（0.6.0） |
| M1.5+ | 0.7.x A+B 图表升级：计划层图形化（SVG 阶段流/构成条/预算尺/闸门可视化）+ 已归位席位执行图表（容量条/归位点阵/执行卡/迷你时间线）；0.7.1 修复侧栏滚动 | ✅ 已发布（0.7.0 / 0.7.1） |
| 0.8.0 | 编队总览：全部后代 `agentNodes`（≤32）+ 编队网络 / Token 构成 / 舰队时间线 + 悬浮卡迷你编队图 + `swarm_form` 用户优先代码强制 + 评估报告 | ✅ 已发布 npm（2026-12-30，`v0.8.0`；publish run 52710652152） |
| 0.9.1 | 插件展示优化：本地化标题/描述（蜂群编队 / Swarm Formation）、详情单图预览（`docs/preview.svg`）、`./locale/*.json` 导出与 `locale` 打包、展示元数据 docs 守卫 | ✅ 已发布 npm（2026-12-31，`v0.9.1`；publish run 52903342102；`dist-tags.latest = 0.9.1`；GitHub Release `v0.9.1`；隔离 profile 中英文/浅深/390px 实拍验证） |
| 0.9.0 | 两档模式（移除 `swarm-lite`、`swarm` 分诊、pro 去固定人数下限）+ `swarm_form` 精简 + 会话成本面板（主理人/子代理 Token、缓存读、Host 容量 vs 模式预算）+ 交付回执（`swarm_receipt`）+ Aurora Command 视觉/折叠/单面板 in-flight 去重 + `publish.yml` 可见性轮询 + docs 守卫 | ✅ 已发布 npm（2026-12-31，`v0.9.0`；publish run 52899723730；`dist-tags.latest = 0.9.0`；GitHub Release `v0.9.0`；独立验收 verify-v09 PASS） |
| 0.10.0 | **Quiet Precision（静默精密）**：宿主表面 masthead、6 档字阶/3 字重（≥12px、无英文 eyebrow）、去渐变/去动效/无 violet-teal、Token 构成与时间线后置折叠、紧凑卡重做（340/300 ≤360 目标）、可复现视觉 harness（`scripts/visual/`）、preview.svg 重绘、设计稿归档（`demo/v0.10-quiet-precision/`） | ✅ 已发布 npm（2027-01-02，`v0.10.0`；publish run 53288897228；`dist-tags.latest = 0.10.0`；GitHub Release `v0.10.0`；verify-v10 PASS） |
| M2 | 强化专业实践、Mission Deck 可选联动、模型/写域策略展示 | 🟡 部分完成（0.6.0 + 0.7.0 + 0.8.0 + 0.9.0）：只读执行态聚合、席位归位、显式 `swarm_seat`、已归位席位执行图表、全部后代只读编队总览、主理人自报交付回执（`swarm_receipt`）与会话成本面板已做；模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、独立评审裁决账本/回执历史仍未做 |
| M3 | 自定义方向打磨、发布前体检 | 计划 |
| M4 | npm 发布、独立仓库、Show Your Plugins、升级 CI | 🟢 独立仓库与 npm 已发布（0.5.0–0.10.0）；Show Your Plugins 与 awesome-dsh-plugin PR 已提交；升级 CI 待做 |

## M0 — 模式包与编队设计

**交付**

- 独立目录 `dsh-swarm-preset`；
- 三个模式 preset：`swarm-lite` / `swarm` / `swarm-pro`，仍从标准预设生成（历史交付；**0.9.0 起为 `swarm` / `swarm-pro` 两模式**，`swarm-lite` 已移除，属不兼容变更）；
- `directions.json`：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答，含阵型、槽位、交付物、闸门、写域、席位级 model/effort/write、`leadGuidance`；
- 方案 v0.4、路线图、公开 README、MIT LICENSE；
- 编队 Demo：展示方向切换、阵型、计划槽位、闸门、写域、模型策略；**不展示名为“任务卡”的卡，不重复子智能体名单/状态**。

**验收**

- `node scripts/sync-standard.mjs --check` 通过；
- 三个模式在隔离 DSH 0.4.0-rc.1 profile 中可加载（历史；0.9.0 起为两模式）；
- `modes.json` 与三个 persona 的预算一致（历史；0.9.0 起为两个）；
- `directions.json` 可解析，六个方向都有阵型/闸门/写域/输出/leadGuidance，每个 role 都有 model/effort/write；
- Demo 不包含真实工作区内容。

## M1 — 方向运行时与蜂群编队（侧栏完整视图 + 悬浮摘要）

**目标**：让“方向”真正影响模型行为，而不只是展示。

**交付**

- `src/index.ts`：Host 插件
  - 每会话方向状态（插件自己的 journal，不写会话日志）；
  - `swarm_form(direction, note?)` 工具：返回方向 playbook（含席位级 model/effort/write），记录当前方向；M1-slim 通过 `AgentToolRegistry` 只对蜂群模式根会话可见；
  - `swarm_status()` 可选（M1-slim 未实现，状态由 `/swarm` 与 Remote 提供）；
  - `/swarm`（无参数显示状态）、`/swarm status`、`/swarm list`、`/swarm direction <id>`、`/swarm help` 命令；
  - 动态 `systemPrompt.section`：`usage` 段对 swarm 模式根会话始终注入，`direction` 段在有方向时注入 `leadGuidance` + 槽位/闸门/写域摘要；
  - 只读 Remote `swarm.formation(sessionId)`，返回模式、方向 playbook、可用方向/模式列表（计划槽位数由客户端计算）；子代理汇总人数 M1-slim 固定 `null`（不返回名字；0.6.0 已改为官方只读聚合，见下）。
- `src/client/`：
  - 注册右侧栏 `蜂群编队` tab（`sidebarRightTabs.register` + `sidebar.right.pane.tab`），作为完整视图；
  - 侧栏展示：模式 × 方向、模式预算/上限与验收要求、阵型阶段列与岗位节点、核心槽位、交付物、必须闸门、写域、模型策略、席位配置表；
  - 注册 `conversation.session.panel.section` 摘要（id `swarm-formation`，order 1100），只显示模式/方向、阵型一行、计划槽位数/模式预算/上限、关键闸门、验收要求与「打开编队」；
  - 打开侧栏的入口：摘要里的「打开编队」按钮（overlay 模式下同时关闭会话面板浮层）；`/swarm` 命令只打印状态/切换方向，不能打开侧栏；
  - 摘要隐藏非蜂群会话（加载中也不占位），侧栏显示“当前会话不是蜂群模式”；数据缺失显示错误/重试；不列子代理名字和状态；不写 Mission Deck；UI 不重复完整数据。
- 测试：方向选择/切换/恢复、动态提示段文本、模式识别、空数据/错误、隐藏逻辑、渲染 DOM、不写会话日志。
- 隔离 profile 安装验证。

**验收**

- 新建 `swarm` 会话，`/swarm direction research` 后，下一次模型步骤的系统提示包含 research playbook（可通过日志/轨迹断言）；
- 切换到 `review` 后下一次模型步骤的 `system/message` 包含新方向、不再包含旧方向；不需要重启；
- 右侧栏 `蜂群编队` 可以打开，完整展示阵型/岗位/闸门/写域/模型策略/席位配置；会话悬浮摘要的「打开编队」能打开它；
- 摘要不复制完整阵型图，不出现子代理名字/状态；
- `build` 方向显示互不重叠写域；`ops` 方向显示“批准前只读”；`pro` 显示强制独立复核/反方；
- 方向切换不撤销/重启已存在的子代理，UI 有提示；
- 官方子智能体分栏仍正常工作；本插件不输出任何子代理姓名或运行状态（0.6.0 起执行态只读聚合仅在席位旁显示已归位代理名，见下方 0.6.0 小节）；
- 失败时方向仍可从 `swarm_form` 工具返回值生效（降级路径）。

### M1-slim 实施状态（2026-12-29）

> 本节是 0.5.0 的 M1-slim 交付记录，保留历史实测结论；其中 `subagentCount: null`、不显示子代理名字等限制已在 0.6.0（M1.5）升级，见下方「0.6.0 — M1.5 展示与执行态聚合」。

已实现并验证的最小版本（不切桌面 profile、不发布 npm）：

- **Host**：`src/host/store.ts` 的每会话方向 journal（`<DSH_HOME>/swarm-formation`，0600，随机后缀临时文件 + rename；`DSH_HOME` 支持 `~` 展开）；`src/host/prompt.ts` 的 `swarm-formation:usage`（order 15000，蜂群根会话始终注入）与 `swarm-formation:direction`（order 15010，有方向时注入）；`src/host/tools.ts` 的 `swarm_form`（`host: 'independent'`，工具体按 preset/origin fail-closed）；`src/host/command.ts` 的 `/swarm`（无参数显示状态；拒绝非蜂群/子代理修改方向）；`src/host/remote.ts` 的只读 `formation(sessionId)`。
- **工具可见性**：`swarm_form` 通过 `AgentToolRegistry` 只对蜂群模式根会话可见；注册要求 `agents` 服务（不回落为全局注册），并监听 `agent/created`、`agent-preset/selected`、`agent/disposed` 与 `subagent/start` 同步可见性。
- **Client**：`dsh-swarm-formation` 右侧栏 tab（`蜂群编队`）与 `conversation.session.panel.section`（id `swarm-formation`，order 1100）摘要；侧栏/摘要含模式/方向、阵型阶段、计划槽位/预算/上限、**模式验收要求**（专业模式显示“强制独立验收 + 反方”）、闸门、交付物、写域、模型策略与席位表；摘要加载中和非蜂群会话隐藏；overlay 模式下「打开编队」会关闭浮层；Remote 快照进入渲染前做完整形状校验；Remote 挂载失败后轮询/重试可重新挂载。
- **测试**：`test/host.test.ts`（19）、`test/client-remote.test.ts`（4）、`test/apply.test.ts`（1，Host apply 工具可见性接线）、`test/dom/apply.test.tsx`（1，Client slot/tab 接线）、`test/dom/panel.test.tsx`（12，含会话切换隔离、刷新失败保留旧快照、2.5s 轮询/隐藏暂停、overlay 关闭、验收展示）、`test/docs.test.ts`（6，发布文档/README/截图/包元数据守卫）共 43 项通过；`pnpm typecheck`、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check` 通过。
- **隔离 profile 实测**（`DSH_HOME=/tmp/dsh-swarm-preset-test`，`--profile test`，`--patch` 加载 `dsh-llm-mock` 的测试 overlay）：
  - 模式选择器出现 `swarm-lite` / `swarm` / `swarm-pro`；（0.5–0.8 三模式时期历史实测；0.9.0 起为 `swarm` / `swarm-pro`）
  - 早期隔离运行验证了 `/swarm direction review` → 切到 `build` 后下一步的 `system/message` 只包含 build 编队（`/tmp/swarm-session2.jsonl`）；
  - 后续修复后的最终冒烟验证：蜂群会话的 `system/message` 含 usage 与 research 编队，工具列表 32 个且含 `swarm_form`（`/tmp/swarm-final-session.jsonl`）；标准模式会话无蜂群段，工具列表 31 个且不含 `swarm_form`（`/tmp/swarm-final-standard.jsonl`）；右侧栏显示 research 编队与“模式验收：建议独立验收”，会话悬浮摘要显示“验收：建议独立验收”；
  - 非蜂群会话的摘要 section 计算样式为 `display: none`；侧栏显示“当前会话不是蜂群模式”。
  - **注意**：`/tmp/swarm-standard-session.jsonl` 是工具可见性修复前的旧证据（标准会话曾含 `swarm_form`）；最终验收以 `/tmp/swarm-final-standard.jsonl` 与 `test/apply.test.ts` 为准。
- **0.6.0（M1.5）已完成**：子代理汇总人数与运行态（Remote 返回 `subagentCount`/`subagentRunning`/`runtimeCapacity`，来自官方公开数据源，目录不可用时诚实降级）、席位归位（名称约定 + 显式 `swarm_seat`）；不再固定返回 `subagentCount: null`。详见下一节。
- **尚未做**：`swarm_status()` 工具；输入框 dock、方向编辑器、Mission Deck 联动和 locale（M2/M3）；真实子代理/side 会话和重启恢复的端到端验证（目前为代码/单测/接线测试级）；真实模型调用 `swarm_form`（隔离实测用不会调用工具的 mock LLM）；`swarm_form` 降级路径的故障注入；fork/side 继承静态 persona 与历史的问题只记录为风险、未改。

## 0.6.0 — M1.5 展示与执行态聚合

**目标**：先把计划层的数据口径和视觉层级修正清楚，再接入 DSH 官方公开数据源，做轻量、只读的执行态聚合与席位归位；不重做官方子智能体分栏或 Mission Deck。

**交付**

- **数据口径**：六个方向共 30 个 role 新增全局唯一席位 `id`（规则 `^[a-z][a-z0-9-]{0,31}$`，如 `build-impl-a`、`review-logic`、`independent-answer-a`）；每个方向有 5 个**模板岗位**（可拆分/复用）；模式数字统一称为「派员预算 / 提示词上限」，不是硬并发；`swarm-lite`（上限 4）与 `swarm-pro`（至少 6）相对 5 个模板岗位的关系在面板中显式说明；闸门/验收改称「计划闸门（提示词约束，不阻断、不自动验收）」「模式验收要求」，不再暗示运行时强制。
- **M1.5 侧栏/摘要**：`蜂群编队 / 计划层` eyebrow；KPI 条（模板岗位/派员预算/提示词上限/验收）；编号阶段流 + 并行宽度 ×N + 读写（R/W）编码（文字 + 边框冗余）；席位矩阵（模型/强度/写域 + 模型分布摘要 + 建议配置）；约束块（计划闸门/模式要求/写域边界/交付物）；主理人指引折叠；数据来源与切换提示；悬浮摘要新增迷你阶段条、读写汇总、预算行/条、来源时间、切换提示；窄栏换行不横向滚动；字号/无障碍改进；保持加载/非蜂群/错误重试/overlay 行为。
- **M2 执行态聚合（只读）**：Remote `formation(sessionId)` 新增 `subagentCount`、`subagentRunning`、`runtimeCapacity {running, limit}`、`seatAssignments`（只含已归位到当前方向席位的直属子代理）、`runtimeCatalog: 'ok' | 'partial' | 'unavailable'`、`runtimeObservedAt`；数据来自 DSH 官方公开的 `ctx.subagents.listDescendants`、`ctx.agents.get(id).status`、`ctx.subagents.capacityOf`；`subagentCount` 含下级与已结束的 child，`subagentRunning` 只计真正在跑 turn 的代理（不是常驻内存）；目录不可用时诚实降级（不显示 0、不伪造）。
- **席位归位**：默认名称约定——主理人把 `subagent`/`subagent_fork` 的 `name` 设为席位 id（如 `build-impl-a`）；新增 root-only 工具 `swarm_seat(seat, agent)` 显式登记（仅蜂群根会话可见，工具体二次校验；绑定存 `<stem>.seats.json`，0600 原子写）；显式登记优先于同名约定。UI 只在席位旁显示已归位代理名（标“命名归位/登记归位”），不列未归位名单、不做阶段进度/完成度/百分比、不提供 Stop/控制、不读私有日志、不依赖 `dsh-context`（只文字引导看官方子智能体与 `dsh-context` 编队）。
- **提示词与文档**：方向提示段包含席位 id 与命名/登记约定；usage 段说明计划闸门/席位是提示词要求；README（中英）、PLAN、PUBLISHING、ROADMAP、CHANGELOG 同步到 0.6.0。

**验收**

- `npx vitest run test/docs.test.ts` 通过，`package.json` 版本（0.6.0）与 CHANGELOG 最新标题一致；
- 发布门禁 `pnpm typecheck`、`pnpm test`、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check`、`npm pack --dry-run` 全部通过（测试数量与打包文件数**以实际门禁输出为准**，不在文档写死）；
- 30 个 role 的席位 id 全局唯一且符合命名规则；面板明确 5 个模板岗位与预算/上限的关系；
- 执行态在目录可用/部分可用/不可用时分别返回 `ok`/`partial`/`unavailable` 并诚实降级；不出现未归位名单、阶段进度或完成度；
- 仍未端到端验证：真实模型调用 `swarm_form` / `swarm_seat`、side 会话、重启恢复、降级故障注入；`dsh-context` 深链未实现（仅文字引导），继续在 M2/M3 跟踪。

> **状态**：0.6.0 已完成本地门禁（typecheck、79/79 测试、build、check-build、sync-standard、pack 47 文件）并通过 `v0.6.0` tag 触发 `publish.yml` 发布为 npm `0.6.0`（publish run 52665585141；release 事件 run 52665991813 幂等跳过）。隔离 profile 安装与启动冒烟已做（3 个 preset + Host 行进入配置、client bundle 匹配），真实模型调用 `swarm_form` / `swarm_seat` 与 side/重启恢复的端到端仍未执行，不在此宣称通过。

> 本节是 0.6.0 的交付记录，保留历史实测结论；其中「只显示已归位代理名、不列未归位名单」的边界已在 0.8.0 升级为「只读展示全部后代（≤32，含未归位/嵌套/机动）」，见下方「0.8.0 — 编队总览（agentNodes）」。

## 0.7.0 — A+B 图表升级

**目标**：把计划层（仅用现有 `directions.json` / `modes.json` / 会话 journal 数据）从文字/表格升级为图形化；在 0.6.0 的只读聚合与席位归位基础上，只为**已归位席位**（≤5，不列未归位名单）增加轻量执行图表。数据只来自 DSH 官方公开服务/投影，不读私有日志、不依赖 `dsh-context`；仍不做阶段进度/完成度、不提供 Stop/控制、不重做官方子智能体分栏或 Mission Deck。

**交付**

- **A 计划层图形化**：
  - SVG 阶段流：宽布局横向阶段列（编号 `01`/`02`、阶段名、`×N` 并行宽度、席位节点）+ 阶段间连线/扇出分支/汇流；窄布局按容器宽度切换为竖向轨道卡片，不横向滚动；节点保留 R/W 编码（W 写域实线/斜纹 + 文字，R 只读虚线 + 文字）与已归位/未归位显示；`role="img"` 完整 `aria-label`；
  - 读写构成条（W/R/other 堆叠条 + 数值/百分比图例）；
  - 模型分布条（主模型/独立模型/轻量/其他：堆叠条 + 数量/百分比，「其他」保留原模型名）；
  - 计划 vs 预算尺（0..max 轨道、常规/复杂区间带、计划/模板席位标记；lite 溢出与 pro 低于下限给中性提示；保留原预算口径说明）；
  - 约束/闸门可视化：约束总览四格（闸门/验收/写域/交付 + 小图形）；计划闸门 `GateRail`（G1/G2… + 琥珀菱形 + 文本，不显示通过/阻断/归属）；模式要求 `VerificationMeter`（可选=1/建议=2/强制=3，是要求强度而非进度）；写域边界与交付物保留。明确口径：闸门无阶段/席位归属，不映射阶段流，不显示通过状态。
- **B 已归位席位执行图表**：
  - Remote `formation()` 新增可选 `seatRuntime: SeatRuntime[]`（只含已归位席位，≤5）：`seatId`/`agentId`/`agentName`、`running`(bool|null)、`live`(bool|null)、`tokens`、`steps`、`turns`、`durationMs`、`createdAt`(epoch ms)、`lastTurnEndedAt`、`lastTurnCompleted`、`activeSince`(epoch ms)、`model`/`provider`/`effort`、`inherited`、`inheritedEventCount`、`timelineEnd`；
  - 数据源：官方 `sessionProjections`（`tokenUsage`/`sessionStats`/`subagentTiming`/`modelSelection`；`getProjections`/`getProjectionsFromCache`）、`sessions.get`/`sessionQuery.filterSessions`（headers）、`agents.get().status`（running）、根 `subagentCatalog` 投影（`createdAt` 回退），必要时 `sessionQuery.observeSession(id, { projectionMode: 'none' })` 回退；只对已归位席位读取；服务/投影缺失逐字段 `null`，不伪造 `0`；fork 子代理 `tokenUsage`/`sessionStats` 含继承历史，`inherited=true` 时 UI 标「继承上下文」，timeline 仍从子代 `createdAt` 开始；
  - UI：容量条（running/limit + 运行中指示）、归位点阵（x/y 模板席）、席位执行卡（状态 running/未运行/状态未知；token 条相对已归位席最大值 + 数值；回合/步骤；最近活动：本轮开始/最近回合结束/—；当前/下一模型；继承徽章；来源命名归位/登记归位）、迷你派员时间线（`createdAt → lastTurnEndedAt`，running 时 → 观测时间；无结束仅起点；固定口径句；不伪造结束时间）、降级说明（catalog unavailable/partial、agents 缺失、投影缺失、旧 Host 无 `seatRuntime`）；
  - 摘要新增一行迷你执行概览（并发条 + 归位点阵；无名字/token/时间线；unavailable 隐藏）；
  - 兼容：旧 Host 快照无 `seatRuntime` 时不渲染席位卡/时间线；旧聚合 KPI/降级保持。
- **测试与文档**：新增 A 图形、B 采集/降级/渲染、摘要迷你执行行与旧 Host 兼容测试（测试数量以实际 `pnpm test` 输出为准）；截图由维护者用 0.7.0 组件 + 固定样例重新渲染；README（中英）、PLAN、PUBLISHING、ROADMAP、CHANGELOG 同步到 0.7.0。

**验收**

- `npx vitest run test/docs.test.ts` 通过，`package.json` 版本（0.7.0）与 CHANGELOG 最新标题一致；
- 发布门禁 `pnpm typecheck`、`pnpm test`、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check`、`npm pack --dry-run` 全部通过（测试数量与打包文件数**以实际门禁输出为准**，不在文档写死）；
- A：阶段流在宽/窄容器下均不横向滚动、按容器宽度切换布局；读写/模型条与预算尺数值/百分比/区间正确；R/W 同时有文字与实线/虚线/斜纹冗余；SVG 有 `role="img"` 与完整 `aria-label`；闸门不显示通过/阻断/归属、不映射阶段流；`VerificationMeter` 为 1/2/3 要求强度而非进度；
- B：只出现已归位席（≤5），不列未归位名单；仅读官方服务/投影，缺失字段为 `null` 并显示 `—`/降级说明而不伪造 `0`；fork 显示「继承上下文」且时间线从子代 `createdAt` 起；无结束时间不补造；旧 Host 无 `seatRuntime` 时不渲染席位卡/时间线，旧聚合 KPI/降级保持；
- 仍不显示阶段进度/完成度、不提供 Stop/控制、不读私有日志、不依赖 `dsh-context`；M2 其余项（模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、pro 证据表/额外 gate）未做；
- **仍未验证**：真实模型 E2E（真实子代理的 tokens/turns/timeline 采集与 fork 继承呈现）、真实带投影 Host 的端到端、降级故障注入、自动化无障碍/对比度（axe）审计。

> **状态**：0.7.0 已完成本地门禁（150/150 测试、build/check-build/sync-standard、pack 62 文件、隔离 profile 安装与启动冒烟）并通过 `v0.7.0` tag 触发 `publish.yml` 发布为 npm `0.7.0`（publish run 52681455634；GitHub Release 触发的 run 52681809613 幂等跳过；`dist-tags.latest = 0.7.0`）；GitHub Release `v0.7.0` 已创建。真实模型 E2E 与降级故障注入仍未执行，不在此宣称通过。

> 本节是 0.7.0 的交付记录，保留历史实测结论；其中「只出现已归位席（≤5），不列未归位名单」的边界已在 0.8.0 升级为「只读展示全部后代（≤32，含未归位/嵌套/机动）」，同时保留已归位席执行图表，见下方「0.8.0 — 编队总览（agentNodes）」。

## 0.8.0 — 编队总览（agentNodes）

**目标**：把只看「已归位席」的轻量执行态扩展为**全部真实后代的只读编队总览**：主理人 → 阶段 → 席位 → agent 网络、Token 构成、舰队时间线与悬浮卡迷你编队图；同时把用户 `/swarm direction` 的优先级从提示词约定升级为代码强制。仍是只读揭示层，不是编排引擎：无阶段进度/完成度、无 Stop/控制、不直接读私有日志、不依赖 `dsh-context`；计划闸门与模式验收仍是提示词层。

**交付**

- **Host `agentNodes` 契约（`MAX_AGENT_NODES = 32`）**：全部真实后代（已归位/未归位/嵌套）按目录顺序输出；字段 `agentId`、`agentName`、`parentId`、`depth`、`seatId`、`seatSource`、`running`、`live`、`tokens`、`steps`、`turns`、`durationMs`、`createdAt`、`lastTurnEndedAt`、`lastTurnCompleted`、`activeSince`、`model`、`provider`、`effort`、`inherited`、`inheritedEventCount`、`timelineEnd`。来源：官方 `subagents.listDescendants` + `agents.get` + `sessionProjections`（`tokenUsage`/`sessionStats`/`subagentTiming`/`modelSelection`）+ `sessions.get`/`sessionQuery.filterSessions` + 根 `subagentCatalog`（`createdAt` 回退）。身份回退 `name → label → path → 固定占位「未命名成员」`（原始 agent/session id 不进显示文本/aria）；无 id 行跳过但仍计入 `subagentCount`。
- **选择与截断**：超过 32 时按「已归位席 + 祖先链 → 运行中 + 祖先链 → 目录顺序（连同仍在额度内的祖先）」选择，输出保持目录顺序；`subagentCount > agentNodes.length` 仅表示「另有 N 个未入图」，`agentNodes.length === 32` 才是上限信号；无方向或目录不可用时省略 `agentNodes`。
- **深读护栏与 external**：只有已归位且非 external 的席位允许 `observeSession` 深读；未归位节点只读 headers + 零 I/O 投影缓存；与 `seatRuntime` 同一趟 `collectAgentRuntime`。`mode: 'external'` 行 `running`/`live`/用量/时间为 `null` → 状态未知，不显示为空闲/已结束；不新增 `mode` 字段。
- **Client 编队总览**：`FormationNetwork`（宽 ≥560px 阶段列 / 窄版轨道卡；主理人 → 阶段 → 席位 → agent；已归位/未归位/嵌套/机动；运行中/未运行/状态未知/未归位；Token、模型/强度、继承、归位来源、父子连线；孤儿/自指/成环回退主理人或机动并说明）、`TokenShareBar`（已归位/机动 + 运行中；已知合计；未知不计入合计、不按 0；继承重复警告；非成本结论）、`FleetTimeline`（共享轴、无终点仅起点、缺 `createdAt`/观测时间不补造、非进度）、`MiniFormationGraph`（主理人 chip、阶段点阵、图例、≤4 成员 chip、4 个 KPI 徽章、Token 口径）。
- **侧栏信息层级收束**：header → 编队总览 → 计划 KPI → 约束与交付 → 默认折叠的「计划层详情：阵型 / 席位 / 预算」→ 有 `agentNodes` 时默认折叠的「已归位席位执行明细（旧聚合）」/ 旧 Host 直接可见 → 脚注区（主理人指引、切换提示、边界句、可折叠数据来源与口径）；eyebrow 改为 `蜂群编队 / 编队与执行`。
- **悬浮卡**：迷你编队图 + 预算行（含 lite/pro 提示）+ 闸门/验收 chips +「打开编队」；旧 Host 用旧迷你执行行；meta 仅读屏可见；控制 340px 宽内容高度 ≤~360px。
- **对比度修复**：`tokens.ts` 新增文本专用 `textGreen`/`textAmber`/`textAccent`/`textFaint`（`color-mix(55% 语义色, 45% label-primary)`）并替换 19 处文本色用法（填充/点/条保持原 `COLORS.*`）；实现方核验真实浅色主题文本对比约 4.8–7.4:1、深色 ≥8.7:1，浅色回退 AA（faint ≈5.3:1、muted ≈6.1:1）；仍无自动化 axe 审计。
- **用户优先代码强制**：`FormationStore.writeFromTool` 在同一个 per-session 队列任务内完成读 → 用户来源判断 → 写；`swarm_form` 对不同的用户方向拒绝并提示 `/swarm direction`（journal 不动），同方向确认并保持 `source: 'user'`；工具结果新增 `source`/`effect`；`usagePrompt`/`directionPrompt` 与工具描述同步。
- **测试**：`agentNodes` 选择/优先级/截断/顺序、祖先链、深读白名单、external、name/label/path 回退、无方向/目录不可用省略、严格解析（32 可行、非法拒绝）、`writeFromTool`（拒绝/确认/排队竞争/后续用户写入）、编队网络/Token 构成/时间线/迷你卡渲染与回退、侧栏顺序与折叠结构。
- **文档与截图**：README（中英）、CHANGELOG、ROADMAP、PLAN、PUBLISHING、demo README、`screenshots.json`；v0.8.0 组件 + 固定 `agentNodes` 样例重渲 `sidebar-formation.png`、`sidebar-narrow.png`、`session-panel-summary.png`、新增 `formation-overview.png`；`demo/v0.8-formation-graph-mock.html` 与设计规范作为设计参考；评估报告 `docs/reports/swarm-mode-report.html`。

**验收**

- Host/Client 测试：`pnpm test` 全过（数量以实际输出为准）；`pnpm typecheck` 通过；
- `formation(sessionId)` 在 fixture 下返回与 `seatAssignments`/`seatRuntime` 一致的 `agentNodes`；超 32 时选择优先级与截断语义符合上述规则；旧 Host/无方向/目录不可用不显示 0、不猜测成员；
- 截图与 DOM 实测：720px 侧栏与 420px 窄侧栏 `scrollWidth <= clientWidth`、无横向溢出元素；340px 悬浮卡内容高度 ≤~360px；PNG 有效；测量日志见 `/tmp/swarm-report-work/integrate/RENDER.md`；
- 门禁：`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check`、`npm pack --dry-run`、`git diff --check`、`npx vitest run test/docs.test.ts` 全过（测试数、包体大小、pack 文件数以实际输出为准）；
- 仍不显示阶段进度/完成度、不提供 Stop/控制、不直接读私有日志、不依赖 `dsh-context`；闸门/验收仍是提示词层。

**状态**：✅ **已发布 npm**（2026-12-30）。`v0.8.0` tag 已推送，`publish.yml` run `52710652152` 成功，npm 于 08:23:24Z 放行（`dist-tags.latest = 0.8.0`）；GitHub Release `v0.8.0` 已创建，release 事件 run `52710990647` 因暂存版本 E409 按已发布处理；并已从 npm 安装到维护者本机桌面 profile（0.8.0）。真实模型 E2E、真实 DSH 外壳内 UI 点击、axe/读屏、tokenizer 精确 token、对照试验、32 节点满载视觉与深色真实主题均未验证。

## 0.9.0 — 两档模式、成本面板、交付回执与 Aurora

**目标**：把模式收敛为两档并按任务分诊（不再凑固定人数），让「花多少 Token / 还差什么验收」进入同一只读视图，并升级视觉；同时修复 0.8.0 发布工作流把 `E409` 当成功的假绿。

**交付**

- **两档模式与分诊**：移除 `swarm-lite`（`modes.json`、`personas/`、`cordis.patch.yml`、`SWARM_PRESETS`、UI/测试/文档）；`swarm` 增加直接/小协作（1–2，上限 4）/实质 4–6/复杂 6–10（上限 12）分诊；`swarm-pro` 改为 6–8 / 8–12 / 上限 16，去掉「至少 6 / 补至 6」下限措辞，明确不为凑数；面板预算提示改为中性观察。**不兼容**：旧 `swarm-lite` 会话在新 DSH 进程恢复报 `Unknown agent preset: swarm-lite`（无 fallback/隐藏 preset/自动迁移；历史可只读打开；空白会话回退 Host 默认；`isSwarmPreset('swarm-lite') === false`）；`selectedDefault` 为 `swarm-lite` 的 profile 须改为 `swarm`。本机扫描 1,101 个会话 header，`swarm-lite` 为 0；桌面 `selectedDefault: swarm`。
- **`swarm_form` 精简**：返回 `{ok, source, direction{id,name,description,formation}, updatedAt, note, effect, playbook}`；完整 playbook 由下一轮提示段注入；用户优先/原子写不变。`usagePrompt` 增加一行回执要求，中文/英文 831/844 字符（旧 742/770；断言 ≤1200），`directionPrompt` ≤875。
- **成本字段与面板**：快照新增 `leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens`（与 `agentNodes` 同出现规则；根 `tokenUsage` 仅 live 投影、缺失 `null`；子代理缓存读任一未知即 `null`）；会话成本面板展示总 Token（主理人+已知子代理）、拆分、四桶、缓存读环、Host 容量 vs 模式预算仪表；口径「四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费」。
- **交付回执**：root-only `swarm_receipt(summary, acceptance, verification?, gaps?)` → `<stem>.receipt.json`（`0600` 原子写、每会话队列、只留最新）；快照 `receipt` 可选可空且严格校验；`ReceiptCard` 三态（✓/◐/○）+ 证据 + 独立验证/未验证项 + 缺口 + 常显「主理人自报 + 证据 · 非自动验收」；`receipt: null` 空态不显示 0/0；旧 Host 无字段不渲染回执区；hero 验收覆盖与回执同源。
- **Aurora Command 与交互**：Hero、深空极光、实色文字、fill/ink 分离、运行光环/激活连线、reduced-motion、`:focus-visible`、≥11px、720/420/300–360 布局；网络 >6 机动根成员折叠前 6、时间线 >8 行折叠前 8（原生 button + `aria-expanded`/`aria-controls`，可读列表完整，轮询不重置）；每面板 in-flight 去重轮询（2.5s tick 在上次未返回时跳过；不做跨面板共享）；新模块 `src/client/formation/{theme,HeroBand,CostConsole,costModel,ReceiptCard,receiptModel}`，旧大文件保持原位。
- **发布工作流**：`publish.yml` 在 publish 成功或 E409/已 staged/已 published 冲突后轮询 `npm view`（默认 40×15s，`VERIFY_ATTEMPTS`/`VERIFY_INTERVAL` 可覆盖）；超时 `::error::`+exit 1；非冲突错误原样失败；保持 OIDC 与其余步骤不变。
- **文档与截图**：README 中英、CHANGELOG、ROADMAP、PLAN、PUBLISHING、demo README、报告横幅、`screenshots.json`、`test/docs.test.ts` 守卫；`demo/v0.9-visual-mock.html` 作为设计参考；8 张组件图重渲（12:08，基于 12:05 源码）；`mode-selector.png` 由 0.9.0 隔离 profile（npm 0.9.0）实拍替换（820×1076，内置模式 + 蜂群模式 + 蜂群 · 专业模式，无轻量档）。

**验收（已完成，2026-12-31）**

- Host/Client 测试、`docs.test.ts` 守卫、typecheck、build、check-build、sync-standard 全过：`pnpm test` 10 files / 272 tests、`docs.test` 22/22、build `lib/index.js` 90.36 kB / `lib/client.js` 465.26 kB、pack 85 files / 15.3 MB / 17.3 MB 等（详见 CHANGELOG Verification 与 `docs/reports/v0.9.0-delivery.md` §4）；
- `publish.yml` 语法与模拟场景（已发布跳过 / publish 后传播 / E409 后传播 / E409 超时失败 / 非冲突失败）通过（见 `PUBLISH-FIX.md`）；真实发布 run `52899723730` 在 18/40 次轮询见可见后成功；
- 截图重渲（8 张 12:08 + `mode-selector.png` 0.9.0 隔离 profile 实拍）、溢出/字号/动画与对比度实测、独立验收记录：**verify-v09 PASS**（两轮 4 个 P1 修复后；对比度 0 低、32 节点实测见 CHANGELOG Verification）；
- 两档模式、成本/回执、旧 Host 降级与不兼容升级说明在 README/CHANGELOG/PLAN/PUBLISHING 一致。

**状态**：✅ **已发布 npm**（2026-12-31）。`v0.9.0` tag（commit `1bb7419`）已推送；publish run `52899723730` 成功（5m10s；可见性轮询 `verified on attempt 18/40`）；`npm view` = 0.9.0 / `dist-tags.latest = 0.9.0` / `readmeFilename = README.md`；published tarball `dist.shasum = c0789094…`；GitHub Release `v0.9.0` 已创建（04:19Z）；release 事件 run `52900428708` 因已发布跳过（42s）；本机桌面 profile 已升级到 npm 0.9.0。独立验收 verify-v09 第三轮 PASS（两轮 4 个 P1 修复后；对比度 0 低、10 files / 272 tests）。仍待：隔离 profile 实机点击与 `mode-selector.png` 实拍。

## 0.10.0 — Quiet Precision（已发布 2027-01-02）

**目标**：把「太浮夸」的 Aurora Command 收敛为宿主原生的 Quiet Precision：宿主表面 masthead（短 accent 基线、中文 eyebrow `蜂群编队 / 编队与执行`）、6 档字阶（12/13/14/16/20/28）+ 3 字重（400/500/600）、≥12px、无英文 eyebrow、无渐变/无 keyframes 动效/无 violet-teal、绿只表运行中、回执墨/琥珀/红三态；时间线与 Token 构成后移至折叠「运行明细」；计划 KPI 与约束合并；紧凑卡 340/300 ≤360（达成：裸 309.7 / 349.7、含壳 371.7 / 411.7）；`docs/preview.svg` 重绘为 QP 线稿；设计稿归档到 `demo/v0.10-quiet-precision/`。

**交付（已完成）**：`src/client/typography.ts` + `theme.tsx`/`tokens.ts` 共享层；HeroBand/CostConsole/ReceiptCard/FormationGraph/FormationPanel/PlanCharts/ExecutionCharts 改造（由组件实现者落盘）；`scripts/visual/` 可复现截图/布局/对比度 harness；`docs/preview.svg` + `docs/DETAIL*.md` + `locale/*.json`；`demo/v0.10-quiet-precision/`；README/zh、CHANGELOG、PLAN、PUBLISHING、本文件。

**状态**：✅ **已发布 npm（2027-01-02，`v0.10.0`）**——tag `v0.10.0`（commit `4004efd`）；publish run `53288897228`（3m46s，可见性 attempt 12/40）；`dist-tags.latest = 0.10.0`；published tarball `dist.shasum = 81c172c0…`（105 files / 14,952,763 B）；GitHub Release `v0.10.0`；release 事件 run `53289363000` 跳过（54s）；维护者桌面 profile 已升级 0.10.0 并 recompose；独立验收 verify-v10 **PASS**（无 P1；4 项 P2 文档/微文案，不阻塞；证据 `/tmp/swarm-v10/verify-v10/ACCEPTANCE.md`）。组件/测试 11 files / 327 tests 绿；`typecheck`/`build`/`check-build`/`sync --check`/`docs.test` 28/28/`git diff --check` 全绿；最终 harness 20 场景 **全部通过冻结高度/契约矩阵**（720/6 整页 2500≤2800、首屏 1661.1≤1750；420/6 3790≤4600、首屏 2620≤3000；32@420 3750≤5800；32@720 2500 报告；卡 340 裸 309.7/壳 371.7、300 裸 349.7/壳 411.7；空回执 328.9/390.9；对比度 0 处 <4.5；0 动画/渐变/阴影/溢出）；13 张 harness 截图 + `mode-selector.png` 已写入 `docs/screenshots/`。**高度通过方式**：默认折叠 `机动 / 未归位` 组与 `运行明细`（外层组打开显示前 6 个机动根 + 内层「展开其余 22 个机动成员」控件；全部展开 30 人时页面 6278px；计划与约束常显）。数字与截图清单见 CHANGELOG Verification 与 `docs/reports/v0.10.0-delivery.md`。

## M2 — 专业实践增强（部分完成）

**状态（0.9.0）**：🟡 部分完成。已做：只读执行态聚合、席位归位（名称约定）、显式 `swarm_seat` 工具、已归位席位执行图表（0.7.0）、全部后代只读编队总览（`agentNodes`，0.8.0）、主理人自报交付回执（`swarm_receipt` + 回执卡，0.9.0）、会话成本面板（主理人+子代理 Token / 缓存读 / Host 容量 vs 模式预算，0.9.0）；未做：模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、独立评审裁决账本/回执历史、pro 独立证据表/额外 gate、方向自定义。

**交付**

- [x] 只读执行态聚合（`subagentCount`/`subagentRunning`/`runtimeCapacity`/`seatAssignments`/`runtimeCatalog`/`runtimeObservedAt`，来自官方公开数据源；目录不可用时诚实降级）— 0.6.0；
- [x] 席位归位与显式 `swarm_seat` 工具（名称约定 + 登记，显式优先；`<stem>.seats.json`，0600 原子写）— 0.6.0；
- [x] 已归位席位执行图表（`seatRuntime`：容量条、归位点阵、执行卡、迷你派员时间线、摘要迷你执行行；只读官方投影；缺失逐字段 `null`；fork 继承标注）— 0.7.0；
- [x] 全部后代只读编队总览（`agentNodes` ≤32、编队网络、Token 构成、舰队时间线、迷你编队图、旧 Host 回退；只读官方目录/投影；external 未知；选择优先级与截断提示）— 0.8.0；
- [x] 交付回执（root-only `swarm_receipt` → `<stem>.receipt.json`、快照 `receipt`、三态回执卡/回执行、空态与旧 Host 降级；主理人自报 + 证据、非自动验收）— 0.9.0；
- [x] 会话成本面板（`leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens`、总 Token = 主理人 + 已知子代理、四桶/缓存读环、Host 容量 vs 模式预算、非计费口径与降级）— 0.9.0；
- [x] 两档模式与分诊（移除 `swarm-lite`、`swarm` 分诊、`swarm-pro` 去固定人数下限、升级/不兼容说明）— 0.9.0；
- [ ] 模型策略建议接入 brief 生成/导出（读取 `modelPolicy`，不硬编码 provider）；
- [ ] 写域冲突提示（基于 formation 计划槽位；不假装运行时锁）；
- [ ] 若 Mission Deck 可用，面板提供只读入口/摘要（可选），不写它的 journal；
- [x] 回执要求「独立验证/未验证项」与缺口清单（0.9.0，主理人自报）；
- [ ] 专业模式额外 gate：独立复核 + 反方视角 + 独立证据表/评审裁决账本（回执不是自动裁决）；
- [ ] 方向自定义（文件级）文档与校验（M3 计划）。

**验收**

- 六个方向都能在 `swarm` / `swarm-pro` 下工作（0.8.0 及以前为轻量/标准/专业三档）；
- 专业模式的闸门和模式徽标正确显示；
- 任务舱安装/卸载时蜂群编队面板不报错；
- 写域冲突在表单/声明阶段能被发现（不是运行时拦截）。

> 0.6.0 完成了执行态聚合与席位归位，0.7.0 完成了已归位席位执行图表，0.8.0 完成了全部后代只读编队总览，0.9.0 完成了主理人自报回执、会话成本面板与两档模式；以上 M2 整体验收待其余项完成后逐项核对，不在 0.8.0/0.9.0 宣称全部通过。

## M3 — 自定义方向与发布前打磨

**交付**

- 校验自定义方向（重复 id、缺字段、未知角色、非法预算）；错误可操作；
- 评估设置页/命令创建自定义方向；若 DSH 限制动态 preset 写入，明确保留文件级方案；
- 发布元数据、截图、英文 README、升级/兼容 CI；
- `sync-standard.mjs --check` + 隔离安装冒烟。

## M4 — 发布

- [x] 发布准备：英文 `README.md` + 中文 `docs/README.zh.md`、真实截图、同系列插件短链、`icon.svg`、`CHANGELOG.md`、`docs/PUBLISHING.md`、可发布 `package.json`、CI/publish 工作流；
- [x] 独立 GitHub 仓库 `Jiyr0119/dsh-swarm-preset`（已创建并推送 `main`，CI 通过）；
- [x] npm 发布 `@jiyr0119/dsh-swarm-preset`：0.5.0 首次手动发布；0.5.1 首个带 provenance 的 GitHub Actions Trusted Publishing 发布；0.5.2 文档修正补丁同样由流水线发布成功；
- [x] 在隔离 DSH profile 与本机桌面 profile 安装 npm 版本 0.5.2（桌面保留本地 legacy 旧模式用于对比）；
- [x] 0.6.0 发布：由 `v0.6.0` tag 触发 `publish.yml`（run 52665585141）发布 npm `0.6.0`；`dist-tags.latest = 0.6.0`、`readmeFilename = README.md`，GitHub Release `v0.6.0` 已创建（release 事件 run 52665991813 幂等跳过）；
- [x] 0.7.0 发布：`v0.7.0` tag 触发 `publish.yml`（run 52681455634）发布 npm `0.7.0`；`dist-tags.latest = 0.7.0`、`readmeFilename = README.md`，GitHub Release `v0.7.0` 已创建（release 事件 run 52681809613 幂等跳过）；
- [x] 0.8.0 发布：`v0.8.0` tag 触发 `publish.yml`（run 52710652152），npm 0.8.0 已放行并成为 `dist-tags.latest`；GitHub Release `v0.8.0` 已创建；已安装本机桌面 profile（2026-12-30）；
- [x] 0.9.0 发布：`v0.9.0` tag（commit `1bb7419`）触发 `publish.yml`（run `52899723730`，成功 5m10s，可见性 `verified on attempt 18/40`）；`npm view` = `0.9.0`、`dist-tags.latest = 0.9.0`、`readmeFilename = README.md`；published tarball `dist.shasum = c0789094…`；GitHub Release `v0.9.0` 已创建（04:19Z）；release 事件 run `52900428708` 跳过成功；本机桌面 profile 已升级到 npm 0.9.0（`spec "0.9.0"`、`lib/index.js` 含 `swarm_receipt`）；隔离 profile 实机点击与 `mode-selector.png` 实拍待补。
- [x] Show Your Plugins（强调“模式 × 方向”，不提“任务卡”）：https://github.com/deepseek-ai/deepseek-harness/discussions/16945 ；
- [x] awesome-dsh-plugin 收录 PR：https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27985（已提交，CI 通过，待维护者评审）；
- [ ] 升级指南：DSH 0.5 被 `engines.dsh` 拒绝，先 sync 再发版。

## 暂不承诺

- 同一会话内热切换模式（DSH 锁定 preset；方向可以动态切换）。
- 把派员数字变成运行时硬限制（当前是 persona 预算/提示词上限；Host 设置仍是硬容量）。
- 运行时强制计划闸门或自动验收（计划闸门与模式验收要求是提示词约束，不阻断、不自动验收）。
- 阶段进度/完成度百分比，或 Stop/控制（执行态只读聚合；实时成员与停止仍归官方子智能体分栏）。
- 承诺 32 之外的全量成员、低于轮询周期的实时刷新，或把「另有 N 个未入图」解释为精确截断；编队总览只读展示全部真实后代（≤32，含未归位/嵌套/机动），`seatRuntime` 与已归位图表仍只覆盖已归位席（≤5）。
- 直接读取私有日志；执行数据仅来自官方公开服务/投影（官方目录遍历在冷分支上可能内部观察会话；插件自身深读仅限已归位且非 external 的席位）。tokens/steps/turns/duration 为会话累计（fork 含继承历史、父子可能重复，非计费、非成本结论），不是阶段进度或完成度。
- 依赖或内嵌 `dsh-context`，或提供编队深链（只文字引导看官方子智能体与 `dsh-context` 编队）。
- 自动创建/取消子代理；编排仍由 DSH Agent Team/subagent 完成。
- 自动判定交付回执（`swarm_receipt` 是主理人自报+证据，覆盖 ≠ 通过；插件不验证证据、不阻断交付、不自动验收）。
- 把成本/Token 数字当作计费账单（四桶合计、含缓存读、fork 可能重复、子代理侧在 32 上限/未知时可能不完整；非计费）。
- 保留 `swarm-lite` 或让旧 `swarm-lite` 会话自动恢复/迁移（0.9.0 起无 fallback、无隐藏 preset；旧会话需新建，或留在 0.8.x / 保留兼容 preset 行）。
- 强制把蜂群设为默认 preset；由用户选择。
