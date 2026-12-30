# 发布手册 / Publishing checklist

> 适用包：`@jiyr0119/dsh-swarm-preset`（当前版本 **0.8.0**，2026-12-30；0.8.0 为编队总览，**已发布 npm**；`dist-tags.latest = 0.8.0`）
> 仓库：`Jiyr0119/dsh-swarm-preset`（已创建并推送）；npm 包：`@jiyr0119/dsh-swarm-preset`。
>
> **发布方式：GitHub Actions Trusted Publishing（OIDC）。** npmjs.com 已为该包配置 Trusted Publisher（owner `Jiyr0119`、repo `dsh-swarm-preset`、workflow `publish.yml`），不需要 `NPM_TOKEN`，也不需要在本机手动 `npm publish`。
>
> 历史：0.5.0 是首次手动发布；**0.5.1 是首个由 GitHub Actions 发布的版本**；**0.5.2 是修正 0.5.1 发布说明的文档补丁**；**0.6.0 是 M1.5 展示与执行态聚合优化版本，已由 GitHub Actions 通过 `v0.6.0` tag 发布**（publish run `52665585141`；GitHub Release 触发的 run `52665991813` 检测到已发布并幂等跳过；`dist-tags.latest = 0.6.0`）；**0.7.0 是 A+B 图表升级版本，已由 GitHub Actions 通过 `v0.7.0` tag 发布**（publish run `52681455634`；GitHub Release 触发的 run `52681809613` 幂等跳过；`dist-tags.latest = 0.7.0`）；**0.7.1 是侧栏滚动修复，已由 `v0.7.1` tag 发布**（publish run `52688149519`；release 事件 run `52688718900` 幂等跳过）；**0.8.0 是编队总览版本，已由 `v0.8.0` tag 发布**（publish run `52710652152`；npm 于 08:23:24Z 放行；release 事件 run `52710990647` 因暂存版本 E409 按已发布处理；GitHub Release `v0.8.0` 已创建；`dist-tags.latest = 0.8.0`）。
>
> 0.8.0 的门禁与发布流程与之前版本相同，测试数量与打包文件数随新增测试/源码/截图变化，**以实际输出为准**。下文示例命令中的 `0.8.0` 只在 0.8.0 正式发布后使用；发布前不要宣称 0.8.0 已在 npm 上。

## 0. 日常发版（补丁 / 小版本）

