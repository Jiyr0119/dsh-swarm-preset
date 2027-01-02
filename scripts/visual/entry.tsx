/**
 * Reproducible visual harness entry (v0.10+).
 *
 * Mounts the REAL React components from the repo under test (`@repo` alias) with a fixed,
 * entirely fictional fixture, and injects real DSH host tokens for light/dark themes
 * (theme=fallback injects nothing so the plugin's own fallbacks apply).
 *
 * Query params (set by scripts/visual/shoot.mjs):
 *   variant=sidebar|aside  fixture=build|build32|review|review-empty|legacy|empty
 *   theme=light|dark|fallback  w=<sidebar width>  card=<card width>  open=plan|exec|mobile
 */
import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { FormationPanel } from '@repo/client/FormationPanel'
import directionsJson from '@repo/../directions.json'
import modesJson from '@repo/../modes.json'
import type {
  AgentNode,
  DeliveryReceipt,
  DirectionSpec,
  FormationSnapshot,
  ModeSpec,
  SeatAssignment,
  SeatRuntime,
} from '@repo/shared'
import hostTokens from './host-tokens.json'

const params = new URLSearchParams(location.search)
const variant = params.get('variant') ?? 'sidebar'
const fixture = params.get('fixture') ?? 'build'
const theme = params.get('theme') ?? 'light'
const width = Number(params.get('w') ?? (variant === 'aside' ? 420 : 720))
const cardWidth = Number(params.get('card') ?? 340)
const openWhat = params.get('open') ?? 'none'

// ---- real host tokens (light/dark); fallback leaves the plugin's own fallbacks in charge ----
if (theme === 'light' || theme === 'dark') {
  const tokens = (hostTokens as Record<string, unknown>)[theme] as Record<string, string>
  for (const [key, value] of Object.entries(tokens)) document.documentElement.style.setProperty(key, value)
  document.documentElement.style.colorScheme = theme
  document.documentElement.dataset.hostTheme = theme
} else {
  document.documentElement.dataset.hostTheme = 'fallback'
}

const dirs = (directionsJson as unknown as { directions: DirectionSpec[] }).directions
const modeList = (modesJson as unknown as { modes: ModeSpec[] }).modes
const dir = (id: string): DirectionSpec => dirs.find((d) => d.id === id) as DirectionSpec
const mode = (id: string): ModeSpec => modeList.find((m) => m.id === id) as ModeSpec
const dirSummaries = dirs.map((d) => ({ id: d.id, name: d.name, short: d.short }))

function snap(over: Partial<FormationSnapshot>): FormationSnapshot {
  return {
    swarm: true,
    preset: 'swarm',
    mode: mode('swarm'),
    direction: dir('build'),
    updatedAt: '2026-12-30T02:00:00.000Z',
    source: 'user',
    directions: dirSummaries,
    availableModes: modeList.map((m) => m.id),
    subagentCount: null,
    ...over,
  }
}

const build = dir('build')
const review = dir('review')
const ROOT_SESSION = 'root-session-0001'
const observedAtMs = Date.UTC(2026, 11, 30, 2, 15, 0)
const observedAt = new Date(observedAtMs).toISOString()
const min = 60_000

const bind = (seatId: string, agentName: string, source: 'name' | 'tool'): SeatAssignment => ({
  seatId, agentId: `agent-${seatId}`, agentName, source, boundAt: '2026-12-30T02:00:00.000Z',
})

/** Complete AgentNode fixture helper — every field explicitly set. */
const node = (over: Partial<AgentNode> & Pick<AgentNode, 'agentId' | 'agentName'>): AgentNode => ({
  parentId: ROOT_SESSION,
  depth: 1,
  seatId: null,
  seatSource: null,
  running: false,
  live: true,
  tokens: null,
  steps: null,
  turns: null,
  durationMs: null,
  createdAt: null,
  lastTurnEndedAt: null,
  lastTurnCompleted: null,
  activeSince: null,
  model: null,
  provider: null,
  effort: null,
  inherited: false,
  inheritedEventCount: 0,
  timelineEnd: null,
  ...over,
})

const rt = (over: Partial<SeatRuntime> & Pick<SeatRuntime, 'seatId' | 'agentId' | 'agentName'>): SeatRuntime => ({
  running: false, live: false, tokens: null, steps: null, turns: null, durationMs: null,
  createdAt: null, lastTurnEndedAt: null, lastTurnCompleted: null, activeSince: null,
  model: null, provider: null, effort: null, inherited: false, inheritedEventCount: 0, timelineEnd: null,
  ...over,
})

