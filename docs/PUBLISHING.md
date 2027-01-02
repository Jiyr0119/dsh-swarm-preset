# 发布手册 / Publishing checklist

> 适用包：`@jiyr0119/dsh-swarm-preset`（当前版本 **0.10.0**，2027-01-02；0.10.0 为 **Quiet Precision** 视觉/字阶/信息架构升级，**已发布 npm**：`v0.10.0` 于 2027-01-02 发布，publish run `53288897228`（3m46s，可见性 attempt 12/40），`dist-tags.latest = 0.10.0`；上一个已发布版本为 0.9.1）
> 仓库：`Jiyr0119/dsh-swarm-preset`（已创建并推送）；npm 包：`@jiyr0119/dsh-swarm-preset`。
>
> **发布方式：GitHub Actions Trusted Publishing（OIDC）。** npmjs.com 已为该包配置 Trusted Publisher（owner `Jiyr0119`、repo `dsh-swarm-preset`、workflow `publish.yml`），不需要 `NPM_TOKEN`，也不需要在本机手动 `npm publish`。
>
> 历史：0.5.0 是首次手动发布；**0.5.1 是首个由 GitHub Actions 发布的版本**；**0.5.2 是修正 0.5.1 发布说明的文档补丁**；**0.6.0 是 M1.5 展示与执行态聚合优化版本，已由 GitHub Actions 通过 `v0.6.0` tag 发布**（publish run `52665585141`；GitHub Release 触发的 run `52665991813` 检测到已发布并幂等跳过；`dist-tags.latest = 0.6.0`）；**0.7.0 是 A+B 图表升级版本，已由 GitHub Actions 通过 `v0.7.0` tag 发布**（publish run `52681455634`；GitHub Release 触发的 run `52681809613` 幂等跳过；`dist-tags.latest = 0.7.0`）；**0.7.1 是侧栏滚动修复，已由 `v0.7.1` tag 发布**（publish run `52688149519`；release 事件 run `52688718900` 幂等跳过）；**0.8.0 是编队总览版本，已由 `v0.8.0` tag 发布**（publish run `52710652152`；npm 于 08:23:24Z 放行；release 事件 run `52710990647` 因暂存版本 E409 按已发布处理——这是 0.9.0 起修复的假绿；GitHub Release `v0.8.0` 已创建；`dist-tags.latest = 0.8.0`）；**0.9.0 是两档模式/成本/回执/Aurora 版本，已由 `v0.9.0` tag（commit `1bb7419`）发布**（publish run `52899723730` 成功，用时 5m10s；可见性轮询日志 `is visible on the npm registry (verified on attempt 18/40)`；`npm view`：version `0.9.0`、`dist-tags.latest = 0.9.0`、`readmeFilename = README.md`；published tarball `dist.shasum = c07890940e1889e99a4e71ce6ad2330fd69eb0b8`；GitHub Release `v0.9.0` 创建于 04:19Z；release 事件 run `52900428708` 因已发布跳过（`already published; skipping`，42s）；本机桌面 profile 已从 0.8.0 升级到 npm 0.9.0）；**0.9.1 是插件展示元数据补丁，已由 `v0.9.1` tag（commit `5bcb3cf`）发布**（publish run `52903342102` 成功，3m32s；可见性 `verified on attempt 11/40`；`dist-tags.latest = 0.9.1`；published tarball `dist.shasum = 7bc53e50…`（90 files，解包 17,436,466 B）；GitHub Release `v0.9.1` 创建于 04:47Z；release 事件 run `52903820161` 跳过成功（45s）；本机桌面 profile 升级到 npm 0.9.1；隔离 profile 实拍验证中英文列表/详情与 640×360 预览，浅/深色与 390px 无横溢）。
> 0.10.0 发布记录：`v0.10.0` tag（commit `4004efd`）；publish run `53288897228` 成功（3m46s；`verified on attempt 12/40`）；`dist-tags.latest = 0.10.0`；published tarball `dist.shasum = 81c172c0114c194c77f37d3697f2d931a479ccfe`（105 files / 14,952,763 B）；GitHub Release `v0.10.0` 创建 11:13Z；release 事件 run `53289363000` 跳过（54s）；桌面 profile 升级到 0.10.0 并 recompose。
>
> 0.9.0 的门禁与发布流程与之前版本相同，测试数量与打包文件数随新增测试/源码/截图变化，**以实际输出为准**。0.9.0 已于 2026-12-31 发布（见 §7）；下文示例命令中的 `0.9.0` 已可用，下一个版本请替换为对应版本号。**0.9.0 的两个特殊点**：① 移除了 `swarm-lite`（不兼容变更，见 §4.4）；② `publish.yml` 不再把 `E409` 当成功，改为轮询 `npm view` 验证可见性（见 §2 与 §5）。**可见性轮询实测**：0.9.0 的 publish 成功后，工作流在第 **18/40** 次（约 4.5 分钟）轮询才见版本可见——与 0.8.0 约 3 分钟的传播窗口一致；40×15s 的默认预算合适，最终日志 `verified on attempt 18/40`，run 成功。

