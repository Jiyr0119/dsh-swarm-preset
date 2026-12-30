# Swarm Formation

**[English](README.md)** | [中文](https://github.com/Jiyr0119/dsh-swarm-preset/blob/main/docs/README.zh.md)

<!-- badges:start -->
[![License](https://img.shields.io/github/license/Jiyr0119/dsh-swarm-preset)](LICENSE)
[![CI](https://github.com/Jiyr0119/dsh-swarm-preset/actions/workflows/ci.yml/badge.svg)](https://github.com/Jiyr0119/dsh-swarm-preset/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@jiyr0119/dsh-swarm-preset)](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset)
[![npm downloads](https://img.shields.io/npm/dt/@jiyr0119/dsh-swarm-preset)](https://www.npmjs.com/package/@jiyr0119/dsh-swarm-preset)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.x-4c8dff)
[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)
<!-- badges:end -->

<p align="center">
  ⭐ If you find this useful, give it a Star — it makes the author's day &nbsp;·&nbsp; <a href="https://github.com/Jiyr0119/dsh-swarm-preset">★ Give a Star</a>
</p>

> Current version **v0.6.0** (2026-12-30): M1.5 formation views plus M2 read-only execution aggregates and seat binding. This is still a plan layer: plan gates and mode acceptance are prompt-level requirements, not runtime enforcement. See [CHANGELOG.md](CHANGELOG.md) and [ROADMAP.md](ROADMAP.md).

Swarm Formation is a DeepSeek Harness (DSH) plugin that separates two independent dimensions:

- **Mode** — the Agent preset chosen when a session is created: `swarm-lite`, `swarm` or `swarm-pro`. It sets the dispatch budget / prompt cap, the default strictness and the mode acceptance requirement; the platform locks the preset once the session's first turn starts.
- **Direction** — a runtime-switchable formation playbook: `research`, `build`, `review`, `ops`, `strategy` or `independent`. It defines stages, role slots (seats with globally unique ids), plan gates, deliverables, write scopes and seat-level `model / effort / write` suggestions.

A swarm is therefore more than "spawn more subagents". The selected direction is injected into the root agent's system prompt, and its playbook is returned by `swarm_form` for the lead to use when briefing subagents. Swarm Formation shows the **plan layer** — and, since v0.6.0, a lightweight **read-only execution aggregate** built from DSH's official subagent catalog so plan seats can be matched to the agents actually dispatched. It does not redo DSH's built-in **Subagents** section or Mission Deck's acceptance/evidence ledger: real-time membership and Stop/continue stay in the official Subagents section, and current members can also be followed through the official Subagents view and `dsh-context` formations (text guidance only; no deep link or dependency).

The design borrows only two ideas from Agent Hive (`dsh-go`): the **independent-answer** direction and **seat-level configuration**. It does not implement cross-device streams, P2P/relay, CRDT rooms, a custom peer protocol, a real-time hive map, or a dependency on `dsh-context`.

## Screenshots

The sidebar and summary captures are rendered from the v0.6.0 plugin component with fixture snapshots (sidebar: `swarm-pro` × `build` with a read-only execution aggregate; summary: `swarm-pro` × `review`). The mode-selector capture is from an isolated DSH 0.4.0-rc.1 profile using DSH's built-in mock model. The plugin UI is currently Chinese-only (locale support is planned); the mode-selector dropdown shows the three swarm presets added by the plugin.

![Swarm Formation in the right sidebar](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*Right-sidebar **Swarm Formation** view (v0.6.0): plan-layer KPI bar, numbered stage flow with W/R encoding, seat matrix, constraint blocks and the read-only execution aggregate (dispatched / running / occupied-limit / bound seats). Example: `swarm-pro` × `build`. Bound agent names are fixture data.*

![Swarm Formation summary in the session panel](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*Session-panel summary (v0.6.0): mode/direction, formation line, mini stage strip, read/write summary, budget bar, key plan gates, mode acceptance requirement and the **Open formation** button. Example: `swarm-pro` × `review`.*

![Mode selector with the three swarm presets](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/mode-selector.png)

*The mode selector on a new session, showing the three swarm presets (`swarm-lite`, `swarm`, `swarm-pro`).*

## Modes

| Preset id | Display name | Default | Complex task | Max | Mode acceptance requirement |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | Swarm · Lite | 0–2 | 2–4 | 4 | Optional |
| `swarm` | Swarm | 4–6 | 6–10 | 12 | Independent verification recommended |
| `swarm-pro` | Swarm · Pro | 6–8 (at least 6) | 8–12 | 16 | **Independent verification + challenger required** |

The numbers are **dispatch budgets / prompt caps** for the lead, not hard concurrency limits. Runtime capacity is still governed by DSH's subagent settings. The mode is chosen when creating the session; it is not hot-switched inside an existing session.

Each direction defines **5 template posts** (the five role slots in its stages), and the panel states this explicitly: template posts can be **split or reused**, so they are not a hard dispatch cap. Only these 5 template seats are bindable; extra dispatched roles are not seat-bound. The mode numbers say how many agents the lead is asked to dispatch, not how many seats exist. The panel explains the relationship for each mode: in `swarm-lite` (template 5 posts > max 4) it suggests merging/reusing posts into ≤4 dispatched agents; in `swarm-pro` (template 5 posts < floor 6) it suggests adding roles such as independent verification / challenger / cross-check beyond the 5 template posts to reach ≥6 (extra roles are not seat-bound); in `swarm` the 5 template posts sit inside the 4–6 budget. **Plan gates** and the **mode acceptance requirement** are prompt-level requirements for the lead; the plugin does not block a run and does not verify acceptance automatically.

## Directions

| Direction | Formation | Deliverables | Plan gates (prompt-level) | Write scope |
| --- | --- | --- | --- | --- |
| `research` Research | fan out → verify → synthesize | evidence matrix, contradiction list, conclusion | traceable sources, independent fact-check | read-only |
| `build` Build | architecture → parallel implementation → integration → acceptance | diff, build/test results, interface/rollback notes | build passes, relevant tests pass, independent acceptance | non-overlapping module write scopes |
| `review` Review | independent review → challenger → verdict | severity-ranked findings, evidence, final verdict | severity grading, independent verdict, read-only | read-only |
| `ops` Ops | evidence → hypotheses → action → verification | timeline/root cause, action/rollback, verification result | root cause or unknowns, rollback, post-action verification | approval-gated; action limited to the approved scope |
| `strategy` Strategy | options (incl. cost/feasibility) → challenger → synthesis | decision matrix, recommendation and assumptions, next checks | at least two comparable options, assumptions and evidence, challenger view | read-only |
| `independent` Independent answer | parallel blind answers → difference audit → synthesis | independent answers, consensus/divergence list, synthesis | blind answers, independent audit, differences | read-only |

Each role slot in `directions.json` now carries a globally unique seat `id` (rule `^[a-z][a-z0-9-]{0,31}$`; for example `research-src-a`, `build-impl-a`, `review-logic`, `independent-answer-a`) in addition to seat-level `model`, `effort` and `write` values. The `write` field is rendered as **R** (read-only) or **W** (write scope) with both text and border redundancy. These values are **suggestions returned by `swarm_form`**, not platform-enforced settings; the lead uses them when configuring `subagent` calls. The roles listed are the **5 template posts per direction** and can be split or reused (see Modes). See [directions.json](directions.json) and [modes.json](modes.json) for the full data.

## Install

Quit DSH Desktop before changing the profile from a terminal, then:

```sh
dsh plugin --profile desktop add @jiyr0119/dsh-swarm-preset
```

Or install it from **Plugins → Add plugin** and restart DSH.

If the desktop profile still has the older `@local/dsh-swarm-preset`, remove that bundle first (`dsh plugin --profile desktop remove @local/dsh-swarm-preset`), then install this package. Both bundles claim the `swarm` preset (`preset-swarm`); the new package additionally adds `swarm-lite`, `swarm-pro` and the `swarm-formation` Host row. Do not enable both.

From a source checkout (using an isolated preview profile):

```sh
pnpm install
pnpm build
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --from-default-profile web --no-open
# Ctrl-C once the profile has been created, then:
DSH_HOME=/tmp/dsh-swarm-preview dsh plugin --profile preview add "link:$PWD"
DSH_HOME=/tmp/dsh-swarm-preview dsh --profile preview --no-open
```

The first preview command creates a web profile from DSH's template; the `--from-default-profile` flag is only needed on the first run.

## Use

1. Create a session and choose one of the three swarm modes.
2. Pick a direction with `/swarm direction research` (or another id), or let the lead call `swarm_form` when a substantive task starts. The user's explicit `/swarm direction` choice wins over the lead's automatic choice.
3. When dispatching subagents, bind each one to a seat: either set the `subagent` / `subagent_fork` **`name`** to the seat id (e.g. `build-impl-a`), or call **`swarm_seat(seat, agent)`** once the subagent has returned its name. The tool verifies that the seat belongs to the current direction and that the named direct subagent has started. Explicit registration wins over the naming convention.
4. Open the right-sidebar **Swarm Formation** tab (or use **Open formation** in the session-panel summary to jump there) to see the current plan and the read-only execution state (dispatched, running, occupied/limit, bound x/y).

Commands:

- `/swarm` — show the current mode, direction, formation and plan gates (same as `/swarm status`).
- `/swarm list` — list the six directions.
- `/swarm direction <id>` — switch the current conversation's direction. Only affects subsequent model steps; running subagents are not cancelled or restarted.
- `/swarm help` — usage.

Tools:

- `swarm_form(direction, note?)` — available to the **root agent of a swarm-mode session only** (per-agent visibility through `AgentToolRegistry`). It validates the direction, writes the session's journal and returns the full playbook with stages, seats (including seat ids), plan gates, write scopes and `leadGuidance`.
- `swarm_seat(seat, agent)` — explicit seat binding, available to the **root agent of a swarm-mode session only** (root-only; the tool body re-validates the caller, that the seat belongs to the current direction, and that the named agent is a started direct subagent in the official catalog). It records that the named subagent fills the given seat of the current direction in `<stem>.seats.json` (`0600`, atomic write); one binding per seat and per agent replaces older entries. Explicit bindings take precedence over the naming convention, and no binding is guessed from a description. If no direction is selected or the official catalog cannot confirm the direct subagent, the tool refuses instead of storing an unverified binding.

`/swarm` prints text only; it does not open the sidebar. Open the full view from the session summary's **Open formation** button or from the right-sidebar tab list.

## How directions reach the model

The Host registers two dynamic `systemPrompt.section`s, evaluated per agent:

- `swarm-formation:usage` (order 15000) — rendered for the root of every swarm-mode session: mode budget, how to pick a direction, the user-override rule, the reminder that plan gates and seats are prompt-level requirements, and the seat naming/registration convention.
- `swarm-formation:direction` (order 15010) — rendered for the same root only when a valid direction is selected: stages and seat suggestions **with seat ids**, plan gates, deliverables, write scopes, model policy, `leadGuidance` and the naming/registration convention.

The mode comes from DSH's `agentPreset` projection (with the creation header as fallback). Subagent and side-conversation origins are excluded from both sections and from `swarm_form` / `swarm_seat`; their instructions come from the lead's brief. A direction change is delivered on the next model step as a DSH system-message update; the old direction is not replayed. Changing a direction never cancels or restarts existing subagents.

## Surfaces

The v0.6.0 UI keeps the two-level layout (right-sidebar full view + session-panel summary) and upgrades the visual hierarchy and data semantics.

### Right sidebar — Swarm Formation

`sidebar.right.pane.tab`, tab id/kind `dsh-swarm-formation`:

- **Header** — eyebrow `蜂群编队 / 计划层` and the current mode × direction.
- **KPI bar** — template posts / dispatch budget / prompt cap / acceptance (mode requirement), followed by the budget note that explains the 5-template-post relationship for lite/pro/standard.
- **Numbered stage flow** — stages numbered in order (`01`, `02`, …), parallel width ×N per stage, and R/W encoding for each seat: `W 写域` vs `R 只读`, shown with words plus border/pattern redundancy (solid = writable, dashed = read-only; other write scopes keep their original text). Each seat node also shows its seat id and `未归位` until an agent is bound.
- **Seat matrix** — model / effort / write per seat, a model-distribution summary and the suggested configuration, plus the model policy.
- **Constraint block** — plan gates (prompt constraints; not blocking, not auto-verified), mode requirements (mode acceptance, not a platform gate), write boundaries and deliverables.
- **Lead guidance** — collapsible.
- **Execution aggregates (read-only)** — dispatched (including descendants and ended agents), running, occupied/limit and bound x/y (bound template seats / the 5 template seats with ids; extra roles beyond the template posts are not bound); agents bound to a seat appear next to that seat as `已归位 · <agent name>` labelled **命名归位** (bound by name convention) or **登记归位** (explicitly registered), and `观察时间` shows the observation time. When the catalog is unavailable the execution tiles show `—` with a note that the catalog is unavailable (never `0`, even if the raw snapshot still carries a readable capacity); when only partially readable it notes that counts may be understated. Only bound seat agents are shown: there is **no unbound roster**, no stage progress or completion percentage, no Stop/control and no private logs.
- **Data source and switching note** — a footnote naming the plan sources (`directions.json`, `modes.json`, session journal) and the runtime source (official subagent catalog aggregate, counts and bound seats only), the reminder that a direction switch only affects subsequent steps, and the boundary reminder that unbound names, progress and completion are not fabricated.
- The layout uses wrapping and word-breaking instead of horizontal scrolling; larger KPI numbers, monospace ids, `scope="col"` headers, ARIA labels and border/text redundancy are structural accessibility improvements (no automated WCAG contrast/axe audit yet). Loading, non-swarm, error/retry and overlay behaviors are preserved: non-swarm conversations get an explanation instead of a fabricated formation, and a failed Remote mount can be retried.

### Session summary

`conversation.session.panel.section`, id `swarm-formation`, order 1100:

- A compact summary with mode/direction, formation line, a **mini stage strip** (numbered segments proportional to each stage's seat count, marking W stages), an **R/W summary** (`计划 N 席 · 只读 x · 写域 y`), a **budget row and bar** (default/complex/max plus a track marking the default band and the planned-slot marker, with a lite/pro hint when relevant), the **journal source and timestamp** (user/tool + time), key plan gates, mode acceptance requirement, a **switching note** (direction changes do not cancel or restart existing subagents) and **Open formation**.
- It hides itself while loading and for non-swarm sessions. In overlay mode, opening the full view also dismisses the overlay.

### Execution aggregates (read-only)

`formation(sessionId)` reads DSH's official public data sources and returns:

| Field | Meaning | Official source |
| --- | --- | --- |
| `subagentCount` | Total child subagents (all non-diagnostic catalog rows), including descendants and already-ended ones — not the number of active workers; `null` when the catalog is unavailable | `ctx.subagents.listDescendants` |
| `subagentRunning` | Number of child subagents whose live agent status is `running` (actually running a turn); `null` when the `agents` service is unavailable | `ctx.agents.get(id).status` |
| `runtimeCapacity` | `{ running, limit }`: occupied slots and the host limit; `null` when the capacity service or the root live agent is unavailable. It may still be present when only the catalog is unreadable; the UI shows `—` for all execution tiles while the catalog is unavailable | `ctx.subagents.capacityOf` |
| `seatAssignments` | Only **direct** subagents bound to a seat of the current direction (each carries `seatId`, `agentId`, `agentName`, `source: 'name' \| 'tool'` and `boundAt`) | descendant list + seat binding store |
| `runtimeCatalog` | `'ok'`: catalog read cleanly; `'partial'`: catalog only partially readable (some branches unreadable / diagnostic rows), counts may be understated; `'unavailable'`: catalog could not be read | catalog read (`listDescendants` rows/diagnostics) |
| `runtimeObservedAt` | ISO 8601 timestamp when the aggregate was observed (shown as `观察时间`) | Host clock at observation |

The aggregate is collected by the `collectRuntime` helper in `src/host/remote.ts`. Each official read is duck-typed and guarded independently, so one unavailable service yields `null` / `partial` / `unavailable` for the affected fields instead of breaking the snapshot. Snapshots are shape-validated before rendering, and a legacy Host snapshot without the runtime fields simply omits the execution block. When the catalog is unavailable, the UI **degrades honestly**: it shows `—` for the aggregate tiles (including occupied/limit, even when the raw snapshot could still read a capacity) plus a note that the catalog is unavailable, and does not show `0` or fabricate counts; when only partially readable it says so. Capacity and running counts are reported as observed when the catalog is available, not as a promise that a dispatch will be accepted. Seat bindings belong to one direction: switching the direction clears the stored explicit bindings, and a binding is a positioning declaration only — it is not a completion, success or acceptance signal. Execution aggregates are read-only: they do not track stage progress or completion, do not attribute tokens/steps to seats, do not offer Stop/control, and do not read private logs.

### Seat binding

- **Naming convention (default)** — the lead sets the `subagent` / `subagent_fork` **`name`** to the seat id, e.g. `build-impl-a` (see the examples in [directions.json](directions.json)). A direct subagent whose name matches a seat of the current direction is bound automatically and labelled **命名归位**.
- **Explicit registration** — after the subagent returns its name, the lead calls **`swarm_seat(seat, agent)`**. Only the swarm root session sees this tool, and the tool body re-validates the caller, that the seat belongs to the current direction, and that the named direct subagent has started in the official catalog; if no direction is selected or the catalog is unreadable, it refuses rather than recording an unverified binding. Bindings are stored in `<stem>.seats.json` next to the direction journal (`<DSH_HOME>/swarm-formation/`), written atomically with `0600` permissions; malformed or missing files mean "no bindings". Explicit bindings are labelled **登记归位** and take precedence over a matching name.
- Only bindings whose seat belongs to the **current direction** are returned in `seatAssignments`. Switching the direction clears the stored **explicit** bindings (a same-direction refresh keeps them). Name-convention bindings are recomputed from the catalog on every observation: if the old seat-named subagent still exists in the catalog when you switch back, it will bind again; because subagent names are session-lifetime unique, start a fresh subagent name and call `swarm_seat(seat, fresh-name)` to replace it.
- A binding is a **positioning declaration only**: it does not mean the agent finished, succeeded or passed acceptance. Completion and acceptance evidence stay with the lead and Mission Deck, and the read-only aggregate never derives progress percentages from bindings.
- **Platform naming limit:** in DSH 0.4.0-rc.1 a sibling subagent name is reserved for the lifetime of the session (a duplicate request fails with `DUPLICATE_AGENT_NAME`). Name-to-seat binding therefore uses each seat id at most once per session. If you need to bind a seat again after a direction switch or a new task in the same direction, start the new subagent with a fresh name and register it with `swarm_seat(seat, fresh-name)`; an existing explicit binding takes precedence over the old seat-named child.
- **No liveness check on bindings:** the catalog keeps ended subagents, so an ended subagent can remain shown as bound until you rebind that seat with a fresh name (`swarm_seat`) or switch direction (which clears explicit bindings; a still-existing seat-named child will bind again when you switch back). There is no unbind command yet. Likewise, when `swarm-lite` merges/reuses the 5 template posts into ≤4 dispatched agents, unbound template seats keep showing `未归位` — that is expected, not an error.

### Boundaries

- **No Mission Deck ledger** — Swarm Formation does not write or copy Mission Deck's acceptance/evidence ledger.
- **No real-time hive map** — there is no per-tool/step view, no stage progress or completion percentage. Real-time membership, Stop/continue and details stay in DSH's official **Subagents** section.
- **No `dsh-context` dependency** — the plugin does not require, import or deep-link `dsh-context`; the UI only gives text guidance to follow current members through the official Subagents view and `dsh-context` formations. No peer/room protocol, CRDT state or second subagent console is added.
- **Non-swarm sessions** — the sidebar explains that the conversation is not in swarm mode; the summary does not appear.
- **Read-only Remote** — the Host's `formation(sessionId)` authorizes by session id and returns the snapshot used by both surfaces. Plan data comes from the plugin journal; execution aggregates come from the official catalog and the seat-binding store. The plugin does not write the DSH session log.

## Data and architecture

- `modes.json` — the three Agent presets and their budgets/acceptance requirements.
- `directions.json` — six formation playbooks (stages, role slots with globally unique seat ids, gates, outputs, write scopes, model policy, lead guidance).
- `personas/*.md` — the persona for each mode (generated into `cordis.patch.yml` by `scripts/sync-standard.mjs`).
- `src/index.ts` and `src/host/` — Host: direction journal, seat-binding store (`<stem>.seats.json`), dynamic prompt sections, `swarm_form`, `swarm_seat`, `/swarm`, read-only Remote and the `collectRuntime` helper (in `src/host/remote.ts`) that reads the official subagent catalog; `AgentToolRegistry` scoping.
- `src/client/` — browser half: sidebar tab (M1.5 layout and execution aggregates), session-panel summary, Remote client, polling and error/retry behavior.
- `cordis.patch.yml` — generated preset pack (three `@deepseek-ai/dsh-agent-preset` rows) plus the `swarm-formation` Host row. Do not edit it by hand.

The direction journal lives at `<DSH_HOME>/swarm-formation/<safe-session-stem>-<hash>.json` and seat bindings at `<stem>.seats.json` in the same directory, with `0600` files and atomic writes; neither is stored in the session event log. The current implementation keeps the six directions and three modes in code as well as data (`SWARM_PRESETS`, prompt text and tests), so adding one means updating data, code constants, tests and docs.

## Development

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm build
node scripts/check-build.mjs
node scripts/sync-standard.mjs --check
```

`sync-standard.mjs` and its `--check` mode compare the generated preset pack with the **installed DSH** standard preset, so that step needs DSH on the machine. CI runs typecheck, tests, build and the build-artifact check; the sync check stays a local release gate. See [docs/PUBLISHING.md](docs/PUBLISHING.md) for the release checklist and exact GitHub/npm commands.

The test suite covers the journal, direction selection/switching, command and tool validation (including non-swarm and subagent rejection), dynamic prompt sections, Remote parsing, seat ids and the 5-template-post semantics, runtime collection and degradation, seat binding (naming convention, explicit override, permissions/atomic writes), `swarm_seat` root-only validation, Host/Client apply wiring, M1.5 sidebar/summary rendering, session switching isolation, polling, error retry, overlay behavior and the release-document guards. The current test count is whatever `pnpm test` reports. Screenshot provenance is stated in the Screenshots section above (`docs/screenshots/`).

## Known limits (v0.6.0)

- `swarm_status()` is not implemented; `/swarm` and the read-only Remote provide the same information.
- No input-dock strip, direction editor, Mission Deck integration or locale yet. The plugin UI is Chinese-only.
- Execution state is a read-only aggregate: it does not show stage progress or completion, does not provide Stop/control, does not list unbound subagents or per-agent token/step counts, and does not read private logs. `seatAssignments` only covers direct subagents bound to the current direction's seats.
- Real model calls to `swarm_form` / `swarm_seat`, side sessions, restart/recovery and degradation fault injection still have no end-to-end run; the 0.5.0 isolated end-to-end run used a mock LLM that does not call tools, and the v0.6.0 execution aggregates are covered by unit and wiring tests.
- `fork`/`side` sessions inherit the parent preset's static persona and history; their dynamic formation sections and `swarm_form` / `swarm_seat` are suppressed, but the inherited static persona remains a known design boundary.
- Subagent names are session-lifetime unique in DSH 0.4.0-rc.1, so a seat id can be used as a subagent `name` only once per session; use a fresh name plus `swarm_seat(seat, fresh-name)` to rebind. Bindings are not liveness-checked: an ended subagent can stay shown as bound until rebound or the direction changes; there is no unbind command.
- Accessibility and responsive improvements are structural (larger type, ARIA labels, text + border R/W redundancy, wrapping instead of horizontal scrolling). Narrow-pane wrapping is covered by DOM/style assertions and was checked manually in a headless-browser preview during development; the repository has no automated layout test or WCAG contrast/axe audit yet.
- If only the `agents` or capacity service is unavailable while the catalog is readable, the affected tiles show `—` without a separate reason line; the catalog status note covers catalog failures only.
- Mode cannot be hot-switched; direction changes apply to subsequent steps only and do not cancel/restart existing subagents.
- Plan gates and mode acceptance requirements are prompt-level constraints (not blocking, not auto-verified). Not an orchestration runtime, verifier ledger, real-time hive map or cross-device Agent Hive; no peer/room protocols, CRDT state or second subagent console. No dependency on `dsh-context`, and deep links are not implemented (text guidance only).

## More DSH plugins by @jiyr0119

GitHub · npm:

- [Mission Deck](https://github.com/Jiyr0119/dsh-mission-deck) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-mission-deck) — session-level mission card: freeze acceptance, record evidence, stale checks, verified close
- [Workspace Explorer](https://github.com/Jiyr0119/dsh-workspace-explorer) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-workspace-explorer) — right-sidebar file tree, search, @ references and conflict-checked editing
- [Git Review](https://github.com/Jiyr0119/dsh-git-review) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-git-review) — right-sidebar per-file diff and hunk staging
- [Service Console](https://github.com/Jiyr0119/dsh-service-console) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-service-console) — discover local services and ports, inspect/stop/restart safely
- [Write Gate](https://github.com/Jiyr0119/dsh-write-gate) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-write-gate) — human approval before write/edit/apply_patch runs
- [Plugin Starter](https://github.com/Jiyr0119/dsh-plugin-starter) · [npm](https://www.npmjs.com/package/@jiyr0119/dsh-plugin-starter) — native plugin Host/Client scaffold with build and test tooling

## License

MIT © 2026 Jiyr0119
