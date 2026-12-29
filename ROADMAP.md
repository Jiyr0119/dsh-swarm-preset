# Swarm Mode / 蜂群编队 路线图

> 产品结构：模式（Mode）× 方向（Direction）。模式是会话创建时选择的 Agent preset；方向是会话内可切换的编队 playbook。官方子智能体分栏和 Mission Deck 的职责不重复。

## 总览

| 里程碑 | 目标 | 状态 |
| --- | --- | --- |
| M0 | 独立项目、3 个模式、6 个方向定义（含席位配置）、生成器、方案 v0.4、编队 Demo | ✅ 本轮 |
| M1 | 方向运行时 + `swarm_form`/`/swarm` + 动态提示段 +「蜂群编队」面板 | ✅ M1-slim（核心已实测） |
| M2 | 强化专业实践、Mission Deck 可选联动、模型/写域策略展示 | 计划 |
| M3 | 自定义方向打磨、发布前体检 | 计划 |
| M4 | npm 发布、独立仓库、Show Your Plugins、升级 CI | 计划 |

## M0 — 模式包与编队设计

**交付**

- 独立目录 `dsh-swarm-preset`；
- 三个模式 preset：`swarm-lite` / `swarm` / `swarm-pro`，仍从标准预设生成；
- `directions.json`：研究取证 / 工程交付 / 审查审计 / 排障应急 / 方案决策 / 独立作答，含阵型、槽位、交付物、闸门、写域、席位级 model/effort/write、`leadGuidance`；
- 方案 v0.4、路线图、公开 README、MIT LICENSE；
- 编队 Demo：展示方向切换、阵型、计划槽位、闸门、写域、模型策略；**不展示名为“任务卡”的卡，不重复子智能体名单/状态**。

**验收**

- `node scripts/sync-standard.mjs --check` 通过；
- 三个模式在隔离 DSH 0.4.0-rc.1 profile 中可加载；
- `modes.json` 与三个 persona 的预算一致；
- `directions.json` 可解析，六个方向都有阵型/闸门/写域/输出/leadGuidance，每个 role 都有 model/effort/write；
- Demo 不包含真实工作区内容。

## M1 — 方向运行时与蜂群编队（侧栏完整视图 + 悬浮摘要）

**目标**：让“方向”真正影响模型行为，而不只是展示。

**交付**

- `src/index.ts`：Host 插件
  - 每会话方向状态（插件自己的 journal，不写会话日志）；
  - `swarm_form(direction, note?)` 工具：返回方向 playbook（含席位级 model/effort/write），记录当前方向；
  - `swarm_status()` 可选；
  - `/swarm` 与 `/swarm direction <id>` 命令；
  - 动态 `systemPrompt.section({ text: ({agent}) => ... })`：只对 swarm 模式根会话注入 `leadGuidance` + 槽位/闸门/写域摘要；
  - 只读 Remote `swarm.formation(sessionId)`，返回模式、方向、阵型、槽位、席位配置、闸门、写域、模型策略、计划槽位数、可选子代理汇总人数（不返回名字）。
- `src/client/`：
  - 注册右侧栏 `蜂群编队` tab（`sidebarRightTabs.register` + `sidebar.right.pane.tab`），作为完整视图；
  - 侧栏展示：模式 × 方向、阵型阶段列与岗位节点、核心槽位/模式预算/上限、交付物、必须闸门、写域、模型策略、席位配置表；
  - 注册 `conversation.session.panel.section` 摘要（id `swarm-formation`，order 1100），只显示模式/方向、阵型一行、计划槽位数、关键闸门与「打开编队」；
  - 打开侧栏的入口：摘要按钮、`/swarm` 命令；
  - 非蜂群会话隐藏；数据缺失显示错误/重试；不列子代理名字和状态；不写 Mission Deck；UI 不重复完整数据。
- 测试：方向选择/切换/恢复、动态提示段文本、模式识别、空数据/错误、隐藏逻辑、渲染 DOM、不写会话日志。
- 隔离 profile 安装验证。

**验收**

- 新建 `swarm` 会话，`/swarm direction research` 后，下一次模型步骤的系统提示包含 research playbook（可通过日志/轨迹断言）；
- 切换到 `review` 后下一次模型步骤的 `system/message` 包含新方向、不再包含旧方向；不需要重启；
- 右侧栏 `蜂群编队` 可以打开，完整展示阵型/岗位/闸门/写域/模型策略/席位配置；会话悬浮摘要的「打开编队」能打开它；
- 摘要不复制完整阵型图，不出现子代理名字/状态；
- `build` 方向显示互不重叠写域；`ops` 方向显示“批准前只读”；`pro` 显示强制独立复核/反方；
- 方向切换不撤销/重启已存在的子代理，UI 有提示；
- 官方子智能体分栏仍正常工作；本插件不输出任何子代理姓名或运行状态；
- 失败时方向仍可从 `swarm_form` 工具返回值生效（降级路径）。