/**
 * swarm-pro × build fixture, observed 2026-12-30T02:15:00Z.
 * 6 agent nodes (+2 catalog rows that cannot be identified -> subagentCount 8, "另有 2 个未入图"):
 *  - build-impl-a (named seat, running, own history)
 *  - verify-pass   (tool-registered build-verify seat, idle, fork-inherited)
 *  - spike-scout   (unassigned direct, running)
 *  - challenger    (unassigned direct, idle/ended)
 *  - spike-probe   (nested child of spike-scout, running)
 *  - ext-checker   (nested child of challenger, external -> unknown, no usage/timeline)
 * Planned seats without a member: build-arch, build-impl-b, build-integrate (未归位).
 */
const implA = node({
  agentId: 'agent-build-impl-a', agentName: 'build-impl-a', seatId: 'build-impl-a', seatSource: 'name',
  running: true, live: true, inherited: false, inheritedEventCount: 0,
  tokens: 1_234_567, steps: 42, turns: 3, durationMs: 180 * 1000,
  createdAt: observedAtMs - 8 * min, lastTurnEndedAt: observedAtMs - 5 * min, lastTurnCompleted: true,
  activeSince: observedAtMs - 2 * min,
  model: 'deepseek-v4.1-flash', provider: 'deepseek', effort: 'high', timelineEnd: observedAtMs,
})
const verify = node({
  agentId: 'agent-build-verify', agentName: 'verify-pass', seatId: 'build-verify', seatSource: 'tool',
  running: false, live: true, inherited: true, inheritedEventCount: 12,
  tokens: 98_765, steps: 12, turns: 1, durationMs: 60 * 1000,
  createdAt: observedAtMs - 6 * min, lastTurnEndedAt: observedAtMs - 90 * 1000, lastTurnCompleted: true,
  model: 'deepseek-v4.1-flash', provider: 'deepseek', effort: 'medium', timelineEnd: observedAtMs - 90 * 1000,
})
const scout = node({
  agentId: 'agent-spike-scout', agentName: 'spike-scout',
  running: true, live: true, inherited: false, inheritedEventCount: 0,
  tokens: 48_000, steps: 9, turns: 2, durationMs: 210 * 1000,
  createdAt: observedAtMs - 7 * min, lastTurnEndedAt: observedAtMs - 4 * min, lastTurnCompleted: true,
  activeSince: observedAtMs - 90 * 1000,
  model: 'deepseek-v4.1-flash', provider: 'deepseek', effort: 'high', timelineEnd: observedAtMs,
})
const challenger = node({
  agentId: 'agent-challenger', agentName: 'challenger',
  running: false, live: false, inherited: false, inheritedEventCount: 0,
  tokens: 66_000, steps: 15, turns: 2, durationMs: 240 * 1000,
  createdAt: observedAtMs - 9 * min, lastTurnEndedAt: observedAtMs - 3 * min, lastTurnCompleted: true,
  model: 'deepseek-v4.1-pro', provider: 'deepseek', effort: 'high', timelineEnd: observedAtMs - 3 * min,
})
const probe = node({
  agentId: 'agent-spike-probe', agentName: 'spike-probe', parentId: 'agent-spike-scout', depth: 2,
  running: true, live: true, inherited: false, inheritedEventCount: 0,
  tokens: 15_234, steps: 5, turns: 1, durationMs: 70 * 1000,
  createdAt: observedAtMs - 5 * min, lastTurnEndedAt: null, lastTurnCompleted: null,
  activeSince: observedAtMs - 70 * 1000,
  model: 'deepseek-v4.1-flash', provider: 'deepseek', effort: 'medium', timelineEnd: observedAtMs,
})
const ext = node({
  agentId: 'agent-ext-checker', agentName: 'ext-checker', parentId: 'agent-challenger', depth: 2,
  running: null, live: null, inherited: null, inheritedEventCount: null,
  tokens: null, steps: null, turns: null, durationMs: null,
  createdAt: null, lastTurnEndedAt: null, lastTurnCompleted: null, activeSince: null,
  model: null, provider: null, effort: null, timelineEnd: null,
})
const agentNodes: AgentNode[] = [implA, verify, scout, challenger, probe, ext]

