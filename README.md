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

> Current version **v0.8.0** (2026-12-30): **formation overview** — the right-sidebar view opens with **编队总览**: a read-only formation network (lead → stages → seats → agents, including unassigned, nested and mobile members), a token-composition bar and a fleet timeline, with a compact mini network in the session-panel card. It remains a read-only reveal layer, not an orchestration engine: plan gates and mode acceptance are prompt-level requirements, and there is no stage progress or completion and no Stop/control. v0.8.0 also makes the user's `/swarm direction` choice authoritative in code: `swarm_form` can only confirm the same direction. The earlier plan-layer charts and bound-seat execution charts remain below, collapsed by default. See [CHANGELOG.md](CHANGELOG.md), [ROADMAP.md](ROADMAP.md) and the [evaluation report](docs/reports/swarm-mode-report.html).

Swarm Formation is a DeepSeek Harness (DSH) plugin that separates two independent dimensions:

- **Mode** — the Agent preset chosen when a session is created: `swarm-lite`, `swarm` or `swarm-pro`. It sets the dispatch budget / prompt cap, the default strictness and the mode acceptance requirement; the platform locks the preset once the session's first turn starts.
- **Direction** — a runtime-switchable formation playbook: `research`, `build`, `review`, `ops`, `strategy` or `independent`. It defines stages, role slots (seats with globally unique ids), plan gates, deliverables, write scopes and seat-level `model / effort / write` suggestions.

A swarm is therefore more than "spawn more subagents". The selected direction is injected into the root agent's system prompt, and its playbook is returned by `swarm_form` for the lead to use when briefing subagents. Swarm Formation shows the **plan layer** and a **read-only execution reveal layer** built from DSH's official subagent catalog and public session projections: since v0.6.0 a lightweight aggregate for bound seats, since v0.7.0 bound-seat charts, and since v0.8.0 a **formation overview of every real descendant (at most 32)** — assigned seats, unassigned direct members, nested descendants and mobile members — drawn as a network with token composition and a fleet timeline. It still does not redo DSH's built-in **Subagents** section or Mission Deck's acceptance/evidence ledger: real-time membership, Stop/continue and details stay in the official Subagents section, and current members can also be followed through the official Subagents view and `dsh-context` formations (text guidance only; no deep link or dependency).

The design borrows only two ideas from Agent Hive (`dsh-go`): the **independent-answer** direction and **seat-level configuration**. It does not implement cross-device streams, P2P/relay, CRDT rooms, a custom peer protocol, a real-time hive map, or a dependency on `dsh-context`.

## Screenshots

The sidebar, overview and summary captures are rendered from the **v0.8.0** plugin components with a fixed, entirely fictional fixture (no real session ids or task text); the mode-selector capture remains from an isolated DSH 0.4.0-rc.1 profile using DSH's built-in mock model. The plugin UI is currently Chinese-only (locale support is planned); the mode-selector dropdown shows the three swarm presets added by the plugin.

Fixture for the v0.8.0 captures: `swarm-pro` × `build`, observed `2026-12-30T02:15:00Z` — six descendant nodes: **two bound seats** (`build-impl-a`, name-bound, running, own history; `verify-pass` on `build-verify`, tool-registered, not running, fork-inherited), **two unassigned direct members** (`spike-scout` running, `challenger` ended), **two nested** (`spike-probe` child of `spike-scout`, running; `ext-checker` child of `challenger`, external → status unknown, no usage/timeline) and three unbound template seats; `subagentCount 8` with 6 nodes → "另有 2 个未入图"; `runtimeCapacity {running: 3, limit: 8}`. The session card uses `swarm-pro` × `review` (`review-logic` bound/running plus `counter-case` unassigned) at a 340px card width.

![Formation overview in the right sidebar](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/formation-overview.png)

***Formation overview** (v0.8.0, 720px sidebar crop): the lead chip → four stage columns → seat/agent cards, including the bound `build-impl-a` (running) and `verify-pass` (fork-inherited), the mobile group with direct and nested members, and the unbound template seats; below it the token-composition bar and the fleet timeline (six rows; `ext-checker` shows status unknown with no invented track). Fixture data.*

