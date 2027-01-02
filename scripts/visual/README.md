# Reproducible visual / layout / contrast harness

This directory makes the v0.10+ screenshots and the layout / typography / contrast / motion audit
**reproducible from the repository** (the v0.9 scripts were ad-hoc and were lost). It renders the
real React components from `src/client/` with a fixed fictional fixture, injects real DSH host
tokens for light/dark (fallback injects nothing), and drives headless Chrome through CDP with
Node 22's built-in `WebSocket` — **no npm dependencies are added** (it reuses the repo's
`vite`, `react`, `react-dom` and Chrome/Chromium).

## Run

```bash
# From the repo root (components must typecheck/compile; see "Current baseline" below):
node scripts/visual/shoot.mjs                 # all scenarios -> /tmp/swarm-v10/visual/
node scripts/visual/shoot.mjs --write-docs    # also copy scenario screenshots to docs/screenshots/
node scripts/visual/shoot.mjs --only sidebar-720-light,aside-340-light
node scripts/visual/shoot.mjs --no-build      # reuse /tmp/swarm-v10/visual/dist
node scripts/visual/shoot.mjs --repo /tmp/swarm-v10/baseline --out /tmp/swarm-v10/visual/baseline
```

- Requirements: Node 22+, Google Chrome (override with `CHROME_PATH=/path/to/chrome`), repo
  dependencies installed. Exit code is non-zero on build/CDP errors; the audit itself never
  fails the run — read the printed table and `metrics.json`.
- Outputs: `<out>/metrics.json` (per-scenario metrics + repo `gitHead`), `<out>/screenshots/*.png`
  (2× PNG), and with `--write-docs` the files mapped in `scenarios.json` → `docs/screenshots/`.
- `--repo` selects which checkout's `src/` is rendered; the harness itself (this directory) must
  still come from the repo you run it in. To measure an older commit without touching the
  working tree: `git worktree add --detach /tmp/swarm-v10/baseline <commit>`,
  `ln -s "$PWD/node_modules" /tmp/swarm-v10/baseline/node_modules`, then `--repo` that path.

## Files

| File | Purpose |
| --- | --- |
| `entry.tsx` | Real-component mount + fixed fixtures (`build` 6 nodes + 2 unidentifiable rows; `build32` 32 nodes/32 rows + long names; `review`; `review-empty`; `legacy` old Host; `empty` no receipt). Host tokens are injected from `host-tokens.json`. |
| `host-tokens.json` | Real DSH 0.4.0-rc.1 host tokens (light / dark) resolved from the installed `app.asar` alias chains; `fallback` = inject nothing. |
| `scenarios.json` | Scenario matrix (20 scenarios): 720/420 sidebar light+dark, 32-node 420/720 (mobile group default-collapsed), 32-node 420 with the mobile group expanded (`open: "mobile-all"`), 340/360/300 compact card, aside fallback/empty, old Host, plan/execution expanded, empty receipt; `docs` names the screenshot written with `--write-docs`, `crop` adds the `formation-overview.png` crop (top → end of 交付回执 + 16px). |
| `shoot.mjs` | Builds the bundle (repo vite), serves it, drives Chrome/CDP, audits, writes metrics + screenshots. |
| `vite.config.mjs` | Harness Vite config (`@repo` → checkout `src/`, `react`/`react-dom` from repo). |

## What is measured (per scenario)

- **Heights (CSS px)**: page (`documentElement.scrollHeight`), host wrapper, card wrapper, panel
  root, mini network, every `section[aria-label]` (top/bottom/height), every `<details>`.
- **Fonts**: histogram + min + count/samples `< 12px` (the v0.10 floor is 12).
- **Contrast**: every visible text-bearing element; computed `color` composited over ancestor
  backgrounds (supports `rgb/rgba` + `color(srgb …)`), WCAG 2.x ratio; min, count/samples `< 4.5`.
  Elements on gradient backgrounds are flagged separately (`gradientBackgrounds`) — v0.10 has
  none, v0.9's dark hero is skipped. This is a DOM/computed-style audit, **not** axe/WCAG
  certification.
- **Overflow**: `documentElement.scrollWidth` vs `innerWidth`; visible elements outside the
  viewport that are not clipped by an `overflow: hidden|auto|scroll|clip` ancestor.
