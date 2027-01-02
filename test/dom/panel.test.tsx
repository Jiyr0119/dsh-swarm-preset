import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import { formatClock } from '../../src/client/executionModel'
import type { FormationOutcome } from '../../src/client/remote'
import { TYPE_SIZES, TYPE_WEIGHTS } from '../../src/client/typography'
import { loadDirections } from '../../src/host/data'
import type {
  AgentNode,
  DeliveryReceipt,
  DirectionSpec,
  FormationSnapshot,
  ModeSpec,
  SeatAssignment,
  SeatRuntime,
} from '../../src/shared'

const directions = loadDirections()
const directionOf = (id: string): DirectionSpec => {
  const found = directions.find((direction) => direction.id === id)
  if (found === undefined) throw new Error(`missing direction ${id}`)
  return found
}
const review = directionOf('review')
const build = directionOf('build')
const research = directionOf('research')

const MODE_STANDARD: ModeSpec = {
  id: 'swarm',
  name: '蜂群模式',
  description: '日常默认；实质任务 4–6 个视角，复杂任务 6–10 个，最多 12 个。',
  order: 10,
  verification: 'recommended',
  budget: { direct: 0, default: [4, 6], complex: [6, 10], max: 12 },
}

/** Synthetic optional-verification mode (the shipped presets are only swarm / swarm-pro). */
const MODE_OPTIONAL: ModeSpec = {
  id: 'legacy-optional',
  name: '可选验收模式',
  description: '自定义的可选验收模式，用于覆盖 1/3 级验收与紧上限提示。',
  order: 8,
  verification: 'optional',
  budget: { direct: 0, default: [0, 2], complex: [2, 4], max: 4 },
}

const MODE_PRO: ModeSpec = {
  id: 'swarm-pro',
  name: '蜂群 · 专业模式',
  description: '重要、跨模块、高影响任务；强制独立验收与反方视角。',
  order: 12,
  verification: 'required',
  budget: { direct: 0, default: [6, 8], complex: [8, 12], max: 16 },
}

/** A fixed clock so timeline/activity labels are deterministic in the test's locale. */
const T0 = Date.UTC(2026, 11, 30, 2, 0, 0)
const at = (ms: number): string => new Date(ms).toISOString()
const OBSERVED = at(T0 + 300_000)

/** Locale-formatted `MM/DD HH:MM` (same formatter the hero and the compact card use). */
const observedLabel = (iso: string): string =>
  new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/**
 * Base snapshot mirrors the pre-M2 / old-Host shape: only `subagentCount: null` is
 * present; cost, agentNodes and receipt fields are absent. The default direction is
 * the same review playbook the v0.9 fixtures used.
 */
function snapshot(overrides: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return {
    swarm: true,
    preset: 'swarm',
    mode: MODE_STANDARD,
    direction: review,
    updatedAt: '2026-12-29T08:00:00.000Z',
    source: 'user',
    directions: directions.map((direction) => ({ id: direction.id, name: direction.name, short: direction.short })),
    availableModes: ['swarm', 'swarm-pro'],
    subagentCount: null,
    ...overrides,
  }
}

function ok(value: FormationSnapshot): Promise<FormationOutcome> {
  return Promise.resolve({ ok: true, snapshot: value })
}

/** Read a role's seat id from the real directions.json (never hard-code ids). */
function seatOf(direction: DirectionSpec, roleName: string): string {
  const role = direction.stages.flatMap((stage) => stage.roles).find((item) => item.name === roleName)
  expect(role, `role ${roleName}`).toBeTruthy()
  expect(role?.id, `seat id for ${roleName}`).toBeTruthy()
  return role?.id as string
}

function bind(seatId: string, agentName: string, source: 'name' | 'tool' = 'name'): SeatAssignment {
  return {
    seatId,
    agentId: `agent-${seatId}`,
    agentName,
    source,
    boundAt: '2026-12-30T02:00:00.000Z',
  }
}

/** Complete SeatRuntime with every projection field null unless overridden. */
function seatRuntime(seatId: string, agentName: string, overrides: Partial<SeatRuntime> = {}): SeatRuntime {
  return {
    seatId,
    agentId: `agent-${seatId}`,
    agentName,
    running: null,
    live: null,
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
    inherited: null,
    inheritedEventCount: null,
    timelineEnd: null,
    ...overrides,
  }
}

/** Local helper with a clearer name than the `seatRuntime` field. */
function seatRuntimeOf(seatId: string, agentName: string, overrides: Partial<SeatRuntime> = {}): SeatRuntime {
  return seatRuntime(seatId, agentName, overrides)
}

// ---------------------------------------------------------------------------
// v0.10 full new-Host fixtures (cost + agentNodes + receipt + observation time)
// ---------------------------------------------------------------------------

function node(agentId: string, agentName: string, overrides: Partial<AgentNode> = {}): AgentNode {
  return {
    agentId,
    agentName,
    parentId: 'session-root',
    depth: 1,
    seatId: null,
    seatSource: null,
    running: false,
    live: true,
    tokens: 1000,
    steps: 1,
    turns: 1,
    durationMs: 1000,
    createdAt: T0,
    lastTurnEndedAt: T0 + 1000,
    lastTurnCompleted: true,
    activeSince: null,
    model: 'deepseek-chat',
    provider: 'deepseek',
    effort: 'high',
    inherited: false,
    inheritedEventCount: 0,
    timelineEnd: T0 + 1000,
    ...overrides,
  }
}

const liveNodes: AgentNode[] = [
  node('a-arch', '架构甲', { seatId: 'build-arch', tokens: 1000, running: false, lastTurnEndedAt: T0 + 1000, timelineEnd: T0 + 1000 }),
  node('a-impl-a', '实现甲', { seatId: 'build-impl-a', tokens: 2000, running: true, activeSince: T0 + 200_000, lastTurnEndedAt: T0 + 190_000, timelineEnd: T0 + 300_000 }),
  node('a-impl-b', '实现乙', { seatId: null, tokens: null, running: null, live: null, lastTurnEndedAt: null, timelineEnd: null, createdAt: T0 + 10_000 }),
  node('a-helper', '机动分析', { tokens: 1000, running: false, createdAt: T0 + 20_000, lastTurnEndedAt: T0 + 30_000, timelineEnd: T0 + 30_000 }),
]

/** The same membership with nobody running (used to prove "green = running only"). */
const idleNodes: AgentNode[] = liveNodes.map((item) => ({ ...item, running: false, activeSince: null }))

const receipt: DeliveryReceipt = {
  summary: '编队总览与成本/回执已交付；旧版回退待补证据。',
  acceptance: [
    { criterion: '编队网络宽/窄与折叠', evidence: 'DOM 12 项\n截图 2 张', status: 'covered' },
    { criterion: '交付回执三态', evidence: '单测 3 项', status: 'partial' },
    { criterion: '旧版回退降级', evidence: '单测 2 项 / 截图 1 张', status: 'uncovered' },
  ],
  verification: 'verify-pass 已复核 2/3；review-logic 待复核 1',
  gaps: ['真实 Host 深浅主题端到端', '2.5s 轮询 30 帧稳定性'],
  createdAt: '2026-12-30T02:10:00.000Z',
  direction: 'build',
}

const coveredReceipt: DeliveryReceipt = {
  ...receipt,
  acceptance: [
    { criterion: '编队网络宽/窄与折叠', evidence: 'DOM 12 项', status: 'covered' },
    { criterion: '交付回执三态', evidence: '单测 3 项', status: 'covered' },
  ],
  gaps: [],
}

const uncoveredReceipt: DeliveryReceipt = {
  ...receipt,
  acceptance: [
    { criterion: '编队网络宽/窄与折叠', evidence: '未提供', status: 'uncovered' },
    { criterion: '交付回执三态', evidence: '未提供', status: 'uncovered' },
  ],
  gaps: ['真实 Host 深浅主题端到端'],
}

function costSnapshot(extra: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return snapshot({
    preset: 'swarm-pro',
    mode: MODE_PRO,
    direction: build,
    agentNodes: liveNodes,
    subagentCount: 3,
    runtimeCatalog: 'ok',
    runtimeObservedAt: OBSERVED,
    runtimeCapacity: { running: 1, limit: 8 },
    leadTokens: 3000,
    leadCacheReadTokens: 1500,
    childrenCacheReadTokens: 500,
    ...extra,
  })
}

function fullSnapshot(extra: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return costSnapshot({ receipt, ...extra })
}

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

function mainOf(container: HTMLElement): HTMLElement {
  const first = container.firstElementChild
  if (!(first instanceof HTMLElement)) throw new Error('panel root missing')
  return first
}

function chart(root: ParentNode, name: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(`[data-chart="${name}"]`)
  expect(found, `chart ${name}`).not.toBeNull()
  return found as HTMLElement
}

function detailsOf(root: ParentNode, attr: string): HTMLDetailsElement {
  const found = root.querySelector<HTMLDetailsElement>(`details[${attr}]`)
  expect(found, `details[${attr}]`).not.toBeNull()
  return found as HTMLDetailsElement
}

/** Click a folded block's summary and return the (now open) details element. */
function openDetails(root: ParentNode, attr: string): HTMLDetailsElement {
  const details = detailsOf(root, attr)
  expect(details.hasAttribute('open'), `${attr} should start closed`).toBe(false)
  fireEvent.click(details.querySelector('summary') as HTMLElement)
  expect(details.hasAttribute('open'), `${attr} should open in one click`).toBe(true)
  return details
}

const SR_ONLY_MARKERS = ['clip: rect', 'clip-path: inset(50%)', 'position: absolute']

/**
 * Visible text as a reader sees it: closed `<details>` contribute only their summary,
 * `aria-hidden` nodes and visually-hidden (sr-only) lists are skipped. Used for the
 * "appears at most once" footnote budgets.
 */
function visibleText(root: HTMLElement): string {
  const parts: string[] = []
  const skipTags = new Set(['STYLE', 'SCRIPT'])
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? '')
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (skipTags.has(node.tagName)) return
    if (node.getAttribute('aria-hidden') === 'true') return
    if (
      node.dataset.graphReadableList !== undefined
      || node.dataset.timelineReadableList !== undefined
      || node.dataset.miniReadableList !== undefined
    ) return
    const inline = node.getAttribute('style') ?? ''
    if (inline.includes('clip: rect') || inline.includes('clip-path: inset(50%)')) return
    if (inline.includes('position: absolute') && inline.includes('width: 1px')) return
    if (node.tagName === 'DETAILS' && !node.hasAttribute('open')) {
      const summary = node.querySelector(':scope > summary')
      if (summary !== null) walk(summary)
      return
    }
    for (const child of node.childNodes) walk(child)
  }
  walk(root)
  return parts.join(' ').replace(/\s+/g, ' ')
}

function countVisible(root: HTMLElement, phrase: string): number {
  return visibleText(root).split(phrase).length - 1
}

/** Every inline font size / SVG `font-size` attribute — the QP six-tier scale only. */
function fontSizes(root: HTMLElement): number[] {
  const sizes: number[] = []
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const raw = element.style.fontSize
    if (!raw.endsWith('px')) continue
    const size = Number.parseFloat(raw)
    if (Number.isFinite(size)) sizes.push(size)
  }
  for (const element of root.querySelectorAll('[font-size]')) {
    const size = Number.parseFloat(element.getAttribute('font-size') ?? '')
    if (Number.isFinite(size)) sizes.push(size)
  }
  return sizes
}

/**
 * Quiet Precision typography contract (no more 11px false pass): every inline size is
 * on the six-tier scale 12/13/14/16/20/28, nothing renders below 12, weights stay in
 * 400/500/600 and no element carries letter-spacing.
 */
function expectTypeScale(root: HTMLElement): void {
  const sizes = fontSizes(root)
  expect(sizes.length, 'expected inline font sizes to be present').toBeGreaterThan(0)
  for (const size of sizes) {
    expect(TYPE_SIZES as readonly number[], `font size ${size}px is outside the six-tier scale`).toContain(size)
  }
  expect(Math.min(...sizes), 'smallest font size').toBeGreaterThanOrEqual(12)

  const weights = new Set<number>()
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    if (element.style.fontWeight !== '') weights.add(Number(element.style.fontWeight))
    if (element.style.letterSpacing !== '') {
      expect(element.style.letterSpacing, `letter-spacing on <${element.tagName.toLowerCase()}>`).toBe('normal')
    }
  }
  for (const element of root.querySelectorAll('[font-weight]')) {
    const value = Number(element.getAttribute('font-weight'))
    if (Number.isFinite(value)) weights.add(value)
  }
  expect(weights.size, 'expected inline font weights to be present').toBeGreaterThan(0)
  for (const weight of weights) {
    expect(TYPE_WEIGHTS as readonly number[], `font weight ${weight} is outside 400/500/600`).toContain(weight)
  }
}

/** No gradients, no shadows, no 999 text capsules, no old English eyebrows. */
function expectQuietPrecision(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const inline = element.getAttribute('style') ?? ''
    const label = `<${element.tagName.toLowerCase()}>`
    expect(inline, `gradient on ${label}`).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/)
    expect(inline, `shadow on ${label}`).not.toMatch(/box-shadow/)
    expect(inline, `999 text capsule on ${label}`).not.toMatch(/border-radius:\s*999/)
    expect(inline, `animation on ${label}`).not.toMatch(/animation/)
  }
  const visible = visibleText(root)
  expect(visible).not.toMatch(/SWARM · v0\.9|SWARM FORMATION|SESSION COST|DELIVERY RECEIPT/)
}

