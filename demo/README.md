# Swarm Formation 交互 Demo

打开 [`swarm-formation.html`](swarm-formation.html) 即可（单文件、无外部请求、无构建依赖）。

## 这页验证什么

- 会话悬浮面板里的「蜂群编队」如何展示**模式 × 方向**；
- 五个方向的阵型、计划岗位槽位、交付物、闸门、写域和模型策略；
- 它**不**重复 DSH 官方子智能体分栏的姓名/状态，也**不**重复 Mission Deck 的验收/证据账本；
- 所有数据都是虚构样例，用于评审信息层级，不是插件实机 UI。

## 边界

- Demo 顶部模式/方向切换只是切换样例数据。真实 DSH 中：
  - 模式是新建会话时选择的独立 Agent preset（轻量/标准/专业）；
  - 方向是会话内的编队 playbook，计划用 `/swarm direction <id>` 或 `swarm_form` 切换；
  - 模式不能在已有会话里热切换；方向切换只影响后续步骤，不重启/取消已存在的子代理。
- M1 的真实「蜂群编队」面板只展示模式/方向/阵型/计划槽位/闸门/写域/模型策略；是否显示一个来自官方目录的子代理汇总人数仍在确认。
- 方向运行时、动态系统提示段、`swarm_form` 工具、`/swarm` 命令都是 M1 实现；当前项目只有三模式 preset 和本 Demo。

## 打开方式

```bash
open swarm-formation.html
```

或者：

```bash
python3 -m http.server 8000
# http://localhost:8000/swarm-formation.html
```