1. 更新 `package.json` 的 `version`，并在 `CHANGELOG.md` 顶部加入同版本条目（如 `## 0.8.0 — 2026-12-30`），并把该版本的 Verification 替换为实际门禁/截图输出（0.8.0 的条目已按本地实测填写；发布记录见 §7）。
2. 运行 [§1 本地门禁](#1-本地门禁)；全部通过后再提交。
3. 提交并推送 `main`，等待 CI 通过。
4. 触发 `publish.yml`（下面两种方式**选一种**即可）：

   ```bash
   git tag -a v0.8.0 -m "v0.8.0 — <摘要>"
   git push origin v0.8.0
   ```

   或者：

   ```bash
   gh release create v0.8.0 --title "v0.8.0" --generate-notes
   ```

5. 工作流会依次执行：安装依赖 → typecheck → test → 校验 tag 在 `main` 上 → 校验 `package.json` 版本与 tag 一致 → build → check-build → `npm publish --access public --provenance`。如果该版本已存在会跳过；并发 E409 也会被视为成功。
6. 发布后按 [§3 发布后核对](#3-发布后核对) 验证。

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

- `pnpm test` 的用例数随版本增加（0.6.0 新增席位、执行态聚合、`swarm_seat` 与 M1.5 渲染等测试；0.7.0 新增 A 计划层图形、B 席位执行图表、`seatRuntime` 采集/降级/旧 Host 兼容与摘要迷你执行行等测试；0.8.0 新增 `agentNodes` 选择/优先级/截断/深读/external、`swarm_form` 用户优先原子写、编队网络/Token 构成/舰队时间线/迷你编队图、侧栏折叠与旧 Host 回退等测试）；**以 `pnpm test` 实际输出为准**，不在文档写死数字。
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
  - 已发布版本跳过，E409 并发冲突按成功处理。
- Trusted Publisher 配置（当前已配置；若迁移仓库或在 npm 上重建包，需要重新配置一次）：
  - npmjs.com → `@jiyr0119/dsh-swarm-preset` → Settings → Trusted Publisher → GitHub Actions
  - Organization or user：`Jiyr0119`
  - Repository：`dsh-swarm-preset`
  - Workflow filename：`publish.yml`
  - Environment：留空

## 3. 发布后核对

```bash
npm view @jiyr0119/dsh-swarm-preset version dist-tags.latest readmeFilename
npm view @jiyr0119/dsh-swarm-preset@0.8.0 dist.tarball 2>/dev/null || true
gh run list --workflow=publish.yml --limit 3
```

期望：`version` 为刚发布的版本、`dist-tags.latest` 指向同一版本、`readmeFilename` 为 `README.md`（不是中文 README）。0.8.0 发布后，`dist-tags.latest` 为 `0.8.0`（发布前为 `0.7.1`）。通过 OIDC 发布的版本在 npm 包页带有 provenance。

## 4. 把 npm 版本安装到本地

### 4.1 隔离 profile 预检

```bash
export DSH_HOME=/tmp/dsh-swarm-preflight
rm -rf "$DSH_HOME"

# 只初始化 profile（不启动服务）
dsh --profile preflight --from-default-profile web --dump-config >/dev/null

# 从 npm 安装指定版本
dsh plugin --profile preflight add --save-exact @jiyr0119/dsh-swarm-preset@0.8.0   # 仅在 0.8.0 发布后；发布前可用 link:$PWD 预检

# 确认 Host 行
dsh --profile preflight --dump-config | grep -A1 swarm-formation

# 启动观察
dsh --profile preflight --no-open
```

确认模式选择器里出现 `swarm-lite` / `swarm` / `swarm-pro`，右侧栏有「蜂群编队」标签页：首屏为**编队总览**（编队网络、Token 构成、舰队时间线）→ 计划 KPI → 约束与交付，旧计划层图表与已归位席执行图表位于下方默认折叠区（旧 Host 无 `agentNodes` 时旧执行聚合直接可见）；`/swarm direction research` 正常，会话悬浮卡显示迷你编队图 + 预算行 + 闸门/验收 chips。注意：真实 DSH 外壳内的 0.8.0 界面点击与真实模型调用尚未端到端验证（见 README「已知限制」）。

### 4.2 桌面 profile

> 修改桌面 profile 前必须**完全退出 DSH Desktop**（不是只关窗口），并在普通终端执行；先确认 `echo "$DSH_HOME"` 为空、`which dsh` 指向桌面安装自带的 `dsh`。

如果桌面 profile 里还装着旧的本地 `@local/dsh-swarm-preset`，或本地的 `@jiyr0119/dsh-swarm-preset` link 版本，先移除/禁用它们，避免与 npm 版本争用 `preset-swarm` / `swarm` id：

```bash
dsh plugin --profile desktop remove @local/dsh-swarm-preset        # 旧单模式包（若存在）
dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset     # 旧的本地 link 版本（若存在且需要替换）
dsh plugin --profile desktop add --save-exact @jiyr0119/dsh-swarm-preset@0.8.0   # 仅在 0.8.0 发布后
grep -n "swarm-preset" ~/.dsh/profiles/desktop/package.json
```

重启 DSH Desktop 后确认：插件管理里 `@jiyr0119/dsh-swarm-preset` 已启用、版本匹配，模式选择器有新的三个蜂群模式，右侧栏「蜂群编队」正常。桌面 `cordis.patch.yml` 中已有的 `agent-preset-registry.selectedDefault: swarm` 保留即可。

> 注意：旧的 `@local/dsh-swarm-preset` 与 `@jiyr0119/dsh-swarm-preset` 都声明 `preset-swarm`，不能同时启用；旧本地预设如果要保留对比，请使用独立于发布包的本地方案。

## 5. 回滚与常见失败

- **发布工作流失败**：先看 `gh run view <run-id> --log`。常见原因是 `package.json` 版本与 tag 不一致、tag 不在 `main`、或 Trusted Publisher 的 owner/repo/workflow 不匹配。
- **版本已存在但并非本次发布**：工作流会跳过；确认 `npm view @jiyr0119/dsh-swarm-preset@<version> version` 与 `dist-tags.latest` 是否指向预期版本。
- **npm 版本有问题**：优先发布修复版本（例如 `0.7.1`）并视情况 `npm deprecate` 旧版本；不要依赖 `npm unpublish`（有窗口限制，且已 unpublish 的版本不能重新发布）。
- **本地卸载/回退**（完全退出 DSH Desktop 后）：
  ```bash
  dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset
  ```
  如要恢复旧的本地包，重新 `dsh plugin --profile desktop add "link:<旧本地 bundle 路径>"`。

## 6. 说明

- `package.json` 的版本、`files` 白名单、`repository`、`publishConfig` 已按发布需要配置；后续由维护者继续维护。
- `docs/PUBLISHING.md` 与 `.github/workflows/publish.yml` 的 Trusted Publisher 说明保持一致；若修改 workflow 文件名或 owner / repo，请同步更新两处。
- 版本号变更时同步更新 `package.json`、`CHANGELOG.md` 和将要打的 tag；`v*` tag 与 GitHub Release 二选一触发发布即可。

## 7. 版本记录

| 版本 | 发布状态 | 记录 |
| --- | --- | --- |
| 0.8.0 | **已发布**（2026-12-30） | 编队总览：`agentNodes`（≤32）+ 编队网络 / Token 构成 / 舰队时间线 / 迷你编队图；`swarm_form` 用户优先代码强制；`v0.8.0` tag；publish run `52710652152`（npm 08:23:24Z 放行）；release 事件 run `52710990647` 因暂存版本 E409 按已发布处理；GitHub Release `v0.8.0`；`dist-tags.latest = 0.8.0` |
| 0.7.1 | **已发布**（2026-12-30） | 侧栏滚动修复；publish run `52688149519`，release 事件 run `52688718900` 幂等跳过；`dist-tags.latest = 0.7.1`（0.8.0 发布前） |
| 0.7.0 | **已发布**（2026-12-30） | A+B 图表升级；本地门禁 150/150 测试、build/check-build/sync-standard、pack 62 文件；publish run `52681455634` 成功，release 事件 run `52681809613` 幂等跳过；`dist-tags.latest = 0.7.0` |
| 0.6.0 | 已发布 | `v0.6.0` tag / publish run `52665585141`；`dist-tags.latest = 0.6.0`；GitHub Release `v0.6.0` |
| 0.5.2 | 已发布 | 文档补丁，修正 0.5.1 发布说明 |
| 0.5.1 | 已发布 | 首个 GitHub Actions Trusted Publishing 发布 |
| 0.5.0 | 已发布 | 首次手动 npm 发布 |