/** Headings never jump down by more than one level. */
function expectHeadingOrder(root: HTMLElement): void {
  const headings = [...root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')]
  expect(headings.length).toBeGreaterThan(0)
  let previous = 0
  for (const heading of headings) {
    const level = Number(heading.tagName.slice(1))
    if (previous > 0) {
      expect(level, `heading jump h${previous} → h${level} at "${heading.textContent}"`).toBeLessThanOrEqual(previous + 1)
    }
    previous = level
  }
}

/** The narrow sidebar must never introduce a horizontal scroller. */
function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX, 'unexpected overflow-x auto').not.toBe('auto')
    expect(element.style.overflowX, 'unexpected overflow-x scroll').not.toBe('scroll')
  }
}

const GATE_NOTE = '仅清单与计数：无阶段/席位归属，不映射阶段流，不显示通过状态。'
const TIMELINE_CAPTION = '时间线来自目录创建时间与最近回合结束时间；运行中席位延伸至观察时间，无结束时间仅画起点；不代表阶段进度或完成度。'
const SELF_REPORT_BADGE = '主理人自报 + 证据 · 非自动验收'
const EYEBROW = '蜂群编队 / 编队与执行'

// ===========================================================================
// Sidebar — Quiet Precision information architecture
// ===========================================================================