- **Motion / decoration**: `@keyframes` rules, `document.getAnimations()`, elements with
  `animationName != none`, `prefers-reduced-motion` rule presence, gradient rules / gradient
  elements, `box-shadow` rules / elements, `border-radius: 999` rules / elements,
  `text-transform: uppercase` elements.
- **Copy / scope**: visible occurrences of `非计费`, `非自动验收`, `覆盖 ≠ 通过` / `「覆盖」≠「通过」`,
  `通过`, `Token`, and English eyebrow hits (`SWARM FORMATION`, `SWARM ·`, `SESSION COST`,
  `DELIVERY RECEIPT`, `LEAD`, `· v0.9`); a11y counts (`role="img"`, `aria-label`, `:focus-visible`,
  `lang`).

## Current baseline (v0.9.1 commit `2e584ad`, measured 2027-01-02)

v0.10 component work is in progress in the working tree, so the harness was validated against a
detached worktree of `2e584ad` (the v0.9.1 baseline):

| Scenario | Page CSS | min font | <12 | contrast min | <4.5 | animations | gradient elems | shadow elems | overflow |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sidebar-720-light | 3821 | 11 | 409 | 5.3 | 0 | 15 | 0 | 37 | 1* |
| sidebar-720-dark | 3821 | 11 | 409 | 4.9 | 0 | 15 | 0 | 37 | 1* |
| sidebar-420-light | 5743 | 11 | 409 | 5.3 | 0 | 14 | 0 | 37 | 1* |
| sidebar-420-n32-light | 6621 | 11 | 463 | 5.3 | 0 | 18 | 0 | 55 | 1* |
| sidebar-720-n32-light | 4328 | 11 | 463 | 5.3 | 0 | 19 | 0 | 55 | 1* |
| aside-340-light | 524 (card 420×524) | 11 | 39 | 5.6 | 0 | 5 | 0 | 6 | 1* |
| aside-300-light | 544 (card 420×544) | 11 | 39 | 5.6 | 0 | 5 | 0 | 6 | 1* |
| legacy-720-light | 2287 | 11 | 225 | 5.3 | 0 | 2 | 0 | 8 | 1* |
| plan-720-light | 4744 | 11 | 409 | 5.3 | 0 | 15 | 0 | 37 | 1* |
| exec-720-light | 4444 | 11 | 409 | 5.3 | 0 | 15 | 0 | 37 | 1* |

