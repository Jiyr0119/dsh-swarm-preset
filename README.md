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

> Current version **v0.5.0** (2026-12-29): M1-slim is implemented and verified in an isolated DeepSeek Harness 0.4.0-rc.1 profile. See [CHANGELOG.md](CHANGELOG.md) and [ROADMAP.md](ROADMAP.md).

Swarm Formation is a DeepSeek Harness (DSH) plugin that separates two independent dimensions:

- **Mode** — the Agent preset chosen when a session is created: `swarm-lite`, `swarm` or `swarm-pro`. It sets the prompt budget, the default strictness and the verification expectation; the platform locks the preset once the session's first turn starts.
- **Direction** — a runtime-switchable formation playbook: `research`, `build`, `review`, `ops`, `strategy` or `independent`. It defines stages, role slots, gates, deliverables, write scopes and seat-level `model / effort / write` suggestions.

A swarm is therefore more than "spawn more subagents". The selected direction is injected into the root agent's system prompt, and its playbook is returned by `swarm_form` for the lead to use when briefing subagents. The actual subagent roster and live status stay in DSH's own **Subagents** section; Mission Deck keeps the acceptance/evidence ledger. Swarm Formation shows the **plan**, not a second copy of either.

The design borrows only two ideas from Agent Hive (`dsh-go`): the **independent-answer** direction and **seat-level configuration**. It does not implement cross-device streams, P2P/relay, CRDT rooms, a custom peer protocol, or a real-time hive map.

## Screenshots

Live captures from an isolated DSH 0.4.0-rc.1 profile running this plugin with DSH's built-in mock model. The plugin UI is currently Chinese-only (locale support is planned); the mode-selector dropdown shows the three swarm presets added by the plugin.

![Swarm Formation in the right sidebar](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/sidebar-formation.png)

*Right-sidebar **Swarm Formation** tab: mode × direction, mode acceptance, budget, stages, gates, deliverables, write scopes, model policy and the seat table. The example shows `swarm-pro` × `review` ("强制独立验收 + 反方").*

![Swarm Formation summary in the session panel](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/session-panel-summary.png)

*Session-panel summary: mode/direction, formation line, planned slots, budgets, key gates, verification requirement and the **Open formation** button.*

