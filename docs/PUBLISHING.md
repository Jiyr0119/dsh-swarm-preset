# 发布手册 / Publishing checklist

> 适用包：`@jiyr0119/dsh-swarm-preset`（版本 **0.5.0**，2026-12-29）
> 目标仓库：`Jiyr0119/dsh-swarm-preset`（已创建并推送 `main`）；npm 包：`@jiyr0119/dsh-swarm-preset`。
>
> **本文档中的命令由维护者在终端里执行。** 首次发布 0.5.0 必须手动 `npm publish`：npm Trusted Publisher 只能为已存在的包配置；配置好 Trusted Publisher 后，后续版本再走 GitHub Actions 的 OIDC 自动发布。
>
> 先读 [§0 发布顺序](#0-发布顺序与两条路线)，尤其注意：**0.5.0 是首次发布，Trusted Publisher（OIDC）只能为已存在的 npm 包配置，因此 0.5.0 需要先手动发布；配置好 Trusted Publisher 后，后续版本再走 GitHub Actions 的 OIDC 自动发布。**

## 0. 发布顺序与两条路线

### 0.1 推荐顺序（0.5.0 首次发布）

| # | 步骤 | 命令 / 动作 | 完成标志 |
| --- | --- | --- | --- |
| 1 | 本地门禁 | [§1](#1-发布前门禁本地) | typecheck / test / build / check-build / sync check 全通过 |
| 2 | 打包检查 | [§2](#2-检查打包内容) | `npm pack --dry-run` 列出预期文件 |
| 3 | 建 GitHub 仓库并推 `main` | [§3.1](#31-创建仓库并首次推送) | CI 在 `main` 上全绿 |
| 4 | 首次 npm 手动发布 0.5.0 | [§4.2](#42-手动发布路线首次发布-050-用这条) | `npm view ... version` 输出 `0.5.0` |
| 5 | 配置 Trusted Publisher | [§4.3](#43-oidc-路线后续版本用这条) | 包已存在，可以在 npmjs.com 添加 GitHub Actions Trusted Publisher |
| 6 | 打 tag / 建 Release | [§3.2](#32-打-tag-与建-github-release) | `v0.5.0` 已推送；`publish.yml` 已配置 OIDC 并检测到版本已发布后跳过 |
| 7 | 发布后核对 | [§5](#5-发布后核对) | npm 版本正确；Actions 记录符合预期 |
| 8 | 隔离 profile 预检 | [§6.1](#61-隔离-profile-预检推荐先做) | 插件已启用、编队面板与 `/swarm` 正常 |
| 9 | （可选，决定切换时）桌面 profile | [§6.2](#62-切换到桌面-profile仅在决定切换时) | 插件管理里为启用、无旧 bundle 冲突 |

> 0.5.0 先手动发布、再推 tag / Release：npm 只允许为**已存在的包**配置 Trusted Publisher，先推 tag / Release 可能让 `publish.yml` 尝试在 OIDC 未配置时发布一个还不存在的包。建议在推 tag / Release **之前**完成第 5 步的 Trusted Publisher 配置，这样即使 registry 传播较慢，workflow 的 OIDC 路径也已就绪；正常情况下它仍会在 `npm view` 检测到版本已发布后跳过。

### 0.2 两条 npm 路线，二选一

| 路线 | 适用 | 认证 | 是否生成 provenance | 怎么做 |
| --- | --- | --- | --- | --- |
| **手动** | **0.5.0 首次发布**（以及应急） | 本机 `npm login` + 2FA OTP | 否 | `npm publish --access public`（[§4.2](#42-手动发布路线首次发布-050-用这条)） |
| **OIDC（Trusted Publisher）** | 包已存在并配好 Trusted Publisher 后的后续版本 | GitHub Actions `id-token: write`，**不需要 `NPM_TOKEN`** | 是 | push `v*` tag **或** 发布 GitHub Release（[§4.3](#43-oidc-路线后续版本用这条)） |

**同一次发布不要两条路线都走**：不要手动 `npm publish` 了同一个版本，又去推 tag / 建 Release 让 Actions 再发一遍。确实同时触发时，`publish.yml` 有幂等保护（已发布则跳过；并发 E409 视为成功），但不要把它当成常规流程。

**0.5.0 首次发布的唯一例外**：先手动发布 0.5.0，再推 tag / 建 Release，是为了留下 GitHub 发布记录并验证 `publish.yml` 的「已发布版本跳过」路径；这是有意设计，不是两条路线重复发布。后续版本才严格二选一。

## 1. 发布前门禁（本地）

环境：Node 24（CI 使用；`engines.node >= 22`，本机在 Node 22.21.1 上也跑通了同一组门禁）、pnpm 11（本机 11.24.0）、本机装有 DSH **0.4.0-rc.1**（`engines.dsh: ^0.4.0-rc.1`；DSH 0.5 会被拒绝加载）。在仓库根目录执行：

```bash
cd <本仓库目录>
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
```

逐项说明：

- `pnpm typecheck`：0 错。
- `pnpm test`：**43 项**通过（业务测试 37 项：`test/host.test.ts` 19、`test/client-remote.test.ts` 4、`test/apply.test.ts` 1、`test/dom/apply.test.tsx` 1、`test/dom/panel.test.tsx` 12；发布文档守卫 `test/docs.test.ts` 6 项：README 中英文位置、真实 PNG 截图、同系列链接、可发布包元数据）。
- `pnpm build`：`tsdown` 生成 `lib/index.js`、`lib/client.js`，`tsc -p tsconfig.build.json` 生成 `lib/types/`。`lib/` 在 `.gitignore` 里，不提交。
- `node scripts/check-build.mjs`：按 `package.json` 的 `main` / `exports` / `dsh.client` 检查产物是否齐全（`types` 入口、Host / Client bundle、声明文件）；必须通过。
- `node scripts/sync-standard.mjs --check`：**需要本机安装的 DSH**（读取本机 DSH 的 `standard.patch.yml` 与 `cordis.patch.yml` 对比）。GitHub runner 没有 DSH，所以它**不在 CI 里**，只作为本地发布门禁。若 DSH 升级后该项失败，先运行 `node scripts/sync-standard.mjs` 重新生成 `cordis.patch.yml`，检查 diff 后再提交；不要手改 `cordis.patch.yml`。

发布前还要确认：

- [ ] 版本号一致：`package.json` 的 `version` = `CHANGELOG.md` 顶部条目 = 将要打的 tag（`v` 前缀去掉后）——当前为 `0.5.0` / `v0.5.0`。`publish.yml` 会强制校验 `package.json` 版本与 tag 相同。
- [ ] `git status --short` 没有未提交改动；`main` 已是最新（`git pull --ff-only`；首次发布尚无 remote 时跳过 pull）。
- [ ] 本机 DSH 版本符合 `engines.dsh`（`dsh --version` 应输出 `0.4.0-rc.1`）。

## 2. 检查打包内容

`npm publish` 会触发 `prepublishOnly`（`npm run build && npm run check:build`），但 **`npm pack --dry-run` 不会触发 `prepublishOnly`**，所以先本地构建再检查 tarball：

```bash
pnpm build
node scripts/check-build.mjs
npm pack --dry-run
```

也可以把输出存下来逐项核对：

```bash
npm pack --dry-run 2>&1 | tee /tmp/dsh-swarm-preset-pack.txt
```

### 2.1 `files` 白名单与预期内容

npm 只打包 `package.json` 的 `files` 白名单里的内容。发布前核对（`package.json` 已按发布需要配置；后续改动请同步维护 `files`）：

- [ ] `docs/screenshots/`（README 引用的三张实拍图：`sidebar-formation.png`、`session-panel-summary.png`、`mode-selector.png`）——当前 `files` 已包含 `docs`，会一并打包，发布前确认仍在白名单内；
- [ ] `README.md`（npm 包页英文主 README，`npm view @jiyr0119/dsh-swarm-preset readmeFilename` 应为 `README.md`）——当前 `files` 已明确包含 `README.md`；
- [ ] `docs/README.zh.md`（中文 README）——当前随 `docs` 目录一并打包；
- [ ] `CHANGELOG.md`——当前 `files` 已明确包含 `CHANGELOG.md`；
- [ ] 其余白名单项：`lib`、`src`、`cordis.patch.yml`、`modes.json`、`directions.json`、`personas`、`scripts`、`docs`（含 `docs/PLAN.md`）、`icon.svg`、`ROADMAP.md`、`LICENSE`。`demo/` 留在仓库供设计对照，不随 npm 包发布。

当前 `package.json` 已声明 `files`，可用下面的命令快速查看：

```bash
node -e "const p=require('./package.json'); console.log(JSON.stringify({private:p.private, version:p.version, repository:p.repository, publishConfig:p.publishConfig, files:p.files}, null, 2))"
```

检查点：

- `private` **不能为 `true`**（否则 npm 拒绝发布）；当前 `package.json` 已移除 `private`。
- `repository.url` 必须指向 `github.com/Jiyr0119/dsh-swarm-preset`（npm provenance 校验需要；当前已填写 `git+https://github.com/Jiyr0119/dsh-swarm-preset.git`）。
- `publishConfig.access` 为 `public`（同时 `npm publish --access public` 也会显式指定）。
- `npm pack --dry-run` 输出里应能看到：`lib/index.js`、`lib/client.js`、`lib/types/...`、`cordis.patch.yml`、`modes.json`、`directions.json`、`personas/*.md`、`scripts/*.mjs`、`docs/PLAN.md`、`docs/README.zh.md`、`docs/screenshots/*.png`、`README.md`、`CHANGELOG.md`、`icon.svg`、`ROADMAP.md`、`LICENSE`、`src/**`。
- 不应出现：`test/`、`.github/`、`node_modules/`、`pnpm-lock.yaml`、`tsconfig*.json`、`vitest.config.ts`、`tsdown.config.ts`、`*.tsbuildinfo`、`.gitignore`。
- 如果 `docs/screenshots/` 或 `docs/README.zh.md` 不在 tarball 里：先修正 `package.json` / 文件路径，**不要带着缺图或缺失中文 README 的包发布**（README 的 raw 图片链接会在 npm 包页 404）。

## 3. GitHub

### 3.1 创建仓库并首次推送

前提：`gh auth login` 已完成（`gh auth status` 显示已登录），本地变更已提交且 `git status` 干净。仓库 `Jiyr0119/dsh-swarm-preset` 已创建并推送 `main`；下面的 `gh repo create` 仅作首次创建参考或重建时使用，已有仓库 / remote 时使用后面的补充命令。

```bash
cd <本仓库目录>
gh auth status
gh repo create dsh-swarm-preset --public --source=. --remote=origin --push \
  --description "DeepSeek Harness swarm formation: Lite / Standard / Pro presets, six runtime-switchable directions, and a right-sidebar formation view."
```

- `--source=.` 用当前仓库、`--remote=origin` 添加远端、`--push` 推送 `main`；仓库会建在当前登录账号下（应为 `Jiyr0119`）。
- 如果仓库已在网页上建好，或 `gh repo create` 报已存在，则补 remote 并推送：

```bash
git remote add origin git@github.com:Jiyr0119/dsh-swarm-preset.git   # 若已有 origin 则跳过
git push -u origin main
```

首次 push 会触发 `.github/workflows/ci.yml`（push `main` / pull request；ubuntu-latest、Node 24、pnpm 11；install → typecheck → test → build → check-build）。确认 CI：

```bash
git remote -v
gh run list --workflow=ci.yml --limit 3
gh run watch
```

`CI` 不运行 `node scripts/sync-standard.mjs --check`（runner 没有本机 DSH；该门禁留在本地，[§1](#1-发布前门禁本地)）。

### 3.2 打 tag 与建 GitHub Release

**注意顺序**：0.5.0 是首次发布，先按 [§4.2](#42-手动发布路线首次发布-050-用这条) 手动发布到 npm，并按 [§4.3](#43-oidc-路线后续版本用这条) 配置好 Trusted Publisher，**再**推 tag / 建 Release。此时 `publish.yml` 会检测到 `0.5.0` 已存在并跳过，同时留下发布记录；若跳过检测遇到 registry 传播延迟，Trusted Publisher 也已就绪。后续走 OIDC 的版本（包已存在且 Trusted Publisher 已配置）则是「先推 tag / Release → 触发自动发布」。

```bash
# 确认 main 已推送、版本是 0.5.0
git status --short
git tag -a v0.5.0 -m "v0.5.0 — M1-slim swarm formation"
git push origin v0.5.0
```

建 GitHub Release（二选一；推荐 tag 推送成功后再建，或只建 Release 让 Actions 由 release 触发）：

```bash
gh release create v0.5.0 --title "v0.5.0" --generate-notes
# 或使用本地整理的说明：
# gh release create v0.5.0 --title "v0.5.0" --notes-file CHANGELOG.md
```

- tag 必须是 `v0.5.0`（workflow 以 `v*` 触发，版本校验时去掉开头的 `v` 再与 `package.json` 比较）。
- `push tags` 与 `release: published` 都会触发 `publish.yml`。同一次发布**选一个触发方式即可**；若两者都发生，`publish.yml` 第二次运行会检测到版本已发布并跳过（或把并发 E409 视为成功）。
- 对 0.5.0（已手动发布）：`publish.yml` 仍会跑 install/typecheck/test/build/check-build/版本校验，然后在 Publish 步骤打印 `already published; skipping` 并成功退出——这是预期行为，不是漏发。
- 如果 `publish.yml` 失败是因为 tag 与 `package.json` 版本不一致：修正版本后重新发新版本，不要移动已推送的 tag 来掩盖（已推送 tag 如需重做见 [§7 回滚](#7-回滚)）。

## 4. npm

### 4.1 登录与前置检查

```bash
npm whoami
npm view @jiyr0119/dsh-swarm-preset version
```

- `npm whoami` 应显示 `jiyr0119`（或对 `@jiyr0119` scope 有发布权限的账号）。
- 首次发布前 `npm view` 应返回 **404 Not Found**（包尚不存在）；如果返回了别的版本，说明包名已被占用或已有人发布，先停止并确认归属，不要覆盖发布。
- 如果登录过期，执行 `npm login`；账号需开启 2FA，发布时会要求 OTP（30 秒一次性验证码，必须在执行发布的那一刻输入，不能异步转交）。

### 4.2 手动发布路线（首次发布 0.5.0 用这条）

已通过 [§1](#1-发布前门禁本地) 和 [§2](#2-检查打包内容) 后，在仓库根目录：

```bash
npm publish --access public
```

- 会提示输入 2FA OTP；同时自动执行 `prepublishOnly`（`npm run build && npm run check:build`）。
- 成功后终端显示 `+ @jiyr0119/dsh-swarm-preset@0.5.0`。
- 手动发布**不会**生成 npm provenance（provenance 仅在受支持的 CI / OIDC 下生成）；这是首次手动发布的可接受代价。
- 发布完成后立刻做 [§5 发布后核对](#5-发布后核对)。
- 然后按 [§4.3](#43-oidc-路线后续版本用这条) 在 npmjs.com 配置 Trusted Publisher（此时包已存在），再执行 [§3.2 打 tag / 建 Release](#32-打-tag-与建-github-release)。

### 4.3 OIDC 路线（后续版本用这条）

**这是后续版本的自动发布路线；若包尚未在 npm 上存在，不能使用。**

为什么 0.5.0 不能用：npm Trusted Publisher 的配置入口挂在**已存在包**的 Settings 页；包不存在时无法预配置。官方 `npm trust` 文档同样要求“Package must exist”。因此 0.5.0 必须先手动发布（[§4.2](#42-手动发布路线首次发布-050-用这条)），从下一个版本（例如 `0.5.1`）起才能走 OIDC。

**一次性配置（0.5.0 发布成功后在 npmjs.com 操作）：**

1. 登录 npmjs.com，打开 `@jiyr0119/dsh-swarm-preset` 的包页面 → **Settings** → **Trusted Publisher**（发行 / Publishing access 区域）→ **Add Trusted Publisher** → **GitHub Actions**。
2. 填入：
   - **Organization or user**：`Jiyr0119`
   - **Repository**：`dsh-swarm-preset`
   - **Workflow filename**：`publish.yml`（即 `.github/workflows/publish.yml`，不要填完整路径）
   - **Environment**：留空（workflow 没有配置 environment；若填了 environment，workflow 也要同步加）
3. 保存。工作流已配置 `permissions: contents: read` + `id-token: write`，**不需要**在 GitHub 仓库里配置 `NPM_TOKEN` 或任何 npm secret。
4. 确认发布设置允许该包公开发布（`publishConfig.access: public` 与 `--access public` 都已设置）。

**配置好后，发布下一个版本：**

1. 同步更新 `package.json` 的 `version` 与 `CHANGELOG.md`（例如 `0.5.1 — 2026-12-30`），提交到 `main` 并推送。
2. 选**一个**触发方式：
   - 推 tag：
     ```bash
     git tag -a v0.5.1 -m "v0.5.1 — <摘要>"
     git push origin v0.5.1
     ```
   - 或建 GitHub Release：
     ```bash
     gh release create v0.5.1 --title "v0.5.1" --generate-notes
     ```
   不要两个都做；若都做了，第二次运行会跳过已发布版本。
3. `publish.yml` 依次执行：`pnpm install --frozen-lockfile` → `pnpm typecheck` → `pnpm test` → 版本与 tag 一致性校验 → `pnpm build` → `node scripts/check-build.mjs` → `npm install --global npm@latest` → `npm publish --access public --provenance`（OIDC 认证，无 `NPM_TOKEN`）。
4. 该版本在 npm 包页应显示 **Provenance** 徽章/attestation。

**不要同一次发布两条路线都走**：如果已手动 `npm publish` 了某版本，就不要再为同一版本推 tag / 建 Release 去触发 OIDC 发布（反之亦然）。幂等保护只是防止重复失败，不是推荐操作。

## 5. 发布后核对

```bash
npm view @jiyr0119/dsh-swarm-preset version
npm view @jiyr0119/dsh-swarm-preset dist-tags --json
```

- `version` 应为 `0.5.0`（或你刚发布的版本）；`dist-tags.latest` 应指向同一版本。
- 核对 tarball 实际内容（可选）：

```bash
npm view @jiyr0119/dsh-swarm-preset@0.5.0 dist.tarball
npm view @jiyr0119/dsh-swarm-preset@0.5.0 readmeFilename   # 应为 README.md
```

- 若走 Actions（0.5.0 的 tag/Release 触发的跳过运行，或后续 OIDC 发布）：

```bash
gh run list --workflow=publish.yml --limit 3
# 需要看某次运行的日志时（把 123456789 换成 run-id）：
gh run view 123456789 --log
```

- OIDC 发布的版本可检查 provenance（手动首发的 0.5.0 没有）：

```bash
# 以 0.5.1 为例（OIDC 发布后）
npm view @jiyr0119/dsh-swarm-preset@0.5.1 dist.attestations --json
```

- 0.5.0 手动发布后，tag/Release 触发的 `publish.yml` 运行应为 **success**，日志中有 `already published; skipping`；如果失败，先看是否是版本与 tag 不一致或其它前置门禁失败，而不是 registry 重复发布。

## 6. 把 npm 版本安装到本地

> 下面分两步：先在**隔离 profile** 预检，确认无误后，**只有在你决定切换时**才动桌面 profile。不要跳过预检直接覆盖桌面。

### 6.1 隔离 profile 预检（推荐先做）

用独立 `DSH_HOME`（不碰真实 `~/.dsh`）。在同一个终端里：

```bash
export DSH_HOME=/tmp/dsh-swarm-preflight

# 1) 从 web 模板初始化并启动 preflight（会打开/打印本地地址；看到地址后 Ctrl-C 停掉即可）
dsh --profile preflight --from-default-profile web
# 不想自动打开浏览器可加 --no-open：
# dsh --profile preflight --from-default-profile web --no-open

# 2) 安装 npm 上的 0.5.0（dsh plugin 把参数转发给 profile 目录里的 pnpm）
dsh plugin --profile preflight add --save-exact @jiyr0119/dsh-swarm-preset@0.5.0

# 3) 确认 profile 组合里出现本插件的 Host 行
dsh --profile preflight --dump-config | grep -A1 swarm-formation

# 4) 启动并观察
dsh --profile preflight
# 不想自动打开浏览器可加 --no-open
```

`--dump-config` 应出现（缩进可能随版本略有差异）：

```yaml
    - id: swarm-formation
      name: '@jiyr0119/dsh-swarm-preset'
```

> `dsh plugin --profile <name> <pnpm-args...>` 官方语义是在 profile 目录里把剩余参数**原样转发给 pnpm**。当前 DSH 0.4.0-rc.1 生成的 profile `pnpm-workspace.yaml` 含 `packages: - .`，因此上面不带 `-w` 即可；若你的 pnpm 版本报 “adding to workspace root” 之类错误，在 `add` / `remove` 后加 `-w` 再试，例如 `dsh plugin --profile preflight add -w @jiyr0119/dsh-swarm-preset@0.5.0`。

启动后检查：

- [ ] 新建会话时模式选择器出现 `swarm-lite` / `swarm` / `swarm-pro`。
- [ ] 选一个蜂群模式新建会话，输入 `/swarm direction research`，再输入 `/swarm` 确认当前方向与编队。
- [ ] 右侧栏出现「蜂群编队」标签页，展示模式 × 方向、阵型阶段、计划槽位、预算/上限、模式验收要求、闸门、交付物、写域、模型策略和席位表；专业模式（`swarm-pro`）应显示「强制独立验收 + 反方」。
- [ ] 会话悬浮面板里出现「蜂群编队」摘要和「打开编队」按钮；非蜂群会话不显示摘要，侧栏提示「当前会话不是蜂群模式」。
- [ ] 插件管理页里 `@jiyr0119/dsh-swarm-preset` 为已启用（不是「不兼容」；DSH 需为 `0.4.0-rc.1` 这条线）。
- [ ] `/swarm list`、`/swarm help` 正常；`/swarm` 不打开侧栏（只打印状态）。

预检完成后：

```bash
unset DSH_HOME        # 或直接新开一个终端；务必不要在 DSH_HOME=/tmp/... 下操作桌面 profile
# 可选：删除隔离环境
# rm -rf /tmp/dsh-swarm-preflight
```

### 6.2 切换到桌面 profile（仅在决定切换时）

> **这一节只在决定把桌面环境切到 npm 版本时执行。** 如果桌面 profile 仍装有旧本地 bundle `@local/dsh-swarm-preset`（例如早期 v1.2.0），它与 npm 的 `@jiyr0119/dsh-swarm-preset` **不能同时启用**：两者都声明 `preset-swarm`，新包还新增 `swarm-lite`、`swarm-pro` 与 `swarm-formation` Host 行。**先移除旧 bundle，再装 npm 版本。**

前提：

- 已经完成 [§6.1](#61-隔离-profile-预检推荐先做) 的隔离预检。
- 在**普通终端**执行（`echo "$DSH_HOME"` 应为空；如果打印 `/tmp/...`，请新开终端或 `unset DSH_HOME`）。
- `which dsh` 应指向桌面应用自带的 `dsh`（本机为 `/usr/local/bin/dsh` → `/Applications/DeepSeek Harness.app/...`）。桌面 profile 只能由桌面安装自带的命令管理；独立 npm 安装的 `dsh` 会拒绝 `desktop` profile 的插件管理请求。
- **完全退出 DSH Desktop**（菜单 Quit / `Cmd-Q`，不是只关窗口），并确认桌面应用不再运行，再做插件变更。

```bash
# 0) 确认环境：没有隔离 DSH_HOME，dsh 来自桌面应用
echo "$DSH_HOME"     # 应为空
which dsh

# 1) 移除旧的本地 bundle（若提示未找到 / 已经不存在，可跳过）
dsh plugin --profile desktop remove @local/dsh-swarm-preset

# 2) 安装 npm 上的 0.5.0
dsh plugin --profile desktop add --save-exact @jiyr0119/dsh-swarm-preset@0.5.0

# 3) 核对桌面 profile 清单：只应剩 @jiyr0119/dsh-swarm-preset（依赖与 bundles），不再有 @local/dsh-swarm-preset
grep -n "swarm-preset" ~/.dsh/profiles/desktop/package.json
```

> 桌面 profile 的 `cordis.patch.yml` 里可能保留 `agent-preset-registry.selectedDefault: swarm`（默认新模式）。新旧 bundle 使用同一组 preset id，移除旧 bundle 时**不要删除**这条默认选择。

然后启动 DSH Desktop，检查：

- [ ] 「插件」/ 插件管理里 `@jiyr0119/dsh-swarm-preset` 显示为**已启用**、版本 `0.5.0`，没有「不兼容」或旧 bundle 冲突提示。
- [ ] 旧的 `@local/dsh-swarm-preset` 不再出现在插件列表里（`grep` 结果里也没有）。
- [ ] 新建会话可选三个蜂群模式；`/swarm direction review`；右侧栏「蜂群编队」与会话摘要正常。
- [ ] 如果插件已安装但显示为禁用：在插件管理里手动启用并重启 DSH；如出现两个蜂群插件，回到上面的 remove / add 步骤，确保只有一个。

> 说明：`dsh plugin --profile desktop` 不是绕过插件管理器的“野写”，它和桌面插件管理器共享 profile 写入逻辑；但 `desktop` profile 由 Electron 应用持有，变更前必须完全退出桌面应用，变更后重启生效。

## 7. 回滚

### 7.1 桌面切回旧本地 bundle

如果切换后想恢复到原来的 `@local/dsh-swarm-preset`：**先完全退出 DSH Desktop**，在普通终端（无 `DSH_HOME` 覆盖）执行：

```bash
# 1) 移除 npm 版本
dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset

# 2) 重新 link 回旧本地 bundle（该目录的 package.json name 是 @local/dsh-swarm-preset）
dsh plugin --profile desktop add "link:<旧本地 bundle 路径>"

# 3) 核对清单
grep -n "swarm-preset" ~/.dsh/profiles/desktop/package.json
```

重启 DSH Desktop，确认插件列表恢复为 `@local/dsh-swarm-preset`，旧的模式/编队行为恢复。再提醒一次：两个 bundle 不能同时启用，必须先移除 npm 版本再加回旧 bundle。

### 7.2 卸载 npm 版本（不再使用蜂群插件）

```bash
# 完全退出 DSH Desktop 后
dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset
```

重启后，模式选择器里不再有 `swarm-lite` / `swarm` / `swarm-pro`，右侧栏「蜂群编队」与摘要消失。`@local/dsh-swarm-preset` 不会自动回来；需要旧插件就按 [§7.1](#71-桌面切回旧本地-bundle) 重新加回。

隔离 profile 的回滚更简单：删掉整个临时目录即可：

```bash
rm -rf /tmp/dsh-swarm-preflight
```

可选清理：方向 journal 在 `<DSH_HOME>/swarm-formation/`（默认 `~/.dsh/swarm-formation/`，`0600` 文件，不写会话日志）。卸载插件后它只是残留文件；如需彻底清理（不影响会话与工作区）：

```bash
rm -rf ~/.dsh/swarm-formation        # 默认 DSH_HOME；若设置过自定义 DSH_HOME 则改路径
```

### 7.3 npm 版本回滚与 GitHub tag

- **npm 上已发布的版本**：不要依赖 `npm unpublish`（会产生下游安装失败，且仍有时间窗口限制）。若 0.5.0 有问题，优先发布修复版本（例如 `0.5.1`）并在必要时对旧版本 `npm deprecate`：

  ```bash
  # 把说明替换为实际原因
  npm deprecate @jiyr0119/dsh-swarm-preset@0.5.0 "superseded by 0.5.1: fixed a release blocker"
  ```

- **在桌面回退到上一个已发布 npm 版本**（后续版本可用；把示例里的 `0.5.0` 换成要回退到的版本）：

  ```bash
  dsh plugin --profile desktop remove @jiyr0119/dsh-swarm-preset
  dsh plugin --profile desktop add --save-exact @jiyr0119/dsh-swarm-preset@0.5.0
  ```

- **GitHub tag / Release**：如果 `publish.yml` 因配置问题失败且尚未发布，可删远端/本地 tag 与 Release 后重来：

  ```bash
  git push origin :refs/tags/v0.5.0
  git tag -d v0.5.0
  gh release delete v0.5.0 --yes
  ```

  如果版本**已经发布到 npm**，不要移动/重推已发布的 tag（会破坏 provenance 与审计记录）；改用新版本号发修复。

## 8. 常见失败与处理

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `npm publish` 报 `EPRIVATE`（This package has been marked as private） | `package.json` 还有 `"private": true` | 确认并移除 `private` 后再发布（当前发布配置已移除） |
| `publish.yml` 报 OIDC / `ENEEDAUTH` / 403 | 包还不存在，或 Trusted Publisher 未配置 / owner / repo / workflow 不匹配 | 0.5.0 先手动发布；在 npmjs.com 按 [§4.3](#43-oidc-路线后续版本用这条) 配置，owner `Jiyr0119`、repo `dsh-swarm-preset`、workflow `publish.yml` |
| `Version must match the tag` | `package.json` 版本与 tag 去掉 `v` 后不一致 | 同步 `package.json` 与 `CHANGELOG.md`，用正确 tag 重新触发 |
| `publish.yml` 打印 `already published; skipping` | 该版本已在 registry（例如 0.5.0 已手动发布，或 tag + Release 都触发了） | 预期行为，无需处理；确认 npm 版本正确即可 |
| `E409` / `previously staged version` | 并发的 tag / Release 运行或手动的发布抢先写入了同一版本 | workflow 会视为成功；核对 `npm view ... version` 与 `gh run list` |
| `npm pack --dry-run` 缺 `docs/screenshots` 或中文 README | `files` 白名单漏项或文件尚未创建 | 补齐 `package.json` 白名单 / 文件后重跑 `pnpm build && npm pack --dry-run`，不要带缺陷发布 |
| `dsh plugin --profile desktop ...` 被拒绝 | 用的是 npm 安装的独立 `dsh`，不是桌面应用自带的命令；或 desktop profile 正被应用占用 | 用桌面应用安装的 `dsh`（`which dsh` 确认）；完全退出 DSH Desktop 后重试 |
| 桌面出现两个蜂群插件 / `swarm-formation` 冲突 | 旧 `@local/dsh-swarm-preset` 与 npm 版本同时启用 | 按 [§6.2](#62-切换到桌面-profile仅在决定切换时) / [§7.1](#71-桌面切回旧本地-bundle) 只保留一个 |
| 插件装上了但面板不显示 | 当前会话不是蜂群模式，或插件未启用 / DSH 版本不在 `^0.4.0-rc.1` | 新建会话选蜂群模式；到插件管理确认已启用；`dsh --version` 核对 0.4.0-rc.1 |
| `sync-standard.mjs --check` 失败 | 本机 DSH 升级，标准预设漂移 | 运行 `node scripts/sync-standard.mjs`，检查 `cordis.patch.yml` diff 并提交；不要手改生成文件 |

## 9. 说明

- `package.json` 已具备发布字段（版本、`files` 白名单、`repository`、`publishConfig`、已移除 `private`）；后续由维护者继续维护。
- `docs/PUBLISHING.md` 与 `.github/workflows/publish.yml` 的 Trusted Publisher 说明保持一致；若以后修改了 workflow 文件名或 owner / repo，请同步更新两处。
- 版本号变更时同步更新 `package.json`、`CHANGELOG.md` 和 tag；0.5.0 的首次发布顺序遵循 [§0.1](#01-推荐顺序050-首次发布)。
