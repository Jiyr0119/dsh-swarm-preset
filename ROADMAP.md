# Swarm Mode / 蜂群编队 路线图

> 产品结构：模式（Mode）× 方向（Direction）。模式是会话创建时选择的 Agent preset；方向是会话内可切换的编队 playbook。官方子智能体分栏和 Mission Deck 的职责不重复。

## 总览

| 里程碑 | 目标 | 状态 |
| --- | --- | --- |
| M0 | 独立项目、3 个模式、6 个方向定义（含席位配置）、生成器、方案 v0.4、编队 Demo | ✅ 本轮 |
| M1 | 方向运行时 + `swarm_form`/`/swarm` + 动态提示段 +「蜂群编队」面板 | ✅ M1-slim（核心已实测） |
| M2 | 强化专业实践、Mission Deck 可选联动、模型/写域策略展示 | 计划 |
| M3 | 自定义方向打磨、发布前体检 | 计划 |
| M4 | npm 发布、独立仓库、Show Your Plugins、升级 CI | 🟢 独立仓库与 npm 已发布；0.5.1/0.5.2 流水线验证通过；Show Your Plugins 与 awesome-dsh-plugin PR 已提交；升级 CI 待做 |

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
  - `swarm_form(direction, note?)` 工具：返回方向 playbook（含席位级 model/effort/write），记录当前方向；M1-slim 通过 `AgentToolRegistry` 只对蜂群模式根会话可见；
  - `swarm_status()` 可选（M1-slim 未实现，状态由 `/swarm` 与 Remote 提供）；
  - `/swarm`（无参数显示状态）、`/swarm status`、`/swarm list`、`/swarm direction <id>`、`/swarm help` 命令；
  - 动态 `systemPrompt.section`：`usage` 段对 swarm 模式根会话始终注入，`direction` 段在有方向时注入 `leadGuidance` + 槽位/闸门/写域摘要；
  - 只读 Remote `swarm.formation(sessionId)`，返回模式、方向 playbook、可用方向/模式列表（计划槽位数由客户端计算）；子代理汇总人数 M1-slim 固定 `null`（不返回名字）。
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
- 官方子智能体分栏仍正常工作；本插件不输出任何子代理姓名或运行状态；
- 失败时方向仍可从 `swarm_form` 工具返回值生效（降级路径）。

### M1-slim 实施状态（2026-12-29）

已实现并验证的最小版本（不切桌面 profile、不发布 npm）：

