# Swarm Formation 设计稿与 Demo

本目录收的是**设计参考**，不是插件实机 UI。当前最新工作树（v0.10.0，**未发布**）的组件实拍与实测见 [`docs/screenshots/`](../docs/screenshots/)、[`README.md`](../README.md) 与 [`docs/reports/v0.10.0-delivery.md`](../docs/reports/v0.10.0-delivery.md)；已发布版本（0.9.1 / 0.9.0）的历史记录见 [CHANGELOG.md](../CHANGELOG.md) 与 v0.9.0 交付摘要；v0.8.0 评估报告 [`docs/reports/swarm-mode-report.html`](../docs/reports/swarm-mode-report.html) 的评估对象是 v0.8.0 三模式时期。

## v0.10 Quiet Precision / 静默精密（设计稿归档，不随实现完成而视为实机截图）

- [`v0.10-quiet-precision/`](v0.10-quiet-precision/)：v0.10 设计阶段归档——方案规范 [`SPEC.md`](v0.10-quiet-precision/SPEC.md)、可交互评审稿 [`quiet-mock.html`](v0.10-quiet-precision/quiet-mock.html)（`#compact` 看 360 紧凑卡；仅评审用 hash 切换）、审计 JSON（`audit-720/420/compact.json`、`metrics.json`）、对比图 [`current-vs-quiet-720.png`](v0.10-quiet-precision/current-vs-quiet-720.png) 与关键设计稿截图（`quiet-light-720/420.png`、`quiet-compact-card-360.png`），以及 `audit/` 下的 TYPOGRAPHY / VISUAL / NEXT-ROUND / CHALLENGE / IMPACT / appendix 报告与标注图。
- **设计稿 ≠ 实装**：mock 使用简化 fixture 与模拟浅色宿主 token；产品区无文字/装饰限制、无英文 eyebrow、6 档字阶 + 3 字重、无渐变/动效（详见 SPEC §6.4 的 mock 取舍表）。`docs/screenshots/` 中的组件截图已由 `scripts/visual/shoot.mjs --write-docs` 用真实 QP 组件重拍（不再使用 v0.9.0 Aurora 图）：最终运行 20 场景全部通过冻结矩阵，13 张 harness 图 + `mode-selector.png` 已入库。
- `audit/` 报告记录的是对 v0.9.1 的审计与 v0.10 方案推导，不是实现验收结果；`align*.py`、`host-*.css`、`crops/`、`_ref/`、`tools/` 等审计过程垃圾未归档。

## v0.9 Aurora Command / 深空蜂群（历史设计稿）

- [`v0.9-visual-mock.html`](v0.9-visual-mock.html)：**交互设计稿**（单文件、无外部请求；支持 `?theme=dark`、`?only=wide|receipt|narrow|mini`、`?diag=1` 等评审参数）。它用于评审 v0.9 的 **Aurora Command** 视觉语言、成本面板、交付回执卡、折叠与运行态动效，**不是插件实机 UI**，也不读取任何真实会话数据。
- [`v0.9-aurora-design.md`](v0.9-aurora-design.md)：配套设计规范（设计语言、tokens、动效与 reduced-motion、组件规格、可访问性/性能清单、文案红线）。
- **设计稿 ≠ 实装**：实现以 `src/client/**`、`test/dom/**` 与 `docs/screenshots/` 为准。已知差异：
  - 折叠阈值以实现为准：网络按**机动/未归位根成员 >6 先显示前 6**（`展开其余 N 个机动成员` / `收起机动成员（保留前 6 个）`），舰队时间线按 **>8 行先显示前 8**（`展开其余 N 行` / `收起至前 8 行`）；设计稿里的演示阈值（网络 >12 / 时间线 >6）仅用于评审。
  - 侧栏 Hero 是纯展示头（不含按钮）；「打开编队」CTA 在会话悬浮卡片的顶行与侧栏 tab 入口。
  - 成本仪表的刻度轴以实现为准：0–Host 容量（无容量读数时 0–模式上限；两者都不可读时不绘制仪表），不是设计稿里的固定 16 格。
  - mock 里的主题切换、两档模式切换开关、手动折叠开关仅用于评审；产品中模式是静态 pill（会话创建时锁定），折叠状态由用户点击原生按钮控制。
  - 设计稿中的 `DESIGN-09` 交付对象（client-v09）等文字是设计阶段记录，不代表额外成员/功能。

## v0.8 编队图设计稿

- [`v0.8-formation-graph-mock.html`](v0.8-formation-graph-mock.html)：v0.8 编队总览的**交互设计稿**（单文件、无外部请求；可切换方向/状态/截断等样例状态）。它用于评审 v0.8「编队总览」的信息层级、宽/窄布局、状态矩阵与迷你卡，**不是插件实机 UI**。
- [`v0.8-formation-graph-design.md`](v0.8-formation-graph-design.md)：配套设计规范（信息架构、组件 Props、布局算法、状态矩阵、视觉规范、验收清单）。实现落在 `src/client/FormationGraph.tsx` 与 `src/client/formationGraphModel.ts`（0.9.0 起保留原位并做视觉升级）；实现与设计稿的差异（例如旧计划层图表与已归位席执行明细保留为默认折叠区）以代码与截图为准。