\* the single "overflow" is the v0.9 decorative `span.sw-aurora` (empty text, clipped by the
hero's `overflow: hidden`), not visible content. The v0.9.1 baseline therefore fails the v0.10
design targets (409 text nodes at 11px, 15 running animations, 37 shadowed elements) — this is
the before picture the QP work must move: **min font 12 (0 below), 0 animations, 0 gradients,
≤1 shadow (floating card), 0 visible overflow, contrast ≥4.5**.

v0.9.1 baseline evidence: `/tmp/swarm-v10/visual/baseline/metrics.json` + `screenshots/`.

## Re-run after components land (phase 2)

1. `pnpm typecheck` and component tests pass (the harness needs `src/client/**` to compile).
2. `node scripts/visual/shoot.mjs --write-docs` → overwrites the 8 component screenshots +
   `sidebar-dark.png`, `sidebar-32-nodes.png`, `overview-32.png`, `receipt-empty.png` (see
   `scenarios.json`); `mode-selector.png` is a real-shell capture, not produced here.
3. Update `CHANGELOG.md` Verification / README captions / `screenshots.json` with the new
   dimensions and the measured numbers from `metrics.json`; run `pnpm exec vitest run test/docs.test.ts`.

## Limits

- Not axe / screen-reader / keyboard / touch-target certification; contrast is pixel-independent
  computed-style math on the injected host tokens (light/dark) and the plugin fallback.
- No real DSH shell rendering: the wrapper approximates the sidebar/card host surface (width,
  background, border, card shell). Real-shell screenshots/gestures remain manual (see
  `mode-selector.png` workflow in `docs/PUBLISHING.md`).
- Fonts are whatever the OS Chrome resolves (macOS: PingFang / SF Mono); Windows/Linux wrapping
  and DPI are not covered.
- The harness is shipped in the npm package under `scripts/visual/` (harmless, no runtime use).

## Frozen v0.10 targets & contract (lead, 2027-01-02)

The harness evaluates the agreed height matrix on every run (`metrics.json` → `scenarios.*.metrics.targets`):

| Metric | Target | Mock reference | Baseline v0.9.1 | Final v0.10.0 |
| --- | --- | --- | --- | --- |
| Default sidebar page height, 720 / 6 nodes | **≤ 2800px** (details closed) | — | 3821px ❌ | **2500px ✅** |
| Default sidebar page height, 420 / 6 nodes | **≤ 4600px** (details closed) | — | 5743px ❌ | **3790px ✅** |
| Default sidebar page height, 420 / 32 nodes | **≤ 5800px** (details closed) | — | 6621px ❌ | **3750px ✅** |
| First four blocks (hero + 编队总览 + 会话成本 + 交付回执), 720 | **≤ 1750px** | 1702.8px | 3082.2px ❌ | **1661.1px ✅** |
| First four blocks, 420 | **≤ 3000px** | 2976px | 4641.4px ❌ | **2620px ✅** |
| 32 nodes @ 720 | reported only (SPEC ~3400px reference) | — | 4328px (report) | **2500px** (report, ✅ reference) |
| Compact card bare content @ 340 | **≤ 360px** | 302.6px @360 | 429.2px ❌ | **309.7px ✅** |
| Compact card bare content @ 300 | **≤ 360px** | — | — | **349.7px ✅** |
| Compact card with shell @ 340 | **≤ 420px** | — | 491.2px ❌ | **371.7px ✅** |
| Compact card bare @ 360 / shell @ 300 | ≤ 360 / — | — | — | **309.7px / 411.7px ✅** |
| Empty-receipt card bare / shell @ 340 | ≤ 360 / ≤ 420 | — | — | **328.9 / 390.9px ✅** |

"First four blocks" = the `交付回执` section bottom in the current DOM (hero + overview + cost + receipt). Details default closed count in the page height; expanded states (`plan-720-light`, `exec-720-light`) are reported separately without targets.

Contract checks recorded per scenario under `metrics.contract`:

- `fontSizes` / `fontSizesAllowed`: product sizes must be a subset of `{12,13,14,16,20,28}`;
- `weights` / `weightsAllowed`: subset of `{400,500,600}`;
- `letterSpacingViolations`: CJK text with non-zero computed `letter-spacing` (target 0);
- `chineseEyebrowCount`: `蜂群编队 / 编队与执行` must appear exactly **1** time in the normal sidebar;
- `englishEyebrowCount`: `SWARM FORMATION` / `SWARM ·` / `SESSION COST` / `DELIVERY RECEIPT` / `LEAD` / `· v0.9` hits (target 0);
- `hooks`: counts of `data-hero-stat`, `data-run-details` (new: TokenShareBar + FleetTimeline), `data-plan-details`, `data-execution-details`, `data-lead-guidance`, `data-source-notes`, `data-chart`, `data-mini-cost`, `data-mini-receipt`, `data-receipt-card`, `data-cost-total`;
- `copy`: visible `非计费` (target ≤2 sidebar / ≤1 compact), `非自动验收` (≤1 per surface), `覆盖 ≠ 通过` (1);
- `declarations` / `motion`: gradients = 0, keyframes/animations = 0, shadows ≤1 (floating card only), `border-radius: 999` on text = 0.

**Baseline verdict (v0.9.1 `2e584ad`)**: every height target fails as expected (see table); contract fails too — font sizes include 11/11.5/12.5/13.5/19/21/22/32, weights include 550/650/660/680/700, 16 CJK letter-spacing hits, 4 English eyebrows in the sidebar, 15 animations, 37 shadowed elements, visible `非计费` 8 / `非自动验收` 3 / `覆盖 ≠ 通过` 2 in the 720 sidebar, and the single "overflow" is the clipped decorative aurora. This is the before picture the QP component work must clear.

## Final v0.10.0 run (2027-01-02, 20 scenarios; all targets PASS)

`node scripts/visual/shoot.mjs --write-docs` against the frozen components (latest source mtime 18:57; final rerun on 2027-01-02 after the docs freeze; `metrics.json` → `/tmp/swarm-v10/visual/`). **Every frozen target passes:**

| Scenario | Measured | Target | Result |
| --- | --- | --- | --- |
| 720/6 page, light & dark | 2500 | ≤2800 | PASS |
| 720/6 first four blocks | 1661.1 | ≤1750 | PASS |
| 420/6 page, light & dark | 3790 | ≤4600 | PASS |
| 420/6 first four blocks | 2620 | ≤3000 | PASS |
| 32@420 page, light & dark | 3750 (first four 2579.8) | ≤5800 | PASS |
| 32@720 page | 2500 | report (SPEC ~3400) | PASS (reference) |
| compact 340 bare / shell | 309.7 / 371.7 | ≤360 / ≤420 | PASS |
| compact 360 bare | 309.7 | ≤360 | PASS |
| compact 300 bare / shell | 349.7 / 411.7 | ≤360 / ≤420 | PASS |
| empty card 340 bare / shell | 328.9 / 390.9 | ≤360 / ≤420 | PASS |
| dark / fallback compact 340 | 309.7 / 371.7 | ≤360 / ≤420 | PASS |

Expanded / other states (reported, not targets): `plan-720-light` **3434** (计划层详情 open),
`exec-720-light` **3202** (执行明细 open), `sidebar-420-n32-mobile-open` **6278** (机动 / 未归位
**fully expanded**: the disclosure plus its inner `展开其余 22 个机动成员` fold control clicked; all 30
members visible), `empty-720-light` **2182**, `legacy-720-light` **1610**, `legacy-420-light` **2372**,
`sidebar-420-fallback` **3790**.

- **How the heights were met:** the `机动 / 未归位` group (summary `N 人 · M 运行中`) and `运行明细`
  are default-collapsed `<details>` (all members/rows stay in the DOM; expanding the mobile group still
  shows the first 6 roots until its inner `展开其余 N 个机动成员` control is clicked),
  the masthead/receipt/cost sheets were compacted, and `计划与约束` stays always visible.
- **Contract (all 20):** sizes {12,13,14,16,20,28} (cards/old Host a subset), weights {400,500,600},
  min font 12 (0 below), 0 CJK letter-spacing, 0 English eyebrows, Chinese eyebrow 1 in the normal/old-Host
  sidebar (0 on the compact card), hooks present (`data-hero-stat` 4, `data-run-details` 1,
  `data-plan-details` 1, `data-execution-details` 1, `data-lead-guidance` 1, `data-source-notes` 1,
  `data-chart` 52 / 58 at 32 nodes, `data-receipt-self-report` 1, `data-cost-total` 1), 0 animations,
  0 gradients, 0 shadowed elements, 0 visible overflow, visible `非计费` 1 / `非自动验收` 1 /
  `覆盖 ≠ 通过` 1 (sidebar; 0 on card/old Host/empty as appropriate), old Host shows `旧 Host` once
  (the masthead note; receipt fact `—` / `无回执字段`).
- **Contrast:** **0 visible text fragments below 4.5:1 in all 20 scenarios** — light sidebar 5.0,
  dark sidebar 7.2, light/fallback/empty card 5.2, old Host sidebar 5.2, dark card 8.3. The dark compact CTA first
  measured 1.9 (white on light accent); fixed in the shared layer with
  `--sw-on-accent: var(--sw-bg)` and re-checked at 8.3 on `aside-340-dark`.
- **Screenshots written to `docs/screenshots/` (13 harness + unchanged `mode-selector.png`):**
  `sidebar-formation.png` 1440×5000, `formation-overview.png` 1440×3356, `sidebar-dark.png`
  1440×5000, `sidebar-narrow.png` 840×7580, `sidebar-32-nodes.png` 840×7500,
  `sidebar-32-nodes-expanded.png` 840×12556, `overview-32.png` 840×5192,
  `session-panel-summary.png` 840×808, `session-panel-card-360.png` 840×808,
  `legacy-host-fallback.png` 1440×3220, `sidebar-plan-expanded.png` 1440×6868,
  `sidebar-execution-expanded.png` 1440×6404, `receipt-empty.png` 1440×4364.
- **Notes / limits:** the audit's `visible()` excludes content of closed `<details>` (footnotes inside
  collapsed 运行明细 / 数据来源 / 机动组 are not counted as visible); `legacy-420-light` re-checked
  three times at 2372px; the fully expanded 32-node mobile group (6278px; disclosure + inner fold button, all 30
  members) is intentionally outside the height target; contrast does not yet cover gradient backgrounds (none exist in v0.10.0).
- Quick single-scenario re-check without rebuilding:
  `node scripts/visual/shoot.mjs --no-build --dist /tmp/swarm-v10/visual/dist --only aside-340-dark --out /tmp/swarm-v10/visual/cta-check`.