/** 32-node + long-name fixture: the 6 build nodes plus 26 mobile roots (total 32 nodes / 32 rows). */
const longRoots: AgentNode[] = Array.from({ length: 26 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0')
  // Keep the fixture internally consistent: base 32-node set has 3 running;
  // four mobile roots are running too → 7 running = subagentRunning = capacity.running.
  const running = i < 4
  const unknown = i === 24
  return node({
    agentId: `agent-mobile-${n}`, agentName: `scan-member-${n}-long-context-name`,
    running: unknown ? null : running, live: unknown ? null : true,
    inherited: i === 23, inheritedEventCount: i === 23 ? 4 : 0,
    tokens: unknown ? null : 12_000 + i * 3_111, steps: unknown ? null : 4 + (i % 9), turns: unknown ? null : 1 + (i % 3),
    durationMs: unknown ? null : (60 + i * 7) * 1000,
    createdAt: unknown ? null : observedAtMs - (20 - i) * min,
    lastTurnEndedAt: unknown || running ? null : observedAtMs - (10 + i) * min,
    lastTurnCompleted: unknown || running ? null : true,
    activeSince: running && !unknown ? observedAtMs - (30 + i) * 1000 : null,
    model: unknown ? null : i % 3 === 0 ? 'deepseek-v4.1-pro' : 'deepseek-v4.1-flash',
    provider: unknown ? null : 'deepseek', effort: unknown ? null : i % 2 ? 'high' : 'medium',
    timelineEnd: unknown ? null : running ? observedAtMs : observedAtMs - (10 + i) * min,
  })
})
const agentNodes32: AgentNode[] = [...agentNodes, ...longRoots]

const buildReceipt: DeliveryReceipt = {
  summary: '完成 v0.10 Quiet Precision 编队总览、会话成本与交付回执接入；本地检查已跑，独立复核进行中。',
  acceptance: [
    { criterion: '编队网络宽/窄布局与折叠', evidence: 'DOM 断言 + 420/720 截图；折叠控件在 role=img 外', status: 'covered' },
    { criterion: '会话成本口径与降级', evidence: '成本模型单测 + 旧 Host 夹具；未知显示 —、不伪造 0', status: 'covered' },
    { criterion: '交付回执三态、空态与旧 Host', evidence: 'DOM 用例覆盖 3 态/空态/legacy 夹具', status: 'covered' },
    { criterion: '旧 Host 降级（无 agentNodes/成本/回执）', evidence: '旧快照解析用例；不渲染成本面板与回执区', status: 'partial' },
    { criterion: '32 节点满载与长名', evidence: '420 默认折叠 + 全部展开截图 + 单测；真实外壳布局未验证', status: 'partial' },
    { criterion: '真实 DSH 外壳端到端', evidence: '尚未执行真实外壳点击与真实模型调用', status: 'uncovered' },
  ],
  verification: '独立验收：待复核；未验证：真实 DSH 外壳点击、真实模型调用 swarm_receipt。',
  gaps: ['真实 DSH 外壳内点击与真实模型调用尚未端到端执行', '32 节点真实外壳内布局尚未验证'],
  createdAt: '2026-12-30T02:14:00.000Z',
  direction: 'build',
}

const reviewReceipt: DeliveryReceipt = {
  summary: '完成审查审计方向的只读编队、成本与回执展示；独立复核待完成。',
  acceptance: [
    { criterion: '审查面板独立性与只读边界', evidence: 'DOM 断言 + 只读写域夹具', status: 'covered' },
    { criterion: '反方/裁决与严重度展示', evidence: '方向 playbook 夹具 + 面板截图', status: 'covered' },
    { criterion: '回执行三态与空态', evidence: '回执模型单测 + 空态夹具（不显示 0/0）', status: 'covered' },
    { criterion: '旧 Host 降级', evidence: 'legacy 夹具；省略成本/回执行', status: 'partial' },
    { criterion: '长名与 300px 宽摘要卡', evidence: '仅 340/360 截图，300 宽待补', status: 'partial' },
    { criterion: '真实 DSH 外壳端到端', evidence: '尚未执行', status: 'uncovered' },
  ],
  verification: '独立验收：待复核；未验证：真实外壳点击。',
  gaps: ['真实 DSH 外壳内点击尚未执行', '300px 宽卡片待补实测'],
  createdAt: '2026-12-30T02:14:00.000Z',
  direction: 'review',
}