## 历史 Demo（v0.4 / M1-slim 静态设计稿，仅作历史对照）

- [`swarm-formation-sidebar.html`](swarm-formation-sidebar.html)：v0.4 的**侧栏主视图**静态设计稿（M1-slim 计划层预览）；
- [`swarm-formation.html`](swarm-formation.html)：v0.4 的**悬浮摘要**静态设计稿；
- 对应旧截图：`swarm-formation-sidebar.png`、`swarm-formation.png`（v0.4 设计稿渲染，不是当前版本截图）。

> 这两个页面里的「不显示子代理名单/状态」「不列未归位名单」「不重复官方姓名/状态」是 **v0.4–v0.7 的旧边界**，已被 v0.8.0 的**只读编队总览（全部真实后代 ≤32，含未归位/嵌套/机动）**取代。页面里的「轻量」档与**三模式**（轻量/标准/专业）是 **v0.4–v0.8 的历史模式集**；v0.9.0 起 `swarm-lite` 已移除，只保留 `swarm` / `swarm-pro`（见 [README 的模式](../README.md#modes) 与 [升级说明](../README.md#upgrading-from-08x-removing-swarm-lite)）。页面顶部已加历史提示条；它们保留作设计演进对照，不代表当前插件能力。

## v0.9.0 实际能力（摘要）

- 右侧栏首屏：**Aurora Hero**（模式 × 方向、来源/时间、阵型、运行中/已归位/总 Token/验收覆盖摘要；「还差」= 回执 gaps + 所有非 covered 项）→ **编队总览**（编队网络：主理人 → 阶段泳道 → 席位/成员卡，含已归位/未归位/嵌套/机动；Token 构成；**会话成本**：主理人+子代理 Token、四桶、缓存读环、Host 容量 vs 模式预算；舰队时间线）→ **交付回执** → 计划 KPI → 约束与交付；
- 旧的计划层图表（预算尺、阵型、席位、构成条）与已归位席执行明细（容量条、归位点阵、执行卡、迷你时间线）保留为默认折叠区；旧 Host（无 `agentNodes`）时旧执行聚合直接可见；
- 会话悬浮卡片：模式/方向徽章 +「打开编队」→ 深色迷你 hero 头（`SWARM · v0.9 · 编队总览` + 观察时间）+ 迷你编队图/KPI 4 格（已派 / 运行中 / 归位 / 子代理）→ 成本行（总 Token / 缓存读 / 并发；非计费在 aria 与 KPI 口径注）→ 回执行（三态条 + `部分覆盖 x/y` 或 `尚未生成`）→ 预算行 → 闸门/验收 chips；裸面板 340 宽 = 369px、300 宽 = 410px（含宿主壳同口径 340 ≈ 429px；v0.8 同口径 359px）；不宣称 ≤360。根因：mini 图例/闸门窄宽 `@container` 隐藏规则被内联 `display` 覆盖；加 `!important` 实测可降至 340→348px、300→338px（均 ≤360）但会在默认窄宽隐藏图例/闸门（300 宽隐藏闸门 chips），本版不做该取舍（维持冻结、记为已知限制）；旧 Host 回退到旧迷你执行行，成本/回执行省略；
- 仍是只读揭示层：无阶段进度/完成度、无 Stop/控制、不直接读私有日志、不依赖 `dsh-context`；计划闸门与模式验收仍是提示词约束；交付回执是主理人自报 + 证据，非自动验收；
- 无障碍/对比度：verify-v09 独立像素采样 0 处可见文本 <4.5（真实浅 min 4.92/4.79、真实深 4.60/4.70、fallback 4.91、卡片 4.92/5.51/6.80、hero 4.79–4.92）；两轮 4 个 P1 修复后第三轮 PASS（见 CHANGELOG Verification）；
- 成本数字（四桶合计、含缓存读、fork 可能重复、非计费）与回执内容均为虚构样例；完整说明见 [README.md](../README.md) / [docs/README.zh.md](../docs/README.zh.md)、[CHANGELOG.md](../CHANGELOG.md) 与 [ROADMAP.md](../ROADMAP.md)。

## 打开方式

```bash
open v0.9-visual-mock.html         # v0.9 Aurora 设计稿（评审用）
open v0.8-formation-graph-mock.html
open swarm-formation-sidebar.html   # 历史 v0.4 设计稿
open swarm-formation.html           # 历史 v0.4 设计稿
```

或本地静态服务：

```bash
python3 -m http.server 8000
# http://localhost:8000/v0.9-visual-mock.html
# http://localhost:8000/v0.8-formation-graph-mock.html
```
