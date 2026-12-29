# Swarm Deck 开发路线图

> 版本线：M0 先独立出仓库，M1 做可运行的悬浮任务卡，M2 补专业模式联动，M3 打磨自定义模式，M4 才公开发布。

## 总览

| 里程碑 | 目标 | 状态 |
| --- | --- | --- |
| M0 | 独立项目、3 个模式、生成器、方案、路线图、交互 Demo | ✅ 本轮 |
| M1 | Swarm Deck 只读悬浮卡接入 DSH | ⏳ 下一步 |
| M2 | 专业模式、Mission Deck 可选联动、更多状态 | 计划 |
| M3 | 自定义模式 / 发布前打磨 | 计划 |
| M4 | npm 发布、Show Your Plugins、升级 CI | 计划 |

## M0 — 项目独立与模式包

**交付**

- 新目录 `dsh-swarm-preset`，与其余 DSH 插件同级；
- `modes.json` + `personas/swarm-lite.md`、`swarm.md`、`swarm-pro.md`；
- `scripts/sync-standard.mjs` 从安装内标准预先生成 3 个 preset 声明；
- `docs/PLAN.md`、`ROADMAP.md`、`README.md`、MIT LICENSE；
- `demo/swarm-deck.html`：可独立打开的悬浮任务卡 Demo（样例数据、模式切换、明示非插件 UI）。

**验收**

- `node scripts/sync-standard.mjs --check` 通过；
- `cordis.patch.yml` 含 `swarm-lite` / `swarm` / `swarm-pro`，每个的插件清单与标准预设一致；
- 三个 persona 的派员预算与 `modes.json` 一致；
- Demo 可离线打开、模式切换可改变卡片、没有内部敏感数据。

## M1 — Swarm Deck 只读卡

**交付**

- `src/index.ts`：Host 只读 Remote `swarmDeck.snapshot(sessionId)`；
  - 通过 `agentPreset` 投影识别当前模式；
  - 通过 `ctx.subagents.listDescendants(sessionId)` 读本地子代理；
  - 从 `modes.json` 读预算/名称/说明；
  - 返回 `{ mode, budget, agents, counts, capabilities }`，失败返回明确错误。
- `src/client/index.tsx`：注册 `conversation.session.panel.section`（id `swarm-deck`，order 1100）；
- 悬浮卡：模式徽标、预算、子代理列表、运行/结束计数、验收要求提示；
- 只在蜂群模式会话显示；非蜂群不渲染；面板隐藏不轮询；
- 不新增工具、不写会话、不开新 agent、不联网；
- 测试：模式识别、子代理过滤、空数据、错误、隐藏逻辑、DOM 渲染；
- 隔离 profile 安装验证。

**验收**

- 安装到 DSH 0.4.0-rc.1 隔离 profile 后，新建 `swarm` 会话能看到卡片；
- 创建 2 个子代理后，卡片显示 2 个名字和运行/结束状态；
- 切到 `standard` 会话不显示卡片；
- `swarm-pro` 显示「强制独立验收」提示；
- 没有任何 Mission Deck 也能工作；
- 卡片失败时显示错误/重试，不伪造数据。

## M2 — 专业模式与可选联动

**交付**

- 专业模式补充复核/反方视角 requirement 的卡片提示；
- 若宿主的 Mission Deck Remote 可用，卡片增加只读的验收摘要和「打开任务舱」入口；没有 Mission Deck 时优雅隐藏；
- 可选显示「下一步」派生（仅依据可靠的子代理/Mission 数据）；
- 截取当前版本、更新 README 截图；
- 保持与 Mission Deck 独立：不写它的 journal，不复制它的完整卡。

**验收**

- 安装/卸载 Mission Deck 时卡片都不报错；
- 专业模式卡片明确显示复核要求；
- 数据缺失时隐藏可选区域，不出现占位假数据；
- 2.5–3 秒轮询不造成可见抖动。

## M3 — 自定义模式与发布前打磨

**目标**

- 文件级自定义模式（M0 已有）补齐文档和校验；
- 评估设置页/命令创建自定义模式：DSH 0.4 的 preset 声明绑定在 bundle/profile 层，动态热改需要谨慎验证；如果不可靠，就明确保留文件级方案；
- 校验/提示自定义模式的 id、顺序、预算、persona 路径；
- 清理发布元数据、图标、英文 README、示例截图；
- 兼容性检查脚本（`sync --check` + 安装冒烟）。

**验收**

- 用户按文档新增一个模式后，`sync --check` 和 DSH roster 均能识别；
- 错误配置（重复 id、缺失 persona、非法顺序）给出可操作报错；
- 发布包不包含本地路径、凭据或未公开截图。

## M4 — 发布

**交付**

- 独立 GitHub 仓库 `Jiyr0119/dsh-swarm-preset`；
- 移除 `private`，补 `repository`、`homepage`、`bugs`；
- npm 发布 `@jiyr0119/dsh-swarm-preset`；
- 更新 Show Your Plugins（独立帖 + 截图）；
- 升级 CI：标准预设漂移检查、安装冒烟、发布流程。

**验收**

- 新用户用 `dsh plugin --profile desktop add @jiyr0119/dsh-swarm-preset` 一次安装成功；
- `swarm-lite` / `swarm` / `swarm-pro` 全部在 roster 中且 `broken: null`；
- 0.4 新版本升级后 `sync --check` 能发现漂移；0.5 被 `engines.dsh` 拒绝而不是静默坏掉。

## 暂不承诺

- 同一会话内热切换模式（DSH 当前锁定 preset；可以提议上游支持）。
- 把数量从「提示词预算」变成 DSH 运行时硬限制（需要额外的监督/配置实现）。
- 把所有模式打包成默认模式（用户自行选择；不会静默改设置）。