describe('FormationPanel sidebar — Quiet Precision information architecture', () => {
  it('owns a vertical scroll container, a zh-CN root and no horizontal scroller', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    const root = mainOf(container)
    // DSH's `.tabBody` is height:100% + overflow:hidden; the panel root must be
    // the scroll area and fill that fixed-height flex column.
    expect(root.style.overflowY).toBe('auto')
    expect(root.style.overflowX).toBe('hidden')
    expect(root.style.height).toBe('100%')
    expect(root.style.minHeight).toBe('0px')
    expect(root.style.flex).toContain('1')
    // The interface copy is Chinese even inside an English host shell.
    expect(root.getAttribute('lang')).toBe('zh-CN')
    expect(root.getAttribute('data-swarm-v09-root')).toBe('true')
    expect(root.getAttribute('data-variant')).toBe('sidebar')
    expectNoHorizontalScroll(root)
    expectTypeScale(root)
    expectQuietPrecision(root)
  })

  it('orders the v0.10 sidebar: hero → overview → cost → receipt → 运行明细 → 计划与约束 → details → footer', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    const root = mainOf(container)

    const hero = chart(root, 'hero')
    const overview = screen.getByRole('region', { name: '编队总览' })
    const cost = screen.getByRole('region', { name: '会话成本' })
    const receiptCard = screen.getByRole('region', { name: '交付回执' })
    const run = detailsOf(root, 'data-run-details')
    const plan = screen.getByRole('region', { name: '计划与约束' })
    const planDetails = detailsOf(root, 'data-plan-details')
    const execDetails = detailsOf(root, 'data-execution-details')
    const guidance = detailsOf(root, 'data-lead-guidance')
    const sources = detailsOf(root, 'data-source-notes')
    const boundary = root.querySelector<HTMLElement>('[data-panel-boundary="true"]') as HTMLElement

    expect(hero).not.toBeNull()
    expect(boundary).not.toBeNull()
    const order = [hero, overview, cost, receiptCard, run, plan, planDetails, execDetails, guidance, sources, boundary]
    for (let index = 0; index + 1 < order.length; index += 1) {
      expect(
        order[index].compareDocumentPosition(order[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING,
        `block ${index} should precede block ${index + 1}`,
      ).toBeTruthy()
    }

    // Overview owns ONLY the network (+ its own notes); token share & timeline moved out.
    expect(chart(overview, 'formation-network')).not.toBeNull()
    expect(overview.querySelector('[data-chart="token-share"]')).toBeNull()
    expect(overview.querySelector('[data-chart="fleet-timeline"]')).toBeNull()
    expect(overview.querySelector('[data-chart="session-cost"]')).toBeNull()
    expect(overview.querySelector('[data-chart="receipt"]')).toBeNull()
    expect(overview.querySelector('[data-chart="formation-overview"]')).toBeNull()

    // 运行明细 is a default-closed details directly after the receipt and keeps both charts.
    expect(run.hasAttribute('open')).toBe(false)
    expect(run.querySelector('summary')?.textContent).toBe('运行明细：Token 构成 / 舰队时间线')
    expect(run.hasAttribute('data-running-details')).toBe(true)
    expect(chart(run, 'token-share').getAttribute('data-execution')).toBe('live')
    expect(chart(run, 'fleet-timeline')).not.toBeNull()
    expect(run.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Every remaining details block starts closed.
    for (const [name, details] of [
      ['plan', planDetails],
      ['execution', execDetails],
      ['lead guidance', guidance],
      ['data source', sources],
    ] as const) {
      expect(details.hasAttribute('open'), `${name} details should start closed`).toBe(false)
    }
    expect(planDetails.querySelector('summary')?.textContent).toBe('计划层详情：阵型 / 席位 / 预算')
    expect(execDetails.querySelector('summary')?.textContent).toBe('已归位席位执行明细（旧聚合）')
    expect(guidance.querySelector('summary')?.textContent).toBe('主理人指引')
    expect(sources.querySelector('summary')?.textContent).toBe('数据来源与口径')
    // No stale v0.9 “（展开）” suffix survives on the plan/detail summaries. The
    // mobile-group disclosure intentionally carries a short “（展开）” hint.
    for (const summary of root.querySelectorAll('summary')) {
      if (summary.hasAttribute('data-mobile-summary')) continue
      expect(summary.textContent).not.toContain('（展开）')
    }

    // The old independent plan KPI strip and the constraint overview are gone.
    expect(screen.queryByRole('list', { name: '计划 KPI' })).toBeNull()
    expect(screen.queryByText('约束总览')).toBeNull()
    expect(root.querySelector('[data-overview]')).toBeNull()
    expect(screen.queryByRole('region', { name: '约束与交付' })).toBeNull()
    // No execution aggregate without runtime fields does NOT apply here (full snapshot has them):
    // it lives inside the folded execution details.
    expect(execDetails.querySelector('section[aria-label="执行态（只读聚合）"]')).not.toBeNull()

    // Plan summary + 2×2 constraints + budget note live in 计划与约束, not in plan details.
    expect(plan.querySelector('[data-plan-summary="true"]')).not.toBeNull()
    const grid = chart(plan, 'constraint-grid')
    expect(grid.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(250px, 1fr))')
    expect([...grid.querySelectorAll<HTMLElement>('[data-card]')].map((card) => card.getAttribute('data-card')))
      .toEqual(['gates', 'verification', 'write', 'outputs'])
    expect(plan.contains(screen.getByLabelText('预算口径说明'))).toBe(true)
    expect(planDetails.querySelector('[data-chart="budget-note"]')).toBeNull()
    expect(planDetails.querySelector('section[aria-label="计划 vs 预算"]')).not.toBeNull()
    expect(planDetails.querySelector('section[aria-label="阵型"]')).not.toBeNull()
    expect(planDetails.querySelector('section[aria-label="席位"]')).not.toBeNull()

    // Headings never skip a level; typography is on the six-tier scale; no old gimmicks.
    expectHeadingOrder(root)
    expectTypeScale(root)
    expectQuietPrecision(root)
    expectNoHorizontalScroll(root)
    // The Chinese eyebrow is owned by the hero only — exactly once in the normal sidebar.
    expect(screen.getAllByText(EYEBROW)).toHaveLength(1)
  })

  it('opens every folded block in one click, revealing the plan, execution and full scope', async () => {
    const implA = seatOf(build, '实现 A')
    const withSeatRuntime = fullSnapshot({
      subagentCount: 4,
      subagentRunning: 1,
      runtimeCapacity: { running: 1, limit: 8 },
      seatAssignments: [bind(implA, '实现甲', 'name')],
      seatRuntime: [seatRuntimeOf(implA, '实现甲', { running: true, live: true, createdAt: T0, activeSince: T0, tokens: 10, steps: 1, turns: 1, model: 'm', provider: 'p', effort: 'low' })],
    })
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(withSeatRuntime)}
      variant="sidebar"
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    const root = mainOf(container)

    const run = openDetails(root, 'data-run-details')
    expect(run.querySelector('[data-chart="token-share"]')).not.toBeNull()
    expect(run.querySelector('[data-chart="fleet-timeline"]')).not.toBeNull()

    const plan = openDetails(root, 'data-plan-details')
    expect(chart(plan, 'budget-ruler')).not.toBeNull()
    expect(plan.querySelector('[data-chart="stage-flow"]')).not.toBeNull()
    expect(plan.querySelector('[data-chart="seat-mix-grid"]')).not.toBeNull()

    const exec = openDetails(root, 'data-execution-details')
    expect(exec.querySelector('[data-chart="seat-card"]')).not.toBeNull()
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).not.toBeNull()

    const guidance = openDetails(root, 'data-lead-guidance')
    expect(guidance.textContent).toContain(build.leadGuidance)

    const sources = openDetails(root, 'data-source-notes')
    const scope = sources.textContent ?? ''
    // One folded home for the full accounting/source/boundary text.
    for (const phrase of [
      '四桶合计',
      '含缓存读',
      'fork',
      '可能重复',
      '不含主理人',
      '非计费',
      '不伪造 0',
      '只读',
      '无 Stop/控制',
      '不依赖 dsh-context',
      '数据只读公开目录与会话投影',
      '旧 Host',
      '/swarm direction <id>',
      'directions.json',
      '会话 journal',
      '默认折叠',
      '不显示 0',
      '不读私有日志',
    ]) {
      expect(scope, `scope details should keep: ${phrase}`).toContain(phrase)
    }
  })

  it('renders the plan layer: hero, overview fallback, running details, constraint cards, budget note, charts and footnotes', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="sidebar"
    />)
    const root = mainOf(container)

    // Hero (owned by HeroBand): eyebrow, mode, direction, formation, description, source.
    expect(await screen.findByText(EYEBROW)).toBeTruthy()
    expect(screen.getAllByText(EYEBROW)).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: '架构 → 并行实现 → 集成 → 验收' })).toBeTruthy()
    expect(screen.getByText('蜂群模式')).toBeTruthy()
    expect(screen.getAllByText('工程交付').length).toBeGreaterThan(0)
    expect(screen.getByText('架构先行，按互不重叠的写域并行实现，集成后由独立测试验收。')).toBeTruthy()
    expect(screen.getByText(/用户选择 · /)).toBeTruthy()

    // Overview section: section title, network only, old-Host fallback note.
    const overview = screen.getByRole('region', { name: '编队总览' })
    expect(within(overview).getByRole('heading', { level: 2, name: '编队总览' })).toBeTruthy()
    expect(within(overview).getByText('官方子代理目录 + 会话投影')).toBeTruthy()
    expect(chart(overview, 'formation-network')).not.toBeNull()
    expect(overview.querySelector('[data-note="overview-fallback"]')?.textContent).toContain('以上仅显示计划层')
    // No cost / receipt blocks for an old-Host snapshot (the components return null).
    expect(screen.queryByRole('region', { name: '会话成本' })).toBeNull()
    expect(screen.queryByRole('region', { name: '交付回执' })).toBeNull()

    // 运行明细 is folded and keeps the unavailable Token share + timeline in the DOM.
    const run = detailsOf(root, 'data-run-details')
    expect(run.hasAttribute('open')).toBe(false)
    expect(run.querySelector('summary')?.textContent).toBe('运行明细：Token 构成 / 舰队时间线')
    expect(chart(run, 'token-share').getAttribute('data-execution')).toBe('unavailable')
    expect(chart(run, 'fleet-timeline').getAttribute('data-execution')).toBe('unavailable')

    // 计划与约束: summary replaces the KPI strip; four cards; budget note.
    const plan = screen.getByRole('region', { name: '计划与约束' })
    expect(within(plan).getByRole('heading', { level: 2, name: '计划与约束' })).toBeTruthy()
    expect(plan.querySelector('[data-plan-summary="true"]')).not.toBeNull()
    const planSummary = plan.querySelector<HTMLElement>('[data-plan-summary="true"]') as HTMLElement
    const planText = planSummary.textContent ?? ''
    for (const phrase of [
      '模板岗位', '5', '4 阶段 · 并行宽 2',
      '派员预算', '4–6', '复杂 6–10',
      '提示词上限', '12', '提示词建议，非硬并发',
      '验收', '建议', '模式要求',
    ]) {
      expect(planText, `plan summary should carry: ${phrase}`).toContain(phrase)
    }
    expect(within(plan).queryByRole('list', { name: '计划 KPI' })).toBeNull()
    expect(plan.querySelector('[data-overview]')).toBeNull()

    const grid = chart(plan, 'constraint-grid')
    expect(grid.style.gridTemplateColumns).toBe('repeat(auto-fit, minmax(250px, 1fr))')
    expect(grid.querySelectorAll<HTMLElement>('[data-card]')).toHaveLength(4)

    // Budget note (moved out of plan details): general accounting + plan-specific line.
    const budgetNote = screen.getByLabelText('预算口径说明')
    expect(plan.contains(budgetNote)).toBe(true)
    expect(within(budgetNote).getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(within(budgetNote).getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()

    // Plan details (default closed): ruler, stage flow, seat mix, table, model policy.
    const planDetails = detailsOf(root, 'data-plan-details')
    expect(planDetails.hasAttribute('open')).toBe(false)
    expect(planDetails.querySelector('summary')?.textContent).toBe('计划层详情：阵型 / 席位 / 预算')
    expect(planDetails.querySelector('[data-chart="budget-note"]')).toBeNull()
    const rulerSection = within(planDetails).getByRole('region', { name: '计划 vs 预算' })
    // The budget note now precedes the folded ruler block.
    expect(budgetNote.compareDocumentPosition(rulerSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const ruler = chart(rulerSection, 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('within')
    expect(ruler.getAttribute('data-overflow')).toBe('false')
    expect(ruler.getAttribute('aria-label')).toContain('计划 vs 预算：计划 5 席；常规 4–6；复杂 6–10；上限 12；计划在常规区间内')
    expect(within(ruler).getByText('计划 5 席')).toBeTruthy()
    expect(within(ruler).getByText('常规 4–6')).toBeTruthy()
    expect(within(ruler).getByText('复杂 6–10')).toBeTruthy()
    expect(within(ruler).getByText('上限 12')).toBeTruthy()
    expect(within(ruler).getByText('计划 5 席落在常规区间 4–6 内。')).toBeTruthy()
    expect(ruler.querySelector('[data-band="regular"]')).not.toBeNull()
    expect(ruler.querySelector('[data-band="complex"]')).not.toBeNull()
    expect(ruler.querySelector('[data-marker="plan"]')).not.toBeNull()

    // SVG stage flow: region, legend, ordered stages, parallel widths, R/W text, seat ids.
    const graph = within(planDetails).getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流（宽布局）/ })
    expect(stageSvg.getAttribute('data-chart')).toBe('stage-flow')
    expect(stageSvg.getAttribute('data-layout')).toBe('wide')
    expect(stageSvg.getAttribute('data-width')).toBe('440') // jsdom has no ResizeObserver → fallback
    expect(stageSvg.getAttribute('viewBox')).toMatch(/^0 0 440 /)
    expect(stageSvg.querySelectorAll('[data-stage]')).toHaveLength(4)
    expect(stageSvg.querySelectorAll('[data-access]')).toHaveLength(5)
    expect(stageSvg.querySelectorAll('[data-connector]')).toHaveLength(3)

    for (const number of ['01', '02', '03', '04']) expect(within(graph).getByText(number)).toBeTruthy()
    expect(within(graph).getAllByText('架构').length).toBeGreaterThan(0)
    expect(within(graph).getByText('实现')).toBeTruthy()
    expect(within(graph).getByText('集成')).toBeTruthy()
    expect(within(graph).getByText('验收')).toBeTruthy()
    expect(within(graph).getByLabelText('并行宽 2')).toBeTruthy()
    expect(within(graph).getAllByLabelText('并行宽 1')).toHaveLength(3)
    expect(within(graph).getByText('×2')).toBeTruthy()
    expect(within(graph).getAllByText('×1')).toHaveLength(3)
    expect(within(graph).getByText('build-arch')).toBeTruthy()
    expect(within(graph).getByText('build-impl-a')).toBeTruthy()
    expect(within(graph).getByText('build-impl-b')).toBeTruthy()
    expect(within(graph).getByText('build-verify')).toBeTruthy()
    expect(stageSvg.textContent).toContain('build-integrate')

    expect(stageSvg.querySelectorAll('[data-access="write"]')).toHaveLength(3)
    expect(stageSvg.querySelectorAll('[data-access="read"]')).toHaveLength(2)
    const writeNodes = [...stageSvg.querySelectorAll('[data-access="write"]')]
    const readNodes = [...stageSvg.querySelectorAll('[data-access="read"]')]
    expect(writeNodes.every((node) => node.getAttribute('data-seat') !== null)).toBe(true)
    expect(readNodes.every((node) => node.getAttribute('data-seat') !== null)).toBe(true)
    expect(within(graph).getByText('W backend/**')).toBeTruthy()
    expect(within(graph).getByText('W frontend/**')).toBeTruthy()
    expect(within(stageSvg).getAllByText('R 只读')).toHaveLength(2)
    expect(stageSvg.querySelectorAll('[data-connector="fanOut"]')).toHaveLength(1)
    expect(stageSvg.querySelectorAll('[data-connector="merge"]')).toHaveLength(1)
    expect(stageSvg.querySelectorAll('[data-connector="direct"]')).toHaveLength(1)

    const stageLabel = stageSvg.getAttribute('aria-label') ?? ''
    expect(stageLabel).toContain('阶段流（宽布局）：共 4 阶段 5 席')
    expect(stageLabel).toContain('01 架构（并行宽 1，只读）')
    expect(stageLabel).toContain('02 实现（并行宽 2，写域）')
    expect(stageLabel).toContain('W backend/**')
    expect(stageLabel).toContain('W 集成 / 构建产物')
    expect(stageLabel).toContain('R 只读，未归位')
    expect(stageLabel).toContain('阶段连接：01→02 扇出（1→2）；02→03 汇流（2→1）；03→04 直连（1→1）')
    expect(stageLabel).not.toContain('构建通过')
    expect(stageLabel).not.toMatch(/进度|完成度|当前阶段/)
    expect(stageSvg.textContent).not.toMatch(/构建通过|进度|完成度|当前阶段/)

    const legend = within(graph).getByLabelText('写域图例')
    expect(within(legend).getByText('W 写域')).toBeTruthy()
    expect(within(legend).getByText('R 只读')).toBeTruthy()
    expect(within(legend).getByText(/实线可写 · 虚线只读/)).toBeTruthy()
    expect(within(graph).getAllByText('未归位').length).toBeGreaterThanOrEqual(5)
    expect(within(graph).queryByText(/已归位/)).toBeNull()

    // Seat mix cards: R/W composition + grouped model distribution.
    const seats = within(planDetails).getByRole('region', { name: '席位' })
    expect(within(seats).getByText('席位')).toBeTruthy()
    expect(within(seats).getByText('建议配置')).toBeTruthy()
    const accessChart = chart(seats, 'access-mix')
    expect(within(accessChart).getByRole('img', { name: '读写构成：W 写域 3 席（60%）；R 只读 2 席（40%）' })).toBeTruthy()
    expect(within(accessChart).getByText('W 写域 3 · 60%')).toBeTruthy()
    expect(within(accessChart).getByText('R 只读 2 · 40%')).toBeTruthy()
    expect(accessChart.querySelectorAll('[data-access-kind="write"]')).toHaveLength(1)
    expect(accessChart.querySelectorAll('[data-access-kind="read"]')).toHaveLength(1)
    const modelChart = chart(seats, 'model-mix')
    expect(within(modelChart).getByRole('img', { name: '模型分布：主模型 4 席（80%）；独立模型 1 席（20%）' })).toBeTruthy()
    expect(within(modelChart).getByText('主模型 4 · 80%')).toBeTruthy()
    expect(within(modelChart).getByText('独立模型 1 · 20%')).toBeTruthy()
    expect(within(modelChart).queryByText('轻量')).toBeNull()
    expect(within(seats).queryByText('模型分布：主模型 4 · 独立模型 1')).toBeNull()
    const mixGrid = chart(seats, 'seat-mix-grid')
    expect(mixGrid.style.gridTemplateColumns).toContain('auto-fit')

    const table = within(seats).getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['岗位', '模型', '强度', '写域'])
    expect(within(table).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      '架构 / 接口架构',
      '实现 A实现',
      '实现 B实现',
      '集成与构建集成',
      '独立测试验收',
    ])
    expect(within(table).getAllByRole('img', { name: '强度条：high（3/3）' })).toHaveLength(4)
    expect(within(table).getAllByRole('img', { name: '强度条：medium（2/3）' })).toHaveLength(1)
    expect(within(table).getByText('medium')).toBeTruthy()
    expect(within(table).getAllByText('W backend/**')).toHaveLength(1)
    expect(within(table).getAllByText('R 只读')).toHaveLength(2)
    for (const id of ['build-arch', 'build-impl-a', 'build-impl-b', 'build-integrate', 'build-verify']) {
      expect(within(table).getByText(id)).toBeTruthy()
    }
    expect(within(seats).getByText('模型策略')).toBeTruthy()
    expect(within(seats).getByText(/实现用主模型；测试用独立模型/)).toBeTruthy()

    // Constraint cards (2×2): gates, mode requirement, write boundary, outputs.
    const gatesCard = grid.querySelector<HTMLElement>('[data-card="gates"]') as HTMLElement
    expect(within(gatesCard).getByText('计划闸门')).toBeTruthy()
    expect(within(gatesCard).getByText('要求（提示词约束，不阻断、不自动验收）')).toBeTruthy()
    expect(within(gatesCard).getByText('3 项')).toBeTruthy()
    expect(within(gatesCard).getByText('构建通过')).toBeTruthy()
    expect(within(gatesCard).getByText('相关测试通过')).toBeTruthy()
    expect(within(gatesCard).getByText('独立验收')).toBeTruthy()
    expect(gatesCard.querySelectorAll('[data-gate]')).toHaveLength(3)
    const gateRail = chart(gatesCard, 'gate-rail')
    expect(within(gateRail).getByText('G1')).toBeTruthy()
    expect(within(gateRail).getByText('G2')).toBeTruthy()
    expect(within(gateRail).getByText('G3')).toBeTruthy()
    expect(gateRail.getAttribute('aria-label') ?? within(gateRail).getByRole('img').getAttribute('aria-label')).toContain('计划闸门清单：共 3 项：G1 构建通过；G2 相关测试通过；G3 独立验收')
    expect(within(gateRail).getByText(GATE_NOTE)).toBeTruthy()
    expect(gateRail.textContent).not.toMatch(/✓|已通过|阻断/)
    expect(gateRail.textContent).not.toMatch(/架构|实现 A|build-|review-/)

    const modeCard = grid.querySelector<HTMLElement>('[data-card="verification"]') as HTMLElement
    expect(within(modeCard).getByText('模式要求')).toBeTruthy()
    expect(within(modeCard).getByText('提示词/流程要求，不是平台门禁')).toBeTruthy()
    expect(within(modeCard).getByText('模式验收：建议独立验收')).toBeTruthy()
    expect(within(modeCard).getByText(MODE_STANDARD.description)).toBeTruthy()
    expect(within(modeCard).getByText(/模式不可在会话内热切换/)).toBeTruthy()
    const meter = chart(modeCard, 'verification-meter')
    expect(meter.getAttribute('data-level')).toBe('2')
    expect(within(meter).getByRole('img', { name: '验收等级：建议（2/3 级）；可选=1 级，建议=2 级，强制=3 级' })).toBeTruthy()
    expect(within(meter).getByText('建议（2/3 级）')).toBeTruthy()
    expect(within(meter).getByText('可选')).toBeTruthy()
    expect(within(meter).getByText('建议')).toBeTruthy()
    expect(within(meter).getByText('强制')).toBeTruthy()

    const writeCard = grid.querySelector<HTMLElement>('[data-card="write"]') as HTMLElement
    expect(within(writeCard).getByText('写域边界')).toBeTruthy()
    expect(within(writeCard).getByText('W3 · R2')).toBeTruthy()
    expect(within(writeCard).getByText('总则：按写域分开')).toBeTruthy()
    expect(within(writeCard).getByText('实现 A：backend/**')).toBeTruthy()
    expect(within(writeCard).getByText('其他角色只读或只读复核')).toBeTruthy()

    const outputsCard = grid.querySelector<HTMLElement>('[data-card="outputs"]') as HTMLElement
    expect(within(outputsCard).getByText('交付物')).toBeTruthy()
    expect(within(outputsCard).getByText('3 项')).toBeTruthy()
    const outputsList = within(outputsCard).getByRole('list', { name: '交付物清单' })
    expect(within(outputsList).getByText('diff 与变更说明')).toBeTruthy()
    expect(within(outputsList).getByText('构建 / 测试结果')).toBeTruthy()
    expect(within(outputsList).getByText('接口与回滚说明')).toBeTruthy()
    expect(within(outputsList).getByText('01')).toBeTruthy()
    expect(within(outputsList).getByText('02')).toBeTruthy()
    expect(within(outputsList).getByText('03')).toBeTruthy()

    // Lead guidance is folded; boundary line is visible; source notes are folded.
    const guidance = detailsOf(root, 'data-lead-guidance')
    expect(guidance.hasAttribute('open')).toBe(false)
    expect(within(guidance).getByText('主理人指引')).toBeTruthy()
    expect(within(guidance).getByText(build.leadGuidance)).toBeTruthy()
    const boundary = root.querySelector<HTMLElement>('[data-panel-boundary="true"]') as HTMLElement
    expect(boundary.textContent).toContain('无 Stop/控制')
    expect(boundary.textContent).toContain('不伪造成员、进度或完成度')
    expect(boundary.textContent).toContain('实时成员与活动看官方「子智能体」分栏')
    const sources = detailsOf(root, 'data-source-notes')
    expect(sources.hasAttribute('open')).toBe(false)
    // Switch hint and boundary text sit in the folded data-source block (not visible normal state).
    expect(sources.textContent).toContain('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')
    expect(sources.textContent).toContain('编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。')
    expect(sources.textContent).toContain('计划层：directions.json · modes.json · 会话 journal（只读快照）；执行态：官方子代理目录与已归位席公开会话投影（只读聚合）。')
    expect(sources.textContent).toContain('四桶合计')
    expect(sources.textContent).toContain('fork 含继承历史')
    expect(sources.textContent).toContain('旧 Host 降级')
    const visible = visibleText(root)
    expect(visible).not.toContain('切换方向：/swarm direction <id>')
    expect(visible).not.toContain('编队总览展示全部后代节点')

    // Old contradictory copy and old structure are gone; sidebar never offers 打开编队.
    expect(screen.queryByText(/不列出子代理名字与运行状态/)).toBeNull()
    expect(screen.queryByText('必须闸门')).toBeNull()
    expect(screen.queryByText('计划槽位')).toBeNull()
    expect(screen.queryByText('打开编队')).toBeNull()

    // Legacy snapshot: no execution aggregate, no injected 运行中/已派/已归位 numbers.
    expect(root.querySelector('details[data-execution-details]')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()

    // Typography + layout guards (including SVG font-size attributes).
    expectTypeScale(root)
    expectQuietPrecision(root)
    expectNoHorizontalScroll(root)
  })

  it('puts the refresh error directly under the hero and before the overview', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1 ? ok(fullSnapshot()) : { ok: false, code: 'remote', error: 'boom' }
    })
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain('刷新失败，显示上次读取。')
      const root = mainOf(view.container)
      const hero = chart(root, 'hero')
      const overview = screen.getByRole('region', { name: '编队总览' })
      expect(hero.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(alert.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // The first section in the panel is still the overview (the error sits above it).
      expect(root.querySelector('section')).toBe(overview)
    } finally {
      view.unmount()
      cleanup()
      vi.useRealTimers()
    }
  })

  it('puts the error line at the top for the non-swarm and no-direction states too', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      // Non-swarm: first read ok, poll fails.
      let calls = 0
      const nonSwarm = vi.fn(async (): Promise<FormationOutcome> => {
        calls += 1
        return calls === 1
          ? ok(snapshot({ swarm: false, preset: 'standard', mode: null, direction: null }))
          : { ok: false, code: 'remote', error: 'boom' }
      })
      const first = render(<FormationPanel sessionId="s1" formation={nonSwarm} variant="sidebar" />)
      const nonSwarmTitle = await screen.findByRole('heading', { name: '当前会话不是蜂群模式' })
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain('刷新失败，显示上次读取。')
      expect(alert.compareDocumentPosition(nonSwarmTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(mainOf(first.container).firstElementChild?.getAttribute('role')).not.toBe('alert') // sw style first
      expect([...mainOf(first.container).children].indexOf(alert)).toBeLessThan([...mainOf(first.container).children].indexOf(nonSwarmTitle.closest('[data-sidebar-state]') as HTMLElement))
      first.unmount()

      // No-direction: first read ok, poll fails.
      let secondCalls = 0
      const noDirection = vi.fn(async (): Promise<FormationOutcome> => {
        secondCalls += 1
        return secondCalls === 1
          ? ok(snapshot({ direction: null, source: 'tool' }))
          : { ok: false, code: 'remote', error: 'boom' }
      })
      render(<FormationPanel sessionId="s1" formation={noDirection} variant="sidebar" />)
      const noDirectionTitle = await screen.findByRole('heading', { name: '尚未选择方向' })
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      const secondAlert = await screen.findByRole('alert')
      expect(secondAlert.compareDocumentPosition(noDirectionTitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(secondAlert.compareDocumentPosition(screen.getByText(EYEBROW)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } finally {
      cleanup()
      vi.useRealTimers()
    }
  })

  it('keeps normal-state footnotes deduped: 非计费 ≤1, 非自动验收 ≤1, 覆盖≠通过 once, full scope folded', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    const root = mainOf(container)
    const visible = visibleText(root)

    // Budgets on the normal-state sidebar: the cost footnote owns 非计费, the receipt
    // badge owns 非自动验收, and the receipt legend owns 「覆盖」≠「通过」.
    expect(countVisible(root, '非计费'), 'visible 非计费').toBeLessThanOrEqual(1)
    expect(countVisible(root, '非自动验收'), 'visible 非自动验收').toBeLessThanOrEqual(1)
    expect(countVisible(root, '非自动验收'), 'receipt badge should be the one visible 非自动验收').toBe(1)
    expect(countVisible(root, '「覆盖」≠「通过」'), 'visible 覆盖≠通过').toBe(1)
    // The FormationPanel itself contributes no visible copy of these declarations; the
    // cost footnote / receipt card are the only visible homes (A's components, untouched):
    expect(countVisible(root, '四桶合计'), 'visible 四桶合计 (cost header + footnote)').toBeLessThanOrEqual(2)
    expect(countVisible(root, 'fork'), 'visible fork (cost footnote)').toBe(1)
    expect(countVisible(root, '不伪造 0'), 'visible 不伪造 0 (cost readings)').toBe(1)
    expect(visible).not.toContain('切换方向：/swarm direction')
    expect(visible).not.toContain('不依赖 dsh-context')
    expect(visible).not.toContain('编队总览展示全部后代节点')
    // Semantic anchors stay visible in the main view (footer boundary line + receipt/cost).
    expect(visible).toContain('无 Stop/控制')
    expect(visible).toContain('不伪造成员、进度或完成度')
    expect(visible).toContain('实时成员与活动看官方「子智能体」分栏')
    expect(visible).toContain('非计费')
    expect(visible).toContain(SELF_REPORT_BADGE)
    expect(visible).toContain('「覆盖」≠「通过」')
    // Full scope lives in the single folded data-source block.
    const sources = openDetails(root, 'data-source-notes')
    for (const phrase of ['四桶合计', 'fork 含继承历史', '可能重复', '不含主理人', '非计费', '不伪造 0', '只读', '旧 Host', '/swarm direction <id>']) {
      expect(sources.textContent, `folded scope missing ${phrase}`).toContain(phrase)
    }
  })

  it('shows review as read-only across the graph, composition bars, table and write card', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ note: '聚焦发布审查' }))} variant="sidebar" />)
    const root = mainOf(container)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    expect(screen.getByText('备注：聚焦发布审查')).toBeTruthy()
    const planDetails = detailsOf(root, 'data-plan-details')
    const graph = within(planDetails).getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流（宽布局）/ })
    expect(stageSvg.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="read"]')).toHaveLength(5)
    expect(within(stageSvg).getAllByText('R 只读')).toHaveLength(5)
    expect(within(stageSvg).queryByText(/^W /)).toBeNull()
    expect(within(graph).getByLabelText('并行宽 3')).toBeTruthy()
    expect(stageSvg.getAttribute('aria-label')).toContain('01 独立审查（并行宽 3，只读）')
    expect(stageSvg.getAttribute('aria-label')).toContain('01→02 汇流（3→1）')
    expect(stageSvg.getAttribute('aria-label')).toContain('02→03 直连（1→1）')

    const plan = screen.getByRole('region', { name: '计划与约束' })
    const planText = plan.querySelector('[data-plan-summary="true"]')?.textContent ?? ''
    expect(planText).toContain('模板岗位 5')
    expect(planText).toContain('3 阶段 · 并行宽 3')
    expect(within(plan).getByText('W0 · R5')).toBeTruthy()

    // review is entirely read-only and independent-model: both charts say so
    const seats = within(planDetails).getByRole('region', { name: '席位' })
    const accessChart = chart(seats, 'access-mix')
    expect(within(accessChart).getByRole('img', { name: '读写构成：W 写域 0 席（0%）；R 只读 5 席（100%）' })).toBeTruthy()
    expect(within(accessChart).getByText('W 写域 0 · 0%')).toBeTruthy()
    expect(within(accessChart).getByText('R 只读 5 · 100%')).toBeTruthy()
    const modelChart = chart(seats, 'model-mix')
    expect(within(modelChart).getByRole('img', { name: '模型分布：独立模型 5 席（100%）' })).toBeTruthy()
    expect(within(modelChart).getByText('独立模型 5 · 100%')).toBeTruthy()
    expect(within(modelChart).queryByText(/主模型/)).toBeNull()
    expect(within(seats).queryByText('模型分布：独立模型 5')).toBeNull()

    const table = within(seats).getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getAllByRole('img', { name: '强度条：high（3/3）' })).toHaveLength(3)
    expect(within(table).getAllByRole('img', { name: '强度条：medium（2/3）' })).toHaveLength(2)
    expect(within(table).getAllByText('R 只读')).toHaveLength(5)
    expect(screen.getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()
    expectTypeScale(root)
    expectQuietPrecision(root)
    expectNoHorizontalScroll(root)
  })

  it('keeps a custom optional-verification mode neutral at its cap and never mentions the removed lite mode', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'legacy-optional', mode: MODE_OPTIONAL, direction: build }))}
      variant="sidebar"
    />)
    const root = mainOf(container)
    await screen.findByText('可选验收模式')
    const plan = screen.getByRole('region', { name: '计划与约束' })
    const planText = plan.querySelector('[data-plan-summary="true"]')?.textContent ?? ''
    expect(planText).toContain('派员预算 0–2')
    expect(planText).toContain('复杂 2–4')
    expect(planText).toContain('提示词上限 4')
    expect(planText).toContain('验收 可选')
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.getByText('模板 5 岗超过提示词上限 4（中性提示，非硬限制）。')).toBeTruthy()
    expect(screen.getByText('模式验收：验收可选')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
    expect(screen.queryByText(/轻量/)).toBeNull()

    const planDetails = detailsOf(root, 'data-plan-details')
    // neutral over-cap ruler: marker clamped at the right edge + neutral hint, never an alert
    const ruler = chart(within(planDetails).getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('above')
    expect(ruler.getAttribute('data-overflow')).toBe('true')
    expect(ruler.getAttribute('aria-label')).toContain('计划 5 席 > 提示词上限 4')
    expect(ruler.getAttribute('aria-label')).not.toMatch(/轻量|最低|至少|补至/)
    expect(within(ruler).getByText('计划 5 席')).toBeTruthy()
    expect(within(ruler).getByText('常规 0–2')).toBeTruthy()
    expect(within(ruler).getByText('复杂 2–4')).toBeTruthy()
    expect(within(ruler).getByText('上限 4')).toBeTruthy()
    expect(within(ruler).getByText('计划 5 席 > 提示词上限 4：提示词建议，非硬限制。')).toBeTruthy()
    expect(ruler.style.color ?? '').not.toContain('cf222e')

    // optional verification = 1/3
    const meter = chart(plan, 'verification-meter')
    expect(meter.getAttribute('data-level')).toBe('1')
    expect(within(meter).getByText('可选（1/3 级）')).toBeTruthy()
    expect(within(plan).getByRole('img', { name: '验收等级：可选（1/3 级）；可选=1 级，建议=2 级，强制=3 级' })).toBeTruthy()
    expect(within(plan).getByText(/不可在会话内热切换/)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(root)
  })

  it('explains the pro 5-seat template neutrally (no floor / 至少 6 / 补至) and shows forced verification', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO, direction: build }))}
      variant="sidebar"
    />)
    const root = mainOf(container)
    await screen.findByText('蜂群 · 专业模式')
    const plan = screen.getByRole('region', { name: '计划与约束' })
    const planText = plan.querySelector('[data-plan-summary="true"]')?.textContent ?? ''
    expect(planText).toContain('派员预算 6–8')
    expect(planText).toContain('复杂 8–12')
    expect(planText).toContain('提示词上限 16')
    expect(planText).toContain('验收 强制')
    expect(screen.getByText('模板 5 岗低于专业常规区间 6–8：可按任务规模增派视角（不强制补员；复杂 8–12，上限 16）。')).toBeTruthy()
    expect(screen.getByText('模式验收：强制独立验收 + 反方')).toBeTruthy()
    // No floor wording anywhere in the pro sidebar (readme/report claim "不强制补员").
    expect(root.textContent).not.toMatch(/至少\s*6|补至|最低\s*6|轻量/)

    const planDetails = detailsOf(root, 'data-plan-details')
    // neutral below-band ruler: the plan marker sits left of the regular band
    const ruler = chart(within(planDetails).getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('below')
    expect(ruler.getAttribute('data-overflow')).toBe('false')
    expect(ruler.getAttribute('aria-label')).toContain('计划 5 席低于专业常规区间 6–8')
    expect(ruler.getAttribute('aria-label')).not.toMatch(/最低|至少|补至|轻量/)
    expect(within(ruler).getByText('计划 5 席')).toBeTruthy()
    expect(within(ruler).getByText('常规 6–8')).toBeTruthy()
    expect(within(ruler).getByText('复杂 8–12')).toBeTruthy()
    expect(within(ruler).getByText('上限 16')).toBeTruthy()
    expect(within(ruler).getByText('计划 5 席低于专业常规区间 6–8：可按任务规模增派视角（不强制补员，非硬限制）。')).toBeTruthy()

    const meter = chart(plan, 'verification-meter')
    expect(meter.getAttribute('data-level')).toBe('3')
    expect(within(meter).getByText('强制（3/3 级）')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(root)
  })

  it('classifies non-write/read scopes as neutral text and unknown effort as zero segments', async () => {
    const custom: DirectionSpec = {
      ...build,
      id: 'custom',
      stages: [{
        name: '自定义阶段',
        roles: [{ name: '自定义岗位', model: '自定义模型', effort: 'extreme', write: '人工确认' }],
      }],
    }
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: custom }))}
      variant="sidebar"
    />)
    const root = mainOf(container)
    // stage flow + seat table + the formation network all carry the custom stage
    expect(await screen.findAllByText('自定义阶段')).toHaveLength(3)
    const plan = screen.getByRole('region', { name: '计划与约束' })
    expect(plan.querySelector('[data-plan-summary="true"]')?.textContent).toContain('模板岗位 1')
    expect(plan.querySelector('[data-plan-summary="true"]')?.textContent).toContain('1 阶段 · 并行宽 1')
    expect(within(plan).getByText('W0 · R0 · 其他1')).toBeTruthy()

    const planDetails = detailsOf(root, 'data-plan-details')
    const graph = within(planDetails).getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流（宽布局）/ })
    expect(stageSvg.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="read"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="other"]')).toHaveLength(1)
    expect(within(graph).getByText('· 人工确认')).toBeTruthy()
    expect(within(graph).getByText('自定义模型 · extreme')).toBeTruthy()
    expect(within(graph).getAllByText('未归位').length).toBeGreaterThanOrEqual(1)
    expect(stageSvg.getAttribute('aria-label')).toContain('01 自定义阶段（并行宽 1，其他写域）')
    expect(stageSvg.getAttribute('aria-label')).toContain('· 人工确认，未归位')

    // unknown effort renders the raw wording with zero active segments (0/3)
    const table = within(planDetails).getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getByRole('img', { name: '强度条：extreme（0/3）' })).toBeTruthy()
    expect(within(table).getByText('extreme')).toBeTruthy()
    expect(within(table).getByText('· 人工确认')).toBeTruthy()

    // the custom model is folded into "其他" while keeping its original name
    const seats = within(planDetails).getByRole('region', { name: '席位' })
    const modelChart = chart(seats, 'model-mix')
    expect(within(modelChart).getByRole('img', { name: '模型分布：其他 1 席（100%：自定义模型）' })).toBeTruthy()
    expect(within(modelChart).getByText('其他 1 · 100%（自定义模型）')).toBeTruthy()
    const accessChart = chart(seats, 'access-mix')
    expect(within(accessChart).getByRole('img', { name: '读写构成：W 写域 0 席（0%）；R 只读 0 席（0%）；其他 1 席（100%）' })).toBeTruthy()
    expect(within(accessChart).getByText('其他 1 · 100%')).toBeTruthy()

    // outside the standard budget range: neutral ruler hint, no "标准预算" wording on the ruler
    const ruler = chart(within(planDetails).getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('below')
    expect(within(ruler).getByText('计划 1 席')).toBeTruthy()
    expect(within(ruler).getByText('计划 1 席低于常规区间 4–6（中性提示：模板岗位可拆分/复用）。')).toBeTruthy()
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(root)
  })

  it('omits the plan-vs-budget ruler when the mode has no positive max', async () => {
    const mode: ModeSpec = { id: 'swarm', name: '蜂群模式', description: '无上限预算', order: 10, verification: 'recommended', budget: { default: [4, 6] } }
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ mode, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群模式')
    const root = mainOf(container)
    const planDetails = detailsOf(root, 'data-plan-details')
    expect(within(planDetails).queryByRole('region', { name: '计划 vs 预算' })).toBeNull()
    expect(within(planDetails).queryByRole('img', { name: /计划 vs 预算/ })).toBeNull()
    // the budget note and the rest of the plan still render
    expect(screen.getByLabelText('预算口径说明')).toBeTruthy()
    expect(within(planDetails).getByRole('region', { name: '阵型' })).toBeTruthy()
  })

  it('explains a non-swarm conversation instead of fabricating a formation', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null, updatedAt: undefined, source: undefined,
    }))} variant="sidebar" />)
    expect(await screen.findByRole('heading', { name: '当前会话不是蜂群模式' })).toBeTruthy()
    expect(screen.getByText(/只有以 swarm \/ swarm-pro 创建的会话/)).toBeTruthy()
    expect(screen.queryByText(/轻量|swarm-lite/)).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()
    // The degraded state keeps the brand eyebrow, zh-CN language and QP scale.
    expect(screen.getByText(EYEBROW)).toBeTruthy()
    expect(mainOf(container).getAttribute('lang')).toBe('zh-CN')
    expectTypeScale(mainOf(container))
    expectQuietPrecision(mainOf(container))
  })

  it('shows the available directions and the switch hint when none is chosen', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: null, source: 'tool' }))} variant="sidebar" />)
    expect(await screen.findByRole('heading', { name: '尚未选择方向' })).toBeTruthy()
    expect(screen.getByText(EYEBROW)).toBeTruthy()
    expect(screen.getByText(/主理人选择 · /)).toBeTruthy()
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('Independent · independent')).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')).toBeTruthy()
    expect(screen.getByText(/主理人可调用/).textContent).toContain('swarm_form')
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()
    expect(screen.queryByText('运行明细：Token 构成 / 舰队时间线')).toBeNull()
    expectTypeScale(mainOf(container))
    expectNoHorizontalScroll(mainOf(container))
  })

  it('shows the forced pro verification requirement', async () => {
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO }))}
      variant="sidebar"
    />)
    expect(await screen.findByText('模式验收：强制独立验收 + 反方')).toBeTruthy()
  })

  it('shows the error with role=alert and recovers through retry', async () => {
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1
        ? { ok: false, code: 'remote', error: 'boom' }
        : ok(fullSnapshot())
    })
    render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('读取编队失败：boom')
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByRole('heading', { level: 1, name: '架构 → 并行实现 → 集成 → 验收' })).toBeTruthy()
  })
})

