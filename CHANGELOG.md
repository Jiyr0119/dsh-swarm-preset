# Changelog

All notable changes to `@jiyr0119/dsh-swarm-preset`. English is the primary changelog (matching the English README and the npm package page); the Chinese README lives at [docs/README.zh.md](docs/README.zh.md).

> **Release status:** 0.6.0 is the current version, prepared by this change set; publication is triggered by the `v0.6.0` tag through the existing GitHub Actions Trusted Publishing pipeline (see [docs/PUBLISHING.md](docs/PUBLISHING.md)), and its local gate results are filled in below before tagging. 0.5.0 was the initial manual npm publish; 0.5.1 was the first release published by GitHub Actions through npm Trusted Publishing (OIDC); 0.5.2 was a documentation-only patch correcting the 0.5.1 release-history notes.

## 0.6.0 — 2026-12-30

**0.6.0: M1.5 formation views + M2 execution aggregates and seat binding.** One optimization round for **蜂群编队 · 计划层 + 轻量执行聚合** (Swarm Formation: plan layer + lightweight execution aggregation): seat ids and corrected data semantics, a redesigned sidebar and session summary (KPI bar, numbered stage flow, seat matrix, constraint block, execution aggregates), and a read-only execution view backed by DSH's official subagent catalog plus seat binding (naming convention and explicit `swarm_seat`). It is still a plan layer: no stage progress or completion percentages, no stop/control, no unbound roster, no private logs, and no dependency on `dsh-context`.

### Added

- **Globally unique seat ids** — all 30 role slots across the six directions now carry an `id` (seat id) matching `^[a-z][a-z0-9-]{0,31}$`, for example `build-impl-a`, `review-logic` and `independent-answer-a`. The same id is the recommended subagent `name`, so a dispatched agent can be matched back to its plan seat.
- **Template posts vs. dispatch budget** — each direction defines **5 template posts** that can be split or reused; the mode's numbers are **dispatch budgets / prompt caps**, not hard concurrency limits. The panel explains the 5-post relationship explicitly, including `swarm-lite` (max 4, below the 5 template posts) and `swarm-pro` (at least 6, above the 5 template posts).
- **M1.5 sidebar and summary views** — sidebar: `蜂群编队 / 计划层` eyebrow, KPI bar (template posts / dispatch budget / prompt cap / acceptance), numbered stage flow with parallel width ×N and R/W (write scope / read-only) encoding (text + border redundancy), seat matrix (model / effort / write, model distribution summary and suggested configuration), constraint block (plan gates / mode requirements / write boundaries / deliverables), collapsible lead guidance, and a data-source/switching note; summary: mini stage bar, R/W summary, budget row/bar, source timestamp and switching note. Narrow panes use wrapping/word-break instead of horizontal scrolling, with larger type and structural accessibility improvements (no automated WCAG contrast/axe audit yet). Loading, non-swarm, error/retry and overlay behaviors are unchanged.
- **Read-only execution aggregates (M2)** — `formation(sessionId)` now returns `subagentCount`, `subagentRunning`, `runtimeCapacity {running, limit}`, `seatAssignments` (only direct subagents bound to seats of the current direction), `runtimeCatalog: 'ok' | 'partial' | 'unavailable'` and `runtimeObservedAt`, sourced from DSH's official public APIs (`ctx.subagents.listDescendants`, `ctx.agents.get(id).status`, `ctx.subagents.capacityOf`). When the catalog is unavailable the UI degrades honestly: it does not display `0` and never fabricates values.
- **`swarm_seat(seat, agent)` tool** — explicit seat binding, visible only to the root agent of a swarm-mode session (`root-only`; the tool body re-validates). Bindings are stored in `<stem>.seats.json` next to the direction journal, written atomically with `0600`. Explicit registration takes precedence over the naming convention.
- **Seat binding convention and execution display** — name a subagent with the seat id (`subagent` / `subagent_fork` `name: 'build-impl-a'`), or call `swarm_seat` once the agent returns its name. The UI shows dispatched (including descendants and ended agents), running, occupied/limit and bound x/y; bound agent names appear next to their seats labelled 命名归位 / 登记归位. It does not list unbound agents, show stage progress or completion percentages, offer Stop/control, or read private logs.
- **Direction prompt and usage updates** — the direction prompt section includes seat ids and the naming/registration convention; the usage section explains that plan gates and seats are prompt-level requirements.
- **New tests** — coverage for seat ids and the 5-post semantics, runtime collection and degradation (`ok` / `partial` / `unavailable`, capacity, running count, no unmatched-name leakage), seat binding (naming convention, explicit override, `0600` atomic writes, malformed files), `swarm_seat` validation (root-only, current direction, started direct child, catalog failure), snapshot parsing for the runtime fields, and M1.5 rendering (KPI strip, stage graph with R/W markers, lite/pro budget notes, execution states, mini stage strip in the summary, error/retry/overlay). The current test count is whatever `pnpm test` reports.