- **Host**：`src/host/store.ts` 的每会话方向 journal（`<DSH_HOME>/swarm-formation`，0600，随机后缀临时文件 + rename；`DSH_HOME` 支持 `~` 展开）；`src/host/prompt.ts` 的 `swarm-formation:usage`（order 15000，蜂群根会话始终注入）与 `swarm-formation:direction`（order 15010，有方向时注入）；`src/host/tools.ts` 的 `swarm_form`（`host: 'independent'`，工具体按 preset/origin fail-closed）；`src/host/command.ts` 的 `/swarm`（无参数显示状态；拒绝非蜂群/子代理修改方向）；`src/host/remote.ts` 的只读 `formation(sessionId)`。
- **工具可见性**：`swarm_form` 通过 `AgentToolRegistry` 只对蜂群模式根会话可见；注册要求 `agents` 服务（不回落为全局注册），并监听 `agent/created`、`agent-preset/selected`、`agent/disposed` 与 `subagent/start` 同步可见性。
- **Client**：`dsh-swarm-formation` 右侧栏 tab（`蜂群编队`）与 `conversation.session.panel.section`（id `swarm-formation`，order 1100）摘要；侧栏/摘要含模式/方向、阵型阶段、计划槽位/预算/上限、**模式验收要求**（专业模式显示“强制独立验收 + 反方”）、闸门、交付物、写域、模型策略与席位表；摘要加载中和非蜂群会话隐藏；overlay 模式下「打开编队」会关闭浮层；Remote 快照进入渲染前做完整形状校验；Remote 挂载失败后轮询/重试可重新挂载。
- **测试**：`test/host.test.ts`（19）、`test/client-remote.test.ts`（4）、`test/apply.test.ts`（1，Host apply 工具可见性接线）、`test/dom/apply.test.tsx`（1，Client slot/tab 接线）、`test/dom/panel.test.tsx`（12，含会话切换隔离、刷新失败保留旧快照、2.5s 轮询/隐藏暂停、overlay 关闭、验收展示）、`test/docs.test.ts`（6，发布文档/README/截图/包元数据守卫）共 43 项通过；`pnpm typecheck`、`pnpm build`、`node scripts/check-build.mjs`、`node scripts/sync-standard.mjs --check` 通过。
- **隔离 profile 实测**（`DSH_HOME=/tmp/dsh-swarm-preset-test`，`--profile test`，`--patch` 加载 `dsh-llm-mock` 的测试 overlay）：
  - 模式选择器出现 `swarm-lite` / `swarm` / `swarm-pro`；
  - 早期隔离运行验证了 `/swarm direction review` → 切到 `build` 后下一步的 `system/message` 只包含 build 编队（`/tmp/swarm-session2.jsonl`）；
  - 后续修复后的最终冒烟验证：蜂群会话的 `system/message` 含 usage 与 research 编队，工具列表 32 个且含 `swarm_form`（`/tmp/swarm-final-session.jsonl`）；标准模式会话无蜂群段，工具列表 31 个且不含 `swarm_form`（`/tmp/swarm-final-standard.jsonl`）；右侧栏显示 research 编队与“模式验收：建议独立验收”，会话悬浮摘要显示“验收：建议独立验收”；
  - 非蜂群会话的摘要 section 计算样式为 `display: none`；侧栏显示“当前会话不是蜂群模式”。
  - **注意**：`/tmp/swarm-standard-session.jsonl` 是工具可见性修复前的旧证据（标准会话曾含 `swarm_form`）；最终验收以 `/tmp/swarm-final-standard.jsonl` 与 `test/apply.test.ts` 为准。
- **尚未做**：`swarm_status()` 工具；输入框 dock、方向编辑器、Mission Deck 联动和 locale（M2/M3）；子代理汇总人数（Remote 返回 `subagentCount: null`）与真实子代理运行状态；真实子代理/side 会话和重启恢复的端到端验证（目前为代码/单测/接线测试级）；真实模型调用 `swarm_form`（隔离实测用不会调用工具的 mock LLM）；`swarm_form` 降级路径的故障注入；fork/side 继承静态 persona 与历史的问题只记录为风险、未改。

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

- [x] 发布准备：英文 `README.md` + 中文 `docs/README.zh.md`、真实截图、同系列插件短链、`icon.svg`、`CHANGELOG.md`、`docs/PUBLISHING.md`、可发布 `package.json`、CI/publish 工作流；
- [x] 独立 GitHub 仓库 `Jiyr0119/dsh-swarm-preset`（已创建并推送 `main`，CI 通过）；
- [x] npm 发布 `@jiyr0119/dsh-swarm-preset`：0.5.0 首次手动发布；0.5.1 首个带 provenance 的 GitHub Actions Trusted Publishing 发布；0.5.2 文档修正补丁同样由流水线发布成功；
- [x] 在隔离 DSH profile 与本机桌面 profile 安装 npm 版本 0.5.2（桌面保留本地 legacy 旧模式用于对比）；
- [x] Show Your Plugins（强调“模式 × 方向”，不提“任务卡”）：https://github.com/deepseek-ai/deepseek-harness/discussions/16945 ；
- [x] awesome-dsh-plugin 收录 PR：https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27985（已提交，CI 通过，待维护者评审）；
- [ ] 升级指南：DSH 0.5 被 `engines.dsh` 拒绝，先 sync 再发版。

## 暂不承诺

- 同一会话内热切换模式（DSH 锁定 preset；方向可以动态切换）。
- 把派员数字变成运行时硬限制（当前是 persona 预算；Host 设置仍是硬容量）。
- 自动创建/取消子代理；编排仍由 DSH Agent Team/subagent 完成。
- 强制把蜂群设为默认 preset；由用户选择。