// ===========================================================================
// Sidebar — execution aggregate (old Host, no seatRuntime and with projections)
// ===========================================================================

describe('FormationPanel sidebar — execution aggregate', () => {
  it('renders counts, capacity row, binding dots, bound seats and per-seat bindings when the catalog is ok (old Host, no seatRuntime)', async () => {
    const assignments: SeatAssignment[] = [
      bind(seatOf(build, '实现 A'), '实现甲', 'name'),
      bind(seatOf(build, '实现 B'), '实现乙', 'tool'),
      // An unmatched seat id must never leak its agent name or count toward 已归位.
      bind('review-logic', '漏出名字', 'name'),
    ]
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 4,
        subagentRunning: 2,
        runtimeCapacity: { running: 2, limit: 8 },
        seatAssignments: assignments,
        runtimeCatalog: 'ok',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="sidebar"
    />)

    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    const execDetails = exec.closest('details') as HTMLDetailsElement
    expect(execDetails.getAttribute('data-execution-details')).toBe('true')
    expect(execDetails.hasAttribute('open')).toBe(false) // old aggregate folds by default
    expect(within(exec).getByText('执行态（只读聚合）')).toBeTruthy()
    expect(within(exec).getByText('官方目录 + 会话投影（只读）')).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已派：4；含下级/已结束' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '运行中：2；当前运行中的子代理' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '占用/上限：2/8；Host 并发容量' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已归位：2/5；已绑定模板席 / 5 个模板席（额外派员不入表）' })).toBeTruthy()
    expect(within(exec).getByText(/观察时间：/)).toBeTruthy()
    expect(within(exec).getByText('本区仅列已归位席的公开投影；未归位/机动成员（含名称）见上方「编队总览」（只读、无 Stop/控制）；完整实时成员与活动看官方「子智能体」分栏。')).toBeTruthy()
    // no progress/completion/percentage or names inside the aggregate when no seatRuntime exists
    expect(within(exec).queryByText(/%/)).toBeNull()
    expect(within(exec).queryByText(/实现甲|实现乙|漏出名字/)).toBeNull()
    expect(within(exec).queryByText(/子代理目录不可用/)).toBeNull()
    expect(within(exec).queryByText(/目录部分可读/)).toBeNull()
    // old Host: no seat cards or timeline, but capacity + binding dots are derived from old fields
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).toBeNull()
    expect(within(exec).queryByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeNull()
    const cap = chart(exec, 'capacity-row')
    expect(cap.getAttribute('aria-label')).toBe('Host 并发容量：2/8；运行中 2')
    expect(within(cap).getByText('Host 并发容量')).toBeTruthy()
    expect(within(cap).getByText('2/8')).toBeTruthy()
    expect(within(cap).getByText('运行中 2')).toBeTruthy()
    expect(cap.querySelector('[data-capacity-bar="true"]')).not.toBeNull()
    expect(cap.querySelector('[data-running-dot="green"]')).not.toBeNull()
    const dots = chart(exec, 'seat-dots')
    expect(within(dots).getByText('归位')).toBeTruthy()
    expect(within(dots).getByText('2/5')).toBeTruthy()
    expect(dots.querySelectorAll('[data-seat-dot]')).toHaveLength(5)
    expect(dots.querySelectorAll('[data-seat-dot][data-bound="true"]')).toHaveLength(2)
    const dotsImg = within(dots).getByRole('img', { name: /归位点阵：2\/5/ })
    expect(dotsImg.getAttribute('aria-label')).toContain('build-impl-a 已归位')
    expect(dotsImg.getAttribute('aria-label')).toContain('build-arch 未归位')
    expect(dotsImg.getAttribute('aria-label')).not.toContain('实现甲')

    // bindings appear next to the matching seats only, with a named/tool source label
    const planDetails = detailsOf(mainOf(container), 'data-plan-details')
    const graph = within(planDetails).getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流/ })
    expect(within(graph).getByText('已归位 · 实现甲')).toBeTruthy()
    expect(within(graph).getByText('已归位 · 实现乙')).toBeTruthy()
    expect(within(graph).getByText('命名归位')).toBeTruthy()
    expect(within(graph).getByText('登记归位')).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(3)
    expect(within(graph).queryByText(/漏出名字/)).toBeNull()
    expect(within(graph).getByText('已归位 · 实现甲').closest('[data-seat]')?.getAttribute('data-seat')).toBe(seatOf(build, '实现 A'))
    expect(within(graph).getByText('已归位 · 实现乙').closest('[data-seat]')?.getAttribute('data-seat')).toBe(seatOf(build, '实现 B'))
    expect(stageSvg.getAttribute('aria-label')).toContain('已归位 · 实现甲，命名归位')
    expect(stageSvg.getAttribute('aria-label')).toContain('已归位 · 实现乙，登记归位')
    expect(stageSvg.getAttribute('aria-label')).not.toContain('漏出名字')
    // the old plan-only rows remain, and the aggregate never replaces them
    expect(screen.getByRole('region', { name: '计划与约束' }).textContent).toContain('模板岗位 5')
    // no horizontal scroller in the narrow sidebar
    expectNoHorizontalScroll(mainOf(container))
  })

  it('shows the unavailable notice and never displays 0 when the catalog is unavailable', async () => {
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 0,
        subagentRunning: 0,
        runtimeCapacity: { running: 0, limit: 8 },
        seatAssignments: [],
        seatRuntime: [],
        runtimeCatalog: 'unavailable',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="sidebar"
    />)

    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(exec).getByText('子代理目录不可用，仅显示计划编队（不显示 0）。')).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已派：—；含下级/已结束' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '运行中：—；当前运行中的子代理' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '占用/上限：—；Host 并发容量' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已归位：—；已绑定模板席 / 5 个模板席（额外派员不入表）' })).toBeTruthy()
    expect(within(exec).queryByText('0')).toBeNull()
    expect(within(exec).queryByText('0/8')).toBeNull()
    expect(within(exec).queryByText('0/5')).toBeNull()
    expect(within(exec).queryByText(/目录部分可读/)).toBeNull()
    // no cards/timeline/empty-binding message; capacity + dots both show —
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).toBeNull()
    expect(within(exec).queryByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeNull()
    expect(within(exec).queryByText('尚无已归位席位')).toBeNull()
    const cap = chart(exec, 'capacity-row')
    expect(cap.getAttribute('aria-label')).toBe('Host 并发容量：—；运行中 —（子代理目录不可用）')
    expect(cap.querySelector('[data-capacity-bar="true"]')).toBeNull()
    expect(cap.querySelector('[data-running-dot="green"]')).toBeNull()
    const dots = chart(exec, 'seat-dots')
    expect(within(dots).getByText('归位')).toBeTruthy()
    expect(dots.querySelectorAll('[data-seat-dot]')).toHaveLength(0)
    expect(dots.textContent).toContain('—')
    expect(dots.textContent).not.toContain('0')
    // plan seats still show 未归位; no binding is fabricated
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).getAllByText('未归位')).toHaveLength(5)
    expect(within(graph).queryByText(/已归位/)).toBeNull()
  })

  it('shows the partial-catalog notice and renders best-effort counts with one bound seat', async () => {
    const assignments: SeatAssignment[] = [bind(seatOf(build, '架构 / 接口'), '架构甲', 'name')]
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 3,
        subagentRunning: 1,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: assignments,
        runtimeCatalog: 'partial',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="sidebar"
    />)

    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(exec).getByText('目录部分可读（部分分支不可读），计数可能偏小。')).toBeTruthy()
    expect(within(exec).queryByText(/子代理目录不可用/)).toBeNull()
    expect(within(exec).getByRole('listitem', { name: '已派：3；含下级/已结束' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '运行中：1；当前运行中的子代理' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '占用/上限：1/8；Host 并发容量' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已归位：1/5；已绑定模板席 / 5 个模板席（额外派员不入表）' })).toBeTruthy()
    expect(within(chart(exec, 'capacity-row')).getByText('1/8')).toBeTruthy()
    expect(within(chart(exec, 'seat-dots')).getByText('1/5')).toBeTruthy()
    // old Host (no seatRuntime): no cards/timeline even on partial
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).toBeNull()
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).getByText('已归位 · 架构甲')).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(4)
  })

  it('renders execution cards and timeline for matched seats, in role order, with state/token/activity/model/inherited data', async () => {
    const arch = seatOf(build, '架构 / 接口')
    const implA = seatOf(build, '实现 A')
    const implB = seatOf(build, '实现 B')
    const assignments: SeatAssignment[] = [
      bind(implA, '实现甲', 'name'),
      bind(implB, '实现乙', 'tool'),
      bind(arch, '架构甲', 'name'),
    ]
    const seatRuntime: SeatRuntime[] = [
      // intentionally out of role order: cards/timeline must follow direction role order
      seatRuntimeOf(implA, '实现甲', {
        running: true,
        live: true,
        tokens: 12_345,
        steps: 7,
        turns: 3,
        activeSince: T0 + 60_000,
        createdAt: T0,
        model: 'deepseek-chat',
        provider: 'deepseek',
        effort: 'high',
        inherited: true,
        inheritedEventCount: 4,
        timelineEnd: T0 + 300_000,
      }),
      seatRuntimeOf(implB, '实现乙', {
        running: false,
        live: true,
        tokens: 3_000,
        steps: 0,
        turns: 0,
        lastTurnEndedAt: T0 + 120_000,
        lastTurnCompleted: true,
        createdAt: T0 - 60_000,
        model: 'gpt-x',
        provider: 'openai',
        effort: 'medium',
        inherited: false,
        timelineEnd: T0 + 120_000,
      }),
      // unknown live/tokens/etc → every projection field shows —, never 0
      seatRuntimeOf(arch, '架构甲', {}),
    ]
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 4,
        subagentRunning: 2,
        runtimeCapacity: { running: 2, limit: 8 },
        seatAssignments: assignments,
        seatRuntime,
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)

    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    const cards = [...exec.querySelectorAll<HTMLElement>('[data-chart="seat-card"]')]
    expect(cards.map((card) => card.getAttribute('data-seat'))).toEqual([arch, implA, implB])
    expect(cards.map((card) => card.getAttribute('data-state'))).toEqual(['unknown', 'running', 'idle'])

    const [archCard, implACard, implBCard] = cards as [HTMLElement, HTMLElement, HTMLElement]
    // running card
    expect(implACard.textContent).toContain('运行中')
    expect(implACard.textContent).toContain('实现 A')
    expect(implACard.textContent).toContain('已归位 · 实现甲')
    expect(implACard.textContent).toContain('命名归位')
    expect(implACard.textContent).toContain('继承上下文')
    expect(implACard.textContent).toContain('12.3k')
    expect(implACard.textContent).toContain('3 回合 · 7 步')
    expect(implACard.textContent).toContain(`本轮开始 ${formatClock(T0 + 60_000)}`)
    expect(implACard.textContent).not.toContain('最近回合结束')
    expect(implACard.textContent).toContain('deepseek/deepseek-chat · high')
    expect(implACard.textContent).not.toContain('完成')
    expect(implACard.querySelector('[data-state-shape="solid"]')).not.toBeNull()
    expect(implACard.querySelector('[data-token-bar="true"]')).not.toBeNull()
    const tokenAria = implACard.querySelector('[role="img"]')?.getAttribute('aria-label') ?? ''
    expect(tokenAria).toBe('Token 用量 · build-impl-a：精确 12345（12.3k）；相对已归位席最大值 12345')
    expect(implACard.getAttribute('aria-label')).toContain('运行中')
    expect(implACard.querySelector('[data-badge="inherited"]')?.getAttribute('aria-label')).toBe('继承上下文：token、回合与步数含继承历史')

    // idle (known live, not running) card: hollow ring, last-turn activity, 0 is real and shown
    expect(implBCard.textContent).toContain('未运行')
    expect(implBCard.textContent).toContain('登记归位')
    expect(implBCard.textContent).not.toContain('继承上下文')
    expect(implBCard.textContent).toContain('3k')
    expect(implBCard.textContent).toContain('0 回合 · 0 步')
    expect(implBCard.textContent).toContain(`最近回合结束 ${formatClock(T0 + 120_000)}`)
    expect(implBCard.textContent).toContain('openai/gpt-x · medium')
    expect(implBCard.querySelector('[data-state-shape="ring"]')).not.toBeNull()
    expect(implBCard.querySelector('[data-badge="inherited"]')).toBeNull()
    expect(implBCard.querySelector('[data-token-bar="true"]')).not.toBeNull()

    // unknown card: dashed ring, all — , never a fabricated 0
    expect(archCard.textContent).toContain('状态未知')
    expect(archCard.textContent).toContain('已归位 · 架构甲')
    expect(archCard.textContent).toContain('— 回合 · — 步')
    expect(archCard.textContent).toContain('当前/下一模型 —')
    expect(archCard.querySelector('[data-state-shape="dashed-ring"]')).not.toBeNull()
    expect(archCard.querySelector('[data-token-bar="true"]')).toBeNull()
    expect(archCard.querySelector('[data-token-value="true"]')?.textContent).toBe('—')
    expect(archCard.querySelector('[data-activity="none"]')?.textContent).toBe('—')
    expect(archCard.textContent).not.toContain('0 回合')
    expect(implACard.querySelector('[data-token-value="true"]')?.textContent).toBe('12.3k')
    expect(implBCard.querySelector('[data-token-value="true"]')?.textContent).toBe('3k')

    // projection footnote appears when a displayed field is missing
    expect(within(exec).getByText('会话投影缺失的字段显示 —，不代表 0')).toBeTruthy()

    // timeline: role order, running extends to observedAt, ended stops at lastTurnEndedAt,
    // unknown/missing createdAt is not drawn and explained
    const timeline = chart(exec, 'dispatch-timeline')
    const rows = [...timeline.querySelectorAll<HTMLElement>('[data-chart="timeline-row"]')]
    expect(rows.map((row) => row.getAttribute('data-seat'))).toEqual([implA, implB])
    expect(rows.map((row) => row.getAttribute('data-kind'))).toEqual(['running', 'ended'])
    expect(rows[0]?.getAttribute('aria-label')).toContain(`起点 ${formatClock(T0)} → 观察 ${formatClock(T0 + 300_000)}`)
    expect(rows[0]?.querySelector('[data-timeline-end="running"]')).not.toBeNull()
    expect(rows[1]?.getAttribute('aria-label')).toContain(`起点 ${formatClock(T0 - 60_000)} → ${formatClock(T0 + 120_000)}`)
    expect(rows[1]?.querySelector('[data-timeline-end="ended"]')).not.toBeNull()
    expect(rows.every((row) => row.querySelector('[data-timeline-start="true"]') !== null)).toBe(true)
    expect(within(timeline).getByText('部分席位缺少目录创建时间，未绘制其时间线：架构 / 接口。')).toBeTruthy()
    expect(within(timeline).getByText(TIMELINE_CAPTION)).toBeTruthy()
    expect(within(exec).queryByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeNull()
    expect(exec.textContent).not.toContain('漏出名字')
    expectTypeScale(mainOf(container))
    expectNoHorizontalScroll(mainOf(container))
  })

  it('draws a start-only row when an ended seat has no end time, and shows a note instead of bars when observedAt or createdAt is missing', async () => {
    const implA = seatOf(build, '实现 A')
    const base = {
      direction: build,
      subagentCount: 2,
      subagentRunning: 0,
      runtimeCapacity: { running: 0, limit: 8 },
      seatAssignments: [bind(implA, '实现甲')],
      runtimeCatalog: 'ok' as const,
      runtimeObservedAt: OBSERVED,
    }
    const { unmount } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        ...base,
        seatRuntime: [seatRuntimeOf(implA, '实现甲', { running: false, live: false, createdAt: T0 })],
      }))}
      variant="sidebar"
    />)
    let exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    let row = chart(exec, 'dispatch-timeline').querySelector<HTMLElement>('[data-chart="timeline-row"]') as HTMLElement
    expect(row.getAttribute('data-kind')).toBe('start')
    expect(row.querySelector('[data-timeline-start="true"]')).not.toBeNull()
    expect(row.querySelector('[data-timeline-end]')).toBeNull()
    expect(row.querySelector('[data-timeline-bar="true"]')).toBeNull()
    expect(row.textContent).toContain(`起点 ${formatClock(T0)}（无结束时间，仅画起点）`)
    expect(within(exec).getByText(TIMELINE_CAPTION)).toBeTruthy()
    unmount()

    // observedAt missing: no bars, explicit note; never the current clock
    const noObserved = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        ...base,
        runtimeObservedAt: null,
        seatRuntime: [seatRuntimeOf(implA, '实现甲', { running: true, live: true, createdAt: T0, activeSince: T0 + 1000 })],
      }))}
      variant="sidebar"
    />)
    exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    const noObservedTimeline = chart(exec, 'dispatch-timeline')
    expect(noObservedTimeline.querySelectorAll('[data-chart="timeline-row"]')).toHaveLength(0)
    expect(within(noObservedTimeline).getByText('观察时间缺失，时间线不绘制（不使用当前时间代替）。')).toBeTruthy()
    expect(within(noObservedTimeline).getByText(TIMELINE_CAPTION)).toBeTruthy()
    expect(within(exec).getByText(`本轮开始 ${formatClock(T0 + 1000)}`)).toBeTruthy()
    noObserved.unmount()

    // createdAt missing: no bars, explicit note
    const noCreated = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        ...base,
        seatRuntime: [seatRuntimeOf(implA, '实现甲', { running: false, live: true, lastTurnEndedAt: T0 + 30_000 })],
      }))}
      variant="sidebar"
    />)
    exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    const noCreatedTimeline = chart(exec, 'dispatch-timeline')
    expect(noCreatedTimeline.querySelectorAll('[data-chart="timeline-row"]')).toHaveLength(0)
    expect(within(noCreatedTimeline).getByText('缺少目录创建时间，时间线不绘制。')).toBeTruthy()
    expect(within(noCreatedTimeline).getByText(TIMELINE_CAPTION)).toBeTruthy()
    noCreated.unmount()
  })

  it('honours partial catalogs and missing projections with cards and a footnote, without fabricating 0', async () => {
    const implA = seatOf(build, '实现 A')
    const arch = seatOf(build, '架构 / 接口')
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 2,
        subagentRunning: 1,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: [bind(implA, '实现甲', 'name'), bind(arch, '架构甲', 'name')],
        seatRuntime: [
          seatRuntimeOf(implA, '实现甲', {
            running: true,
            live: true,
            tokens: null,
            steps: null,
            turns: null,
            activeSince: T0,
            createdAt: T0,
            model: null,
            provider: null,
            effort: null,
          }),
          // no matching projection entry for 架构甲 → no card for it, no leaked name from a runtime entry
        ],
        runtimeCatalog: 'partial',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)
    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(exec).getByText('目录部分可读（部分分支不可读），计数可能偏小。')).toBeTruthy()
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(1)
    const card = chart(exec, 'seat-card')
    expect(card.getAttribute('data-seat')).toBe(implA)
    expect(card.textContent).toContain('运行中')
    expect(card.textContent).toContain('— 回合 · — 步')
    expect(card.textContent).toContain('Token')
    expect(card.querySelector('[data-token-bar="true"]')).toBeNull()
    expect(card.querySelector('[data-token-value="true"]')?.textContent).toBe('—')
    expect(card.textContent).not.toContain('0 回合')
    expect(within(exec).getByText('会话投影缺失的字段显示 —，不代表 0')).toBeTruthy()
    // timeline draws the one seat with createdAt; the other bound seat has no projection entry
    const timeline = chart(exec, 'dispatch-timeline')
    expect(timeline.querySelectorAll('[data-chart="timeline-row"]')).toHaveLength(1)
    expect(timeline.querySelector<HTMLElement>('[data-chart="timeline-row"]')?.getAttribute('data-seat')).toBe(implA)
  })

  it('shows the empty-binding message for an ok catalog with no bound seats, and never leaks unbound names', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 0,
        subagentRunning: 0,
        runtimeCapacity: { running: 0, limit: 8 },
        seatAssignments: [],
        seatRuntime: [],
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)
    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(exec).getByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeTruthy()
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).toBeNull()
    expect(within(chart(exec, 'seat-dots')).getByText('0/5')).toBeTruthy()
    expect(within(exec).getByText('本区仅列已归位席的公开投影；未归位/机动成员（含名称）见上方「编队总览」（只读、无 Stop/控制）；完整实时成员与活动看官方「子智能体」分栏。')).toBeTruthy()
    expect(within(exec).queryByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeTruthy()
    expectNoHorizontalScroll(mainOf(container))
  })

  it('shows a note and no 0 when the agents service is unavailable (subagentRunning null)', async () => {
    const implA = seatOf(build, '实现 A')
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 1,
        subagentRunning: null,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: [bind(implA, '实现甲')],
        seatRuntime: [seatRuntimeOf(implA, '实现甲', { running: null, live: null, createdAt: T0, tokens: 10, steps: 1, turns: 1, model: 'm', provider: 'p', effort: 'low' })],
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)
    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(exec).getByRole('listitem', { name: '运行中：—；当前运行中的子代理' })).toBeTruthy()
    const cap = chart(exec, 'capacity-row')
    expect(within(cap).getByText('运行中 —')).toBeTruthy()
    expect(cap.querySelector('[data-running-dot="green"]')).toBeNull()
    expect(within(exec).getByText('子代理状态不可用：运行中未知，显示 —（不代表 0）。')).toBeTruthy()
    expect(within(exec).queryByText('运行中 0')).toBeNull()
  })

  it('drops stale seatRuntime entries from another direction and mismatched agentIds instead of leaking names', async () => {
    const reviewSeat = seatOf(review, '逻辑 / 兼容')
    const assignments: SeatAssignment[] = [
      // stale build seat under the review direction → ignored everywhere
      bind(seatOf(build, '实现 A'), '泄漏实现甲', 'name'),
      // seatId matches a review seat, but its runtime agentId does not match the binding → no card/name
      { seatId: reviewSeat, agentId: 'agent-review-logic', agentName: '正确绑定名', source: 'name', boundAt: '2026-12-30T02:00:00.000Z' },
    ]
    const seatRuntime: SeatRuntime[] = [
      seatRuntimeOf(seatOf(build, '实现 A'), '泄漏实现甲', { running: true, live: true, createdAt: T0 }),
      { ...seatRuntimeOf(reviewSeat, '错误投影名', { running: true, live: true, createdAt: T0 }), agentId: 'agent-other' },
    ]
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: review,
        subagentCount: 2,
        subagentRunning: 2,
        runtimeCapacity: { running: 2, limit: 8 },
        seatAssignments: assignments,
        seatRuntime,
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)
    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
    expect(exec.querySelector('[data-chart="dispatch-timeline"]')).toBeNull()
    expect(within(exec).getByText('已归位席暂无匹配的执行数据（显示 —）；本区不列未归位成员（见上方「编队总览」）。')).toBeTruthy()
    expect(screen.queryByText(/泄漏实现甲|错误投影名/)).toBeNull()
    // the stale build seat is not even counted as bound for review; the review-typed binding is
    expect(within(exec).getByRole('listitem', { name: '已归位：1/5；已绑定模板席 / 5 个模板席（额外派员不入表）' })).toBeTruthy()
    // graph shows the review-typed binding (bound by seatId) but never the stale/leaked names
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).getByText('已归位 · 正确绑定名')).toBeTruthy()
    expect(within(graph).queryByText(/泄漏实现甲|错误投影名/)).toBeNull()
  })

  it('renders no execution block for a pre-M2 snapshot (no runtime fields)', async () => {
    const legacy = snapshot({ direction: build, subagentCount: null })
    const { container, unmount } = render(<FormationPanel sessionId="s1" formation={async () => ok(legacy)} variant="sidebar" />)
    await screen.findByText(EYEBROW)
    expect(screen.getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(container.querySelector('details[data-execution-details]')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
    expect(screen.queryByText('占用/上限')).toBeNull()
    expect(screen.queryByText('观察时间：')).toBeNull()
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).queryByText(/已归位/)).toBeNull()
    expect(within(graph).getAllByText('未归位')).toHaveLength(5)
    unmount()

    // Explicit null/empty runtime markers are still an empty aggregate: no block, no 0.
    const emptyRuntime = snapshot({
      direction: build,
      subagentCount: null,
      subagentRunning: null,
      runtimeCapacity: null,
      seatAssignments: [],
      seatRuntime: [],
      runtimeCatalog: null,
      runtimeObservedAt: null,
    })
    render(<FormationPanel sessionId="s1" formation={async () => ok(emptyRuntime)} variant="sidebar" />)
    await screen.findByText(EYEBROW)
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
    expect(screen.queryByText('观察时间：')).toBeNull()
  })
})

