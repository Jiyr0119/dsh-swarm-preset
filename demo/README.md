# Swarm Formation 交互 Demo

两个单文件页面，均无外部请求、无构建依赖：

- [`swarm-formation-sidebar.html`](swarm-formation-sidebar.html)：**主视图**，模拟 DSH 右侧栏里的完整「蜂群编队」；
- [`swarm-formation.html`](swarm-formation.html)：**轻量入口**，模拟会话悬浮面板里的编队摘要。

## 验证什么

- 侧栏完整视图如何用横向阵型图展示阶段、岗位节点、写域和闸门；
- 模式 × 方向是两个独立维度：模式决定预算/严格度，方向决定编队/闸门；
- 六个方向（含参考 DSH Go「各想各的」加入的「独立作答」）；侧栏附席位级 model/effort/write 配置表；
- 侧栏与悬浮摘要的分工：侧栏展示完整编队，摘要只给一眼能看懂的入口和关键数字；
- 不重复 DSH 官方子智能体分栏的姓名/状态，也不重复 Mission Deck 的验收/证据账本；
- 所有数据都是虚构样例，用于评审信息层级，不是插件实机 UI。

## 边界

- Demo 顶部模式/方向切换只是切换样例数据。真实 DSH 中：
  - 模式是新建会话时选择的独立 Agent preset（轻量/标准/专业）；
  - 方向是会话内的编队 playbook，已由 `/swarm direction <id>` 或 `swarm_form` 切换；
  - 模式不能在已有会话里热切换；方向切换只影响后续步骤，不重启/取消已存在的子代理。
- M1-slim 的右侧栏/摘要展示模式、方向、阵型、计划岗位、预算/验收、闸门、写域和模型策略；不显示子代理名单/状态，也不复制 Mission Deck 的验收账本。
- 方向运行时、动态系统提示段、`swarm_form` 工具、`/swarm` 命令、右侧栏 tab 与悬浮摘要都已实现；这些 Demo 仍是使用虚构样例数据的设计对照，不是插件实机 UI。

## 打开方式

```bash
open swarm-formation-sidebar.html
open swarm-formation.html
```

或者：

```bash
python3 -m http.server 8000
# http://localhost:8000/swarm-formation-sidebar.html
# http://localhost:8000/swarm-formation.html
```