### Changed

- **KPI and data semantics** — the panel now labels the five posts as template posts, the mode numbers as dispatch budget and prompt cap, and the verification field as the mode acceptance requirement. `swarm-lite` (max 4) and `swarm-pro` (at least 6) are explained against the 5 template posts instead of appearing contradictory.
- **Gate/acceptance wording** — gates are now described as **plan gates (prompt constraints; not blocking and not auto-verified)** and verification as the **mode acceptance requirement**, instead of implying runtime enforcement.
- **Execution boundary** — changed from "no names at all" to "only show agents bound to a seat of the current direction; no unbound roster". Stage progress, completion percentages, stop/control and private logs remain out of scope. Seat bindings belong to one direction: switching the direction clears the stored explicit bindings (a same-direction refresh keeps them), and `swarm_seat` serializes its read-modify-write per session so concurrent registrations are not lost.
- **Prompt wording** — `swarm-formation:usage` and `swarm-formation:direction` now describe plan gates and seats as prompt requirements, and include the seat ids with the naming/registration convention.
- **Documentation** — `README.md`, `docs/README.zh.md`, `docs/PLAN.md`, `ROADMAP.md` and `docs/PUBLISHING.md` updated for v0.6.0; the `directions.json` documentation now includes the seat `id`.

### Verification