![Mode selector with the three swarm presets](https://raw.githubusercontent.com/Jiyr0119/dsh-swarm-preset/main/docs/screenshots/mode-selector.png)

*The mode selector on a new session, showing the three swarm presets (`swarm-lite`, `swarm`, `swarm-pro`).*

## Modes

| Preset id | Display name | Default | Complex task | Max | Verification |
| --- | --- | --- | --- | --- | --- |
| `swarm-lite` | Swarm · Lite | 0–2 | 2–4 | 4 | Optional |
| `swarm` | Swarm | 4–6 | 6–10 | 12 | Independent verification recommended |
| `swarm-pro` | Swarm · Pro | 6–8 (at least 6) | 8–12 | 16 | **Independent verification + challenger required** |

The numbers are **prompt budgets** for the lead, not hard concurrency limits. Runtime capacity is still governed by DSH's subagent settings. The mode is chosen when creating the session; it is not hot-switched inside an existing session.

## Directions

| Direction | Formation | Deliverables | Required gates | Write scope |
| --- | --- | --- | --- | --- |
| `research` Research | fan out → verify → synthesize | evidence matrix, contradiction list, conclusion | traceable sources, independent fact-check | read-only |
| `build` Build | architecture → parallel implementation → integration → acceptance | diff, build/test results, interface/rollback notes | build passes, relevant tests pass, independent acceptance | non-overlapping module write scopes |
| `review` Review | independent review → challenger → verdict | severity-ranked findings, evidence, final verdict | severity grading, independent verdict, read-only | read-only |
| `ops` Ops | evidence → hypotheses → action → verification | timeline/root cause, action/rollback, verification result | root cause or unknowns, rollback, post-action verification | approval-gated; action limited to the approved scope |
| `strategy` Strategy | options (incl. cost/feasibility) → challenger → synthesis | decision matrix, recommendation and assumptions, next checks | at least two comparable options, assumptions and evidence, challenger view | read-only |
| `independent` Independent answer | parallel blind answers → difference audit → synthesis | independent answers, consensus/divergence list, synthesis | blind answers, independent audit, differences | read-only |

Each role slot in `directions.json` also carries seat-level `model`, `effort` and `write` values. These are **suggestions returned by `swarm_form`**, not platform-enforced settings; the lead uses them when configuring `subagent` calls. See [directions.json](directions.json) and [modes.json](modes.json) for the full data.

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
3. Open the right-sidebar **Swarm Formation** tab, or use **Open formation** in the session-panel summary, to see the current plan.

Commands:

- `/swarm` — show the current mode, direction, formation and gates (same as `/swarm status`).
- `/swarm list` — list the six directions.
- `/swarm direction <id>` — switch the current conversation's direction. Only affects subsequent model steps; running subagents are not cancelled or restarted.
- `/swarm help` — usage.

Tool:

- `swarm_form(direction, note?)` — available to the **root agent of a swarm-mode session only** (per-agent visibility through `AgentToolRegistry`). It validates the direction, writes the session's journal and returns the full playbook with stages, seats, gates, write scopes and `leadGuidance`.

`/swarm` prints text only; it does not open the sidebar. Open the full view from the session summary's **Open formation** button or from the right-sidebar tab list.

## How directions reach the model

The Host registers two dynamic `systemPrompt.section`s, evaluated per agent:

- `swarm-formation:usage` (order 15000) — rendered for the root of every swarm-mode session: mode budget, how to pick a direction, the user-override rule and the "no live subagent list" reminder.
- `swarm-formation:direction` (order 15010) — rendered for the same root only when a valid direction is selected: stages and seat suggestions, gates, deliverables, write scopes, model policy and `leadGuidance`.

The mode comes from DSH's `agentPreset` projection (with the creation header as fallback). Subagent and side-conversation origins are excluded from both sections and from `swarm_form`; their instructions come from the lead's brief. A direction change is delivered on the next model step as a DSH system-message update; the old direction is not replayed. Changing a direction never cancels or restarts existing subagents.

## Surfaces

- **Right sidebar — Swarm Formation** (`sidebar.right.pane.tab`, tab id/kind `dsh-swarm-formation`): the full planned formation. It shows mode × direction, mode budget/limits and verification requirement, stage columns and role nodes, planned slot count, gates, deliverables, write scopes, model policy and a seat table. It does not list subagent names or live status, and it does not copy Mission Deck's ledger.
- **Session panel summary** (`conversation.session.panel.section`, id `swarm-formation`, order 1100): a compact summary with mode/direction, formation line, planned slots/budget/limit, key gates, verification and **Open formation**. It hides itself while loading and for non-swarm sessions. In overlay mode, opening the full view also dismisses the overlay.
- **Non-swarm sessions**: the sidebar explains that the conversation is not in swarm mode; the summary does not appear.
- **No subagent names/status**: those belong to DSH's built-in **Subagents** section. Swarm Formation is a plan view.

The Host's read-only `formation(sessionId)` Remote authorizes by session id and returns the snapshot used by both surfaces. Data is read from the plugin journal; the plugin does not write the DSH session log.

## Data and architecture

- `modes.json` — the three Agent presets and their budgets/verification requirements.
- `directions.json` — six formation playbooks (stages, role slots, gates, outputs, write scopes, model policy, lead guidance).
- `personas/*.md` — the persona for each mode (generated into `cordis.patch.yml` by `scripts/sync-standard.mjs`).
- `src/index.ts` and `src/host/` — Host: direction journal, dynamic prompt sections, `swarm_form`, `/swarm`, read-only Remote; `AgentToolRegistry` scoping.
- `src/client/` — browser half: sidebar tab, session-panel summary, Remote client, polling and error/retry behavior.
- `cordis.patch.yml` — generated preset pack (three `@deepseek-ai/dsh-agent-preset` rows) plus the `swarm-formation` Host row. Do not edit it by hand.

The direction journal lives at `<DSH_HOME>/swarm-formation/<safe-session-stem>-<hash>.json` with `0600` files and atomic writes; it is not stored in the session event log. The current implementation keeps the six directions and three modes in code as well as data (`SWARM_PRESETS` and tests), so adding one means updating data, code constants, tests and docs.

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

The test suite covers the journal, direction selection/switching, command and tool validation (including non-swarm and subagent rejection), dynamic prompt sections, Remote parsing, Host/Client apply wiring, panel rendering, session switching isolation, polling, error retry and overlay behavior. Screenshots are live captures kept under `docs/screenshots/`.

## Known limits (v0.5.0)

- `swarm_status()` is not implemented; `/swarm` and the read-only Remote provide the same information.
- No input-dock strip, direction editor, Mission Deck integration or locale yet. The plugin UI is Chinese-only.
- `subagentCount` is `null`; no subagent names or live status are fetched or fabricated.
- Real subagent/side-session and restart/recovery behavior has unit, wiring and code-level coverage but no end-to-end run; the isolated end-to-end run used a mock LLM, so an actual model calling `swarm_form` and the failure/degradation path are not yet verified.
- `fork`/`side` sessions inherit the parent preset's static persona and history; their dynamic formation sections and `swarm_form` are suppressed, but the inherited static persona remains a known design boundary.
- Mode cannot be hot-switched; direction changes apply to subsequent steps only and do not cancel/restart existing subagents.
- Not an orchestration runtime, verifier ledger, or cross-device Agent Hive. It does not add peer/room protocols, CRDT state or a second subagent console.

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