// ===========================================================================
// Aside — compact session card
// ===========================================================================

describe('FormationPanel aside — compact session card', () => {
  it('renders the compact card: baseline + brand, solid CTA, meta, 20px title, facts, rail, cost/receipt rows, 还差 and footer', async () => {
    const openSidebar = vi.fn()
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="aside"
      openSidebar={openSidebar}
    />)
    expect(await screen.findByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
    const root = mainOf(container)
    expect(root.getAttribute('lang')).toBe('zh-CN')
    expect(root.getAttribute('data-variant')).toBe('aside')
    const card = root.querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    expect(card).not.toBeNull()

    // baseline + mark + brand 蜂群编队 (16/600), no dark mini hero / old version string.
    expect(card.querySelector('[data-aside-rule="true"]')).not.toBeNull()
    const brand = card.querySelector<HTMLElement>('[data-aside-brand="true"]') as HTMLElement
    expect(brand.textContent).toBe('蜂群编队')
    expect(brand.style.fontSize).toBe('16px')
    expect(brand.style.fontWeight).toBe('600')
    expect(brand.querySelector('svg')).not.toBeNull()
    expect(card.textContent).not.toMatch(/SWARM|v0\.9/)

    // CTA: top row, right side, solid accent + onAccent, 13/600, radius 8, accessible name 打开编队.
    const cta = screen.getByRole('button', { name: '打开编队' })
    expect(cta.getAttribute('data-aside-open')).toBe('true')
    expect(cta.closest('[data-aside-top]')).not.toBeNull()
    expect(cta.style.background).toContain('var(--sw-accent')
    expect(cta.style.color).toContain('var(--sw-on-accent')
    expect(cta.style.fontSize).toBe('13px')
    expect(cta.style.fontWeight).toBe('600')
    expect(cta.style.borderRadius).toBe('8px')
    expect(cta.style.minHeight).toBe('34px')
    expect(cta.getAttribute('style') ?? '').not.toMatch(/gradient|shadow/)
    expect(brand.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(cta).queryByText('→')).not.toBeNull() // decorative arrow is aria-hidden

    // meta: direction 13/600 + build mono 12 + mode 12 + observation time from runtimeObservedAt.
    const meta = card.querySelector<HTMLElement>('[data-aside-meta="true"]') as HTMLElement
    const directionEl = meta.querySelector<HTMLElement>('[data-aside-direction]') as HTMLElement
    expect(directionEl.textContent).toBe('工程交付')
    expect(directionEl.style.fontSize).toBe('13px')
    expect(directionEl.style.fontWeight).toBe('600')
    const buildEl = meta.querySelector<HTMLElement>('[data-aside-build]') as HTMLElement
    expect(buildEl.textContent).toBe('build')
    expect(buildEl.style.fontSize).toBe('12px')
    expect(buildEl.style.fontFamily).toContain('--ds-font-family-code')
    expect(meta.querySelector('[data-aside-mode]')?.textContent).toBe('· 蜂群 · 专业模式')
    expect(meta.querySelector('[data-aside-observed]')?.textContent).toBe(`观察 ${observedLabel(OBSERVED)}`)
    expect(meta.querySelector('[data-aside-observed]')?.getAttribute('data-aside-observed-state')).toBe('true')
    expect(meta.getAttribute('title')).toContain('用户选择')

    // 20/1.3/600 formation title.
    const title = card.querySelector<HTMLElement>('[data-aside-title="true"]') as HTMLElement
    expect(title.textContent).toBe('架构 → 并行实现 → 集成 → 验收')
    expect(title.style.fontSize).toBe('20px')
    expect(title.style.fontWeight).toBe('600')
    expect(title.style.lineHeight).toBe('1.3')

    // facts: green ONLY for running; bound is ink; numeric values are 13/600 mono.
    const running = card.querySelector<HTMLElement>('[data-aside-fact="running"]') as HTMLElement
    expect(running.getAttribute('data-running-tone')).toBe('running')
    expect(running.textContent).toContain('1')
    expect(running.textContent).toContain('运行中')
    expect(running.textContent).toContain('（1 未知）')
    expect(running.style.color).toContain('var(--sw-green-ink')
    const runningDot = running.querySelector<HTMLElement>('span[aria-hidden="true"]') as HTMLElement
    expect(runningDot.style.background).toContain('var(--sw-green')
    const runningNumber = [...running.querySelectorAll<HTMLElement>('span')].find((span) => span.textContent === '1') as HTMLElement
    expect(runningNumber.style.fontSize).toBe('13px')
    expect(runningNumber.style.fontWeight).toBe('600')
    expect(runningNumber.style.fontFamily).toContain('--ds-font-family-code')
    const bound = card.querySelector<HTMLElement>('[data-aside-fact="bound"]') as HTMLElement
    expect(bound.textContent).toContain('已归位')
    expect(bound.textContent).toContain('2/5')
    expect(bound.style.color).not.toContain('--sw-green')
    const boundNumber = bound.querySelector('strong') as HTMLElement
    expect(boundNumber.style.fontSize).toBe('13px')
    expect(boundNumber.style.fontWeight).toBe('600')
    expect(boundNumber.style.color).toContain('var(--sw-ink')

    // MiniFormationGraph is a pure stage rail: no dark hero, no KPI list, no member chips, no legend.
    const mini = chart(card, 'mini-formation')
    expect(mini.getAttribute('data-execution')).toBe('live')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelector('[data-mini-kpis]')).toBeNull()
    expect(mini.querySelector('[data-mini-legend]')).toBeNull()
    expect(mini.querySelector('[data-mini-hero]')).toBeNull()
    expect(mini.querySelector('[data-mini-member]')).toBeNull()
    expect(within(mini).getByRole('img', { name: /迷你编队图/ }).getAttribute('aria-label')).toContain('4 阶段 / 5 个席位')

    // CostMiniRow: total + cache + concurrency + 非计费 (exactly once in the card).
    const costMini = chart(card, 'cost-mini')
    expect(costMini.getAttribute('data-cost-total')).toBe('7k')
    expect(costMini.getAttribute('data-cost-cache')).toBe('28.6%')
    expect(costMini.getAttribute('data-cost-capacity')).toBe('1/8')
    expect(costMini.textContent).toContain('总 Token')
    expect(costMini.textContent).toContain('7k')
    expect(costMini.textContent).toContain('缓存读')
    expect(costMini.textContent).toContain('28.6%')
    expect(costMini.textContent).toContain('并发')
    expect(costMini.textContent).toContain('1/8')
    expect(costMini.textContent).toContain('非计费')
    expect(costMini.textContent).not.toContain('预算')
    expect(card.querySelector('[data-aside-cost="true"]')).not.toBeNull()

    // ReceiptMiniRow: three-state glyph + text + segments (ink/amber/red) for a partial receipt.
    const receiptMini = chart(card, 'receipt-mini')
    expect(receiptMini.getAttribute('data-receipt-state')).toBe('present')
    expect(receiptMini.getAttribute('data-receipt-status')).toBe('partial')
    expect(receiptMini.textContent).toContain('回执 部分覆盖 1/3')
    const glyph = receiptMini.querySelector<SVGElement>('[data-receipt-glyph]') as SVGElement
    expect(glyph.getAttribute('data-receipt-glyph')).toBe('partial')
    expect(glyph.getAttribute('data-receipt-glyph-role')).toBe('mini')
    const segments = [...receiptMini.querySelectorAll<HTMLElement>('[data-receipt-mini-segment]')]
    expect(segments.map((segment) => segment.getAttribute('data-receipt-mini-segment'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(segments[0]?.style.background).toContain('var(--sw-ink')
    expect(segments[1]?.style.background).toContain('var(--sw-amber')
    expect(segments[2]?.style.background).toContain('var(--sw-red')
    expect(receiptMini.textContent).not.toContain('非自动验收')
    expect(receiptMini.textContent).not.toContain('主理人自报')

    // 还差: receipt-aligned — gaps (2 未验证) + non-covered items (partial AC-2 + uncovered AC-3
    // = 2 验收未完全覆盖) = 4 remaining, expressed as a compact count + breakdown so the row
    // stays one line at 300–360px (item names stay in the hero and receipt card).
    const next = card.querySelector<HTMLElement>('[data-aside-next="true"]') as HTMLElement
    expect(next.getAttribute('data-aside-next-tone')).toBe('amber')
    const nextText = next.textContent ?? ''
    expect(nextText).toContain('还差')
    expect(nextText).toContain('4 项（2 项未验证 · 2 项验收未完全覆盖）')
    expect(next.querySelector('[data-aside-next-label]')?.textContent).toContain('还差')

    // footer: self-report badge EXACTLY once + observation/read-only; no 非计费/非自动验收 in next.
    const foot = card.querySelector<HTMLElement>('[data-aside-foot="true"]') as HTMLElement
    expect(foot.querySelector('[data-aside-self-report]')?.textContent).toBe(SELF_REPORT_BADGE)
    expect(foot.querySelector('[data-aside-readonly]')?.textContent).toBe('只读快照')
    const visible = visibleText(card)
    expect(visible.split('非自动验收').length - 1).toBe(1)
    expect(visible.split('非计费').length - 1).toBe(1)
    expect(nextText).not.toContain('非计费')
    expect(nextText).not.toContain('非自动验收')
    expect(nextText).not.toContain('旧 Host')
    // Observation time and CTA are not dropped for height; the card carries no old controls.
    expect(visible).toContain(`观察 ${observedLabel(OBSERVED)}`)
    expect(visible).toContain('打开编队')
    expect(card.querySelector('[data-chips]')).toBeNull()
    expect(card.querySelector('[data-aside-budget-row]')).toBeNull()
    expect(card.querySelector('[data-aside-hint]')).toBeNull()
    expect(card.querySelector('[data-chart="exec-mini"]')).toBeNull()
    expect(visible).not.toMatch(/预算 \d|复杂 \d|上限 \d|关键闸门|验收：/)
    // The aside never duplicates the full plan: no table, no plan sections, no unbound names visible.
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    // The stage rail names stages/states (incl. 未归位) but never leaks unbound agent names.
    expect(visible).not.toMatch(/实现甲|实现乙|机动分析/)
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()

    // Compact typography subset {12,13,16,20}, no letter-spacing, no gradient/shadow/999.
    expectTypeScale(card)
    expectQuietPrecision(card)
    expectNoHorizontalScroll(root)

    fireEvent.click(cta)
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('uses ink — never green — for a fully covered receipt, and green only for running', async () => {
    // Idle membership + fully covered receipt: no green may remain anywhere in the card.
    const snapshotCovered = costSnapshot({ agentNodes: idleNodes, receipt: coveredReceipt })
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshotCovered)}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    const card = mainOf(container).querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    const running = card.querySelector<HTMLElement>('[data-aside-fact="running"]') as HTMLElement
    expect(running.getAttribute('data-running-tone')).toBe('zero')
    expect(running.textContent).toContain('0')
    expect(running.textContent).toContain('运行中')
    expect(running.style.color).not.toContain('--sw-green')
    expect(running.querySelector<HTMLElement>('span[aria-hidden="true"]')?.style.background ?? '').not.toContain('--sw-green')

    const receiptMini = chart(card, 'receipt-mini')
    expect(receiptMini.getAttribute('data-receipt-status')).toBe('covered')
    expect(receiptMini.textContent).toContain('回执 已覆盖 2/2')
    expect(receiptMini.querySelector('[data-receipt-glyph]')?.getAttribute('data-receipt-glyph')).toBe('covered')
    expect(receiptMini.querySelector<SVGElement>('[data-receipt-glyph]')?.style.color).toContain('var(--sw-ink')
    // All covered: the "还差" marker is ink (not amber, not green), and no claim of automatic pass.
    const next = card.querySelector<HTMLElement>('[data-aside-next="true"]') as HTMLElement
    expect(next.getAttribute('data-aside-next-tone')).toBe('ink')
    expect(next.textContent).toContain('回执已覆盖全部验收项')
    expect(next.textContent).toContain('独立验证与未验证项仍以回执为准')
    expect(next.querySelector<HTMLElement>('span[aria-hidden="true"]')?.style.background).toContain('var(--sw-ink')
    // Nothing in the card is painted green when nobody is running and nothing is "passed".
    for (const element of card.querySelectorAll<HTMLElement>('[style]')) {
      expect(element.getAttribute('style') ?? '', 'green should be reserved for running').not.toContain('--sw-green')
    }
    // Full coverage must not read as an automatic pass: the footer badge still says 非自动验收.
    expect(visibleText(card)).toContain(SELF_REPORT_BADGE)
  })

  it('marks uncovered and empty receipts honestly (three states, no fabricated coverage)', async () => {
    // Uncovered: red glyph/text + amber pending marker, all uncovered items counted in 还差.
    const uncovered = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(costSnapshot({ receipt: uncoveredReceipt }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    let card = mainOf(uncovered.container).querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    let receiptMini = chart(card, 'receipt-mini')
    expect(receiptMini.getAttribute('data-receipt-status')).toBe('uncovered')
    expect(receiptMini.textContent).toContain('回执 未覆盖 2/2')
    expect(receiptMini.querySelector<SVGElement>('[data-receipt-glyph]')?.style.color).toContain('var(--sw-red')
    let next = card.querySelector<HTMLElement>('[data-aside-next="true"]') as HTMLElement
    expect(next.getAttribute('data-aside-next-tone')).toBe('amber')
    // gaps + both uncovered items = 3 remaining: 1 未验证 + 2 验收未完全覆盖.
    expect(next.textContent).toContain('3 项（1 项未验证 · 2 项验收未完全覆盖）')
    expect(visibleText(card)).toContain(SELF_REPORT_BADGE)
    uncovered.unmount()

    // Empty receipt (new Host, no receipt yet): no 0/0, no self-report claim of coverage, badge once.
    const empty = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(costSnapshot({ receipt: null }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('架构 → 并行实现 → 集成 → 验收')
    card = mainOf(empty.container).querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    receiptMini = chart(card, 'receipt-mini')
    expect(receiptMini.getAttribute('data-receipt-state')).toBe('empty')
    expect(receiptMini.textContent).toContain('回执 尚未生成')
    expect(receiptMini.querySelector('[data-receipt-glyph]')?.getAttribute('data-receipt-glyph')).toBe('none')
    next = card.querySelector<HTMLElement>('[data-aside-next="true"]') as HTMLElement
    expect(next.textContent).toContain('尚未写交付回执')
    expect(visibleText(card)).not.toContain('0/0')
    expect(visibleText(card)).toContain('主理人自报 + 证据 · 非自动验收')
    expect(visibleText(card).split('非自动验收').length - 1).toBe(1)
    // Cost remains available and the card still shows the CTA + observation time.
    expect(chart(card, 'cost-mini').textContent).toContain('非计费')
    expect(screen.getByRole('button', { name: '打开编队' })).toBeTruthy()
    expect(card.querySelector('[data-aside-observed]')?.textContent).toBe(`观察 ${observedLabel(OBSERVED)}`)
  })

  it('keeps the review compact card read-only and free of unbound names or plan tables', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: review }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    const root = mainOf(container)
    const card = root.querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    expect(card.querySelector('[data-aside-direction]')?.textContent).toBe('审查审计')
    expect(card.querySelector('[data-aside-observed]')?.textContent).toBe('只读') // no runtimeObservedAt → read-only
    expect(card.querySelector('[data-aside-observed]')?.getAttribute('data-aside-observed-state')).toBe('readonly')
    const mini = chart(card, 'mini-formation')
    expect(mini.getAttribute('data-execution')).toBe('unavailable')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(3)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(visibleText(card)).not.toMatch(/不列出子代理名字与运行状态/)
    expect(visibleText(card)).not.toMatch(/实现 A|独立测试|review-logic/)
    expect(card.querySelector('[data-chips]')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expectTypeScale(card)
    expectQuietPrecision(card)
  })

  it('degrades an old Host compact card: plan-only rail, — facts, no cost/receipt rows, no fabricated 0', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('工程交付')).toBeTruthy()
    const root = mainOf(container)
    const card = root.querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    expect(card.querySelector('[data-aside-observed]')?.textContent).toBe('只读')
    const mini = chart(card, 'mini-formation')
    expect(mini.getAttribute('data-execution')).toBe('unavailable')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    // Facts show —, never 0, for unavailable execution / old Host.
    const running = card.querySelector<HTMLElement>('[data-aside-fact="running"]') as HTMLElement
    expect(running.getAttribute('data-running-tone')).toBe('unknown')
    expect(running.textContent).toContain('—')
    expect(running.textContent).toContain('运行中')
    expect(running.style.color).not.toContain('--sw-green')
    expect(card.querySelector('[data-aside-fact="bound"]')?.textContent).toContain('—')
    // No cost/receipt rows and no self-report claim without a receipt.
    expect(card.querySelector('[data-chart="cost-mini"]')).toBeNull()
    expect(card.querySelector('[data-chart="receipt-mini"]')).toBeNull()
    expect(card.querySelector('[data-aside-cost]')).toBeNull()
    expect(card.querySelector('[data-aside-self-report]')).toBeNull()
    const next = card.querySelector<HTMLElement>('[data-aside-next="true"]') as HTMLElement
    expect(next.getAttribute('data-aside-next-tone')).toBe('muted')
    expect(next.textContent).toContain('旧 Host 未提供成本与回执')
    expect(next.textContent).toContain('不伪造 0')
    const visible = visibleText(card)
    expect(visible).not.toContain('0/8')
    expect(visible).not.toContain('0/5')
    expect(visible).not.toContain('0/0')
    // The fact labels stay (with — values); the plan-only rail still says 未归位 per stage.
    expect(visible).toContain('已归位')
    expect(visible).toContain('未归位')
    expect(visible).not.toContain('执行态')
    expect(visible).toContain('只读快照')
    expect(visible).toContain('打开编队')
    expect(card.querySelector('[data-chips]')).toBeNull()
    expect(card.querySelector('[data-chart="exec-mini"]')).toBeNull()
    expectTypeScale(card)
    expectQuietPrecision(card)
    expectNoHorizontalScroll(root)
  })

  it('shows the no-direction compact card: solid CTA, meta retained, directions and switch hint', async () => {
    const openSidebar = vi.fn()
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: null, runtimeObservedAt: OBSERVED }))}
      variant="aside"
      openSidebar={openSidebar}
    />)
    expect(await screen.findByText('尚未选择方向。')).toBeTruthy()
    const root = mainOf(container)
    const card = root.querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    const meta = card.querySelector<HTMLElement>('[data-aside-meta="true"]') as HTMLElement
    expect(meta.querySelector('[data-aside-direction]')).toBeNull()
    expect(meta.querySelector('[data-aside-mode]')?.textContent).toBe('蜂群模式')
    expect(meta.querySelector('[data-aside-observed]')?.textContent).toBe(`观察 ${observedLabel(OBSERVED)}`)
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('Independent · independent')).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>')).toBeTruthy()
    expect(card.querySelector('[data-aside-self-report]')).toBeNull()
    expect(card.querySelector('[data-chart="mini-formation"]')).toBeNull()
    expect(card.querySelector('[data-chart="cost-mini"]')).toBeNull()
    expect(card.querySelector('[data-chart="receipt-mini"]')).toBeNull()
    expect(card.querySelector('[data-chips]')).toBeNull()
    expect(screen.queryByRole('img', { name: /迷你编队图/ })).toBeNull()
    expect(screen.queryByText(/计划 5 席/)).toBeNull()
    const cta = screen.getByRole('button', { name: '打开编队' })
    expect(cta.style.background).toContain('var(--sw-accent')
    expect(cta.getAttribute('style') ?? '').not.toMatch(/gradient/)
    expectTypeScale(card)
    expectQuietPrecision(card)
    fireEvent.click(cta)
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('shows the no-direction compact card with no observation time as read-only', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: null, source: 'tool' }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('尚未选择方向。')).toBeTruthy()
    const card = mainOf(container).querySelector<HTMLElement>('[data-aside-card="true"]') as HTMLElement
    expect(card.querySelector('[data-aside-mode]')?.textContent).toBe('蜂群模式')
    expect(card.querySelector('[data-aside-observed]')?.textContent).toBe('只读')
    expect(card.querySelector('[data-aside-observed]')?.getAttribute('data-aside-observed-state')).toBe('readonly')
    expect(screen.getByText('切换方向：/swarm direction <id>')).toBeTruthy()
    expect(card.querySelector('[data-aside-foot]')?.textContent).toContain('只读快照')
  })

  it('shows an error at the top of the aside and recovers on retry', async () => {
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1
        ? { ok: false, code: 'remote', error: 'boom' }
        : ok(fullSnapshot())
    })
    render(<FormationPanel sessionId="s1" formation={formation} variant="aside" openSidebar={vi.fn()} />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('读取编队失败：boom')
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
  })

  it('keeps the refresh error at the top of the compact card, above the card body', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1 ? ok(fullSnapshot()) : { ok: false, code: 'remote', error: 'boom' }
    })
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="aside" openSidebar={vi.fn()} />)
    try {
      expect(await screen.findByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain('刷新失败，显示上次读取。')
      const root = mainOf(view.container)
      const brand = root.querySelector<HTMLElement>('[data-aside-brand="true"]') as HTMLElement
      expect(alert.compareDocumentPosition(brand) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // The card body (including the CTA and self-report badge) survives the failed poll.
      expect(screen.getByRole('button', { name: '打开编队' })).toBeTruthy()
      expect(root.querySelector('[data-aside-self-report]')?.textContent).toBe(SELF_REPORT_BADGE)
    } finally {
      view.unmount()
      cleanup()
      vi.useRealTimers()
    }
  })

  it('closes the overlay after opening the full view', async () => {
    const openSidebar = vi.fn()
    const dismissOverlay = vi.fn()
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot())}
      variant="aside"
      presentation="overlay"
      openSidebar={openSidebar}
      dismissOverlay={dismissOverlay}
    />)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
    expect(dismissOverlay).toHaveBeenCalledTimes(1)
  })

  it('stays hidden while loading and renders nothing for a non-swarm conversation', async () => {
    const { container, rerender } = render(<FormationPanel
      sessionId="s1"
      formation={() => new Promise<FormationOutcome>(() => {})}
      variant="aside"
    />)
    expect(container.textContent).toBe('')
    rerender(<FormationPanel sessionId="s2" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null,
    }))} variant="aside" />)
    await waitFor(() => expect(container.textContent).toBe(''))
  })
})

