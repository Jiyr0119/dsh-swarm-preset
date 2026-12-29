# Swarm Deck 交互 Demo

打开 [`swarm-deck.html`](swarm-deck.html) 即可（单文件、无外部请求、无构建依赖）。

## 这页验证什么

- 会话悬浮面板里的「蜂群任务卡」应该长什么样；
- 轻量 / 标准 / 专业三种模式的预算、验收要求、子智能体数量如何区分；
- 卡片只展示「模式 / 预算 / 子代理 / 下一步」，不重复 Mission Deck 的验收和证据账本；
- 模式与任务都是虚构样例，用于评审信息层级，不是插件实机 UI。

## 与真实实现的边界

- Demo 顶部的模式切换只是切换**样例数据**；真实 DSH 中模式是新建会话时选择的独立 Agent preset。已有会话不能热切换（DSH 在首轮后锁定 preset）。
- M1 的真实卡片只读取：
  - 当前会话的 `agentPreset` 投影；
  - 主理人可见的本地子代理目录（`subagents.listDescendants` 的 `kind: 'child'` 行）；
  - `modes.json` 里的模式名称、预算和说明。
- M1 的子代理状态只能区分 `running` / `inactive`；Demo 里为了示意用了「运行中 / 已结束」。专业模式的「复核中」、下一步推导和 Mission Deck 联动属于 M2 规划，M1 会如实降级，不造数据。
- 卡片是只读视图：不启动子代理、不修改会话、不调用模型、不联网。

## 打开方式

```bash
open swarm-deck.html
```

或者：

```bash
python3 -m http.server 8000
# http://localhost:8000/swarm-deck.html
```