- Local gates (2026-12-30): `pnpm typecheck` passed; `pnpm test` passed **6 files / 79 tests**; `pnpm build` passed (`lib/index.js` 45.32 kB, `lib/client.js` 88.28 kB, `lib/types/` generated); `node scripts/check-build.mjs` passed; `node scripts/sync-standard.mjs --check` passed (3 modes); `npm pack --dry-run` listed **47 files** for v0.6.0; `git diff --check` clean.
- Isolated DSH 0.4.0-rc.1 profile: the packed tarball installed and booted; the composed config contains the three swarm presets and the `swarm-formation` Host row; the client bundle was served and matched the tarball bundle (plus DSH's source-map comment).
- Screenshots: `docs/screenshots/sidebar-formation.png` and `session-panel-summary.png` were rendered from the v0.6.0 plugin component with fixture snapshots; `mode-selector.png` remains a capture from the isolated profile.
- Not verified yet: a real model calling `swarm_form` / `swarm_seat`, side-session and restart/recovery end-to-end behavior, and fault injection for the degradation paths.

## 0.5.2 — 2026-12-29

Documentation-only patch: corrects the 0.5.0/0.5.1 release-history notes and refreshes version references. No runtime behavior changes.

### Fixed

- Corrected release history: 0.5.0 was the initial manual npm publish; 0.5.1 was the first tag-driven GitHub Actions release. The original 0.5.1 notes incorrectly said 0.5.0 had never been published.
- Refreshed `README.md`, `docs/README.zh.md` and `docs/PUBLISHING.md` to the post-0.5.1 pipeline-first release flow.

### Verification

- Local gates: `pnpm typecheck`, `pnpm test`, `pnpm build`, `node scripts/check-build.mjs`, `node scripts/sync-standard.mjs --check`, `npm pack --dry-run`.
- Published by `.github/workflows/publish.yml` through npm Trusted Publishing with provenance; `npm view @jiyr0119/dsh-swarm-preset version` should report `0.5.2`.

## 0.5.1 — 2026-12-29

Patch release to validate the tag-driven GitHub Actions publishing pipeline. No runtime behavior changes.

### Changed

- Version references in `package.json`, `README.md`, `docs/README.zh.md`, `docs/PUBLISHING.md` and `test/docs.test.ts` updated to 0.5.1; the docs test now checks that `package.json` matches the newest CHANGELOG heading instead of pinning a literal version.
- `docs/PUBLISHING.md` now describes the GitHub Actions `publish.yml` workflow as the normal release path: Trusted Publisher is configured for owner `Jiyr0119`, repository `dsh-swarm-preset`, workflow `publish.yml`; publishing needs no `NPM_TOKEN`.

### Verification

- Local gates: `pnpm typecheck`, `pnpm test` (43/43), `pnpm build`, `node scripts/check-build.mjs`, `node scripts/sync-standard.mjs --check`, `npm pack --dry-run` (47 files).
- Release gate: `.github/workflows/publish.yml` runs typecheck, tests, version/tag parity, branch check and `npm publish --access public --provenance`; verify with `npm view @jiyr0119/dsh-swarm-preset version` (expected `0.5.1`) and `gh run list --workflow=publish.yml`.

## 0.5.0 — 2026-12-29

**M1-slim: runtime-switchable swarm formations.** Separates the session-locked **mode** (`swarm-lite` / `swarm` / `swarm-pro`) from the runtime-switchable **direction** (`research` / `build` / `review` / `ops` / `strategy` / `independent`), injects the selected direction into the root agent's system prompt, exposes `swarm_form` and `/swarm`, and adds a right-sidebar "Swarm Formation" view plus a session-panel summary. The subagent roster and live status stay in DSH's built-in Subagents section; Mission Deck keeps the acceptance/evidence ledger.

### Added

- **Three swarm Agent presets** — `swarm-lite` (Lite; default 0–2, complex 2–4, max 4, verification optional), `swarm` (Standard; default 4–6, complex 6–10, max 12, independent verification recommended) and `swarm-pro` (Pro; default 6–8 and at least 6, complex 8–12, max 16, independent verification + challenger required). Definitions live in `modes.json` and `personas/*.md`; `scripts/sync-standard.mjs` regenerates the three preset rows in `cordis.patch.yml` from the installed DSH standard preset. Counts are **prompt budgets**, not hard runtime limits.
- **Six direction playbooks** in `directions.json` — `research` (Research), `build` (Build), `review` (Review), `ops` (Ops), `strategy` (Strategy) and `independent` (Independent answer). Each defines formation stages, planned role slots with seat-level `model / effort / write`, deliverables, required gates, write scopes, model policy and `leadGuidance`. The `independent` direction and seat-level configuration were borrowed from Agent Hive (`dsh-go`); no cross-device, P2P, CRDT or custom peer protocol is implemented.
- **Per-session direction journal** — `<DSH_HOME>/swarm-formation/<safe-session-stem>-<hash>.json` (default `~/.dsh/swarm-formation/`), written atomically with restrictive permissions (`0600` files, `0700` directory). It is plugin-owned state and is **not** written to the DSH session log; malformed or missing files mean "no direction".
- **`swarm_form(direction, note?)` tool** — returns the full direction playbook (stages, seats, gates, write scopes, `leadGuidance`) and records the chosen direction for the current conversation. Declared `host: 'independent'` and visible **only to the root agent of a swarm-mode session** through `AgentToolRegistry`; the tool body re-validates the caller and rejects non-swarm sessions and subagent/side origins.
- **`/swarm` command** — `/swarm` (or `/swarm status`) shows the current mode, direction, formation and gates; `/swarm list`, `/swarm direction <id>` and `/swarm help` are also available. The command prints text only and does not open the sidebar; direction changes are refused outside swarm mode and in subagent/side conversations.
- **Two dynamic `systemPrompt.section`s** — `swarm-formation:usage` (order 15000), rendered for the root of every swarm-mode session with mode budget, direction-selection guidance and the user-override rule; and `swarm-formation:direction` (order 15010), rendered only when a direction is selected and carrying `leadGuidance`, slots, gates, write scopes and model policy. Subagent and side-conversation origins are excluded. A direction switch is delivered on the next model step and the old direction is not replayed.
- **Read-only Remote `formation(sessionId)`** — returns the snapshot used by both UI surfaces: swarm flag, preset, mode, current direction playbook, available directions, optional mode list and `subagentCount: null`. No subagent names or live status are fetched or fabricated.
- **Right-sidebar "蜂群编队" (Swarm Formation) tab** (`sidebarRightTabs.register` + `sidebar.right.pane.tab`) — full planned formation: mode × direction, mode budget/limits, mode verification requirement (e.g. Pro shows "强制独立验收 + 反方"), formation stages and role nodes, planned slot count, gates, deliverables, write scopes, model policy and a seat table. Non-swarm conversations get an explanation instead of a fabricated formation.
- **Session-panel summary** (`conversation.session.panel.section`, id `swarm-formation`, order 1100) — compact mode/direction, formation line, planned slots/budget/limit, key gates, verification requirement and **Open formation**. It is hidden while loading and for non-swarm conversations; in overlay mode, opening the full view also dismisses the overlay.
- **Per-agent tool visibility wiring** — visibility is re-synchronized on `agent/created`, `agent-preset/selected`, `subagent/start` and `agent/disposed`; a failed synchronization is logged instead of breaking plugin activation.
- **Tests** — 43 tests in 6 files. Behavioral suites: `test/host.test.ts` (19: data, prompt text, journal, tool, command, dynamic prompt sections, generated patch), `test/client-remote.test.ts` (4), `test/apply.test.ts` (1, Host apply/tool-scoping wiring), `test/dom/apply.test.tsx` (1, Client slot/Remote/tab wiring) and `test/dom/panel.test.tsx` (12, sidebar/summary rendering, verification display, retry, polling, session switching, overlay close). Release-document guards: `test/docs.test.ts` (6: README placement/language switch, real PNG screenshots, sibling links, publishable package metadata).
- **Release preparation** — `.github/workflows/ci.yml` and `.github/workflows/publish.yml`, `docs/PUBLISHING.md` (Chinese release/rollback checklist), English README, `docs/README.zh.md`, live screenshots under `docs/screenshots/`, `icon.svg`, `CHANGELOG.md`, and npm metadata (`repository`, `homepage`, `bugs`, `publishConfig.access: public`, `files` whitelist).

### Changed

- **Mode vs. direction are now two independent dimensions** — the mode remains an Agent preset locked at session creation; the direction is a playbook switched with `/swarm direction <id>` or `swarm_form` without creating 3 × 6 = 18 presets. A direction change only affects subsequent model steps and never cancels or restarts existing subagents.
- **`/swarm` with no arguments now shows current status** (previously it printed usage); `/swarm help` prints usage and `/swarm status` is the explicit equivalent of the no-argument form.
- **Summary carries mode budget/limits and verification requirement** in addition to mode/direction, formation, planned slots and gates; the sidebar also shows the mode verification requirement.
- **Journal path handling** now resolves relative paths and expands a leading `~` in `DSH_HOME` instead of writing to a literal `~` directory.
- **Documentation** — README rewritten as the English primary README with Chinese mirror under `docs/README.zh.md`; ROADMAP, `docs/PLAN.md`, `demo/README.md` and the demo pages updated for the M1-slim scope and boundaries; `cordis.patch.yml` remains generated by `scripts/sync-standard.mjs` and must not be hand-edited.

### Fixed

- **`swarm_form` leaked beyond swarm root sessions** — the tool is now scoped per agent through `AgentToolRegistry` and re-synced on preset selection and agent lifecycle events; non-swarm sessions, subagents and side conversations no longer see it. The tool body now fails closed when the calling session is missing or its preset is not a swarm preset (previously a missing session or `null` preset could pass), and declares `host: 'independent'`.
- **`/swarm direction` accepted invalid callers** — subagent/side origins and non-swarm sessions (including an unknown/missing preset) are now rejected with explicit messages.
- **Direction journal writes could collide** — the temp file now carries a random suffix in addition to pid/timestamp, is written with `0600` and atomically renamed; failed writes clean up the temp file. A leading `~` in `DSH_HOME` is expanded instead of creating a literal `~` directory.
- **Summary showed a placeholder while loading** — the session-panel summary now renders nothing for idle/loading and non-swarm conversations, avoiding an empty block while reading the Remote.
- **Remote mount failure could brick both panels** — a failed contribution mount is now retried by the panel's poll and Retry button; concurrent mount attempts are deduplicated and dispose-aware, so Retry actually re-attempts the mount instead of staying on "channel is not available yet".
- **Opening the full view from the overlay left the overlay open** — the summary now dismisses the overlay after opening the right-sidebar tab (docked mode is unaffected).
- **Malformed snapshots could break rendering** — `snapshot.directions` is checked with `Array.isArray` before mapping, and missing mode/direction values use explicit null checks; the error boundary now exposes `role="alert"`, the seat table uses `scope="col"` headers, and unknown modes fall back to "未知模式" instead of a misleading "蜂群模式".
- **Usage prompt duplicated the Standard mode name** — the usage section now says "当前会话处于蜂群模式。" for the Standard preset instead of repeating "（蜂群模式）".
- **Accent badge and summary button readability** — the accent badge uses a tinted background with the primary text color, and the "Open formation" button uses a readable surface/text pair instead of accent-on-accent text.

### Verification

- **Local gates (Node 22.21.1, pnpm 11.24.0, DSH 0.4.0-rc.1; CI pins Node 24)** — `pnpm typecheck` passed; `pnpm test` **43/43** (37 behavioral + 6 release-document guards); `pnpm build` passed (`lib/index.js`, `lib/client.js`, `lib/types/`); `node scripts/check-build.mjs` passed; `node scripts/sync-standard.mjs --check` passed. `sync-standard --check` needs the locally installed DSH and is intentionally **not** part of CI.
- **Pack contents** — `npm pack --dry-run` passed: 47 files (about 0.37 MB packaged), including `README.md`, `CHANGELOG.md`, `docs/README.zh.md`, `docs/PUBLISHING.md`, `docs/screenshots/*.png`, `lib/`, `cordis.patch.yml`, `icon.svg`; it excludes `test/`, `.github/`, `node_modules/`, `demo/` and the lockfile. A local tarball was built for preflight only.
- **Isolated DSH profile (DSH 0.4.0-rc.1, `DSH_HOME=/tmp/dsh-swarm-preset-test`, `--profile test`, mock-LLM overlay)**:
  - the mode selector lists `swarm-lite`, `swarm` and `swarm-pro`;
  - a swarm root session's `system/message` contains the usage section plus the selected direction's formation; its tool list has 32 tools including `swarm_form`, while a standard-mode session has 31 tools without `swarm_form` and no swarm prompt sections;
  - switching `review` → `build` delivered only the new direction in the next `system/message` (early isolated run, `/tmp/swarm-session2.jsonl`);
  - the right sidebar showed the `research` formation with "模式验收：建议独立验收"; the session summary showed "验收：建议独立验收"; non-swarm sessions hid the summary (`display: none`) and the sidebar showed "当前会话不是蜂群模式".
- **Local tarball install** — `npm pack` produced `jiyr0119-dsh-swarm-preset-0.5.0.tgz`; the tarball was installed into a freshly initialized isolated profile (`DSH_HOME=/tmp/dsh-swarm-tarball-home`, profile `preflight`) with `dsh plugin --profile preflight add /tmp/jiyr0119-dsh-swarm-preset-0.5.0.tgz`. The profile composition (`--dump-config`) contained `swarm-formation`; with the mock overlay, the mode selector listed all three swarm presets and the right-sidebar Swarm Formation tab rendered its "no direction yet" state. This validates the packaged-file list, the runtime resolution of platform packages without extra peers, and the Host/Client bundles from a tarball. It is **not** a registry install of the published package.
- **Not verified yet (reported as open in ROADMAP.md)** — a real model calling `swarm_form` (the isolated end-to-end run used a mock LLM that does not call tools); real subagent / side-session runtime exclusion (covered by unit and wiring tests only); prompt sections and tool visibility after restart/recovery; fault injection for the `swarm_form` degradation path; behavior with real subagents running during a direction switch; and the desktop-profile switch.
- **Publication status** — the GitHub repository `Jiyr0119/dsh-swarm-preset` was created and `main` was pushed (`f853b21`); CI run `52513345692` passed. 0.5.0 was the initial manual npm publish; 0.5.1 was the first tag-driven GitHub Actions release. The preparation run did not publish to npm, tag, release, install from the registry, or change the desktop profile.

## 0.4.0 — 2026-12-29 (M0 design milestone, never published)

- Introduced the mode × direction design: three swarm modes and six formation playbooks, with seat-level `model / effort / write` per role and the Agent Hive-inspired `independent` (parallel blind answers → difference audit → synthesis) direction.
- Added the right-sidebar formation demo (`demo/swarm-formation-sidebar.html`), updated the session-summary demo, and recorded plan v0.4 and the M0–M4 roadmap in `docs/PLAN.md` and `ROADMAP.md`.
- Marked `private: true`; never tagged or published to npm.

## Earlier unpublished milestones

- **0.2.0 — 2026-12-29:** introduced the mode × direction formations and the six-direction `directions.json`; replaced the initial "Swarm Deck" demo with the formation demos.
- **0.1.0 — 2026-12-29:** initial `dsh-swarm-preset` preset pack with the three modes (`swarm-lite` / `swarm` / `swarm-pro`), `modes.json`, generated `cordis.patch.yml`, `scripts/sync-standard.mjs`, plan, roadmap, README and demo. Marked `private: true`; never published.