// ===========================================================================
// Async lifecycle
// ===========================================================================

describe('FormationPanel async lifecycle', () => {
  it('drops the previous session snapshot while the next session is loading', async () => {
    let resolveSecond: ((outcome: FormationOutcome) => void) | undefined
    const first = vi.fn(async () => ok(snapshot()))
    const second = vi.fn(() => new Promise<FormationOutcome>((resolve) => { resolveSecond = resolve }))
    const { rerender } = render(<FormationPanel sessionId="s1" formation={first} variant="sidebar" />)
    expect(await screen.findByText('审查审计')).toBeTruthy()

    rerender(<FormationPanel sessionId="s2" formation={second} variant="sidebar" />)
    expect(screen.queryByText('审查审计')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('正在读取蜂群编队…')

    resolveSecond?.({ ok: true, snapshot: snapshot({ direction: research }) })
    expect(await screen.findByText('研究取证')).toBeTruthy()
    expect(screen.queryByText('审查审计')).toBeNull()
  })

  it('drops the previous session’s seat cards, timeline and agent names while the next session loads', async () => {
    const implA = seatOf(build, '实现 A')
    let resolveSecond: ((outcome: FormationOutcome) => void) | undefined
    const first = async (): Promise<FormationOutcome> => ok(snapshot({
      direction: build,
      subagentCount: 1,
      subagentRunning: 1,
      runtimeCapacity: { running: 1, limit: 8 },
      seatAssignments: [bind(implA, '会话一代理', 'name')],
      seatRuntime: [seatRuntimeOf(implA, '会话一代理', { running: true, live: true, createdAt: T0, activeSince: T0, tokens: 10, steps: 1, turns: 1, model: 'm', provider: 'p', effort: 'low' })],
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    }))
    const second = (): Promise<FormationOutcome> => new Promise((resolve) => { resolveSecond = resolve })
    const { rerender } = render(<FormationPanel sessionId="s1" formation={first} variant="sidebar" />)
    const exec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(exec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(1)
    expect(screen.getByText('已归位 · 会话一代理')).toBeTruthy()

    rerender(<FormationPanel sessionId="s2" formation={second} variant="sidebar" />)
    expect(screen.queryByRole('region', { name: '执行态（只读聚合）' })).toBeNull()
    expect(screen.queryByText(/会话一代理/)).toBeNull()
    expect(screen.queryByText(/实现甲/)).toBeNull()

    resolveSecond?.({ ok: true, snapshot: snapshot({
      direction: review,
      subagentCount: 0,
      subagentRunning: 0,
      runtimeCapacity: { running: 0, limit: 8 },
      seatAssignments: [],
      seatRuntime: [],
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    }) })
    const nextExec = await screen.findByRole('region', { name: '执行态（只读聚合）' })
    expect(within(nextExec).getByText('尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。')).toBeTruthy()
    expect(screen.queryByText(/会话一代理/)).toBeNull()
    expect(nextExec.querySelectorAll('[data-chart="seat-card"]')).toHaveLength(0)
  })

  it('keeps the last snapshot when a poll fails and shows the refresh error under the hero', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1 ? ok(snapshot()) : { ok: false, code: 'remote', error: 'boom' }
    })
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(1)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      const alert = await screen.findByText('刷新失败，显示上次读取。')
      expect(screen.getByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(2)
      const root = mainOf(view.container)
      const hero = chart(root, 'hero')
      const overview = screen.getByRole('region', { name: '编队总览' })
      expect(hero.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(alert.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    } finally {
      view.unmount()
      cleanup()
      vi.useRealTimers()
    }
  })

  it('polls every 2.5s, pauses while hidden and refreshes when visible again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const formation = vi.fn(async (_sessionId: string) => ok(snapshot()))
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(1)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)

      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(3)
    } finally {
      view.unmount()
      cleanup()
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })
})