const buildRuntime = {
  subagentCount: 8,
  subagentRunning: 3,
  runtimeCapacity: { running: 3, limit: 8 },
  seatAssignments: [bind('build-impl-a', 'build-impl-a', 'name'), bind('build-verify', 'verify-pass', 'tool')],
  seatRuntime: [
    rt({
      seatId: 'build-impl-a', agentId: 'agent-build-impl-a', agentName: 'build-impl-a',
      running: true, live: true, tokens: implA.tokens, steps: implA.steps, turns: implA.turns,
      durationMs: implA.durationMs, createdAt: implA.createdAt, lastTurnEndedAt: implA.lastTurnEndedAt,
      lastTurnCompleted: implA.lastTurnCompleted, activeSince: implA.activeSince,
      model: implA.model, provider: implA.provider, effort: implA.effort,
      inherited: implA.inherited, inheritedEventCount: implA.inheritedEventCount, timelineEnd: implA.timelineEnd,
    }),
    rt({
      seatId: 'build-verify', agentId: 'agent-build-verify', agentName: 'verify-pass',
      running: false, live: true, tokens: verify.tokens, steps: verify.steps, turns: verify.turns,
      durationMs: verify.durationMs, createdAt: verify.createdAt, lastTurnEndedAt: verify.lastTurnEndedAt,
      lastTurnCompleted: verify.lastTurnCompleted, activeSince: verify.activeSince,
      model: verify.model, provider: verify.provider, effort: verify.effort,
      inherited: verify.inherited, inheritedEventCount: verify.inheritedEventCount, timelineEnd: verify.timelineEnd,
    }),
  ],
  agentNodes,
  runtimeCatalog: 'ok' as const,
  runtimeObservedAt: observedAt,
  leadTokens: 1_310_000,
  leadCacheReadTokens: 960_000,
  childrenCacheReadTokens: 1_020_000,
  receipt: buildReceipt,
}

/** 32-node runtime: same seats + 26 mobile roots, 32 nodes / 32 rows, long names, auto height. */
const build32Runtime = {
  subagentCount: 32,
  subagentRunning: 7,
  runtimeCapacity: { running: 7, limit: 8 },
  seatAssignments: buildRuntime.seatAssignments,
  seatRuntime: buildRuntime.seatRuntime,
  agentNodes: agentNodes32,
  runtimeCatalog: 'ok' as const,
  runtimeObservedAt: observedAt,
  leadTokens: 4_200_000,
  leadCacheReadTokens: 3_100_000,
  childrenCacheReadTokens: 3_800_000,
  receipt: buildReceipt,
}

const reviewNode = node({
  agentId: 'agent-review-logic', agentName: 'review-logic', seatId: 'review-logic', seatSource: 'name',
  running: true, live: true, inherited: false, inheritedEventCount: 0,
  tokens: 203_456, steps: 17, turns: 2, durationMs: 90 * 1000,
  createdAt: observedAtMs - 4 * min, lastTurnEndedAt: observedAtMs - 3 * min, lastTurnCompleted: true,
  activeSince: observedAtMs - 60 * 1000,
  model: 'deepseek-v4.1-flash', provider: 'deepseek', effort: 'high', timelineEnd: observedAtMs,
})
const reviewExtra = node({
  agentId: 'agent-review-extra', agentName: 'counter-case',
  running: false, live: false, inherited: false, inheritedEventCount: 0,
  tokens: 42_000, steps: 6, turns: 1, durationMs: 50 * 1000,
  createdAt: observedAtMs - 3 * min, lastTurnEndedAt: observedAtMs - 60 * 1000, lastTurnCompleted: true,
  model: 'deepseek-v4.1-pro', provider: 'deepseek', effort: 'high', timelineEnd: observedAtMs - 60 * 1000,
})
const reviewRuntime = {
  subagentCount: 2,
  subagentRunning: 1,
  runtimeCapacity: { running: 1, limit: 8 },
  seatAssignments: [bind('review-logic', 'review-logic', 'name')],
  seatRuntime: [rt({
    seatId: 'review-logic', agentId: 'agent-review-logic', agentName: 'review-logic',
    running: true, live: true, tokens: reviewNode.tokens, steps: reviewNode.steps, turns: reviewNode.turns,
    durationMs: reviewNode.durationMs, createdAt: reviewNode.createdAt, lastTurnEndedAt: reviewNode.lastTurnEndedAt,
    lastTurnCompleted: reviewNode.lastTurnCompleted, activeSince: reviewNode.activeSince,
    model: reviewNode.model, provider: reviewNode.provider, effort: reviewNode.effort,
    inherited: false, inheritedEventCount: 0, timelineEnd: reviewNode.timelineEnd,
  })],
  agentNodes: [reviewNode, reviewExtra],
  runtimeCatalog: 'ok' as const,
  runtimeObservedAt: observedAt,
  leadTokens: 640_000,
  leadCacheReadTokens: 410_000,
  childrenCacheReadTokens: 180_000,
  receipt: reviewReceipt,
}