> **0.10.0（Quiet Precision）已于 2027-01-02 发布**：tag `v0.10.0`（commit `4004efd`）；publish run `53288897228` 成功（3m46s；可见性 `verified on attempt 12/40`）；`npm view` version `0.10.0`、`dist-tags.latest = 0.10.0`、`readmeFilename = README.md`；published tarball `dist.shasum = 81c172c0114c194c77f37d3697f2d931a479ccfe`（105 files / 14,952,763 B）；GitHub Release `v0.10.0` 创建于 11:13Z；release 事件 run `53289363000` 跳过成功（54s）；维护者桌面 profile 升级到 0.10.0 并 recompose；独立验收 verify-v10 PASS（无 P1；证据 `/tmp/swarm-v10/verify-v10/ACCEPTANCE.md`）。0.9.x 发布记录与历史保持原样。

## 0. 日常发版（补丁 / 小版本）

1. 更新 `package.json` 的 `version`，并在 `CHANGELOG.md` 顶部加入同版本条目（如 `## 0.9.0 — 2026-12-31`），并把该版本的 Verification 替换为实际门禁/截图输出（0.9.0 的 Verification 在 lead 最终门禁后补全；发布记录见 §7）。
2. 运行 [§1 本地门禁](#1-本地门禁)；全部通过后再提交。
3. 提交并推送 `main`，等待 CI 通过。
4. 触发 `publish.yml`（下面两种方式**选一种**即可）：

   ```bash
   git tag -a v0.9.0 -m "v0.9.0 — <摘要>"
   git push origin v0.9.0
   ```

   或者：

   ```bash
   gh release create v0.9.0 --title "v0.9.0" --generate-notes
   ```

5. 工作流会依次执行：安装依赖 → typecheck → test → 校验 tag 在 `main` 上 → 校验 `package.json` 版本与 tag 一致 → build → check-build → `npm publish --access public --provenance`。发布步骤：
   - 若 `npm view "$PACKAGE@$VERSION" version` 已成功 → `::notice:: … already published; skipping` 并 exit 0；
   - `npm publish` 非 0 且输出不是 `E409` / `previously staged` / `previously published` / `Cannot publish over` 类冲突 → **原样失败，不吞错**；
   - publish 成功**或**命中上述冲突后 → 轮询 `npm view "$PACKAGE@$VERSION" version` 直到返回该版本（默认 `VERIFY_ATTEMPTS=40` × `VERIFY_INTERVAL=15` 秒；可用仓库变量覆盖），可见则 `::notice:: … visible on the npm registry (verified on attempt i/N)` + exit 0；
   - 超时 → `::error:: … still not visible on the npm registry after N attempts x Ms` + exit 1。
   - 因此 **0.9.0 起 run 绿 = 版本已在 registry 可见**；`E409` 不再单独视为成功（它只触发可见性轮询），staged/传播期的「publish 已接受但 `npm view` 仍 404」不会再造成假绿。
6. 发布后按 [§3 发布后核对](#3-发布后核对) 验证；若 publish run 在可见性轮询处失败（`::error:: … not visible`），先按 §5 检查 npm 状态，不要直接宣称发布成功。

> 后续版本都按这个流程发布。**不要再手动执行 `npm publish`**，也不要在本机配置 `NPM_TOKEN`。

## 1. 本地门禁

在仓库根目录（需要 Node 22+、pnpm 11，以及本机安装的 DSH 0.4.0-rc.1 才能跑同步检查）：

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
npm pack --dry-run
```

- `pnpm test` 的用例数随版本增加（0.6.0 新增席位、执行态聚合、`swarm_seat` 与 M1.5 渲染等测试；0.7.0 新增 A 计划层图形、B 席位执行图表、`seatRuntime` 采集/降级/旧 Host 兼容与摘要迷你执行行等测试；0.8.0 新增 `agentNodes` 选择/优先级/截断/深读/external、`swarm_form` 用户优先原子写、编队网络/Token 构成/舰队时间线/迷你编队图、侧栏折叠与旧 Host 回退等测试；0.9.0 新增两档模式与分诊、精简 `swarm_form`、`swarm_receipt` 校验/存储/可见性、成本字段与降级、快照成本/回执严格校验、hero/成本面板/回执卡/前 6 前 8 折叠/in-flight 去重轮询（含 `test/dom/v09-client.test.tsx`）与 `docs.test.ts` 文档守卫等测试）；**以 `pnpm test` 实际输出为准**，不在文档写死数字。
- `node scripts/sync-standard.mjs --check` 依赖本机 DSH，同一检查已在 `ci.yml` 和 `publish.yml` 中省略；它是本地发布前门禁。
- `npm pack --dry-run` 的打包文件数随新增源码/文档变化，**以实际输出为准**；应包含 `lib/`、`src/`、`cordis.patch.yml`、`modes.json`、`directions.json`、`personas/`、`scripts/`、`docs/`（含 `docs/README.zh.md`、`docs/PUBLISHING.md`、`docs/screenshots/*.png`）、`README.md`、`CHANGELOG.md`、`icon.svg`、`ROADMAP.md`、`LICENSE`；不包含 `test/`、`.github/`、`demo/`、`node_modules/` 和 lockfile。
- `npm publish` 前不需要手动 build：`package.json` 的 `prepublishOnly` 仍会执行 `npm run build && npm run check:build`；不过发布前的本地门禁建议先跑一遍。

## 2. GitHub Actions 工作流

- **CI**（`.github/workflows/ci.yml`）：push 到 `main` 和 pull request 时运行 `pnpm install --frozen-lockfile`、`pnpm typecheck`、`pnpm test`、`pnpm build`、`node scripts/check-build.mjs`。
- **Publish**（`.github/workflows/publish.yml`）：由 `v*` tag 或已发布的 GitHub Release 触发；权限为 `contents: read` + `id-token: write`。它会：
  - 校验 tag 所在提交在 `main` 上；
  - 校验 tag 去掉 `v` 后等于 `package.json` 版本；
  - 运行 typecheck / test / build / check-build；
  - 使用 npm Trusted Publishing 执行 `npm publish --access public --provenance`（不写入 `NODE_AUTH_TOKEN`，不配置 `registry-url`）；
  - 已发布版本跳过；非冲突 publish 错误原样失败；publish 成功或 `E409`/已 staged/已 published 冲突后轮询 `npm view` 直到版本可见（默认 40×15s，`VERIFY_ATTEMPTS`/`VERIFY_INTERVAL` 可覆盖），超时 `::error::` + exit 1。**E409 不再单独当成功**（0.8.0 的 release 事件 run `52710990647` 正是因旧逻辑假绿）。**0.9.0 实测**：publish run `52899723730` 在第 18/40 次轮询见版本可见后成功；release 事件 run `52900428708` 走「已发布跳过」分支成功（42s）。
  - 说明：`VERIFY_ATTEMPTS` / `VERIFY_INTERVAL` 是 GitHub **仓库变量**（Settings → Variables），未设置时回退 40 / 15；不改变 tag/version 校验、typecheck/test/build/check-build、触发条件、权限或 concurrency。
- Trusted Publisher 配置（当前已配置；若迁移仓库或在 npm 上重建包，需要重新配置一次）：
  - npmjs.com → `@jiyr0119/dsh-swarm-preset` → Settings → Trusted Publisher → GitHub Actions
  - Organization or user：`Jiyr0119`
  - Repository：`dsh-swarm-preset`
  - Workflow filename：`publish.yml`
  - Environment：留空

## 3. 发布后核对

```bash
npm view @jiyr0119/dsh-swarm-preset version dist-tags.latest readmeFilename
npm view @jiyr0119/dsh-swarm-preset@0.9.0 dist.tarball 2>/dev/null || true
gh run list --workflow=publish.yml --limit 3
```

期望：`version` 为刚发布的版本（0.9.0）、`dist-tags.latest` 指向同一版本（0.9.0 发布前为 `0.8.0`）、`readmeFilename` 为 `README.md`（不是中文 README）。**可见性核对**：`npm view @jiyr0119/dsh-swarm-preset@0.9.0 version` 必须返回 `0.9.0`（staged/传播期间可能短暂 404，这正是 publish 工作流现在轮询并强制检查的）；发布 run 的日志应出现 `visible on the npm registry (verified on attempt i/N)`。**0.9.0 实际结果**：version `0.9.0`、`dist-tags.latest = 0.9.0`、`readmeFilename = README.md`；publish run `52899723730` 日志 `verified on attempt 18/40`；published tarball `dist.shasum = c0789094…`；release 事件 run `52900428708` 跳过成功。通过 OIDC 发布的版本在 npm 包页带有 provenance。

## 4. 把 npm 版本安装到本地

### 4.1 隔离 profile 预检

```bash
export DSH_HOME=/tmp/dsh-swarm-preflight
rm -rf "$DSH_HOME"

# 只初始化 profile（不启动服务）
dsh --profile preflight --from-default-profile web --dump-config >/dev/null

# 从 npm 安装指定版本
dsh plugin --profile preflight add --save-exact @jiyr0119/dsh-swarm-preset@0.9.0   # 仅在 0.9.0 发布后；发布前可用 link:$PWD 预检

# 确认 Host 行
dsh --profile preflight --dump-config | grep -A1 swarm-formation

# 启动观察
dsh --profile preflight --no-open
```

确认模式选择器里出现 **`swarm` / `swarm-pro` 两个** preset（不再有轻量/`swarm-lite`）；`swarm` 会话中根主理人工具列表含 `swarm_form` / `swarm_seat` / `swarm_receipt`，非蜂群/子代理不含。右侧栏「蜂群编队」：**宿主表面 masthead（短 accent 基线 + 中文 eyebrow + 四事实 + 还差）→ 编队总览（仅编队网络；`机动 / 未归位` 默认折叠）→ 会话成本 → 交付回执 → 默认折叠运行明细（Token 构成 + 时间线）→ 常显计划与约束 → 折叠的计划层/执行明细/主理人指引/数据来源**；`/swarm direction research` 正常；悬浮卡为 QP 紧凑卡（首行实色「打开编队」CTA、4 阶段归位轨、成本/回执行、还差摘要、`主理人自报 + 证据 · 非自动验收`；无深色迷你 hero/chips）。模式上限只是提示词预算，Host 的 `subagent.maxActiveSubagents` 才是硬并发上限（成本面板显示 Host 容量 vs 模式预算）。可调用 `swarm_receipt` 后确认 `<DSH_HOME>/swarm-formation/<stem>.receipt.json` 生成（`0600`）且面板出现回执卡（空态为「尚未写交付回执」）。注意：真实 DSH 外壳内的 0.10.0 面板会话点击、真实模型调用 `swarm_receipt` 与真实成本/回执数据尚未端到端验证（见 README「已知限制」）。

### 4.2 桌面 profile

> 修改桌面 profile 前必须**完全退出 DSH Desktop**（不是只关窗口），并在普通终端执行；先确认 `echo "$DSH_HOME"` 为空、`which dsh` 指向桌面安装自带的 `dsh`。

如果桌面 profile 里还装着旧的本地 `@local/dsh-swarm-preset`，或本地的 `@jiyr0119/dsh-swarm-preset` link 版本，先移除/禁用它们，避免与 npm 版本争用 `preset-swarm` / `swarm` id：

```bash
dsh plugin --profile desktop remove @local/dsh-swarm-preset        # 旧单模式包（若存在）
dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset     # 旧的本地 link 版本（若存在且需要替换）
dsh plugin --profile desktop add --save-exact @jiyr0119/dsh-swarm-preset@0.9.0   # 仅在 0.9.0 发布后
grep -n "swarm-preset" ~/.dsh/profiles/desktop/package.json
```

重启 DSH Desktop 后确认：插件管理里 `@jiyr0119/dsh-swarm-preset` 已启用、版本匹配，模式选择器只有两个蜂群模式（`swarm` / `swarm-pro`），右侧栏「蜂群编队」正常。桌面 `cordis.patch.yml` 中已有的 `agent-preset-registry.selectedDefault: swarm` 保留即可；**若某个 profile 的 `selectedDefault` 是 `swarm-lite`，必须先改为 `swarm`**，否则新会话报 `agent-preset/not-found`。

### 4.4 升级注意：移除 `swarm-lite`（0.9.0 不兼容变更）

- DSH 0.4.0-rc.1 没有 preset fallback / hidden / deprecated 机制：记录为 `agentPreset: swarm-lite` 的旧会话在新 DSH 进程**无法恢复**（`Unknown agent preset: swarm-lite` / `resume failed for session …`），发送消息同样失败；历史仍可只读打开；从未启动过的空白会话回退 Host 默认 preset；升级前已存活的 Agent 在重启前不受影响。
- 没有自动迁移、没有隐藏兼容 preset。若必须保留旧轻量会话：让该 profile 留在 0.8.x，或手工加回 `preset-swarm-lite` 行（会出现在选择器里，且恢复后的 lite 会话对 `/swarm`/三个工具/提示段/面板仍按非蜂群处理）。
- 本机核对：桌面 `selectedDefault: swarm`；扫描 1,101 个本地会话 header，`swarm-lite` 为 0，本机可直接升级。`modes.json` 的 `default` 只是声明，不是运行时默认来源。

> 注意：旧的 `@local/dsh-swarm-preset` 与 `@jiyr0119/dsh-swarm-preset` 都声明 `preset-swarm`，不能同时启用；旧本地预设如果要保留对比，请使用独立于发布包的本地方案。

## 5. 回滚与常见失败

- **发布工作流失败**：先看 `gh run view <run-id> --log`。常见原因是 `package.json` 版本与 tag 不一致、tag 不在 `main`、或 Trusted Publisher 的 owner/repo/workflow 不匹配；0.9.0 起若是 `npm publish` 非冲突错误（如 `E401`/`E403`/网络），工作流原样失败，不再被当作成功。
- **`npm publish` 已输出 `+ @jiyr0119/dsh-swarm-preset@0.9.0` 但 `npm view` 仍 404**：这是 staged/传播窗口（v0.8.0 时约 3 分钟）。0.9.0 的工作流会在 publish 成功或 `E409` 冲突后自动轮询 `npm view`（默认 40×15s）；若日志出现 `not visible yet (attempt i/40)` 属正常等待，若最终 `::error:: … not visible` 且 run 失败，先手动 `npm view @jiyr0119/dsh-swarm-preset@0.9.0 version` 与 `dist-tags.latest` 复核，再决定重跑 workflow 或排查 npm 状态；**不要**在看到 `::error::` 时直接宣称发布成功。
- **发布 run 绿但版本不可见（旧版假绿）**：0.8.0 的 run `52710990647` 曾把 `E409 previously published/staged` 当成功；0.9.0 起该路径必须经过可见性轮询，绿 = 可见。若怀疑旧 workflow 版本，确认 `.github/workflows/publish.yml` 的 “Publish to npm” 步骤包含 `VERIFY_ATTEMPTS`/`VERIFY_INTERVAL` 与 `not visible` 逻辑。
- **升级后旧 `swarm-lite` 会话打不开/发送失败**：0.9.0 已移除该 preset，见 §4.4；新建 `swarm`/`swarm-pro` 会话即可。若 `selectedDefault` 仍是 `swarm-lite`，新建会话会报 `agent-preset/not-found`，改为 `swarm` 后重启。
- **版本已存在但并非本次发布**：工作流会跳过；确认 `npm view @jiyr0119/dsh-swarm-preset@<version> version` 与 `dist-tags.latest` 是否指向预期版本。
- **npm 版本有问题**：优先发布修复版本并视情况 `npm deprecate` 旧版本；不要依赖 `npm unpublish`（有窗口限制，且已 unpublish 的版本不能重新发布）。若 0.9.0 存在需要回退的阻断问题，已升级用户回退到 0.8.x 会面临 `swarm-lite` 已从 0.8.x 保留的 profile 问题——0.8.x 仍带 `swarm-lite`，回退后旧轻量会话可恢复，但 0.9.0 创建的会话/回执文件不向后兼容（回执文件被 0.8.x 忽略，无数据损坏）。
- **本地卸载/回退**（完全退出 DSH Desktop 后）：
  ```bash
  dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset
  ```
  如要恢复旧的本地包，重新 `dsh plugin --profile desktop add "link:<旧本地 bundle 路径>"`。

## 6. 说明

- `package.json` 的版本、`files` 白名单、`repository`、`publishConfig` 已按发布需要配置；后续由维护者继续维护。
- `docs/PUBLISHING.md` 与 `.github/workflows/publish.yml` 的 Trusted Publisher / 可见性轮询说明保持一致；若修改 workflow 文件名、owner / repo 或验证逻辑，请同步更新两处。
- 版本号变更时同步更新 `package.json`、`CHANGELOG.md` 和将要打的 tag；`v*` tag 与 GitHub Release 二选一触发发布即可。

## 7. 版本记录

| 版本 | 发布状态 | 记录 |
| --- | --- | --- |
| 0.10.0 | **已发布**（2027-01-02） | Quiet Precision：宿主表面 masthead、6 档字阶（12/13/14/16/20/28）+ 3 字重（400/500/600）、≥12px、无渐变/无 keyframe 动效/无英文 eyebrow、绿只表运行中、回执墨/琥珀/红三态；信息架构重排（编队总览仅网络；机动/未归位与运行明细默认折叠；计划与约束常显）；紧凑卡重做（340 裸 309.7/壳 371.7；300 裸 349.7/壳 411.7）；可复现视觉 harness `scripts/visual/`、preview.svg 重绘、设计稿归档 `demo/v0.10-quiet-precision/`。tag `v0.10.0`（commit `4004efd`）；publish run **`53288897228`** 成功（3m46s；可见性 `verified on attempt 12/40`）；`dist-tags.latest = 0.10.0`；published tarball `dist.shasum = 81c172c0114c194c77f37d3697f2d931a479ccfe`（105 files / 14,952,763 B）；GitHub Release `v0.10.0` 11:13Z；release 事件 run **`53289363000`** 跳过（54s）；桌面 profile 升级到 0.10.0 并 recompose；独立验收 verify-v10 **PASS**（无 P1；4 项 P2 文档/微文案，非阻塞）；真实外壳深色 1440 实拍（插件列表/详情预览、两档模式、`/swarm direction build`、QP 侧栏）；浅色外壳/390/真实模型 E2E 仍未验证 |
| 0.9.1 | **已发布**（2026-12-31） | 插件展示元数据：`locale/en.json`（Swarm Formation）、`locale/zh.json`（蜂群编队）声明本地化标题/描述/`meta.detail`；`docs/DETAIL.md` + `docs/DETAIL.zh.md` 单图预览引用共享的 640×360 无文字 `docs/preview.svg`；`package.json` 导出 `./locale/*.json` 并把 `locale` 加入 `files`；`test/docs.test.ts` 增加 3 项展示元数据守卫（docs 22 → 25）；无运行时/客户端代码变更。`v0.9.1` tag（commit `5bcb3cf`）；publish run **`52903342102`** 成功（3m32s；可见性 `verified on attempt 11/40`）；`dist-tags.latest = 0.9.1`、`readmeFilename = README.md`；published tarball `dist.shasum = 7bc53e50…`（90 files / 解包 17,436,466 B）；GitHub Release `v0.9.1` 创建 04:47Z；release 事件 run **`52903820161`** 跳过成功（45s）；本机桌面 profile 升级到 npm 0.9.1 并 recompose；隔离 profile 实拍：中文 蜂群编队 / 英文 Swarm Formation，详情加载 `DETAIL.zh.md` / `DETAIL.md` + 640×360 预览（浅/深色；390px `docScrollWidth = innerWidth = 390`） |
| 0.9.0 | **已发布**（2026-12-31） | 两档模式（移除 `swarm-lite`，不兼容）+ `swarm` 分诊 + `swarm-pro` 去固定人数下限；`swarm_form` 精简；成本字段与 `SessionCostPanel`；`swarm_receipt` 回执与 `ReceiptCard`；Aurora Command 视觉/折叠/in-flight 去重；`publish.yml` 可见性轮询 + docs/测试守卫；独立验收 verify-v09 第三轮 PASS（两轮 4 个 P1 修复后）。`v0.9.0` tag（commit `1bb7419`）；publish run **`52899723730`** 成功（5m10s；可见性 `verified on attempt 18/40`）；`dist-tags.latest = 0.9.0`、`readmeFilename = README.md`；published tarball `dist.shasum = c0789094…`；GitHub Release `v0.9.0` 创建 04:19Z；release 事件 run **`52900428708`** 跳过成功（42s）；本机桌面 profile 已升级到 npm 0.9.0；`mode-selector.png` 已由隔离 profile（npm 0.9.0）实拍替换（820×1076）；隔离 profile 会话内点击/真实模型 E2E 待补 |
| 0.8.0 | **已发布**（2026-12-30） | 编队总览：`agentNodes`（≤32）+ 编队网络 / Token 构成 / 舰队时间线 / 迷你编队图；`swarm_form` 用户优先代码强制；`v0.8.0` tag；publish run `52710652152`（npm 08:23:24Z 放行）；release 事件 run `52710990647` 因暂存版本 E409 **按已发布处理（当时逻辑；0.9.0 起改为轮询 `npm view` 验证，不再当成功）**；GitHub Release `v0.8.0`；`dist-tags.latest = 0.8.0` |
| 0.7.1 | **已发布**（2026-12-30） | 侧栏滚动修复；publish run `52688149519`，release 事件 run `52688718900` 幂等跳过；`dist-tags.latest = 0.7.1`（0.8.0 发布前） |
| 0.7.0 | **已发布**（2026-12-30） | A+B 图表升级；本地门禁 150/150 测试、build/check-build/sync-standard、pack 62 文件；publish run `52681455634` 成功，release 事件 run `52681809613` 幂等跳过；`dist-tags.latest = 0.7.0` |
| 0.6.0 | 已发布 | `v0.6.0` tag / publish run `52665585141`；`dist-tags.latest = 0.6.0`；GitHub Release `v0.6.0` |
| 0.5.2 | 已发布 | 文档补丁，修正 0.5.1 发布说明 |
| 0.5.1 | 已发布 | 首个 GitHub Actions Trusted Publishing 发布 |
| 0.5.0 | 已发布 | 首次手动 npm 发布 |
