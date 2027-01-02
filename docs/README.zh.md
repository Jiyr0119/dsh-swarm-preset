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

> 当前版本 **v0.10.0**（2027-01-02，**已发布 npm（2027-01-02，`v0.10.0`）并通过独立验收 verify-v10**）：**Quiet Precision / 静默精密**——以宿主原生界面取代 Aurora Command 的视觉改版。右侧栏改为宿主表面 masthead（短 accent 基线、中文 eyebrow `蜂群编队 / 编队与执行`、四事实与「还差」行）、中性台账式编队网络、两栏「会话成本」账页、墨/琥珀/红三态「交付回执」账页，并把 Token 构成与舰队时间线移入默认折叠的「运行明细」；紧凑会话卡改为 4 阶段轨道 + 首行实色 accent CTA。字体为 6 档字阶（12/13/14/16/20/28）+ 3 字重（400/500/600），下限 12px；去掉渐变、光环/keyframe 动效、violet/teal 与英文大写 eyebrow；绿色只表运行中，回执为墨/琥珀/红三态。最终 harness 实测通过冻结高度/契约矩阵（720/6 整页 2500px、420/6 3790px、32@420 3750px、32@720 2500px；首屏四区块 1661.1 / 2620px；紧凑卡裸 309.7 / 349.7px、含壳 371.7 / 411.7px；可见文本 0 处 <4.5:1；0 动画/渐变/阴影）。数据契约、工具、存储、边界与两档模式（`swarm`、`swarm-pro`；`swarm-lite` 已于 0.9.0 移除——见[从 0.8.x 升级](#从-08x-升级移除-swarm-lite)）不变。v0.10.0 **已发布 npm**（[`@jiyr0119/dsh-swarm-preset@0.10.0`](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset/v/0.10.0)）并创建 [GitHub Release `v0.10.0`](https://github.com/Jiyr0119/dsh-swarm-preset/releases/tag/v0.10.0)（publish run `53288897228`，可见性在第 12/40 次轮询确认；`dist-tags.latest = 0.10.0`）；0.9.1 仍可获取（[`@jiyr0119/dsh-swarm-preset@0.9.1`](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset/v/0.9.1)、[GitHub Release `v0.9.1`](https://github.com/Jiyr0119/dsh-swarm-preset/releases/tag/v0.9.1)）；详见 [CHANGELOG.md](../CHANGELOG.md)、[ROADMAP.md](../ROADMAP.md)、[设计稿归档](../demo/v0.10-quiet-precision/) 与 [v0.8.0 评估报告](reports/swarm-mode-report.html)。

蜂群编队是 DeepSeek Harness（DSH）的插件，把两个独立维度分开：

- **模式（Mode）**：新建会话时选择的 Agent preset——`swarm`（默认）或 `swarm-pro`。它决定分诊/派员预算/提示词上限、默认严格程度和模式验收要求；会话的第一轮开始后 preset 锁定。新会话使用 profile 的 `agent-preset-registry.selectedDefault`（回退到其 `default`）；`modes.json` 里的 `"default": "swarm"` 只是包级声明默认值，preset 注册表并不读取它。
- **方向（Direction）**：会话内可切换的编队 playbook——`research`、`build`、`review`、`ops`、`strategy`、`independent`。它定义阵型阶段、岗位槽位（带全局唯一 id 的席位）、计划闸门、交付物、写域，以及每个席位的 `model / effort / write` 建议。

所以蜂群不只是“多开几个子代理”：选中的方向会注入主理人的系统提示；`swarm_form` 只确认选择（完整 playbook 在下一轮系统提示段到达），主理人用它来写 subagent 简报。蜂群编队展示的是**计划层**与**只读执行揭示层**，数据来自 DSH 官方子代理目录与公开会话投影：v0.6.0 起提供已归位席的轻量聚合，v0.7.0 起提供已归位席图表，v0.8.0 起提供**全部真实后代（≤32）的编队总览**——已归位席、未归位直属成员、嵌套后代与机动成员——以网络图与舰队时间线呈现；v0.9.0 再新增**会话成本**面板（主理人 + 子代理 Token，非计费）与主理人用 `swarm_receipt` 写入的**交付回执**卡片。它仍不重做 DSH 官方「子智能体」分栏或 Mission Deck 的验收/证据账本：实时成员、Stop/续接与详情仍归官方子智能体分栏，当前成员也可以通过官方子智能体视图与 `dsh-context` 编队查看（仅文字引导，不做深链、不依赖）。

设计上只吸收了 Agent Hive（`dsh-go`）的两个点：**独立作答**方向和**席位级配置**。不引入跨设备流、P2P/中继、CRDT 房间、自研 peer 协议、实时蜂巢地图，也不依赖 `dsh-context`。

## 截图

> **v0.10 截图：** 下面 13 张组件截图由入库 harness（`node scripts/visual/shoot.mjs --write-docs`；见 `scripts/visual/README.md`）基于 **v0.10.0 Quiet Precision** 组件 + 固定 fixture + 真实浅/深宿主 token 重拍；`mode-selector.png` 仍为真实隔离外壳实拍。最终 harness 运行（20 场景）通过全部冻结高度 target——720/6 整页 2500px（≤2800）、首屏四区块 1661.1px（≤1750）；420/6 整页 3790px（≤4600）、首屏四区块 2620px（≤3000）；32@420 整页 3750px（≤5800）；32@720 2500px（报告，参考 ≤3400）；紧凑卡 340 裸 309.7 / 壳 371.7、300 裸 349.7 / 壳 411.7、空回执 328.9 / 390.9——可见文本 0 处 <4.5:1、0 动画/渐变/阴影、0 横向溢出。高度目标通过的方式是默认折叠「机动 / 未归位」组与「运行明细」（展开可看全部成员/行），同时「计划与约束」保持常显。像素/字节尺寸、契约明细与 v0.9.1 基线见 CHANGELOG Verification。

侧栏、总览、摘要、深色、32 节点与空回执截图为 **v0.10.0 Quiet Precision** 插件组件 + 固定虚构样例渲染（不含真实 session id 或任务文本），由 `scripts/visual/` 生成；模式选择器为真实 DSH 外壳实拍：在安装了已发布 `@jiyr0119/dsh-swarm-preset@0.9.0` 的隔离 DSH 0.4.0-rc.1 profile 新建会话页展开下拉截取。插件界面目前仅中文（面板多语言计划在后续版本）；`locale/` 中的插件列表元数据为双语；模式选择器下拉显示两个蜂群 preset（`swarm`、`swarm-pro`）。

v0.10.0 截图样例：`swarm-pro` × `build`，观测时间 `2026-12-30T02:15:00Z`——6 个后代节点：**已归位 2**（`build-impl-a`，命名归位、运行中、自有历史；`verify-pass` 登记归位到 `build-verify`、未运行、fork 继承上下文）；**未归位直属 2**（`spike-scout` 运行中、`challenger` 已结束）；**嵌套 2**（`spike-probe` 为 `spike-scout` 子节点、运行中；`ext-checker` 为 `challenger` 子节点，外部任务 → 状态未知、无用量/时间线）；以及 3 个未归位模板席。`subagentCount 8` 而图上有 6 个节点 →「另有 2 个未入图」；`runtimeCapacity {running: 3, limit: 8}`；`leadTokens 1_310_000`、`leadCacheReadTokens 960_000`、`childrenCacheReadTokens 1_020_000`（固定样例数值，非计费；合计 2.8M = 主理人 1.31M + 子代理 1.46M）；总览样例附带一份 **partial** 交付回执（3 已覆盖 / 2 部分覆盖 / 1 未覆盖，覆盖 50%）。变体：**32 节点**图新增 26 个长名机动根（`scan-member-01-long-context-name` …）→ 32 节点 / 32 时间线行；**紧凑卡**用 `swarm-pro` × `review`；**空回执**用 `receipt: null`；**旧 Host** 为不含 `agentNodes`/成本字段/`receipt` 的旧快照。所有名称、数值、成本与回执内容均为虚构样例。

![右侧栏「编队总览」](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/formation-overview.png)

***编队总览**（v0.10.0 Quiet Precision，720px 侧栏裁切）：宿主表面 masthead（短 accent 基线、中文 eyebrow `蜂群编队 / 编队与执行`、四事实与「还差」行）→ 中性台账编队网络（四阶段、已归位席、`机动 / 未归位` 含嵌套成员）→ 会话成本账页（唯一 28px 总额、主理人/子代理拆分与缓存条、8 格 Host 容量轨、预算文字说明）→ 墨/琥珀/红三态交付回执账页（3 已覆盖 / 2 部分覆盖 / 1 未覆盖；覆盖条、证据、独立验证、未验证项）。实测整页 2500px（≤2800），首屏四区块 1661.1px（≤1750）。无渐变、无 keyframe 动效、无深色 hero。固定样例数据。

![右侧栏「蜂群编队」完整视图](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*右侧栏「蜂群编队」完整视图（720px 宽预览，v0.10.0，实测整页 2500px ≤ 2800）：masthead → 编队总览（编队网络；「机动 / 未归位」组默认折叠为摘要行）→ 会话成本 → 交付回执 → 默认折叠的「运行明细」（Token 构成 + 舰队时间线）→ 常显的「计划与约束」→ 折叠的计划层详情与已归位席执行明细 → 主理人指引与数据来源与口径。12px 下限；示例为 `swarm-pro` × `build`；所有名称/数值均为固定样例数据。*

![会话悬浮面板里的编队卡片](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*会话悬浮卡片（v0.10.0，340px 卡片；实测裸 309.7px / 含宿主壳 371.7px——目标 ≤360 / ≤420；300px 卡 349.7 / 411.7；空回执 328.9 / 390.9）：首行品牌 + 实色 accent「打开编队」CTA、meta（方向 · 模式 · 观察时间）、显示标题、事实行、4 阶段迷你轨道（无图例/chips、无深色 mini hero）、成本行、三态回执行、「还差」行与自报徽标。示例为 `swarm-pro` × `review`。*

![默认 420px 窄右侧栏中的蜂群编队](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-narrow.png)

*窄右侧栏布局（420px 宽侧栏、约 392px 内容宽度——DSH 默认右栏宽度；实测整页 3790px ≤ 4600、首屏四区块 2620px ≤ 3000）：编队网络切换为竖向轨道卡片；成本与回执账页、脚注换行、不横向滚动。固定样例数据。*

![深色宿主主题下的蜂群编队](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-dark.png)

*深色宿主主题（720px；实测整页 2500px、对比度最低 7.2:1）：全部跟随宿主表面（无深色 hero）；accent 基线、运行中绿点/2px 条与墨/琥珀/红回执三态语义保持。固定样例数据。*

![32 节点 + 长名编队](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-32-nodes.png)

*420px 下 32 个后代 / 32 条时间线行 + 长名：「机动 / 未归位」组**默认折叠**为摘要（`30 人 · 6 运行中`；**第一次点击**展开组，显示前 6 个机动根 + `展开其余 22 个机动成员` 控件，**第二次点击**才显示全部 30 人——完整可读列表始终保留在 DOM 中），时间线折叠为前 8 行；实测整页 3750px（目标 ≤5800），无横向溢出。固定样例数据。*

![32 节点编队展开机动组](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-32-nodes-expanded.png)

*同一 32 节点样例（420px）将 `机动 / 未归位` **完全展开**（外层组 + 内层 `展开其余 22 个机动成员` 控件）：全部 30 名成员显示在 2×2 列表中（长名换行显示、完整名保留在可读列表），嵌套成员有标注，页面增高到 6278px——展开态单列报告，不计入 ≤5800 目标；无横向溢出。固定样例数据。*
![32 节点编队总览裁切](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/overview-32.png)

*32 节点编队总览裁切（420px）：masthead → 网络 → 成本 → 回执，`机动 / 未归位` 组默认折叠；实测整页 3750px（≤5800）、首屏四区块 2579.8px（≤3000）。固定样例数据。*

![空交付回执状态](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/receipt-empty.png)

*空回执状态（`receipt: null`，新 Host；实测 720 整页 2182px、卡片 328.9 / 390.9）：诚实显示「尚未写交付回执」，不显示 0/0 覆盖。固定样例数据。*


![两个蜂群模式的模式选择器](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/mode-selector.png)

*新建会话的模式选择器（隔离 DSH 0.4.0-rc.1 profile + 已发布 `@jiyr0119/dsh-swarm-preset@0.9.0`）：内置模式之外，本插件新增的两个蜂群 preset——蜂群模式（`swarm`）与蜂群 · 专业模式（`swarm-pro`）——显示 0.9.0 的新描述，没有轻量档。图片为该实拍中展开状态下拉菜单的 2× 裁切。*
## 模式

| Preset id | 显示名 | 分诊 / 实质任务预算 | 默认派员 | 复杂任务 | 上限 | 模式验收要求 |
| --- | --- | --- | --- | --- | --- | --- |
| `swarm` | 蜂群模式 | 直接 0 · 小协作 1–2（上限 4）· 实质 4–6 | 4–6 | 6–10 | 12 | 建议独立验收 |
| `swarm-pro` | 蜂群 · 专业模式 | 直接 0 · 实质 6–8（不为凑数） | 6–8 | 8–12 | 16 | **强制独立验收 + 反方** |

**`swarm` 内的分诊。** `swarm` 的 persona 会为每个新需求分级：直接回答/读一个文件/跑一个命令/明确的小改动 → 0 个子智能体；小协作（独立核查或 1–2 个互补工作包）→ 1–2 个子智能体，上限 4；实质任务 → 4–6 个；复杂任务 → 6–10 个（最多 12 个），保留至少一个独立验收/反方视角，不重复派同质成员凑数。**`swarm-pro` 不再设固定人数下限：** 实质任务 6–8 个互补子智能体、复杂任务 8–12 个（最多 16 个），保留至少一个独立验收视角与一个反方/替代方案视角，并明确允许小任务少派且说明理由。两个模式都不要求固定人数。

**预算 vs Host 容量。** 模式里的数字是给主理人的**派员预算 / 提示词上限**，不是硬并发限制。实际运行时并发由 DSH 的 subagent 配置（`subagent.maxActiveSubagents`）决定；会话成本面板用中性的 **Host 并发容量 vs 模式预算** 仪表（`运行中` / `已派` / `归位 x/y` 对照模式常规/复杂区间与 Host 容量）把“模式上限高于 Host 容量因而不可达”如实显示出来，而不是暗示。主理人派出的子代理数量也不是席位数量：每个方向定义 **5 个模板岗位**（即其阶段中的 5 个 role 槽位），模板岗位可以**拆分/复用**，只有这 5 个模板席可绑定，额外派员不入席。面板的预算提示都是中性观察（`swarm-pro`：模板 5 岗低于 6–8 区间时，可按任务规模在模板之外增派独立验收/反方等视角——不强制补员；`swarm`：5 个模板岗位落在 4–6 区间内），不是硬性要求。**计划闸门**与**模式验收要求**都是给主理人的提示词要求；插件不阻断运行，也不自动验收。

**选择模式。** 模式在创建会话时选择，不能在已有会话里热切换。新会话使用 profile 的 `agent-preset-registry.selectedDefault`（回退到其 `default`）；`modes.json` 的 `"default": "swarm"` 只是包级声明默认值，不影响 preset 注册表或选择器。原轻量模式（`swarm-lite`）已移除——见[从 0.8.x 升级（移除 swarm-lite）](#从-08x-升级移除-swarm-lite)。

## 方向

| 方向 | 阵型 | 交付物 | 计划闸门（提示词约束） | 写域 |
| --- | --- | --- | --- | --- |
| 研究取证 `research` | 扇出 → 核查 → 汇总 | 证据矩阵、矛盾清单、综合结论 | 来源可追溯、独立事实核查 | 只读 |
| 工程交付 `build` | 架构 → 并行实现 → 集成 → 验收 | diff、构建/测试结果、接口/回滚说明 | 构建通过、相关测试通过、独立验收 | 按互不重叠模块写域 |
| 审查审计 `review` | 独立审查 → 反方 → 裁决 | 严重度 findings、证据、最终裁决 | 严重度分级、独立裁决、只读 | 只读 |
| 排障应急 `ops` | 取证 → 假设 → 处置 → 验证 | 时间线/根因、处置/回滚、验证结果 | 根因或未证实项、回滚、处置后验证 | 批准前只读，处置限获批写域 |
| 方案决策 `strategy` | 选项（含成本/可行性）→ 反方 → 综合 | 决策矩阵、推荐与假设、下一步验证 | 至少两个可比较选项、假设与证据、反方意见 | 只读 |
| 独立作答 `independent` | 并行独立作答 → 差异审计 → 综合 | 多份独立答案、共识/分歧清单、综合结论 | 互不可见、独立作答、差异与共识 | 只读 |

`directions.json` 中的每个 role 除了席位级 `model`、`effort`、`write`，还带有全局唯一的席位 `id`（规则 `^[a-z][a-z0-9-]{0,31}$`；例如 `research-src-a`、`build-impl-a`、`review-logic`、`independent-answer-a`）。`write` 字段在界面中编码为 **R**（只读）或 **W**（写域），并同时用文字与边框冗余表达。这些值是**注入的方向 playbook**（`swarm-formation:direction` 系统提示段；`/swarm status` 也打印同一份 playbook）里的建议，不是平台强制配置；主理人调用 `subagent` 时使用。`swarm_form` 只确认选择，并指向已注入的 playbook。表中列出的是每个方向的 **5 个模板岗位**，可拆分/复用（见「模式」）。完整数据见 [directions.json](../directions.json) 与 [modes.json](../modes.json)。

## 安装

从终端修改桌面 profile 前，先完全退出 DSH Desktop：

```sh
dsh plugin --profile desktop add @jiyr0119/dsh-swarm-preset
```

或在 DSH 的**插件 → 添加插件**里安装 npm 包，装好后重启 DSH。

**插件**页会显示本地化标题（蜂群编队 / Swarm Formation）与描述，详情页显示 `docs/preview.svg` 单图预览；这些展示资源直接从包内读取，无需启用插件。

如果桌面 profile 里还装着旧版 `@local/dsh-swarm-preset`，先移除旧 bundle（`dsh plugin --profile desktop remove @local/dsh-swarm-preset`），再安装本包。两个 bundle 都声明 `swarm` preset（`preset-swarm`）；本包还会新增 `swarm-pro` 与 `swarm-formation` Host 行，不能同时启用。

### 从 0.8.x 升级（移除 `swarm-lite`）

> **不兼容变更：** 0.9.0 移除了 `swarm-lite` Agent preset。DSH 0.4.0-rc.1 没有 fallback、隐藏或废弃 preset 机制，因此记录为 `agentPreset: swarm-lite` 的会话在升级后**无法在新 DSH 进程中恢复**：preset 解析失败并报 `Unknown agent preset: swarm-lite`（`resume failed for session …`），继续发送消息也会同样失败。其历史仍可只读打开；从未启动过 turn 的空白旧会话会按 Host 默认 preset 重新创建；升级前进程内已经存活的 Agent 在重启前不受影响。0.9.0 **没有自动迁移，也没有隐藏的兼容 preset**。

- **检查默认 preset。** 如果其他 profile 的 `agent-preset-registry.selectedDefault`（或 `default`）是 `swarm-lite`，升级前请改为 `swarm`（设置界面或 profile 的 `cordis.patch.yml`）。若 `selectedDefault: swarm-lite` 悬空，新建会话会报 `agent-preset/not-found`——Host 没有回退。维护者本机桌面 profile 为 `selectedDefault: swarm`，且扫描本机 1,101 个会话 header 未发现任何 `swarm-lite` 会话，因此本机可干净升级。
- **旧 `swarm-lite` 会话：** 请新建 `swarm` 或 `swarm-pro` 会话继续。若必须保留旧轻量会话，请让该 profile 留在 0.8.x，或在 profile patch 中保留 `preset-swarm-lite` 行——它会出现在选择器里（DSH 0.4.0-rc.1 无法隐藏 preset）；且恢复后的 lite 会话对 `/swarm`、`swarm_form`、`swarm_seat`、`swarm_receipt`、提示段与编队面板仍按非蜂群处理（`isSwarmPreset('swarm-lite') === false`）。
- **其余无需迁移。** 方向 journal 与席位绑定文件保持 `version: 1` 结构；交付回执是新增的 `<stem>.receipt.json` 文件；缺少新成本/回执字段的旧快照/旧 Host 仍按诚实降级工作。完整说明见 [CHANGELOG.md](../CHANGELOG.md#breaking--upgrade-notes-removing-swarm-lite)。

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
1. 新建会话，选择两个蜂群模式之一：`swarm`（默认）或 `swarm-pro`。
2. 用 `/swarm direction research`（或其它方向 id）选择方向；也可以让主理人在实质任务开始时调用 `swarm_form`。用户显式用 `/swarm direction` 指定时，以用户选择为准——由代码强制：`swarm_form` 只能确认同方向，请求不同方向会被拒绝。
3. 派出子代理时把席位归位：把 `subagent` / `subagent_fork` 的 **`name`** 设为席位 id（如 `build-impl-a`），或在子代理返回 name 后调用 **`swarm_seat(seat, agent)`** 显式登记。工具会校验席位属于当前方向、且被命名的直属子代理已启动；显式登记优先于同名约定。
4. 打开右侧栏的**蜂群编队**标签页（或用会话卡片里的「打开编队」跳转）。首屏为宿主表面 masthead → **编队总览**（仅中性编队网络；`机动 / 未归位` 组默认折叠）→ **会话成本** → **交付回执**；默认折叠的**运行明细**包含 Token 构成与舰队时间线，其后是常显的**计划与约束**，再后是折叠的计划层详情、已归位席位执行明细、主理人指引与数据来源/口径。需要细节时再展开。
5. 实质任务收尾前，主理人用 **`swarm_receipt(...)`** 写交付回执（摘要、带证据与状态的验收项、可选独立验证与缺口）。回执卡与 hero 的验收覆盖读同一份快照数据；回执是主理人自报 + 引用证据，**不是**自动验收结论，也不是 Mission Deck 账本。

命令：

- `/swarm` — 显示当前模式、方向、阵型和计划闸门（等价于 `/swarm status`）。
- `/swarm list` — 列出六个方向。
- `/swarm direction <id>` — 切换当前会话的方向；只影响后续模型步骤，不取消或重启已有子代理。这是权威的用户选择：`swarm_form` 只能确认，不能覆盖。
- `/swarm help` — 显示用法。

工具：

- `swarm_form(direction, note?)` — **只对蜂群模式的根主理人可见**（通过 `AgentToolRegistry` 按 Agent 设置可见性）；校验方向、写入当前会话的 journal，并返回**精简确认**——`{ ok, source, direction: { id, name, description, formation }, updatedAt, note, effect, playbook }`：完整 playbook（阶段、带 id 的席位、计划闸门、写域、`leadGuidance`）改由下一轮 `swarm-formation:direction` 提示段注入，工具描述与 `playbook` 说明都会提示模型不要重复索取或复述。**用户优先由代码原子强制**：`FormationStore.writeFromTool` 把读取、用户来源判断和写入放进同一个 per-session 队列任务。若已存方向是用户用 `/swarm direction` 指定的且与请求方向不同，工具抛出错误并提示使用 `/swarm direction <id>` 切换，journal 不被改动；若方向相同，确认写入并保持 `source: 'user'`（工具未传 note 时保留用户 note）。结果报告 `source`（`'user' | 'tool'`）与 `effect`（确认 / 后续步骤生效）。
- `swarm_seat(seat, agent)` — 显式席位归位，**只对蜂群模式的根主理人可见**（root-only；工具体会二次校验调用方、席位属于当前方向、且被命名的代理是官方目录中已启动的直属子代理）；记录指定子代理归位到当前方向的给定席位，绑定写入 `<stem>.seats.json`（`0600`、原子写）；同一席位/同一代理的旧绑定会被替换。显式绑定优先于同名约定，且不会按描述猜测归位。未选择方向或官方目录无法确认该直属子代理时，工具会拒绝，而不是记录未校验的绑定。
- `swarm_receipt(summary, acceptance, verification?, gaps?)` — 写入主理人的**交付回执**，**只对蜂群模式的根主理人可见**（子代理/侧会话与非蜂群会话会被工具体拒绝）。`summary` 必填（非空、≤2000 字符）；`acceptance` 为 1–12 项 `{ criterion（≤300）, evidence（≤1000）, status }`，`status ∈ covered | partial | uncovered`；`verification`（≤1000，也用于写未独立验证项）与 `gaps`（0–12 条、每条 ≤300）可选。未知字段、空文本与越界值会被拒绝且不落盘。回执是**主理人自报 + 引用证据——绝不是自动通过/失败**，不改变方向或子代理，且**每次调用都会覆盖上一份回执**（只保留最新一份，存于 `<DSH_HOME>/swarm-formation/<stem>.receipt.json`，`0600`、原子写）。它作为快照的 `receipt` 字段暴露，由交付回执卡与卡片回执行渲染；“覆盖”从不等于“通过”。

`/swarm` 只输出文本，不打开侧栏；完整视图通过会话卡片里的「打开编队」或右侧栏 tab 列表打开。
## 方向如何作用到模型
Host 注册两个按 agent 求值的动态 `systemPrompt.section`：

- `swarm-formation:usage`（order 15000）— 对所有蜂群模式根会话生效：模式预算、模板岗位 vs 派员预算的关系、如何选方向、用户覆盖规则（用户通过 `/swarm direction` 指定的方向是权威的；`swarm_form` 只能确认同方向，不能覆盖不同方向）、计划闸门与席位是提示词要求的提醒、席位命名/登记约定，以及交付前必须用 `swarm_receipt` 写回执的要求（自报 + 证据，不自动验收）。该段保持紧凑：中文/英文测试用例分别为 831 / 844 字符（旧为 742 / 770），断言 ≤1200；`directionPrompt` 保持 ≤875。
- `swarm-formation:direction`（order 15010）— 仅在同一根会话已有有效方向时生效：阶段/席位建议（含席位 id）、计划闸门、交付物、写域、模型策略、`leadGuidance` 与命名/登记约定。结尾边界句更新为：编队总览只读展示全部后代（≤32，含未归位/嵌套），不显示阶段进度、不提供停止/控制；实时成员与控制看官方「子智能体」分栏；席位 `model`/`effort` 建议用于 spawn；fork 在标准 preset 下未启用路由字段。

模式来自 DSH 的 `agentPreset` 投影（创建设置 header 仅作为回退）。`subagent` / `side` 来源的会话不会得到这两个段，也看不到 `swarm_form` / `swarm_seat` / `swarm_receipt`；它们的指令来自主理人的简报。方向切换在下一个模型步骤以 DSH 系统消息更新送达，不重放旧方向；不会取消或重启已在运行的子代理。

**用户优先是代码强制，不只是提示词。** `/swarm direction` 以 `source: 'user'` 写入 journal；`swarm_form` 经由 `FormationStore.writeFromTool`（同一 per-session 队列任务内完成读 → 判断 → 写），并发的用户命令不会在检查与写入之间被覆盖。不同方向的用户方向会被拒绝且不改 journal；同方向则确认并保持 `source: 'user'` 与用户 note。工具结果包含 `source` 与 `effect`。

**席位建议与平台范围。** 注入 playbook 中的席位 `model` / `effort` 是给 `subagent` spawn 的建议（对应 subagent 工具的 `provider` / `model` / `reasoning_effort` 路由字段）。`subagent_fork` 在标准 preset 下未启用路由字段；本插件的 preset 也未启用 `interrupt_agent`，Stop/续接属于 DSH 官方 UI 与「子智能体」分栏。
## 界面
v0.10.0 保留两级布局（右侧栏完整视图 + 会话悬浮卡片），并以 **Quiet Precision** 取代 v0.9.0 的 **Aurora Command**。侧栏以宿主表面 masthead 开头（短 56px accent 基线、中文 eyebrow `蜂群编队 / 编队与执行`、四事实与「还差」行）；随后是中性台账式编队网络、两栏「会话成本」账页、墨/琥珀/红三态「交付回执」账页，以及默认折叠的「运行明细」（Token 构成 + 舰队时间线）；紧凑卡为 4 阶段轨道 + 成本/回执 mini 行 + 首行实色 accent CTA。展示仍只读：从官方数据与插件文件揭示编队、执行态、Token 规模与主理人自报回执，不编排也不控制代理。（下面的编号列表仍描述 v0.9.0 结构并已标历史；v0.10.0 的顺序为：masthead → 编队总览[仅网络] → 会话成本 → 交付回执 → 运行明细[折叠；Token 构成 + 时间线] → 计划与约束[合并 4 卡] → 计划层详情 → 执行明细 → 主理人指引 → 数据来源与口径，错误行位于 masthead 下。）

**视觉与无障碍规则（Quiet Precision，v0.10.0，已由 harness 验证）。** 全部跟随宿主浅/深表面（无深色 hero、无渐变、无光环/keyframe 动效——实测 0 动画、0 渐变、0 阴影）；文字使用 6 档字阶（12/13/14/16/20/28）+ 3 字重（400/500/600），**下限 12px**（实测最小 12、0 处低于）；无英文大写 eyebrow；绿色只表运行中，回执三态为墨（已覆盖）/琥珀（部分覆盖）/红（未覆盖），并保持形状 + 文字 + 颜色冗余；无 violet/teal；定义 `:focus-visible`；每个界面可见 `非计费` 1（≤2）、`非自动验收` 1（完整口径仍在 aria/折叠详情中）、`覆盖 ≠ 通过` 1 次；按容器宽度切换布局（720 / 420 / 300–360），从不横向滚动；紧凑卡实测 340 裸 309.7px（≤360）/ 含壳 371.7px（≤420）、300 裸 349.7px；所有实测可见文本对比度 ≥4.5:1（浅色侧栏 5.0、深色侧栏 7.2、卡片 5.2/8.3、fallback/旧 Host 5.2）。

### 右侧栏「蜂群编队」

`sidebar.right.pane.tab`，tab id/kind 为 `dsh-swarm-formation`。区块顺序：

1. **Hero**（`HeroBand`，v0.9.0）— 深空极光带，含 eyebrow `蜂群编队 / 编队与执行`、标题、静态模式 pill（两档；模式在会话创建时锁定）× 方向、journal 来源/时间、阵型一行、方向描述与可选备注，以及四个由下方同源模型推导的实时摘要：**运行中**（已派 / 并发）、**已归位 x/y**、**总 Token**（缓存读 % · 非计费）与**验收覆盖**（已覆盖/总数）。一行「还差：…」列出回执缺口（gaps）与所有非 covered 验收项（`部分覆盖 AC-i …` / `未覆盖 AC-i …`）；只有全部 covered 且无 gaps 才显示满覆盖；无回执时如实说明（旧 Host 显示 `—` 并注「旧 Host 无回执字段」）。仅计划/旧 Host 视图下，摘要切换为 模板岗位 / 模式预算 / 验收 / 回执，不伪造运行中或已派 0。

*历史 v0.9.0 侧栏顺序（已由上文 v0.10.0 Quiet Precision 顺序取代；以下条目作为 v0.9.0 记录保留，描述的是旧 Aurora 布局、折叠与文案）。*
2. **编队总览（v0.8.0 结构，v0.9.0 视觉与新增）** — 由 `snapshot.agentNodes` 驱动（官方目录 + 官方投影，见[运行时数据](#运行时数据agentnodesv080)）：
   - **编队网络**（`FormationNetwork`）— 主理人 chip（编队 N 人 · 运行中 x（未知）· 另有 N 个未入图 / 仅已显示）→ 阶段泳道（编号、名称、并行宽度、已归位 x/y；v0.9 渐变色顶条与运行光环）→ 席位卡（已归位：agent 名、命名归位/登记归位、状态、token 条 + 数值、回合/步骤、模型 · 强度、**继承上下文** 徽章；未归位模板席：`未归位` ghost 卡、计划模型/强度、写域、「尚未绑定真实 agent；归位后显示在此」）→ **机动 / 未归位** 分组（未归位直属成员 + 嵌套后代；嵌套子节点缩进显示为 `来自 <parent>`）。宽布局（容器 ≥ 560px）为横向阶段泳道，窄布局切换为竖向轨道卡片。连线只有主理人/阶段/席位/agent/机动/父子，不表达进度；只有激活连线有动画。状态为 `运行中`（`running === true`）、`未运行`（`running === false`）、`状态未知`（`running === null`）与 `未归位`（计划席无成员），都有形状+文字冗余。`parentId` 在节点集合内 → 归到该父节点；不在集合内时，`depth <= 1` 或 `parentId === null` → 挂主理人；更深的孤儿、自指或成环 → 回退到机动组/主理人并给出明确说明，永不成环。机动/未归位根成员超过 6 个时先显示前 6 个，并提供 `展开其余 N 个机动成员` / `收起机动成员（保留前 6 个）`（原生按钮在图形之外，`aria-expanded`/`aria-controls`；状态行显示「当前显示 x/y 个机动根成员」，隐藏的可读列表仍列出全部成员；轮询不重置折叠）。网络显示截断提示（「最多显示 32 个，另有 N 个未入图（当前图 X 个；含超出上限或目录中无法识别的行）」；32 个且无隐藏时提示可能另有成员），`agentNodes` 缺失或目录不可用时显示仅计划的回退说明。
   - **Token 构成**（`TokenShareBar`）— 保留 v0.8 子代理占比视图：已归位 / 机动堆叠条 + 独立运行中占比，带数量与百分比；已知合计（「已知合计」）；「有读数 x/y」；未知 Token 读数不计入合计、单独显示、绝不当作 0；继承历史警告（「含继承历史（合计可能重复）」）；口径「已归位 / 机动 · 成员占比 · 非成本结论」。（主理人+子代理合计与缓存读占比见下方的会话成本面板。）
   - **会话成本**（`SessionCostPanel`，v0.9.0）— 总 Token = **主理人 + 已知子代理**（四桶合计、含缓存读）、主理人/子代理拆分、四桶条、缓存读占比环，以及中性的 **Host 并发容量 vs 模式预算** 仪表（运行中 / 已派 / 归位 x/y 对照模式常规/复杂区间与 Host 容量；刻度轴为 0–Host 容量，无容量读数时取 0–模式上限，两者都不可读时不绘制仪表）。始终显示口径 **四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费** 与完整脚注。未知值显示 `—`；主理人或子代理读数缺失时相关合计降级为 `—` 并说明覆盖度（x/y）；绝不伪造 0。缺少 `leadTokens`/`leadCacheReadTokens`/`childrenCacheReadTokens` 的旧 Host 快照不渲染本面板与卡片成本行（子代理口径的 `TokenShareBar` 保留）。
   - **舰队时间线**（`FleetTimeline`）— 共享轴从最早记录的目录 `createdAt` 到最晚记录终点；存在运行中/无终点成员时到观测时间。每行从成员 `createdAt` 开始；运行中延伸到观测时间；已结束/状态未知取最近回合结束或 `timelineEnd`；无终点仅画起点；缺 `createdAt` 显示「缺少创建时间：未绘制轨道」；缺观测时间时不绘制轨道（绝不用当前时间补造）。有记录终点的 unknown 行用虚线轨道 + 菱形终点；运行行有渐变段与终点脉冲。超过 8 行时先显示前 8 行，提供 `展开其余 N 行` / `收起至前 8 行`（按钮在 `role="img"` 之外，`aria-expanded`/`aria-controls`，有「已折叠 N 行」状态行，可读行列表保持完整，折叠状态在轮询间保留）。带 Token/回合/步骤列与口径句，明确不代表阶段进度或完成度。
   - **说明** — 截断、运行中/归位/Token 计数仅基于已入图成员、完整实时成员与状态看官方「子智能体」分栏、Token 口径与继承说明；`agentNodes` 缺失时本区只显示仅计划说明，不伪造成员、计数或时间线。
3. **交付回执**（`ReceiptCard`，v0.9.0）— 位于编队总览之后、计划 KPI 之前。展示回执总体状态（`covered` / `partial` / `uncovered`），带形状 + 文字 + 颜色（✓ 已覆盖 / ◐ 部分覆盖 / ○ 未覆盖）、分段条与图例、逐条验收项及其引用证据、`verification` 文本（含未独立验证项）、已知缺口、方向与时间。徽标 **主理人自报 + 证据 · 非自动验收** 常显；“覆盖”从不写成“通过”，“独立验证：待复核”也不代表通过。状态：无 `receipt` 字段（旧 Host）→ 不渲染回执区，hero 显示 `—` /「无回执字段」并只保留 1 处「旧 Host」提示；`receipt: null`（新 Host，尚未写回执）→ 诚实空态「尚未写交付回执」，不显示 0/0 覆盖；有回执 → 上述卡片。畸形回执会令快照被整体拒绝；只保留最新一份回执。
4. **计划 KPI** — 模板岗位 / 派员预算 / 提示词上限 / 验收；注明提示词上限是建议、不是硬并发。
5. **约束与交付** — 约束总览四格（闸门/验收/写域/交付 + 小图形）；计划闸门 `GateRail`（`G1`、`G2`…，提示词约束，不显示通过/阻断/归属，不映射阶段流）；模式要求 `VerificationMeter`（可选=1、建议=2、强制=3，是要求强度而非进度）；写域边界与交付物。闸门仍是提示词层；模式不可热切换，方向可切换。
6. **计划层详情（默认折叠 `<details>`）** — v0.7.0 计划层图表：计划 vs 预算尺只保留中性提示（无轻量提示、无固定人数/补员措辞；`swarm-pro` 低于常规区间时提示 5 个模板岗位可按任务规模增派视角、不强制补员）、预算口径、SVG 阶段流（宽/窄按容器切换，R/W 编码，`role="img"` + 完整 `aria-label`）、读写与模型构成条、席位表（模型 / 席位 id / 强度 / 写域）与模型策略。内容全部保留，只是不再占据首屏。
7. **已归位席位执行明细（有 `agentNodes` 时折叠；旧 Host 直接可见）** — v0.6.0 只读聚合与 v0.7.0 已归位席图表，仍只覆盖已归位席：KPI 行（已派 / 运行中 / 占用/上限 / 已归位）、容量条、归位点阵、席位执行卡（状态、token 条、回合/步骤、最近活动、当前/下一模型、继承徽章、归位来源）、迷你派员时间线（`createdAt → lastTurnEndedAt`，运行中到观测时间；不补造结束；固定口径句）、观察时间与降级说明。`snapshot.agentNodes` 缺失（旧 Host 或目录不可读）时本区**不折叠**，旧快照仍可直接看到聚合与诚实降级（catalog unavailable/partial、`agents` 缺失、投影缺失 → `—`/说明，绝不显示 `0`）。区内明确提示未归位/机动成员见上方「编队总览」。
8. **脚注区** — 可折叠「主理人指引」；切换提示（`/swarm direction <id>` 只影响后续步骤，不取消/重启已有子代理）；边界句（「编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。」）；可折叠「数据来源与口径」（计划/运行态来源、截断/「另有 N 个未入图」规则、Token 口径）。
9. **回退** — 加载、非蜂群（「当前会话不是蜂群模式」）、未选方向、错误/重试（刷新失败保留旧快照并给重试行）与 overlay 行为保留。面板在固定高度右栏 tab body 内自持纵向滚动容器（`overflow-y: auto`、`overflow-x: hidden`），按容器宽度切换布局而非横向滚动。

### 会话悬浮卡片

`conversation.session.panel.section`，id `swarm-formation`，order 1100：

- **Quiet Precision 紧凑会话卡（v0.10.0）** — 卡片首行是品牌 mark + `蜂群编队` 与实色 accent `打开编队` CTA，随后是 meta（方向 · 模式 · 观察时间；方向切换只影响后续步骤）、20px 编队标题、四事实（运行中 / 已归位 / 总 Token / 交付回执；绿只表运行中，回执为墨/琥珀/红）、4 阶段归位轨（`MiniFormationGraph`，计数 + 状态形状 + 文字）、紧凑成本行（总 Token / 缓存读 / 并发）与回执行（三态分段条 + `回执 …` 或 `尚未生成`）、与回执同源的「还差」摘要，以及页脚 `主理人自报 + 证据 · 非自动验收` + `只读快照`。卡片内不再有深色迷你 hero、图例、闸门 chips 或预算行。卡片「还差」为回执同源的计数摘要（`N 项（G 项未验证 · P 项验收未完全覆盖）`）；gap 名称在侧栏 hero 与回执卡中保留。实测：340 裸 309.7 / 含壳 371.7；360 裸 309.7；300 裸 349.7 / 含壳 411.7；空回执 328.9 / 390.9。
- **旧 Host 兼容** — 无 `agentNodes`/成本/`receipt` 时，成本与回执行、自报徽标省略；事实诚实降级（计划字段 / `—`），不伪造 0；卡片仍可打开侧栏。
- **历史 v0.9.0 会话卡（已被取代）** — 旧的深色迷你 hero + 迷你网络 + KPI 格 + 预算行 + 闸门/验收 chips 已在 v0.10.0 Quiet Precision 移除；v0.9.0 截图与 demo 作为历史保留。
- 加载中与非蜂群会话隐藏。overlay 模式下点击「打开编队」会关闭浮层。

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

### 会话成本字段（v0.9.0）

选择了方向时，`formation(sessionId)` 还会返回三个增量成本字段（与 `agentNodes` 相同的出现规则：未选方向或旧快照时省略）。它们驱动会话成本面板、hero 的总 Token 摘要与卡片成本行。

| 字段 | 含义 | 官方数据源 |
| --- | --- | --- |
| `leadTokens` | 根会话四个 `tokenUsage` 桶（未缓存输入、输出、缓存读、缓存写）之和；根投影不可读时为 `null` | 根会话 `tokenUsage` 投影，**仅**从 live 会话读取——绝不读根日志 |
| `leadCacheReadTokens` | 根会话的 `cacheReadTokens`；与 `leadTokens` 同范围/同出现规则 | 同一根 `tokenUsage` 投影 |
| `childrenCacheReadTokens` | 所选 `agentNodes` 的 `cacheReadTokens` 之和；任一所选节点缓存读未知、未选方向、或目录不可读但非空且无可识别节点时为 `null`；`ok` 目录且无后代时如实为 `0` | 所选节点的 `tokenUsage` 投影 |

**如何读数。** 会话成本面板的**总 Token = 主理人（`leadTokens`）+ 已知子代理**（所选 `agentNodes` 的已知 Token 合计）；四桶条与缓存读占比由缓存读环与 `缓存读 X / 总 Y` 呈现。`leadTokens` 与 `leadCacheReadTokens` 通过对根会话 live `tokenUsage` 投影的受保护 `getProjections` 调用读取；服务或投影缺失时保持 `null`，界面显示 `—`（绝不显示 `0`）。子代理 Token 合计沿用 `agentNodes` 的四桶会话累计口径（fork 子代含继承历史，父子可能重复计入——面板会警告并标注）。32 节点截断与无法识别的行意味着子代理侧可能是部分和：面板报告「已知子代理 x/y」/未知数量，并在 `subagentCount > agentNodes.length` 时标注；未知读数不计入合计，并使相关合计降级为 `—`。这些都不是计费账单；合计只覆盖 DSH 公开投影能提供的数据。

**Host 容量 vs 模式预算。** 并发仪表把 `运行中`（实时 agent 状态）、`已派`（`subagentCount`）与 `归位 x/y` 对照当前模式常规/复杂区间与 Host 的 `runtimeCapacity.limit`；它是比较，不是限制或通过/失败裁决。模式数字是提示词预算（`swarm` 4–6 / 6–10 / 上限 12；`swarm-pro` 6–8 / 8–12 / 上限 16）；Host 的 subagent 容量才是硬并发上限，因此模式上限高于 Host 容量时实际不可达。

### 交付回执（`receipt`，v0.9.0）

`formation(sessionId)` 返回可选的 `receipt: DeliveryReceipt | null`，读取自插件自己的 `<DSH_HOME>/swarm-formation/<stem>.receipt.json`（与方向 journal、席位绑定同目录；`0600`、原子写、每会话队列，`{ version: 1, receipt }` 结构；缺失或畸形文件读作“无回执”）。只由 root-only 的 `swarm_receipt` 工具写入。快照**没有** `receipt` 字段表示旧 Host；`receipt: null` 表示新 Host 尚未写回执。

| 字段 | 含义 | 约束 |
| --- | --- | --- |
| `summary` | 主理人的交付摘要（完成了什么、结果在哪里、是否可交付） | 非空，≤2000 字符 |
| `acceptance[]` | 1–12 个验收项：`criterion`（≤300）、`evidence`（≤1000，具体可核对）、`status`（`covered` / `partial` / `uncovered`） | 1–12 项 |
| `verification` | 做了哪些独立验证及结果；**未**独立验证的内容也写在这里；省略时为 `null` | ≤1000 字符或 `null` |
| `gaps[]` | 已知缺口/未验证项 | 0–12 条、每条 ≤300 字符 |
| `createdAt`、`direction` | 回执写入时间（ISO 8601）与当时方向（或 `null`） | 字符串 / `string | null` |

**整体状态。** 回执总体状态由验收项计数推导，绝非隐式裁决：**全部 covered → `covered`（`已覆盖 c/t`）**；**全部 uncovered → `uncovered`（`未覆盖 u/t`）**；**其余 → `partial`（`部分覆盖 c/t`，包含所有项均为 `partial` 的回执）**；验收项为空 → `none`。hero 的验收覆盖使用同一 `overallText` 与计数（`c/t`），因此卡片、hero 与图例不会不一致；「还差：…」列出 gaps 以及 `partial`/`uncovered` 项。

**回执是什么、不是什么。** 它是**主理人自报 + 引用证据**，不是自动验收结论：插件不验证证据、不阻断交付、不判定通过或失败；`covered` 只表示“主理人为此验收项引用了证据”，从不等于“通过”；「独立验证：待复核」也不是通过。只保留最新一份回执（再次调用会覆盖旧的）；畸形回执会被严格快照解析器拒绝（整个快照无效），磁盘上的畸形回执读作“无回执”。旧 Host 不会收到假的“无回执”提示，因为字段是缺失而非 `null`。回执是插件本地文件，**不是** Mission Deck 账本。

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
- **绑定不检查存活**：官方目录会保留已结束的子代理，所以已结束代理可能一直显示为已归位，直到用新名字重新绑定该席位（`swarm_seat`）或切换方向（会清空显式绑定；切回旧方向时仍在目录中的同名子代理会再次绑定）；目前没有 unbind 命令。没有单独命名的模板席位会继续显示「未归位」——这是预期（模板岗位可拆分/复用）；未归位的真实成员仍会出现在编队总览的机动组中。

### 边界

- **只读编队总览（0.8.0 边界变化）** — 侧栏与会话卡片列出**全部真实后代**（已归位、未归位、嵌套、机动），最多 32 个，含名字、状态与（可读时）Token/模型/强度。它是揭示层，不是编排控制台：**不做阶段进度/完成度**、不做逐工具活动流、不提供改派/Stop/控制，也不是第二套子代理控制台。实时成员、Stop/续接与详情仍归 DSH 官方**子智能体**分栏。`seatAssignments` / `seatRuntime` 与已归位图表仍只覆盖已归位席，不扩展到未归位成员。
- **交付回执（v0.9.0）** — `swarm_receipt` 把主理人自己的摘要、验收证据、独立验证说明与已知缺口记录在插件自有文件中；它自报、非约束，不执行或验证证据，不阻断或自动接受交付，也不是第二套验证账本（“覆盖 ≠ 通过”）。只保留最新一份回执；没有该字段的旧 Host 不渲染回执区。
- **不重做 Mission Deck 账本** — 蜂群编队不写、不复制 Mission Deck 的验收/证据账本；交付回执是独立的、自报的插件文件，不是 Mission Deck 的替代品。
- **不直接读私有日志、不提供控制** — 执行数据只来自 DSH 官方公开服务与投影（以及插件自己的 journal、席位绑定与回执文件）；插件不直接读取私有日志文件、不提供 Stop/控制，也不写 DSH 会话日志。官方 `subagents.listDescendants` 遍历在冷分支上可能自行观察冷父会话；插件自己的深读（`observeSession`）仅限已归位且非 external 的席位，未归位节点只用 headers + 投影缓存。成本字段只从 live 会话投影读取根的 `tokenUsage`——绝不读根日志。
- **不依赖 `dsh-context`** — 插件不要求、不导入、不深链 `dsh-context`；界面只以文字引导用户通过官方子智能体视图与 `dsh-context` 编队查看当前成员。不增加 peer/room 协议、CRDT 状态或第二套子代理控制台。
- **外部任务保持未知** — 外部目录行没有本地会话，显示为状态未知、用量 `—`、无时间线，绝不显示为空闲/已结束，也不加「外部」徽章（不从缺失推断）。
- **名称与上限** — `agentName` 可能是 `label` 或 `path`（不只是短名）；name/label/path 都没有的成员显示固定占位 **未命名成员**，绝不显示原始 agent/session id（id 仅作内部 key）；没有 id 的目录行不入图；列表上限 32，差值（`subagentCount - 节点数`）以「另有 N 个未入图」呈现，不当作已证明的截断。执行快照只存在于只读 Remote 响应中，不写入日志或文件；插件只持久化自己的 journal、席位绑定与最新回执。
- **Token 与成本口径** — `agentNodes[].tokens` 与 `seatRuntime[].tokens` 是平台按子代理的四桶合计（含缓存），会话累计，fork 含继承历史（父子可能重复计入），不含主理人，**不是计费或成本结论**。v0.9.0 成本字段新增主理人根 `tokenUsage`（四桶 + 缓存读）与所选子代理的缓存读，使成本面板可呈现主理人 + 子代理；子代理侧可能不完整（32 上限/无法识别的行），面板会说明；未知读数不计入合计（或使相关合计降级为 `—`），绝不当作 0。任一已选子代理缓存读未知时 `childrenCacheReadTokens` 为 `null`。fork 继承可能重复计入；这些都不是计费。
- **移除 `swarm-lite`（0.9.0 不兼容变更）** — 旧 `swarm-lite` 会话无法在新 DSH 进程中恢复（无 fallback/隐藏 preset 机制）；`isSwarmPreset('swarm-lite') === false`，因此 `/swarm`、三个工具、提示段与编队面板都会把恢复后的 lite 会话按非蜂群处理。见[从 0.8.x 升级（移除 swarm-lite）](#从-08x-升级移除-swarm-lite)。
- **非蜂群会话** — 侧栏说明当前会话不是蜂群模式，会话卡片不出现。
- **只读 Remote** — Host 的 `formation(sessionId)` 按 sessionId 授权，返回两个界面共用的快照。计划数据来自插件 journal；执行聚合/节点来自官方目录与席位绑定存储；成本字段与回执来自根/节点的官方投影与插件的 `<stem>.receipt.json`；投影来自官方公开服务。插件不写 DSH 会话日志。
## 数据与架构
- `modes.json`：两个 Agent preset（`swarm`、`swarm-pro`）及其分诊/预算/模式验收要求；其 `"default": "swarm"` 只是声明（实际默认由 profile 的 `agent-preset-registry.selectedDefault` 决定）。
- `directions.json`：六个方向的阵型 playbook（阶段、带全局唯一席位 id 的 role 槽位、闸门、交付物、写域、模型策略、主理人指引）；
- `personas/*.md`：每个模式的 persona（由 `scripts/sync-standard.mjs` 生成进 `cordis.patch.yml`）；
- `src/index.ts` 与 `src/host/`：Host——方向 journal、席位绑定存储（`<stem>.seats.json`）、交付回执存储（`<stem>.receipt.json`）、动态提示段、`swarm_form`（经 `FormationStore.writeFromTool` 原子强制用户优先；精简确认）、`swarm_seat`、`swarm_receipt`、`/swarm`、只读 Remote、`collectRuntime`（位于 `src/host/remote.ts`：聚合、席位归位、`agentNodes` 身份/树、上限选择、单趟节点运行态、主理人/子代理成本字段与快照上的回执）、`collectAgentRuntime`（位于 `src/host/seat-runtime.ts`：headers、投影缓存、仅已归位非 external 席位的受保护深读、根 `tokenUsage` 读取、external/null 处理）；三个工具的 `AgentToolRegistry` 可见性；
- `src/client/`：Client——右侧栏 tab（`HeroBand`、`FormationNetwork`、`TokenShareBar`、`SessionCostPanel`、`FleetTimeline`、`ReceiptCard`、`MiniFormationGraph`；纯模型 `formationGraphModel.ts`、`formation/costModel.ts`、`formation/receiptModel.ts`；计划层图表；已归位席执行图表；默认折叠的运行/计划/执行区；前 6/前 8 渐进展开）、Quiet Precision 紧凑会话卡（4 阶段轨、成本/回执行、还差摘要、无深色迷你 hero）、Remote 客户端、单面板 in-flight 去重的 2.5s 轮询与错误/重试；`typography.ts` 的六档排版 token、`formation/theme.tsx` 的 Quiet Precision 主题 token 与单一静态样式表（无 keyframes）、`tokens.ts` 的图表 token 与文本专用对比色；
- `cordis.patch.yml`：生成的 preset 包（两个 `@deepseek-ai/dsh-agent-preset` 行）加 `swarm-formation` Host 行，不要手改。

方向 journal 位于 `<DSH_HOME>/swarm-formation/<安全 session 文件名>-<hash>.json`，席位绑定位于同目录的 `<stem>.seats.json`，最新交付回执位于 `<stem>.receipt.json`，文件 `0600`、原子写；三者都不写入会话事件日志。`agentNodes`、`seatRuntime` 与成本字段每次观测时从官方公开服务/投影计算，仅随只读快照返回，插件不缓存、不落盘。当前 6 个方向/2 个模式同时固定在代码（`SWARM_PRESETS`、提示文本和测试）与数据里；新增方向/模式需要同步修改数据、代码常量、测试和文档。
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

测试覆盖：方向 journal、选择/切换、命令/工具参数校验（含非蜂群与子代理拒绝）、精简 `swarm_form` 结果与注入 playbook、`swarm_receipt` 校验/存储/可见性与回执快照契约、动态提示段、Remote 解析与快照严格校验（含成本字段、回执与畸形输入拒绝）、席位 id 与 5 个模板岗位口径、`agentNodes` 身份/树/选择/截断/深读/external 行为、成本字段采集与降级（根 `tokenUsage`、子代理缓存读、失败 → `null`）、执行态采集与降级、席位归位（`swarm_seat`）、`swarm_form` 用户优先（`writeFromTool`：拒绝、确认、排队竞争、后续用户写入）、三个工具的 Host/Client apply 接线、计划层图表（中性预算、无 lite）、编队网络/Token 构成/会话成本/舰队时间线/回执卡/迷你网络/hero（含未知、继承、孤儿/成环、截断、折叠、空/旧回执与旧 Host 回退）、已归位席执行图表、会话切换隔离、in-flight 去重轮询、错误重试、overlay 行为，以及发布文档守卫。专门的 `test/dom/v09-client.test.tsx` 覆盖 v0.9 成本面板、回执卡、hero 结构、折叠行为与轮询去重。测试数量会随覆盖增长：当前数量以 `pnpm test` 实际输出为准。截图来源与样例见上文「截图」一节（`docs/screenshots/`）。 v0.10 新增可复现视觉 harness `scripts/visual/`（真实组件 + 浅/深/fallback 宿主 token + 无头 Chrome；见 `scripts/visual/README.md`）与 QP 设计守卫；测试数量在实现冻结后更新。 v0.10.0 截图由 `node scripts/visual/shoot.mjs --write-docs` 生成；`test/dom/v10-design.test.tsx` 增加 QP 设计契约守卫；最终测试/构建/审计数字记录于 CHANGELOG Verification。
## 已知限制（v0.10.0）
- **两档模式对旧 `swarm-lite` 会话是不兼容变更** — 没有自动迁移，也没有隐藏兼容 preset；旧 lite 会话无法在新 DSH 进程恢复（历史仍可只读打开；空白会话回退到 Host 默认）。`selectedDefault` 为 `swarm-lite` 的 profile 必须改为 `swarm`，否则新建会话失败。见[从 0.8.x 升级（移除 swarm-lite）](#从-08x-升级移除-swarm-lite)。
- **成本数字是范围受限的估算，不是计费** — 合计 = 主理人 + 已知子代理；32 节点上限或无法识别的行会让子代理侧不完整，fork 继承可能重复计入；主理人/子代理读数缺失时显示 `—` 而不是 0；缓存读占比只覆盖平台 `tokenUsage` 桶能提供的数据；任一已选子代理未知时 `childrenCacheReadTokens` 为 `null`。Host 的 subagent 容量才是硬并发上限——模式上限高于它时，不提高 Host 容量就不可达。
- **交付回执是自报** — `swarm_receipt` 从不运行测试、不验证证据、不阻断或自动接受交付；“已覆盖”表示主理人引用了证据，不代表工作通过；只保存最新一份回执（`<stem>.receipt.json`），没有回执历史、diff 或评审裁决账本。未写回执会显示为「尚未写交付回执」，而不是 0/0 覆盖。
- **32 节点上限与选择策略是已知优化取舍** — `agentNodes` 上限 32，按优先级填充（已归位席 + 祖先 → 运行中 + 祖先 → 目录顺序）；上限不能在界面配置；`subagentCount > agentNodes.length` 只表示「另有 N 个未入图」（无法识别的行也计入）。v0.10.0 中 `机动 / 未归位` 组**默认折叠**为摘要行（人数 + 运行中人数）；完整可读列表与上限说明保留在 DOM；第一次点开组显示前 6 个机动根 + 内层 `展开其余 22 个机动成员` 控件，再点一次才显示全部 30 人（32 节点样例在 420px 下全部展开时页面由 3750px 增至 6278px）；时间线折叠为前 8 行。随包提供 32 节点截图（`sidebar-32-nodes.png`、`sidebar-32-nodes-expanded.png`、`overview-32.png`）：420px 默认整页 3750px（目标 ≤5800）、首屏四区块 2579.8px（≤3000）；720px 2500px（报告，参考 ≤3400）；无横向溢出。
- **轮询与目录成本** — 侧栏与会话卡片各自独立每 2.5s 轮询 `formation(sessionId)`（页面隐藏时暂停；每个面板在自身上一次读取未返回时跳过下一 tick）；`subagents.listDescendants` 在冷父会话上可能内部观察会话（DSH 的 prepared-session 缓存默认 5 条），且选择方向后每轮还会多一次受保护的根 `tokenUsage` 读取。很冷/很深的树仍可能每轮产生成本。插件对未归位节点不做自身深读（仅 headers + 零 I/O 投影缓存），Host 侧不缓存 `agentNodes`，也未在大型真实会话中做性能剖析；没有跨面板共享轮询。
- **高度与契约目标（2027-01-02 冻结；由 `scripts/visual/shoot.mjs` 评估）** — 默认侧栏整页（details 关闭）：**720/6 节点 ≤2800px**、**420/6 ≤4600px**、**32 节点 420 ≤5800px**；首屏四区块（hero + 编队总览 + 会话成本 + 交付回执）：**720 ≤1750px**（mock 1702.8）/ **420 ≤3000px**（mock 2976）；32 节点 @720 仅报告（SPEC ≈3400 参考）；紧凑卡裸 **340/300 ≤360px**、含壳 **340 ≤420px**。产品字号 ⊆ {12,13,14,16,20,28}、字重 ⊆ {400,500,600}、中文 0 字距、0 英文 eyebrow、正常侧栏 `蜂群编队 / 编队与执行` 恰 1 次、可见 `非计费` ≤2 / `非自动验收` ≤1、`覆盖 ≠ 通过` 1 次；无渐变/keyframes；绿只表运行中；回执 covered 用墨色；新 `data-run-details`（TokenShareBar + FleetTimeline）保留 `data-plan-details` / `data-execution-details` / `data-lead-guidance` / `data-source-notes`。v0.9.1 基线在所有高度目标与契约上均不达标（表见 `scripts/visual/README.md`）；**v0.10.0 在最终 harness 运行中通过全部冻结矩阵**：720/6 整页 **2500px**（首屏 **1661.1px**）、420/6 **3790px**（首屏 **2620px**）、32@420 **3750px**、32@720 **2500px**（报告）、紧凑卡 340 **309.7 / 371.7**、360 **309.7**、300 **349.7 / 411.7**、空回执 **328.9 / 390.9**；契约：字号 {12,13,14,16,20,28}、字重 {400,500,600}、最小 12（0 处低于）、0 字距、0 英文 eyebrow、中文 eyebrow 1 次、0 动画、0 渐变、0 阴影、0 可见溢出、可见 `非计费` 1 / `非自动验收` 1 / `覆盖 ≠ 通过` 1、hooks 齐全。**达成方式**：默认折叠 `机动 / 未归位` 组与 `运行明细`（摘要/展开；全部成员与行保留在 DOM），并压缩 masthead/回执/成本；`计划与约束` 保持常显；展开态单列报告（计划详情 3434px、执行明细 3202px、32 节点机动组展开 6278px、空回执 2182px、旧 Host 720 1610px / 420 2372px）。旧 Host 降级只显示 **1 处**可见「旧 Host」（masthead 提示；回执事实显示 `—` /「无回执字段」，总览降级注说明仅计划层、不再重复「旧 Host」；`legacy-host-fallback.png`，对比度 5.2:1，不伪造 0）。没有单独的旧 Host 紧凑卡截图；旧 Host 卡片路径由 DOM 测试覆盖（无成本/回执行、无自报徽标、不伪造 0）。

- **紧凑会话卡高度（v0.10.0 目标：裸 340/300 ≤360px、含壳 340 ≤420px）** — v0.9.0 的 340 卡裸高 369px / 含宿主壳约 429px（v0.8 为 359px），原因是窄宽 `@container` 隐藏规则被内联 `display` 覆盖；v0.10.0 以结构性方式重建紧凑卡（4 阶段轨道、无图例/chips、无深色 mini hero），实测 **340：裸 309.7px / 含壳 371.7px；360：裸 309.7px；300：裸 349.7px / 含壳 411.7px；空回执：328.9 / 390.9**——全部通过目标且不隐藏回执三态、非自动验收徽标与观察时间。截图为最终 harness 渲染（`session-panel-summary.png`、`session-panel-card-360.png`）。
- **侧栏长度与组件体量** — v0.10.0 顺序为 masthead → 编队总览（仅网络；`机动 / 未归位` 默认折叠）→ 会话成本 → 交付回执 → 默认折叠的运行明细（Token 构成 + 时间线）→ 常显的计划与约束 → 折叠的计划层详情 → 折叠的已归位席执行明细 → 主理人指引与数据来源与口径。details 关闭时整页 720 为 2500px、420 为 3790px；展开计划/执行详情或 32 节点机动组会更长（3434px / 3202px / 6278px），这是接受的展开态取舍。v0.10 模块位于 `src/client/formation/`，而 `FormationGraph.tsx` / `FormationPanel.tsx` / `formationGraphModel.ts` 仍是较大文件；纯模型有单元测试，组件用固定样例做 DOM 测试。不使用动效/动画（v0.9 keyframes 已移除），展开不产生动画。
- **尚未端到端运行** — 真实模型调用 `swarm_form` / `swarm_seat` / `swarm_receipt`（含拒绝路径与主理人真实写回执）、真实目录下嵌套/外部/fork 的 `agentNodes`/成本/回执采集、真实 DSH 外壳内点击 v0.10 界面（截图为组件 + 固定样例渲染）、side 会话与重启恢复、降级故障注入仍未端到端执行；0.5.0 的隔离实测使用不会调用工具的 mock LLM，v0.6.0–v0.10.0 路径由单元、接线与 DOM 测试配合固定样例覆盖。
- **无障碍与主题（v0.10.0）** — Quiet Precision 目标：真实浅/深宿主 token 与 fallback 下所有可见文本片段 ≥4.5:1、12px 下限、零动效/动画、形状 + 文字 + 颜色冗余、`role="img"` + 隐藏可读列表、控件位于图形之外。可复现 harness（`scripts/visual/`，见其 README）逐场景实测页/区块/卡高、字号直方图与最小字号、可见文本对比度、横向溢出、keyframes/动画、渐变/阴影声明以及可见 `非计费`/`非自动验收` 次数。v0.9.1 基线（720 浅色页高 3821px、409 个 11px 文本节点、15 个动画、37 个阴影元素、4 个英文 eyebrow）与最终 v0.10.0 实测——20 场景、**可见文本 0 处 <4.5:1**（浅色侧栏 5.0、深色侧栏 7.2、浅/fallback/空卡 5.2、旧 Host 侧栏 5.2、深色卡 8.3）、最小字号 12（0 处低于）、字号 {12,13,14,16,20,28}、字重 {400,500,600}、0 中文/英文字距、0 英文 eyebrow、0 动画、0 渐变、0 阴影、0 可见溢出、可见 `非计费` 1 / `非自动验收` 1 / `覆盖 ≠ 通过` 1——记录于 `scripts/visual/README.md` 与 CHANGELOG Verification。不是 axe/读屏审计。
- **未测量/不宣称** — tokenizer 精确 token 计数（Token 为平台四桶合计）、两档分诊/成本面板/回执的对照或受控 A/B 试验、维护者桌面 profile 刷新后的页面独立截图（已升级 0.10.0 并 recompose；隔离真实外壳已实拍）。安装到桌面 profile 是手动步骤（见 [PUBLISHING.md](PUBLISHING.md)）；v0.10.0 已发布并升级维护者桌面 profile 0.10.0（recompose）；其他 profile 不受影响。用户本地桌面 profile 可能自带旧的 `@local/dsh-swarm-preset` bundle 与 `selectedDefault`/Team 设置，它们不是包默认值。
- **数据来源限制** — `agentName` 可能回退到 `label`、`path` 或固定占位 **未命名成员**（绝不回退原始 id）；无 id 的行计入但不入图；外部行显示状态未知、无用量/时间线、无外部徽章；缺失字段显示 `—` 而非 `0`；并非每种部分服务失败都保证逐字段原因行；`runtimeCatalog: 'partial'` 时计数可能偏小。旧 Host 无 `agentNodes` 时保留仅计划总览与旧聚合块；无 `seatRuntime` 时不渲染席位卡与迷你时间线；无成本字段时不渲染成本面板/成本行；无 `receipt` 字段时不渲染回执区（hero 显示 `—`）。有 `agentNodes` 但无成本字段的旧 Host 仅保留子代理口径的 Token 条。
- **此前遗留范围** — `swarm_status()` 尚未实现（`/swarm` 和只读 Remote 提供等价信息）；还没有输入框 dock、方向编辑器、多语言（界面仅中文）、模型策略 brief 导出、写域冲突提示、Mission Deck 只读入口、回执历史/diff 或评审裁决账本。`fork`/`side` 会继承父 preset 的静态 persona 与历史（动态段与工具已抑制）；fork 的 token/回合/成本计数按设计含继承历史（仅徽章与重复计数警告，不做扣减）。
- **席位归位限制** — DSH 0.4.0-rc.1 中子代理名称在会话生命周期内唯一，席位 id 作为 `name` 每个会话只能用一次；需要重新归位时用新名字并调用 `swarm_seat(seat, fresh-name)`。绑定不检查存活：已结束子代理可能一直显示为已归位，直到重新绑定或切换方向；目前没有 unbind 命令。
- **提示词层约束** — 计划闸门与模式验收要求是提示词约束（不阻断、不自动验收）。模式不能热切换；方向切换只影响后续步骤，不取消/重启已有子代理。不是编排运行时、验证账本、实时蜂巢地图或跨设备 Agent Hive；不增加 peer/room 协议、CRDT 状态或第二套子代理控制台；不依赖 `dsh-context`，深链未实现（仅文字引导）。本 preset 未启用 Stop/控制或 `interrupt_agent`。
## 评估报告
v0.8.0 的设计、实现与验证记录——包括从「只列已归位席」到「全部后代（≤32）只读总览」的边界变化、`AgentNode` 契约、Token 口径分析、用户优先修复与剩余缺口——汇总在下面的独立评估报告中。它评估的是 **v0.8.0（三模式时期）**；v0.9.0 已收敛为两模式，并新增成本面板、交付回执与 Aurora Command 视觉升级——0.9.0 的行为见 [CHANGELOG.md](../CHANGELOG.md) 与本 README：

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