const legacyRuntime = {
  subagentCount: 4,
  subagentRunning: 2,
  runtimeCapacity: { running: 2, limit: 8 },
  seatAssignments: buildRuntime.seatAssignments,
  seatRuntime: buildRuntime.seatRuntime,
  runtimeCatalog: 'ok' as const,
  runtimeObservedAt: observedAt,
}

function fixtureSnapshot(): FormationSnapshot {
  switch (fixture) {
    case 'build32':
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: build, ...build32Runtime })
    case 'review':
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: review, ...reviewRuntime })
    case 'review-empty':
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: review, ...reviewRuntime, receipt: null })
    case 'legacy':
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: build, ...legacyRuntime })
    case 'empty':
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: build, ...buildRuntime, receipt: null })
    default:
      return snap({ preset: 'swarm-pro', mode: mode('swarm-pro'), direction: build, ...buildRuntime })
  }
}

/** Open the requested collapsed section(s) once mounted (plan/execution screenshots). */
function useOpenDetails(what: string): void {
  useEffect(() => {
    if (what === 'none') return
    const apply = (): boolean => {
      const panel = document.querySelector<HTMLElement>('[data-shot]')
      if (panel === null) return false
      const plan = panel.querySelector<HTMLDetailsElement>('details[data-plan-details]')
      const exec = panel.querySelector<HTMLDetailsElement>('details[data-execution-details]')
      let done = false
      if (what === 'plan' && plan !== null) { plan.open = true; done = true }
      if (what === 'exec' && exec !== null) { exec.open = true; done = true }
      if (what === 'mobile' || what === 'mobile-all') {
        // Expand the default-collapsed 机动 / 未归位 group (32-node expanded evidence).
        for (const d of panel.querySelectorAll<HTMLDetailsElement>('details')) {
          if ((d.querySelector('summary')?.textContent ?? '').includes('机动 / 未归位')) { d.open = true; done = true }
        }
        if (what === 'mobile-all') {
          // The group itself folds roots above MOBILE_FOLD_LIMIT (6); click its
          // fold control so the screenshot measures every one of the 30 members.
          const fold = panel.querySelector<HTMLButtonElement>('button[data-fold-button="mobile"]')
          if (fold !== null && fold.getAttribute('aria-expanded') === 'false') { fold.click(); done = true }
        }
      }
      return done
    }
    if (apply()) return
    const timer = window.setInterval(() => {
      if (apply()) window.clearInterval(timer)
    }, 100)
    window.setTimeout(() => window.clearInterval(timer), 4000)
    return () => window.clearInterval(timer)
  }, [what])
}

function SidebarShot(): JSX.Element {
  const s = fixtureSnapshot()
  useOpenDetails(openWhat)
  return (
    <div data-shot="sidebar" data-fixture={fixture} data-theme={theme} style={{ width, background: 'var(--dsw-alias-bg-layer-1, #ffffff)' }}>
      <FormationPanel sessionId="s1" formation={async () => ({ ok: true, snapshot: s })} variant="sidebar" />
    </div>
  )
}

function AsideShot(): JSX.Element {
  const s = fixtureSnapshot()
  const canvas = Math.max(cardWidth + 34, 420)
  return (
    <div data-shot="aside" data-fixture={fixture} data-theme={theme} style={{ padding: 16, background: 'var(--dsw-alias-bg-layer-1, #eef1f5)', width: canvas, boxSizing: 'border-box' }}>
      <div data-card="true" style={{ width: cardWidth + 2, background: 'var(--dsw-alias-bg-layer-1, #ffffff)', border: '1px solid var(--dsw-alias-border-l2, #d0d7de)', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 14px 8px', fontSize: 12, color: 'var(--dsw-alias-label-secondary, #57606a)', borderBottom: '1px solid var(--dsw-alias-border-l1, #eaeef2)', fontWeight: 600 }}>蜂群编队</div>
        <div style={{ padding: 12 }}>
          <FormationPanel sessionId="s1" formation={async () => ({ ok: true, snapshot: s })} variant="aside" openSidebar={() => {}} />
        </div>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(variant === 'aside' ? <AsideShot /> : <SidebarShot />)
