# Swarm Formation 设计稿与 Demo

本目录收的是**设计参考**，不是插件实机 UI。当前（v0.8.0）的组件实拍与实测见 [`docs/screenshots/`](../docs/screenshots/) 和评估报告 [`docs/reports/swarm-mode-report.html`](../docs/reports/swarm-mode-report.html)。

## v0.8 编队图设计稿

- [`v0.8-formation-graph-mock.html`](v0.8-formation-graph-mock.html)：**交互设计稿**（单文件、无外部请求；可切换方向/状态/截断等样例状态）。它用于评审 v0.8「编队总览」的信息层级、宽/窄布局、状态矩阵与迷你卡，**不是插件实机 UI**，也不读取任何真实会话数据。
- [`v0.8-formation-graph-design.md`](v0.8-formation-graph-design.md)：配套设计规范（信息架构、组件 Props、布局算法、状态矩阵、视觉规范、验收清单）。实现落在 `src/client/FormationGraph.tsx` 与 `src/client/formationGraphModel.ts`；实现与设计稿的差异（例如为了不丢信息，旧计划层图表与已归位席执行明细保留为默认折叠区）以代码与截图为准。

## 历史 Demo（v0.4 / M1-slim 静态设计稿，仅作历史对照）

- [`swarm-formation-sidebar.html`](swarm-formation-sidebar.html)：v0.4 的**侧栏主视图**静态设计稿（M1-slim 计划层预览）；
- [`swarm-formation.html`](swarm-formation.html)：v0.4 的**悬浮摘要**静态设计稿；
- 对应旧截图：`swarm-formation-sidebar.png`、`swarm-formation.png`（v0.4 设计稿渲染，不是当前版本截图）。

> 这两个页面里的「不显示子代理名单/状态」「不列未归位名单」「不重复官方姓名/状态」是 **v0.4–v0.7 的旧边界**，已被 v0.8.0 的**只读编队总览（全部真实后代 ≤32，含未归位/嵌套/机动）**取代。页面顶部已加历史提示条；它们保留作设计演进对照，不代表当前插件能力。

## v0.8.0 实际能力（摘要）

- 右侧栏首屏：header → **编队总览**（编队网络：主理人 → 阶段 → 席位 → agent，含已归位/未归位/嵌套/机动；状态 运行中/未运行/状态未知/未归位；Token、模型/强度、继承、归位来源、父子连线）→ Token 构成 → 舰队时间线 → 计划 KPI → 约束与交付；
- 旧的计划层图表（预算尺、阵型、席位、构成条）与已归位席执行明细（容量条、归位点阵、执行卡、迷你时间线、旧聚合）保留为默认折叠区；旧 Host（无 `agentNodes`）时旧执行聚合直接可见；
- 会话悬浮卡片：迷你编队图 + 预算行 + 闸门/验收 chips +「打开编队」；旧 Host 回退到旧迷你执行行；
- 仍是只读揭示层：无阶段进度/完成度、无 Stop/控制；实时成员与控制看官方「子智能体」分栏；不直接读私有日志、不依赖 `dsh-context`；计划闸门与模式验收仍是提示词约束；
- `swarm_form` 不能覆盖用户用 `/swarm direction` 指定的方向（只能确认同方向）；
- 样例数据均为虚构；完整说明见 [README.md](../README.md) / [docs/README.zh.md](../docs/README.zh.md)、[CHANGELOG.md](../CHANGELOG.md) 与 [ROADMAP.md](../ROADMAP.md)。

## 打开方式

```bash
open v0.8-formation-graph-mock.html
open swarm-formation-sidebar.html   # 历史 v0.4 设计稿
open swarm-formation.html           # 历史 v0.4 设计稿
```

或本地静态服务：

```bash
python3 -m http.server 8000
# http://localhost:8000/v0.8-formation-graph-mock.html
```