### M1-slim 实施状态（2026-12-29）

已实现并验证的最小版本（不切桌面 profile、不发布 npm）：

- **Host**：`src/host/store.ts` 的每会话方向 journal（`<DSH_HOME>/swarm-formation`，0600，临时文件 + rename）；`src/host/prompt.ts` 的 `swarm-formation:usage`（order 15000）与 `swarm-formation:direction`（order 15010）；`src/host/tools.ts` 的 `swarm_form`；`src/host/command.ts` 的 `/swarm`；`src/host/remote.ts` 的只读 `formation(sessionId)`。`swarm_form` 通过 `AgentToolRegistry` 按 Agent 限定可见性，只对蜂群模式根会话出现，子代理与非蜂群会话不可见。
- **Client**：`dsh-swarm-formation` 右侧栏 tab（`蜂群编队`）与 `conversation.session.panel.section`（id `swarm-formation`，order 1100）摘要；侧栏含模式/方向、阵型阶段、计划槽位/预算/上限、闸门、交付物、写域、模型策略与席位表。
- **测试**：`test/host.test.ts`、`test/client-remote.test.ts`、`test/dom/panel.test.tsx` 共 29 项通过；`pnpm typecheck`、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check` 通过。
- **隔离 profile 实测**（`DSH_HOME=/tmp/dsh-swarm-preset-test`，`--profile test`，`--patch` 加载 `dsh-llm-mock` 的测试 overlay）：
  - 模式选择器出现 `swarm-lite` / `swarm` / `swarm-pro`；
  - `/swarm direction review` 写入 journal，右侧栏与悬浮摘要刷新；再切到 `build` 并发送下一步，新的 `system/message` 只包含 build 编队，不再包含 review；
  - 蜂群会话的 `system/message` 包含 usage 与方向 playbook；标准模式会话不含任何蜂群段，工具列表为 31 个且不含 `swarm_form`（蜂群会话为 32 个且含 `swarm_form`）；
  - 非蜂群会话的摘要 section 计算样式为 `display: none`；侧栏显示“当前会话不是蜂群模式”；
  - 测试覆盖目录 journal、方向选择/切换、命令参数校验、非蜂群/子代理拒绝、动态提示段、Remote 解析、侧栏/摘要渲染、无方向提示与错误重试。
- **尚未做**：原 M1 验收中的“降级路径”未单独做故障注入；子代理汇总人数（Remote 返回 `subagentCount: null`）与真实子代理运行状态不在 M1-slim 内；输入框 dock、方向编辑器、Mission Deck 联动和 locale 留给 M2/M3。

## M2 — 专业实践增强

**交付**

- 模型策略建议接入 brief 生成/导出（读取 `modelPolicy`，不硬编码 provider）；
- 写域冲突提示（基于 formation 计划槽位；不假装运行时锁）；
- 若 Mission Deck 可用，面板提供只读入口/摘要（可选），不写它的 journal；
- 专业模式额外 gate：独立复核 + 反方视角 + 证据表；
- 方向自定义（文件级）文档与校验。

**验收**

- 六个方向都能在轻量/标准/专业下工作；
- 专业模式的闸门和模式徽标正确显示；
- 任务舱安装/卸载时蜂群编队面板不报错；
- 写域冲突在表单/声明阶段能被发现（不是运行时拦截）。

## M3 — 自定义方向与发布前打磨

**交付**

- 校验自定义方向（重复 id、缺字段、未知角色、非法预算）；错误可操作；
- 评估设置页/命令创建自定义方向；若 DSH 限制动态 preset 写入，明确保留文件级方案；
- 发布元数据、截图、英文 README、升级/兼容 CI；
- `sync-standard.mjs --check` + 隔离安装冒烟。

## M4 — 发布

- 独立 GitHub 仓库 `Jiyr0119/dsh-swarm-preset`；
- npm 发布 `@jiyr0119/dsh-swarm-preset`；
- Show Your Plugins（强调“模式 × 方向”，不提“任务卡”）；
- 升级指南：DSH 0.5 被 `engines.dsh` 拒绝，先 sync 再发版。

## 暂不承诺

- 同一会话内热切换模式（DSH 锁定 preset；方向可以动态切换）。
- 把派员数字变成运行时硬限制（当前是 persona 预算；Host 设置仍是硬容量）。
- 自动创建/取消子代理；编排仍由 DSH Agent Team/subagent 完成。
- 强制把蜂群设为默认 preset；由用户选择。