![Swarm Formation in the right sidebar](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*Full right-sidebar **Swarm Formation** view at a 720px preview width (v0.8.0): header → 编队总览 → plan KPI → constraints and deliverables; the earlier plan-layer details (budget ruler, stage flow, composition bars, seat table) and the bound-seat execution details are default-collapsed sections below, with the source/token footnotes at the end. Example: `swarm-pro` × `build`; bound agent names and runtime values are fixture data.*

![Swarm Formation summary in the session panel](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*Session-panel card (v0.8.0, 340px card): mode/direction badges + **Open formation**, the **mini formation network** (lead → stage dots → status legend → member chips → KPI badges), budget row with the pro hint, and plan-gate / acceptance chips. Example: `swarm-pro` × `review`.*

![Swarm Formation in the default 420px narrow right sidebar](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-narrow.png)

*Narrow right-sidebar layout (420px-wide sidebar, ~392px content — the default DSH right-sidebar width): the formation network switches to vertical track cards and the token bar, fleet timeline and footnote text wrap without horizontal scrolling. Fixture data.*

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
2. Pick a direction with `/swarm direction research` (or another id), or let the lead call `swarm_form` when a substantive task starts. The user's explicit `/swarm direction` choice wins over the lead's automatic choice — enforced in code: `swarm_form` may only confirm the same direction and a different request is refused.
3. When dispatching subagents, bind each one to a seat: either set the `subagent` / `subagent_fork` **`name`** to the seat id (e.g. `build-impl-a`), or call **`swarm_seat(seat, agent)`** once the subagent has returned its name. The tool verifies that the seat belongs to the current direction and that the named direct subagent has started. Explicit registration wins over the naming convention.
4. Open the right-sidebar **Swarm Formation** tab (or use **Open formation** in the session-panel card to jump there). The first screen is the read-only **编队总览** — formation network (assigned, unassigned, nested and mobile descendants), token composition and fleet timeline — followed by the plan KPI and constraints/deliverables. The earlier plan-layer charts (budget ruler, stage flow, seat table) and the bound-seat execution details (capacity bar, seat dots, per-seat cards, dispatch timeline) remain below as collapsed sections; expand them when you need the plan detail or the per-bound-seat projections.

Commands:

- `/swarm` — show the current mode, direction, formation and plan gates (same as `/swarm status`).
- `/swarm list` — list the six directions.
- `/swarm direction <id>` — switch the current conversation's direction. Only affects subsequent model steps; running subagents are not cancelled or restarted. This is the authoritative user choice: `swarm_form` can only confirm it, not override it.
- `/swarm help` — usage.

Tools:

- `swarm_form(direction, note?)` — available to the **root agent of a swarm-mode session only** (per-agent visibility through `AgentToolRegistry`). It validates the direction, writes the session's journal and returns the full playbook with stages, seats (including seat ids), plan gates, write scopes and `leadGuidance`. **User priority is enforced atomically**: `FormationStore.writeFromTool` performs the read, the user-source check and the write inside one per-session queue task. If the stored direction was set by the user with `/swarm direction` and differs from the requested one, the tool throws an error pointing at `/swarm direction <id>` and the journal is untouched; if it is the same direction, the write is confirmed and `source` stays `'user'` (the user's note is kept when the tool passes none). The result reports `source` (`'user' | 'tool'`) and an `effect` sentence (confirmation vs. applying to subsequent steps).
- `swarm_seat(seat, agent)` — explicit seat binding, available to the **root agent of a swarm-mode session only** (root-only; the tool body re-validates the caller, that the seat belongs to the current direction, and that the named agent is a started direct subagent in the official catalog). It records that the named subagent fills the given seat of the current direction in `<stem>.seats.json` (`0600`, atomic write); one binding per seat and per agent replaces older entries. Explicit bindings take precedence over the naming convention, and no binding is guessed from a description. If no direction is selected or the official catalog cannot confirm the direct subagent, the tool refuses instead of storing an unverified binding.

`/swarm` prints text only; it does not open the sidebar. Open the full view from the session card's **Open formation** button or from the right-sidebar tab list.
## How directions reach the model
The Host registers two dynamic `systemPrompt.section`s, evaluated per agent:

- `swarm-formation:usage` (order 15000) — rendered for the root of every swarm-mode session: mode budget, how to pick a direction, the user-override rule (the direction the user set with `/swarm direction` is authoritative; `swarm_form` can only confirm the same direction and cannot override a different one), the reminder that plan gates and seats are prompt-level requirements, and the seat naming/registration convention.
- `swarm-formation:direction` (order 15010) — rendered for the same root only when a valid direction is selected: stages and seat suggestions **with seat ids**, plan gates, deliverables, write scopes, model policy, `leadGuidance` and the naming/registration convention. Its closing boundary now says the overview is read-only and lists all descendants (≤32, including unassigned and nested), shows no stage progress and offers no stop/control, real-time members and control stay in the official Subagents section, seat `model`/`effort` suggestions are for `subagent` spawn, and `subagent_fork` does not enable routing fields under the standard preset.

The mode comes from DSH's `agentPreset` projection (with the creation header as fallback). Subagent and side-conversation origins are excluded from both sections and from `swarm_form` / `swarm_seat`; their instructions come from the lead's brief. A direction change is delivered on the next model step as a DSH system-message update; the old direction is not replayed. Changing a direction never cancels or restarts existing subagents.

**User priority is enforced in code, not only in the prompt.** `/swarm direction` writes the journal with `source: 'user'`; `swarm_form` goes through `FormationStore.writeFromTool` (one per-session queue task for read → check → write), so a concurrent user command cannot be overwritten between the check and the write. A different user-owned direction is refused without touching the journal; the same direction is confirmed keeping `source: 'user'` and the user's note. The tool result adds `source` and `effect`.

**Seat suggestions and platform scope.** Seat `model` / `effort` values returned by `swarm_form` are suggestions for `subagent` spawn (the subagent tool's `provider` / `model` / `reasoning_effort` routing fields). `subagent_fork` under the standard preset does not enable routing fields, and this plugin's preset does not enable `interrupt_agent`; Stop/continue belongs to DSH's official UI and the Subagents section.
## Surfaces
v0.8.0 keeps the two-level layout (right-sidebar full view + session-panel card) and adds a **formation overview** at the top: the sidebar opens with 编队总览, the earlier plan-layer charts and bound-seat execution charts move into default-collapsed sections below, and the session card leads with a mini network. The display is read-only: it reveals the formation and the execution state from official data, it does not orchestrate or control agents.

### Right sidebar — Swarm Formation

`sidebar.right.pane.tab`, tab id/kind `dsh-swarm-formation`. Order of sections:

1. **Header** — eyebrow `蜂群编队 / 编队与执行`, mode × direction badges, journal source/time, formation line (`架构 → 并行实现 → 集成 → 验收`), direction description and optional note.
2. **编队总览 (v0.8.0)** — built from `snapshot.agentNodes` (official catalog + official projections; see [Runtime data](#runtime-data-agentnodes-v080)):
   - **Formation network** (`FormationNetwork`) — the lead chip (编队 N 人 · 运行中 x（未知）· 另有 N 个未入图 / 仅已显示) → stage columns (number, name, parallel width, 已归位 x/y) → seat cards (bound agent: agent name, 命名归位 / 登记归位, status, token bar + value, turns/steps, model · effort, **继承上下文** badge; unbound template seat: `未归位`, plan model/effort, write scope, "尚未绑定真实 agent；归位后显示在此") → **机动 / 未归位** group (direct unassigned members and nested descendants; nested children are indented under their parent as `来自 <parent>`). Wide layouts (container ≥ 560px) draw horizontal stage columns; narrow layouts switch to vertical track cards. Edges are lead/stage/seat/agent/mobile/parent-child and never encode progress. Statuses are `运行中` (`running === true`), `未运行` (`running === false`), `状态未知` (`running === null`) and `未归位` (planned seat with no member). A `parentId` present in `agentNodes` nests under that agent; a missing parent attaches to the lead when `depth <= 1` or `parentId === null`; a deeper orphan, self-reference or cycle falls back to the mobile group / lead with an explicit note and never forms a cycle. The network shows the truncation note ("最多显示 32 个，另有 N 个未入图（当前图 X 个；含超出上限或目录中无法识别的行）"; at 32 nodes with nothing hidden it warns that more may exist), and the plan-only fallback when `agentNodes` is absent or the catalog is unavailable.
   - **Token composition** (`TokenShareBar`) — stacked bar for 已归位 / 机动 plus a separate running share with counts and percentages; known total ("已知合计"); "有读数 x/y"; unknown token readings are excluded from the total and shown separately, never treated as 0; inherited-history warning ("含继承历史（合计可能重复）"); caption "已归位 / 机动 · 成员占比 · 非成本结论".
   - **Fleet timeline** (`FleetTimeline`) — shared axis from the earliest recorded catalog `createdAt` to the latest recorded end, or to the observation time when a running / no-end member exists. Each row starts at the member's `createdAt`; a running member extends to the observation time; ended / unknown members use the last turn end or `timelineEnd`; no end → start point only; a missing `createdAt` → "缺少创建时间：未绘制轨道"; a missing observation time → no tracks (the current clock is never used). Token/turn/step columns and an explicit caption state that it is not stage progress or completion.
   - **Notes** — truncation, "以下运行中/归位/Token 计数仅基于已入图的 N 个成员；完整实时成员与运行状态看官方「子智能体」分栏", token scope and inheritance notes; when `agentNodes` is missing the section renders the plan-only note instead of fabricated members, counts or timelines.
3. **计划 KPI** — 模板岗位 / 派员预算 / 提示词上限 / 验收, with the note that the prompt cap is a suggestion, not a hard concurrency limit.
4. **约束与交付** — the constraint overview (gates / acceptance / write scope / deliverables, each with a small graphic), the plan-gate `GateRail` (`G1`, `G2`, …; prompt constraints, no pass/blocked/owner state, not mapped onto the stage flow), the mode-requirement `VerificationMeter` (optional = 1, recommended = 2, required = 3 — requirement strength, not progress), write boundaries and deliverables. Gates remain prompt-level; mode cannot be hot-switched and direction can.
5. **计划层详情 (default-collapsed `<details>`)** — the v0.7.0 plan-layer charts: plan-vs-budget ruler with lite/pro hints, budget note, SVG stage flow with R/W encoding (wide/narrow by container width, `role="img"` + complete `aria-label`), read/write and model composition bars, seat table (model / seat id / effort / write) and model policy. All content is retained; it just no longer occupies the first screen.
6. **已归位席位执行明细 (collapsed when `agentNodes` exists; shown directly on an old Host)** — the v0.6.0 read-only aggregates and v0.7.0 bound-seat charts, kept for bound seats only: KPI row (已派 / 运行中 / 占用/上限 / 已归位), capacity bar, seat-dot matrix, per-seat execution cards (status, token bar, turns/steps, recent activity, current/next model, inheritance badge, binding source), mini dispatch timeline (`createdAt → lastTurnEndedAt` or observation while running; no invented end; fixed wording), observation time and degradation notes. When `snapshot.agentNodes` is absent (old Host or unreadable catalog) this section is **not** collapsed, so legacy snapshots still get their aggregates and honest degradation (catalog unavailable/partial, missing `agents` service, missing projections → `—`/notes, never `0`). The section explicitly points to 编队总览 for unassigned/mobile members.
7. **Footer** — collapsible 主理人指引; switch hint (`/swarm direction <id>` only affects subsequent steps and does not cancel/restart running subagents); the honest-boundary sentence ("编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。"); collapsible 数据来源与口径 with the plan/runtime source list, truncation/「另有 N 个未入图」rule and token scope.
8. **Fallbacks** — loading, non-swarm ("当前会话不是蜂群模式"), no-direction, error/retry (a failed refresh keeps the last snapshot and shows a retry line) and overlay behavior are preserved. The panel owns its vertical scroll container (`overflow-y: auto`, `overflow-x: hidden`) inside the fixed-height right-sidebar tab body, and switches layouts by container width instead of horizontal scrolling.

### Session card

`conversation.session.panel.section`, id `swarm-formation`, order 1100:

- Mode/direction badges and the **Open formation** button; the journal source and timestamp remain available to screen readers only.
- **Mini formation network (v0.8.0)** — a compact lead → stage → seat dot map: the lead chip carries "编队 N 人 · 运行中 x（未知）· 另有 N 个未入图", stage columns carry status dots for their seats, a status legend (运行中 / 未运行 / 状态未知 / 未归位), up to four member chips (running and assigned members first; `+N 未展开` when more), four KPI badges (已派 / 运行中 / 归位 / Token) and a short token-scope note ("子代理累计 Token（含缓存/继承；非计费）"). Old Host / unreadable catalog shows the plan-only fallback (no 0, no guessed members).
- **Budget row** — default / complex / max plus the lite/pro budget hint when relevant (inline with the budget row).
- **Plan gates and acceptance** — gate chips plus the `验收：…` chip.
- **Legacy compatibility** — when `snapshot.agentNodes` is absent (old Host), the previous mini execution row (capacity + seat dots) is shown instead of relying on node data.
- It hides itself while loading and for non-swarm sessions. In overlay mode, opening the full view also dismisses the overlay. The long footnotes and the budget ruler live only in the sidebar.

### Runtime data (`agentNodes`, v0.8.0)

`formation(sessionId)` returns an optional `agentNodes: AgentNode[]` — every real descendant subagent (direct or nested, assigned or not) in **catalog order**, at most `MAX_AGENT_NODES = 32`. The array is absent when no direction is selected, when the subagent catalog is unavailable, or on a legacy snapshot. It is collected only from DSH's official public services and projections; no private log files are read directly and `dsh-context` is not required. A missing service or projection yields `null` per field — the UI shows `—` and never fabricates `0`.

| Field | Meaning | Official source |
| --- | --- | --- |
| `agentId`, `agentName` | Descendant agent id and display name. Rows without a non-empty `id` are skipped (they still count in `subagentCount`); `agentName` falls back `name → label → path → **未命名成员**` (fixed placeholder) — a label may be shown, but the raw agent/session id is **never** used as a display label | `subagents.listDescendants` catalog rows |
| `parentId` | Direct parent agent id (root session id for depth-1 children), or `null` when unknown. The root session is not itself a node | catalog row `parentId` (fallback root id for depth 1) |
| `depth` | Catalog depth (non-negative integer; missing/invalid falls back to 1) | catalog row `depth` |
| `seatId`, `seatSource` | Seat id of the current direction and how it was bound (`'name'` / `'tool'`); both `null` when the node is not an assigned seat | seat binding (name convention / `swarm_seat`) |
| `running` | `true` only when the live agent status is `running`; `false` when idle; `null` when unknown or for external rows | `agents.get(id).status` |
| `live` | Resident/present in the local host (live Session, `record.live`, or live Agent); `null` when unknown or external | `sessions.get` / `sessionQuery.filterSessions` / `agents.get` |
| `tokens`, `steps`, `turns` | Session-cumulative sum of the four `tokenUsage` buckets, step count and turn count; fork children include inherited history | `tokenUsage` / `sessionStats` projections |
| `durationMs` | `subagentTiming.settledMs` plus the open turn's elapsed time while running | `subagentTiming` projection |
| `createdAt`, `lastTurnEndedAt`, `lastTurnCompleted`, `activeSince` | Header creation time (root catalog fallback), last closed turn end / completion, and the start of the currently open turn | session headers / `subagentCatalog` / `subagentTiming` |
| `model`, `provider`, `effort` | Current/next model, provider and reasoning effort (`modelSelection.next ?? lastUsed`) | `modelSelection` projection |
| `inherited`, `inheritedEventCount` | `header.isSeeded` / observed inherited prefix and event count (fork history) | session headers / observation |
| `timelineEnd` | Last closed-turn end, or the observation time while a turn is running; `null` when no end is known; never derived from the open turn's last event | `subagentTiming` + observation clock |

**Selection at the 32 cap.** When more than 32 descendants exist, the Host selects deterministically: (1) assigned seats of the current direction plus their ancestor chains; (2) descendants whose live status is `running`, plus their ancestor chains; (3) the remaining nodes in catalog order with any missing ancestors that still fit. Ancestors are preferred over the node itself so the selected set does not introduce orphan edges (an ancestor chain longer than the cap for a seat keeps the seat itself); the output remains in catalog order and is capped at 32. **Truncation semantics:** `subagentCount > agentNodes.length` is the "另有 N 个未入图" hint — the difference includes rows that could not be identified, so it does not by itself prove the cap was hit; `agentNodes.length === 32` is the cap signal; `runtimeCatalog: 'partial'` may understate counts. No `truncated` flag is added.

**Deep-read guardrail.** Assigned non-external seats may use the guarded `sessionQuery.observeSession(id, { projectionMode: 'none' })` fallback when headers/cache lack core projections. Unassigned descendants are read from headers plus the zero-I/O `getProjectionsFromCache` only, so a full 32-node list never opens 32 cold session logs on every poll. Node runtime and `seatRuntime` come from the same single `collectAgentRuntime` pass, so the overview and the bound-seat cards agree. An unnamed member (no name/label/path) renders as the fixed placeholder **未命名成员**; the raw agent/session id never reaches the network, timeline, mini card or aria labels (the id remains only as the internal node key). **External tasks** (catalog `mode: 'external'`, no local Session/Agent) keep `running` / `live` / usage / timestamps `null` and render as **状态未知** with no track — absence from local services is not evidence of idle/ended; no `mode` field is added and the client never infers "external" from `null`. **Strict parsing:** `agentNodes` is shape-validated with the rest of the snapshot; a malformed item/list rejects the whole snapshot, while snapshots without `agentNodes` keep working.

### Bound-seat execution fields (`seatRuntime`, v0.7.0)

`formation(sessionId)` also returns an optional `seatRuntime: SeatRuntime[]`. It contains **only seats bound to a direct subagent of the current direction** (at most the 5 template seats). Unassigned and nested members are shown in 编队总览 through `agentNodes`, never in these bound-seat fields or the seat-dot matrix. It is collected from DSH's official public services and projections in the same pass as `agentNodes`; a missing service or projection yields `null` for the affected fields — the UI shows `—` and never fabricates `0`.

| Field | Meaning | Official source |
| --- | --- | --- |
| `seatId`, `agentId`, `agentName` | The bound seat id, bound direct-child agent id and agent name | seat binding + official catalog / session headers |
| `running` | `true` only when the live agent status is `running`; `false` when idle; `null` when unknown | `agents.get(id).status` |
| `live` | Whether the bound child is resident/present (live Session, `record.live`, or live Agent); `null` when unknown | `sessions.get` / `sessionQuery.filterSessions` / `agents.get` |
| `tokens` | Sum of the four `tokenUsage` buckets; session-cumulative for the bound child; `null` when unavailable. Fork children include inherited history | `tokenUsage` projection |
| `steps`, `turns` | Session-cumulative step/turn counts; `null` when unavailable | `sessionStats` projection |
| `durationMs` | `subagentTiming.settledMs` plus the open turn's elapsed time while running; `null` when unavailable | `subagentTiming` projection |
| `createdAt` | Session header creation time (epoch ms), falling back to the root session's `subagentCatalog` projection; `null` when unavailable. The mini timeline always starts here | session headers / root `subagentCatalog` projection |
| `lastTurnEndedAt`, `lastTurnCompleted` | Last turn end time and completion; `null` when unavailable | `subagentTiming` projection |
| `activeSince` | Start of the currently open turn (`subagentTiming.active.since`, epoch ms); `null` when no turn is open or when unavailable | `subagentTiming` projection |
| `model`, `provider`, `effort` | The current/next model, provider and effort selection (`modelSelection.next ?? lastUsed`); `null` when unavailable | `modelSelection` projection |
| `inherited` | `header.isSeeded` (or the observation's inherited prefix): whether the child inherited parent history (fork); `true` drives the **继承上下文** badge; `null` when unknown | session headers / observation prefix |
| `inheritedEventCount` | Number of inherited events; `null` when unavailable | session headers / observation |
| `timelineEnd` | Last closed-turn end, or the observation time while a turn is running; `null` when no end is known, never derived from the open turn's last event | `subagentTiming` + observation clock |

**Fork inheritance.** A forked child's `tokenUsage` / `sessionStats` include the inherited parent history, so its token/turn counters are not purely its own; when `inherited` is `true` the card and network show an **继承上下文** badge and the token composition warns that parent + child may be counted twice. The mini timeline still starts at the child's own `createdAt`. `tokens`, `steps`, `turns` and `durationMs` are session-cumulative, not stage or completion metrics.

**Compatibility.** `seatRuntime` is additive and shape-validated before rendering (the parser caps it at 16 entries — in practice at most the 5 bound template seats — requires every field on each entry, and rejects malformed entries/snapshots under the strict policy). An old Host snapshot without `seatRuntime` renders neither the seat cards nor the mini timeline, and the v0.6.0 aggregate fields and degradation notes keep working. When the runtime is unavailable the bound-seat charts degrade with a note and the legacy summary row is hidden/omitted.

### Seat binding

- **Naming convention (default)** — the lead sets the `subagent` / `subagent_fork` **`name`** to the seat id, e.g. `build-impl-a` (see the examples in [directions.json](directions.json)). A direct subagent whose name matches a seat of the current direction is bound automatically and labelled **命名归位**.
- **Explicit registration** — after the subagent returns its name, the lead calls **`swarm_seat(seat, agent)`**. Only the swarm root session sees this tool, and the tool body re-validates the caller, that the seat belongs to the current direction, and that the named direct subagent has started in the official catalog; if no direction is selected or the catalog is unreadable, it refuses rather than recording an unverified binding. Bindings are stored in `<stem>.seats.json` next to the direction journal (`<DSH_HOME>/swarm-formation/`), written atomically with `0600` permissions; malformed or missing files mean "no bindings". Explicit bindings are labelled **登记归位** and take precedence over a matching name.
- Only bindings whose seat belongs to the **current direction** are returned in `seatAssignments`. Switching the direction clears the stored **explicit** bindings (a same-direction refresh keeps them). Name-convention bindings are recomputed from the catalog on every observation: if the old seat-named subagent still exists in the catalog when you switch back, it will bind again; because subagent names are session-lifetime unique, start a fresh subagent name and call `swarm_seat(seat, fresh-name)` to replace it.
- A binding is a **positioning declaration only**: it does not mean the agent finished, succeeded or passed acceptance. It only maps a real descendant to a plan seat in the network and bound-seat cards; completion and acceptance evidence stay with the lead and Mission Deck, and no progress percentage is derived from bindings.
- **Platform naming limit:** in DSH 0.4.0-rc.1 a sibling subagent name is reserved for the lifetime of the session (a duplicate request fails with `DUPLICATE_AGENT_NAME`). Name-to-seat binding therefore uses each seat id at most once per session. To bind a seat again after a direction switch or a new task in the same direction, start the new subagent with a fresh name and register it with `swarm_seat(seat, fresh-name)`; an existing explicit binding takes precedence over the old seat-named child.
- **No liveness check on bindings:** the catalog keeps ended subagents, so an ended subagent can remain shown as bound until you rebind that seat with a fresh name (`swarm_seat`) or switch direction (which clears explicit bindings; a still-existing seat-named child will bind again when you switch back). There is no unbind command yet. When `swarm-lite` merges/reuses the 5 template posts into ≤4 dispatched agents, unbound template seats keep showing `未归位` — that is expected; an unassigned real member still appears in the mobile group of 编队总览.

### Boundaries

- **Read-only formation overview (the 0.8.0 boundary change)** — the sidebar and session card now list **all real descendants** (assigned, unassigned, nested, mobile), at most 32, with their names, statuses and (when readable) tokens/model/effort. They are a reveal layer, not an orchestration console: there is **no stage progress or completion percentage**, no per-tool activity feed, no reassignment/Stop/control, and no second subagent console. Real-time membership, Stop/continue and details stay in DSH's official **Subagents** section. `seatAssignments` / `seatRuntime` and the bound-seat charts remain bound-seat-only and are not extended to unassigned members.
- **No Mission Deck ledger** — Swarm Formation does not write or copy Mission Deck's acceptance/evidence ledger.
- **No private log reads or control** — execution data comes only from DSH's official public services and projections; the plugin never reads private log files directly, does not provide Stop/control, and does not write the DSH session log. The official `subagents.listDescendants` traversal may internally observe cold parent sessions on its own; the plugin's own deep reads (`observeSession`) are limited to assigned non-external seats, and unassigned nodes use headers plus the projection cache only.
- **No `dsh-context` dependency** — the plugin does not require, import or deep-link `dsh-context`; the UI only gives text guidance to follow current members through the official Subagents view and `dsh-context` formations. No peer/room protocol, CRDT state or second subagent console is added.
- **External tasks stay unknown** — an external catalog row has no local session; it is shown as 状态未知 with `—` usage and no timeline, never as idle/ended, and carries no external badge (absence is not inferred).
- **Names and limits** — `agentName` may be a `label` or `path` (not only a short name); a member with none of name/label/path is shown as the fixed placeholder **未命名成员**, never as the raw agent/session id (the id stays an internal key only); catalog rows without an id are not drawn; the list is capped at 32 and the difference (`subagentCount - nodes`) is shown as "另有 N 个未入图" rather than proven truncation. Snapshots live only in the read-only Remote response and are never persisted to logs or files.
- **Token scope** — tokens are the platform's four-bucket sums per child (cache included), session-cumulative, include inherited history on forks (parent + child may double count), exclude the lead, and are **not a billing or cost conclusion**; unknown readings are excluded from totals and never treated as 0.
- **Non-swarm sessions** — the sidebar explains that the conversation is not in swarm mode; the session card does not appear.
- **Read-only Remote** — the Host's `formation(sessionId)` authorizes by session id and returns the snapshot used by both surfaces. Plan data comes from the plugin journal; execution aggregates/nodes come from the official catalog and the seat-binding store; projections come from official public services. The plugin does not write the DSH session log.
## Data and architecture
- `modes.json` — the three Agent presets and their budgets/acceptance requirements.
- `directions.json` — six formation playbooks (stages, role slots with globally unique seat ids, gates, outputs, write scopes, model policy, lead guidance).
- `personas/*.md` — the persona for each mode (generated into `cordis.patch.yml` by `scripts/sync-standard.mjs`).
- `src/index.ts` and `src/host/` — Host: direction journal, seat-binding store (`<stem>.seats.json`), dynamic prompt sections, `swarm_form` (atomic user-priority write via `FormationStore.writeFromTool`), `swarm_seat`, `/swarm`, read-only Remote, `collectRuntime` (in `src/host/remote.ts`: aggregates, seat assignments, `agentNodes` identity/tree, cap selection and single-pass node runtime), and `collectAgentRuntime` (in `src/host/seat-runtime.ts`: headers, projection cache, guarded deep read for assigned non-external seats, external/null handling); `AgentToolRegistry` scoping.
- `src/client/` — browser half: sidebar tab (v0.8.0 `FormationNetwork`, `TokenShareBar`, `FleetTimeline`, `MiniFormationGraph` + pure models in `formationGraphModel.ts`; plan-layer charts from v0.7.0; bound-seat execution charts; collapsed plan/execution sections), session card (mini network, budget row, gate/acceptance chips, legacy row), Remote client, polling and error/retry behavior; theme tokens + text-only contrast variants in `tokens.ts`.
- `cordis.patch.yml` — generated preset pack (three `@deepseek-ai/dsh-agent-preset` rows) plus the `swarm-formation` Host row. Do not edit it by hand.

The direction journal lives at `<DSH_HOME>/swarm-formation/<safe-session-stem>-<hash>.json` and seat bindings at `<stem>.seats.json` in the same directory, with `0600` files and atomic writes; neither is stored in the session event log. `agentNodes` and `seatRuntime` are computed per observation from official public services/projections and returned only in the read-only snapshot; they are not cached or persisted by the plugin. The current implementation keeps the six directions and three modes in code as well as data (`SWARM_PRESETS`, prompt text and tests), so adding one means updating data, code constants, tests and docs.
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

The test suite covers the journal, direction selection/switching, command and tool validation (including non-swarm and subagent rejection), dynamic prompt sections, Remote parsing and strict snapshot validation, seat ids and the 5-template-post semantics, `agentNodes` identity/tree/selection/truncation/deep-read/external behavior, runtime collection and degradation, seat binding (`swarm_seat`), `swarm_form` user priority (`writeFromTool`: refusal, confirmation, queued race, later user write), Host/Client apply wiring, the plan-layer charts, the formation network / token composition / fleet timeline / mini network (including unknown, inherited, orphan/cycle, truncation and old-Host fallbacks), bound-seat charts, session switching isolation, polling, error retry, overlay behavior and the release-document guards. Test counts change as coverage grows: the current number is whatever `pnpm test` reports. Screenshot provenance and fixture details are in the Screenshots section above (`docs/screenshots/`).
## Known limits (v0.8.0)
- **32-node cap and selection policy are a known optimization choice** — `agentNodes` is capped at 32 and filled by priority (assigned seats + ancestors → running agents + ancestors → catalog order); the cap is not configurable in the UI, `subagentCount > agentNodes.length` only means "另有 N 个未入图" (unidentifiable rows also count), and a full 32-node visual has not been rendered (fixture has 6 nodes; DOM tests cover the 32/truncation logic).
- **Polling and catalog cost** — both the sidebar and the session card poll `formation(sessionId)` every 2.5s (paused while the document is hidden); `subagents.listDescendants` may internally observe cold parent sessions (DSH's prepared-session cache defaults to 5), so very cold/deep histories can still cost per poll. The plugin avoids its own deep reads for unassigned nodes (headers + zero-I/O projection cache only), does not cache `agentNodes` host-side, and has not been profiled in a large real session.
- **Sidebar length and component size** — the first screen is 编队总览 + plan KPI + constraints/deliverables; the earlier plan-layer charts and the bound-seat execution charts are default-collapsed sections, so the full sidebar is still long when expanded (`FormationGraph.tsx` is ~1500 lines and `formationGraphModel.ts` ~1600 lines; the pure models are unit-tested, the components are DOM-tested with fixtures). A first-load layout jump from the collapsed sections is possible.
- **No end-to-end runs yet** — real model calls to `swarm_form` / `swarm_seat` (including the new refusal path against a user-owned direction), real `agentNodes` collection against a live DSH catalog with nested/external/fork agents, clicking the UI inside a real DSH shell (screenshots are component renders with fixture data), side-session and restart/recovery flows, and degradation fault injection are still not executed end-to-end; the 0.5.0 isolated end-to-end run used a mock LLM that does not call tools, and v0.6.0–v0.8.0 paths are covered by unit, wiring and DOM tests with fixtures.
- **Accessibility and theme** — layout improvements are structural (ARIA labels, `role="img"` labels for the network/mini network/timeline, text + border/pattern redundancy, container-width switching, wrapping instead of horizontal scrolling). `tokens.ts` now separates **text** colors from fill/line/dot colors: `textGreen` / `textAmber` / `textAccent` / `textFaint` are `color-mix(55% semantic hue, 45% label-primary)` so small text keeps the hue while following the host theme — the earlier raw fill tokens could drop to ~2.1–4.1:1 as text on a light DSH theme. Implementation contrast checks report ≈4.8–7.4:1 for the text variants on the real light theme and ≥8.7:1 on the dark theme; light fallbacks are AA on white/surface (faint `#656d76` ≈ 5.3:1, muted `#57606a` ≈ 6.1:1). Fills, bars, dots and borders keep the original `COLORS.*` tokens. The repository still has no automated axe or screen-reader audit, and screenshots use the light fallback canvas (not the real DSH light/dark themes).
- **Not measured / not claimed** — exact tokenizer token accounting (tokens are the platform's four-bucket sums), comparative or controlled trials, and real desktop-profile visual verification. Installing into a desktop profile is a manual step (see docs/PUBLISHING.md); 0.8.0 was installed into the maintainer's desktop profile from npm, and other profiles are unaffected. A local desktop profile may carry its own legacy `@local/dsh-swarm-preset` bundle and `selectedDefault`/Team settings, which are not package defaults.
- **Data provenance limits** — `agentName` can fall back to `label`, `path` or the fixed placeholder **未命名成员** (never the raw id); rows without an id are counted but not drawn; external rows show 状态未知 with no usage/timeline and no external badge; missing fields show `—` rather than `0`; a per-field reason line is not guaranteed for every partial service failure; `runtimeCatalog: 'partial'` may understate counts. A legacy Host without `agentNodes` keeps the plan-only overview and the old aggregate block; a legacy Host without `seatRuntime` renders neither the seat cards nor the mini timeline.
- **Earlier scope still open** — `swarm_status()` is not implemented (`/swarm` and the read-only Remote provide the same information); no input-dock strip, direction editor, locale (UI is Chinese-only), model-policy brief export, write-conflict hints, Mission Deck read-only entry or pro evidence table/extra gates yet. Fork/side sessions inherit the parent preset's static persona and history (dynamic sections and tools are suppressed); fork token/turn counters include inherited history by design (badge and duplicate-count warning, not subtracted).
- **Seat binding limits** — subagent names are session-lifetime unique in DSH 0.4.0-rc.1, so a seat id can be a subagent `name` only once per session; use a fresh name plus `swarm_seat(seat, fresh-name)` to rebind. Bindings are not liveness-checked: an ended subagent can stay shown as bound until rebound or the direction changes; there is no unbind command.
- **Prompt-level constraints** — plan gates and mode acceptance requirements are prompt-level constraints (not blocking, not auto-verified). Mode cannot be hot-switched; direction changes apply to subsequent steps only and do not cancel/restart existing subagents. No orchestration runtime, verifier ledger, real-time hive map or cross-device Agent Hive; no peer/room protocols, CRDT state or second subagent console; no `dsh-context` dependency and no deep links (text guidance only). Stop/control and `interrupt_agent` are not enabled by this preset.
## Evaluation report
The v0.8.0 design, implementation and verification record — including the boundary change from "bound seats only" to "read-only overview of all descendants (≤32)", the `AgentNode` contract, token-scope analysis, the user-priority fix and the remaining gaps — is written up in the self-contained evaluation report:

- [Swarm mode evaluation report (v0.8.0)](docs/reports/swarm-mode-report.html)

The report is a standalone HTML document (no external requests) and is included in the repository and the npm package under `docs/reports/`.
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
