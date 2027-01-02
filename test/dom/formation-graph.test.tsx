import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  FleetTimeline,
  FormationNetwork,
  MOBILE_FOLD_LIMIT,
  MiniFormationGraph,
  TIMELINE_FOLD_LIMIT,
  TokenShareBar,
} from '../../src/client/FormationGraph'
import {
  FLEET_TIMELINE_CAPTION,
  FORMATION_GRAPH_WIDE_MIN_WIDTH,
  actualModelOf,
  agentStatusOf,
  buildFleetTimeline,
  buildFormationGraph,
  chooseFormationLayout,
  emptyCountsAmbiguous,
  executionStateOf,
  formatCompactTokens,
  formatDuration,
  plannedSeatIdsOf,
  statusTextOf,
  tokenShare,
} from '../../src/client/formationGraphModel'
import { FormationPanel } from '../../src/client/FormationPanel'
import type { FormationOutcome } from '../../src/client/remote'
import { SWARM_STYLE_CSS } from '../../src/client/formation/theme'
import { MIN_FONT_SIZE, TYPE_SIZES, TYPE_WEIGHTS } from '../../src/client/typography'
import { loadDirections, loadModes } from '../../src/host/data'
import type {
  AgentNode,
  DirectionSpec,
  FormationSnapshot,
  ModeSpec,
} from '../../src/shared'

const directions = loadDirections()
const modes = loadModes()
const directionOf = (id: string): DirectionSpec => {
  const found = directions.find((direction) => direction.id === id)
  if (found === undefined) throw new Error(`missing direction ${id}`)
  return found
}
const build = directionOf('build')
const review = directionOf('review')
const STANDARD: ModeSpec = modes.find((mode) => mode.id === 'swarm') ?? {
  id: 'swarm',
  name: '蜂群模式',
  description: '日常默认',
  order: 10,
  verification: 'recommended',
  budget: { direct: 0, default: [4, 6], complex: [6, 10], max: 12 },
}

const T0 = Date.UTC(2026, 11, 30, 2, 0, 0)
const OBSERVED_MS = T0 + 300_000
const at = (ms: number): string => new Date(ms).toISOString()
const OBSERVED = at(OBSERVED_MS)
const ROOT_SESSION = 'session-root'

function snapshot(overrides: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return {
    swarm: true,
    preset: 'swarm',
    mode: STANDARD,
    direction: build,
    updatedAt: '2026-12-29T08:00:00.000Z',
    source: 'user',
    directions: directions.map((direction) => ({ id: direction.id, name: direction.name, short: direction.short })),
    availableModes: ['swarm', 'swarm-pro'],
    subagentCount: null,
    ...overrides,
  }
}

function node(
  agentId: string,
  agentName: string,
  overrides: Partial<AgentNode> = {},
): AgentNode {
  return {
    agentId,
    agentName,
    parentId: null,
    depth: 1,
    seatId: null,
    seatSource: null,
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

/**
 * A live 12-member build crew that exercises every branch:
 * - 4 assigned seats (one with a nested helper, one assigned child of another agent)
 * - 1 unknown-state seat (null projection fields)
 * - 1 running inherited seat whose previous turn ended earlier than observation
 * - mobile: direct, missing parent, duplicate seat, out-of-plan seat, and a 2-node cycle
 */
function liveNodes(): AgentNode[] {
  return [
    node('a-arch', '架构甲', {
      parentId: ROOT_SESSION, seatId: 'build-arch', seatSource: 'name',
      running: false, live: true, tokens: 1200, steps: 5, turns: 2, durationMs: 60_000,
      createdAt: T0, lastTurnEndedAt: T0 + 60_000, lastTurnCompleted: true,
      model: 'deepseek-chat', provider: 'deepseek', effort: 'high',
      inherited: false, inheritedEventCount: 0, timelineEnd: T0 + 60_000,
    }),
    node('a-impl-a', '实现甲', {
      parentId: ROOT_SESSION, seatId: 'build-impl-a', seatSource: 'tool',
      running: true, live: true, tokens: 5000, steps: 7, turns: 3, durationMs: 150_000,
      createdAt: T0 + 30_000, lastTurnEndedAt: T0 + 90_000, lastTurnCompleted: true,
      activeSince: T0 + 120_000,
      model: 'deepseek-chat', provider: 'deepseek', effort: 'medium',
      inherited: true, inheritedEventCount: 4, timelineEnd: OBSERVED_MS,
    }),
    node('a-impl-b', '实现乙', {
      parentId: null, seatId: 'build-impl-b', seatSource: 'name',
      running: null, live: null, tokens: null, createdAt: T0 + 40_000,
    }),
    node('a-verify', '验收执行', {
      parentId: 'a-impl-a', depth: 2, seatId: 'build-verify', seatSource: 'tool',
      running: false, live: true, tokens: 200, steps: 2, turns: 1,
      createdAt: T0 + 90_000, lastTurnEndedAt: T0 + 100_000, lastTurnCompleted: true,
      model: 'gpt-x', provider: 'openai', effort: 'high',
      inherited: false, inheritedEventCount: 0, timelineEnd: T0 + 100_000,
    }),
    node('a-helper', '机动分析', {
      parentId: ROOT_SESSION, running: true, live: true, tokens: 800, steps: 2, turns: 1,
      createdAt: T0 + 50_000, lastTurnEndedAt: T0 + 80_000, activeSince: T0 + 200_000,
      model: 'gpt-x', provider: 'openai', effort: 'low',
      inherited: false, inheritedEventCount: 0, timelineEnd: OBSERVED_MS,
    }),
    node('a-nested', '嵌套侦察', {
      parentId: 'a-impl-a', depth: 2, running: false, live: true, tokens: 300, steps: 1, turns: 1,
      createdAt: T0 + 100_000, lastTurnEndedAt: T0 + 150_000,
      inherited: false, timelineEnd: T0 + 150_000,
    }),
    node('a-nested-2', '二级嵌套', {
      parentId: 'a-nested', depth: 3, running: false, live: true, tokens: 0, steps: 0, turns: 0,
      createdAt: T0 + 110_000, lastTurnEndedAt: T0 + 160_000,
      inherited: false, timelineEnd: T0 + 160_000,
    }),
    node('a-orphan', '缺失父级', {
      parentId: 'gone-parent', depth: 2, running: false, live: true, tokens: 100,
      createdAt: T0 + 60_000, lastTurnEndedAt: T0 + 70_000, timelineEnd: T0 + 70_000,
    }),
    node('a-cycle-a', '环甲', {
      parentId: 'a-cycle-b', depth: 2, running: false, live: true, tokens: 50,
      createdAt: T0 + 70_000, lastTurnEndedAt: T0 + 80_000, timelineEnd: T0 + 80_000,
    }),
    node('a-cycle-b', '环乙', {
      parentId: 'a-cycle-a', depth: 2, running: false, live: true, tokens: 50,
      createdAt: T0 + 75_000, lastTurnEndedAt: T0 + 85_000, timelineEnd: T0 + 85_000,
    }),
    node('a-dup', '占位重复', {
      parentId: ROOT_SESSION, seatId: 'build-impl-b', seatSource: 'name',
      running: false, live: true, tokens: 10,
      createdAt: T0 + 80_000, lastTurnEndedAt: T0 + 90_000, timelineEnd: T0 + 90_000,
    }),
    node('a-stale', '外部席位', {
      parentId: ROOT_SESSION, seatId: 'review-logic', seatSource: 'name',
      running: false, live: true, tokens: 20,
      createdAt: T0 + 85_000, lastTurnEndedAt: T0 + 95_000, timelineEnd: T0 + 95_000,
    }),
  ]
}

function liveSnapshot(overrides: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return snapshot({
    agentNodes: liveNodes(),
    subagentCount: 12,
    runtimeCatalog: 'ok',
    runtimeObservedAt: OBSERVED,
    ...overrides,
  })
}

/** liveSnapshot plus cost + receipt fields, so the sidebar's cost/receipt sections render. */
function fullLiveSnapshot(overrides: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return liveSnapshot({
    leadTokens: 1_300_000,
    leadCacheReadTokens: 960_000,
    childrenCacheReadTokens: 1_020_000,
    receipt: {
      summary: '编队总览、成本面板与回执卡已落位；验收项 3/6 有证据覆盖，2 项待独立复核，旧 Host 降级尚未覆盖。',
      acceptance: [
        { criterion: '编队网络与成员折叠', evidence: 'DOM 12', status: 'covered' },
        { criterion: '交付回执三态与空态', evidence: '单测 2', status: 'partial' },
        { criterion: '旧 Host 降级', evidence: '0', status: 'uncovered' },
      ],
      verification: 'verify-pass 已复核 2 · 待复核 1',
      gaps: ['独立复核 2 项'],
      createdAt: '2026-12-30T02:20:00.000Z',
      direction: 'build',
    },
    ...overrides,
  })
}

function ok(value: FormationSnapshot): Promise<FormationOutcome> {
  return Promise.resolve({ ok: true, snapshot: value })
}

function fontSizesIn(root: HTMLElement): number[] {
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

function fontWeightsIn(root: HTMLElement): number[] {
  const weights: number[] = []
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const raw = element.style.fontWeight
    if (raw === '') continue
    const weight = Number.parseFloat(raw)
    if (Number.isFinite(weight)) weights.push(weight)
  }
  return weights
}

/**
 * Smallest inline font size. Throws when no typed style is found, so a token-based
 * component can never false-pass the typography floor by returning Infinity.
 */
function smallestFontSize(root: HTMLElement): number {
  const sizes = fontSizesIn(root)
  if (sizes.length === 0) throw new Error('no inline font sizes found — typography token missing')
  return Math.min(...sizes)
}

/**
 * QP typography guard: at least one inline size, every size in the six TYPE steps
 * (≥12), every weight in 400/500/600, and no bare 11/11.5/12.5/13.5/650/680/700.
 */
function expectTypeScale(root: HTMLElement): void {
  const sizes = fontSizesIn(root)
  expect(sizes.length, 'no inline font sizes found — typography token missing').toBeGreaterThan(0)
  for (const size of sizes) expect(TYPE_SIZES as readonly number[]).toContain(size)
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  for (const weight of fontWeightsIn(root)) expect(TYPE_WEIGHTS as readonly number[]).toContain(weight)
}

/** No v0.9 decoration survives: no pulse/halo/flow hooks, gradients, animations, shadows or 999px radii. */
function expectNoLegacyDecoration(root: HTMLElement): void {
  expect(root.querySelector('[data-swarm-pulse]')).toBeNull()
  expect(root.querySelector('[data-swarm-halo]')).toBeNull()
  expect(root.querySelector('[data-swarm-flow]')).toBeNull()
  expect(root.querySelector('[role="img"] button, [role="img"] summary, [role="img"] details, [role="img"] [data-fold-button]')).toBeNull()
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const style = element.getAttribute('style') ?? ''
    expect(style, `unexpected gradient on ${element.tagName}`).not.toMatch(/gradient/i)
    expect(style, `unexpected animation on ${element.tagName}`).not.toMatch(/animation/i)
    expect(style, `unexpected box-shadow on ${element.tagName}`).not.toMatch(/box-shadow/i)
    expect(style, `unexpected 999px radius on ${element.tagName}`).not.toMatch(/999px/)
  }
  const styleText = root.querySelector('style[data-swarm-graph-style]')?.textContent ?? ''
  expect(styleText).not.toContain('@keyframes')
  expect(styleText).not.toMatch(/animation:/)
  expect(styleText).not.toMatch(/gradient/i)
}

function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX, 'unexpected overflow-x auto').not.toBe('auto')
    expect(element.style.overflowX, 'unexpected overflow-x scroll').not.toBe('scroll')
  }
}

function networkOf(container: HTMLElement): HTMLElement {
  const found = container.querySelector<HTMLElement>('[data-chart="formation-network"]')
  if (found === null) throw new Error('formation network missing')
  return found
}

function seatCard(container: HTMLElement, seatId: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`[data-chart="graph-seat"][data-seat="${seatId}"]`)
  if (found === null) throw new Error(`seat card ${seatId} missing`)
  return found
}

// ---------------------------------------------------------------------------
// Pure model
// ---------------------------------------------------------------------------

describe('formationGraphModel — layout, availability and honest degradation', () => {
  it('chooses wide at ≥560px and narrow below, including the 420px sidebar width', () => {
    expect(FORMATION_GRAPH_WIDE_MIN_WIDTH).toBe(560)
    expect(chooseFormationLayout(420)).toBe('narrow')
    expect(chooseFormationLayout(559)).toBe('narrow')
    expect(chooseFormationLayout(560)).toBe('wide')
    expect(chooseFormationLayout(720)).toBe('wide')
    expect(chooseFormationLayout(undefined)).toBe('narrow')
    expect(buildFormationGraph(liveSnapshot(), 420).layout).toBe('narrow')
    expect(buildFormationGraph(liveSnapshot(), 720).layout).toBe('wide')
    expect(buildFormationGraph(liveSnapshot(), 420).width).toBe(420)
  })

  it('returns an unavailable model when not swarm or no direction is selected', () => {
    const noDirection = buildFormationGraph(snapshot({ direction: null, agentNodes: liveNodes(), runtimeCatalog: 'ok', runtimeObservedAt: OBSERVED }), 720)
    expect(noDirection.available).toBe(false)
    expect(noDirection.stages).toEqual([])
    expect(noDirection.agents).toEqual([])
    expect(noDirection.edges).toEqual([])
    expect(noDirection.ariaLabel).toContain('不可用')
    const nonSwarm = buildFormationGraph(snapshot({ swarm: false, direction: null }), 720)
    expect(nonSwarm.available).toBe(false)
    expect(nonSwarm.execution).toBe('unavailable')
  })

  it('classifies execution state: missing agentNodes → unavailable, [] → empty, nodes → live', () => {
    expect(executionStateOf(snapshot())).toBe('unavailable')
    expect(executionStateOf(snapshot({ agentNodes: [] }))).toBe('empty')
    expect(executionStateOf(snapshot({ agentNodes: liveNodes() }))).toBe('live')
    expect(executionStateOf(snapshot({ agentNodes: liveNodes(), runtimeCatalog: 'unavailable' }))).toBe('unavailable')
    expect(executionStateOf(snapshot({ agentNodes: [], runtimeCatalog: 'partial', subagentCount: 2 }))).toBe('empty')
    expect(emptyCountsAmbiguous(snapshot({ agentNodes: [], runtimeCatalog: 'partial' }))).toBe(true)
    expect(emptyCountsAmbiguous(snapshot({ agentNodes: [], subagentCount: 3 }))).toBe(true)
    expect(emptyCountsAmbiguous(snapshot({ agentNodes: [], subagentCount: 0, runtimeCatalog: 'ok' }))).toBe(false)
    expect(emptyCountsAmbiguous(snapshot({ agentNodes: liveNodes() }))).toBe(false)
  })

  it('old Host (no agentNodes) → plan-only graph with all planned seats and no fabricated members', () => {
    const model = buildFormationGraph(snapshot({ subagentCount: null }), 440)
    expect(model.available).toBe(true)
    expect(model.execution).toBe('unavailable')
    expect(model.hasAgentData).toBe(false)
    expect(model.stages).toHaveLength(4)
    const seats = model.stages.flatMap((stage) => stage.seats)
    expect(seats).toHaveLength(5)
    expect(seats.every((seat) => seat.status === 'planned' && seat.statusText === '未归位' && seat.agent === null && !seat.bound)).toBe(true)
    expect(model.stats).toMatchObject({ totalAgents: 0, assigned: 0, mobile: 0, planned: 5, filledSeats: 0, unfilledSeats: 5, totalTokens: null })
    expect(model.lead.total).toBeNull()
    expect(model.lead.running).toBeNull()
    expect(model.lead.note).toContain('仅计划')
    expect(model.mobile.count).toBe(0)
    expect(model.agents).toEqual([])
    // lead→stage + stage→seat only; no member/agent edges
    expect(model.edges.map((edge) => edge.kind)).toEqual([
      'lead-stage', 'stage-seat', 'lead-stage', 'stage-seat', 'stage-seat', 'lead-stage', 'stage-seat', 'lead-stage', 'stage-seat',
    ])
    expect(model.notes.join(' ')).toContain('旧 Host 或缺少 agentNodes')
    expect(model.ariaLabel).toContain('执行数据不可用，仅计划层')
    expect(model.ariaLabel).toContain('未归位 5')
    expect(model.ariaLabel).not.toContain('实现甲')
  })

  it('catalog unavailable ignores even a stale agentNodes array and never shows 0 or names', () => {
    const model = buildFormationGraph(liveSnapshot({ runtimeCatalog: 'unavailable' }), 720)
    expect(model.execution).toBe('unavailable')
    expect(model.hasAgentData).toBe(false)
    expect(model.agents).toEqual([])
    expect(model.mobile.count).toBe(0)
    expect(model.stats.totalAgents).toBe(0)
    expect(model.lead.total).toBeNull()
    expect(model.notes.join(' ')).toContain('子代理目录不可用')
    expect(model.ariaLabel).toContain('执行数据不可用')
    expect(model.ariaLabel).not.toContain('实现甲')
  })

  it('empty readable listing is honest: ok+0 says no members; partial/positive count says unreadable, not 0', () => {
    const clean = buildFormationGraph(snapshot({ agentNodes: [], runtimeCatalog: 'ok', subagentCount: 0, runtimeObservedAt: OBSERVED }), 720)
    expect(clean.execution).toBe('empty')
    expect(clean.ambiguous).toBe(false)
    expect(clean.notes.join(' ')).toContain('当前没有子代理成员')
    expect(clean.lead.note).toBe('当前无子代理 · 仅计划')
    expect(clean.ariaLabel).toContain('当前无子代理')

    const partial = buildFormationGraph(snapshot({ agentNodes: [], runtimeCatalog: 'partial', subagentCount: 2, runtimeObservedAt: OBSERVED }), 720)
    expect(partial.execution).toBe('empty')
    expect(partial.ambiguous).toBe(true)
    expect(partial.notes.join(' ')).toContain('可读范围内暂无可识别成员')
    expect(partial.notes.join(' ')).not.toContain('当前没有子代理成员')
    expect(partial.lead.note).toContain('可读范围内无成员')
    expect(partial.ariaLabel).toContain('可读范围内无成员')

    const countOnly = buildFormationGraph(snapshot({ agentNodes: [], runtimeCatalog: 'ok', subagentCount: 3, runtimeObservedAt: OBSERVED }), 720)
    expect(countOnly.ambiguous).toBe(true)
    expect(countOnly.notes.join(' ')).toContain('不显示 0 个成员')
  })

  it('truncation uses subagentCount only to say how many are not drawn; stats stay based on agentNodes', () => {
    const nodes = liveNodes().slice(0, 4)
    const model = buildFormationGraph(snapshot({
      agentNodes: nodes,
      subagentCount: 40,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    }), 720)
    expect(model.truncated).toBe(true)
    expect(model.hiddenByLimit).toBe(36)
    expect(model.stats.totalAgents).toBe(4)
    expect(model.stats.running).toBe(1)
    expect(model.notes.join(' ')).toContain('最多显示 32 个，另有 36 个未入图')
    expect(model.ariaLabel).toContain('已入图成员')
    expect(model.ariaLabel).not.toContain('目录共 40')
    // a visible assignment absent from agentNodes is surfaced, not fabricated
    const missingAssigned = buildFormationGraph(snapshot({
      agentNodes: liveNodes().filter((item) => item.agentId !== 'a-arch'),
      subagentCount: 11,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
      seatAssignments: [{ seatId: 'build-arch', agentId: 'a-arch', agentName: '架构甲', source: 'name', boundAt: '2026-12-30T02:00:00.000Z' }],
    }), 720)
    expect(missingAssigned.notes.join(' ')).toContain('含 1 个已归位席未显示在成员列表中')
    expect(missingAssigned.agents.some((agent) => agent.agentId === 'a-arch')).toBe(false)
    expect(seatCardExistsInModel(missingAssigned, 'build-arch')).toBe(true)
  })
})

function seatCardExistsInModel(model: ReturnType<typeof buildFormationGraph>, seatId: string): boolean {
  return model.stages.some((stage) => stage.seats.some((seat) => seat.seatId === seatId))
}

describe('formationGraphModel — seat claims, nesting, cycles and edges', () => {
  it('assigns seats once, nests unassigned descendants under their parent and sends unmatched parents to the root', () => {
    const model = buildFormationGraph(liveSnapshot(), 720)
    expect(model.execution).toBe('live')
    expect(model.stages.map((stage) => stage.name)).toEqual(['架构', '实现', '集成', '验收'])
    expect(model.stages.flatMap((stage) => stage.seats.map((seat) => `${seat.seatId ?? seat.roleKey}:${seat.bound ? 'bound' : 'planned'}`))).toEqual([
      'build-arch:bound',
      'build-impl-a:bound',
      'build-impl-b:bound',
      'build-integrate:planned',
      'build-verify:bound',
    ])
    const arch = model.stages[0]?.seats[0]
    const implA = model.stages[1]?.seats[0]
    const implB = model.stages[1]?.seats[1]
    const verify = model.stages[3]?.seats[0]
    expect(arch?.agent?.agentName).toBe('架构甲')
    expect(arch?.agent?.sourceText).toBe('命名归位')
    expect(arch?.status).toBe('idle')
    expect(arch?.agent?.statusText).toBe('未运行')
    expect(implA?.agent?.sourceText).toBe('登记归位')
    expect(implA?.status).toBe('running')
    // nested unassigned helper under the assigned seat's agent, and grandchild under it
    expect(implA?.agent?.children.map((child) => child.agentName)).toEqual(['嵌套侦察'])
    expect(implA?.agent?.children[0]?.children.map((child) => child.agentName)).toEqual(['二级嵌套'])
    // assigned child keeps its seat and exposes its parent name
    expect(verify?.agent?.agentName).toBe('验收执行')
    expect(verify?.agent?.parentName).toBe('实现甲')
    expect(implA?.agent?.children.some((child) => child.agentId === 'a-verify')).toBe(false)
    // unknown projection: nulls stay null, never 0 / idle
    expect(implB?.status).toBe('unknown')
    expect(implB?.agent?.statusText).toBe('状态未知')
    expect(implB?.agent?.tokens).toBeNull()
    expect(implB?.agent?.tokensText).toBe('—')
    expect(implB?.agent?.modelText).toBe('—')
    expect(implB?.agent?.running).toBeNull()
    // missing parent (gone-parent) and the cycle members are root members; only the cycle is flagged
    expect(model.mobile.roots.map((root) => root.agentName)).toEqual(['机动分析', '缺失父级', '环甲', '环乙', '占位重复', '外部席位'])
    expect(model.mobile.orphanCount).toBe(2)
    expect(model.mobile.roots.find((root) => root.agentName === '缺失父级')?.orphan).toBe(false)
    expect(model.mobile.roots.find((root) => root.agentName === '环甲')?.orphan).toBe(true)
    expect(model.mobile.roots.some((root) => root.children.length > 0)).toBe(false)
    // duplicate / stale seats become mobile and say why
    const dup = model.mobile.roots.find((root) => root.agentName === '占位重复')
    expect(dup?.unassignedReason).toBe('duplicate-seat')
    expect(dup?.assigned).toBe(false)
    const stale = model.mobile.roots.find((root) => root.agentName === '外部席位')
    expect(stale?.unassignedReason).toBe('unknown-seat')
    // stats: 12 members = 4 assigned + 8 mobile; 2 running; 1 unknown; 1 inherited
    expect(model.stats).toMatchObject({
      totalAgents: 12,
      assigned: 4,
      mobile: 8,
      running: 2,
      idle: 9,
      unknown: 1,
      inherited: 1,
      planned: 5,
      filledSeats: 4,
      unfilledSeats: 1,
      knownTokens: 11,
      unknownTokens: 1,
      totalTokens: 7730,
      orphanCount: 2,
      duplicateCount: 1,
      unknownSeatCount: 1,
    })
    expect(model.lead.note).toBe('编队 12 人 · 运行中 2（1 未知）')
    expect(model.mobile.count).toBe(8)
    expect(model.mobile.rootCount).toBe(6)
    expect(model.mobile.ariaLabel).toContain('8 人')
    expect(model.mobile.ariaLabel).toContain('2 个父级成环/自指')
  })

  it('exposes logical edges: lead→stage, stage→seat, seat→agent, lead→mobile, mobile→root, parent→child', () => {
    const model = buildFormationGraph(liveSnapshot(), 720)
    const counts = new Map<string, number>()
    for (const edge of model.edges) counts.set(edge.kind, (counts.get(edge.kind) ?? 0) + 1)
    expect(Object.fromEntries(counts)).toEqual({
      'lead-stage': 4,
      'stage-seat': 5,
      'seat-agent': 4,
      'lead-mobile': 1,
      'mobile-agent': 6,
      'parent-child': 3,
    })
    expect(model.edges.some((edge) => edge.from === 'agent:a-impl-a' && edge.to === 'agent:a-nested')).toBe(true)
    expect(model.edges.some((edge) => edge.from === 'agent:a-nested' && edge.to === 'agent:a-nested-2')).toBe(true)
    expect(model.edges.some((edge) => edge.from === 'agent:a-impl-a' && edge.to === 'agent:a-verify')).toBe(true)
    // cycles never create self/looping agent edges
    expect(model.edges.some((edge) => edge.from === 'agent:a-cycle-a' && edge.to === 'agent:a-cycle-b')).toBe(false)
    expect(model.edges.some((edge) => edge.from === edge.to)).toBe(false)
    // running highlight propagates to lead→stage / seat→agent / lead→mobile / parent→child
    expect(model.edges.find((edge) => edge.id === 'lead-stage:1')?.active).toBe(true)
    expect(model.edges.find((edge) => edge.id === 'seat-agent:build-impl-a')?.active).toBe(true)
    expect(model.edges.find((edge) => edge.id === 'lead-mobile')?.active).toBe(true)
    expect(model.edges.find((edge) => edge.from === 'agent:a-nested')?.active).toBe(false)
  })

  it('handles self-parent, cycles and duplicate agentIds without recursing forever', () => {
    const nodes: AgentNode[] = [
      node('self', '自指成员', { parentId: 'self', depth: 1, running: false, tokens: 1, createdAt: T0, timelineEnd: T0 }),
      node('cycle-1', '环一', { parentId: 'cycle-2', depth: 2, running: false, tokens: 1, createdAt: T0, timelineEnd: T0 }),
      node('cycle-2', '环二', { parentId: 'cycle-1', depth: 2, running: false, tokens: 1, createdAt: T0, timelineEnd: T0 }),
      node('dup-id', '首次出现', { parentId: ROOT_SESSION, running: false, tokens: 2, createdAt: T0, timelineEnd: T0 }),
      node('dup-id', '重复出现', { parentId: ROOT_SESSION, running: true, tokens: 999, createdAt: T0, timelineEnd: OBSERVED_MS }),
    ]
    const model = buildFormationGraph(snapshot({ agentNodes: nodes, subagentCount: 5, runtimeCatalog: 'ok', runtimeObservedAt: OBSERVED }), 720)
    expect(model.stats.totalAgents).toBe(4)
    expect(model.agents.map((agent) => agent.agentName)).toEqual(['自指成员', '环一', '环二', '首次出现'])
    expect(model.mobile.roots).toHaveLength(4)
    expect(model.mobile.orphanCount).toBe(3)
    expect(model.edges.some((edge) => edge.kind === 'parent-child')).toBe(false)
    expect(model.notes.join(' ')).toContain('父级成环或自指')
  })

  it('keeps a real 0-token member as 0 and marks inherited tokens', () => {
    const model = buildFormationGraph(liveSnapshot(), 720)
    const implA = model.stages[1]?.seats[0]?.agent
    expect(implA?.inherited).toBe(true)
    expect(implA?.inheritedText).toBe('继承上下文 · 4 事件')
    const nestedZero = model.agents.find((agent) => agent.agentId === 'a-nested-2')
    expect(nestedZero?.tokens).toBe(0)
    expect(nestedZero?.tokensText).toBe('0')
    const nested = model.agents.find((agent) => agent.agentId === 'a-nested')
    expect(nested?.parentName).toBe('实现甲')
    expect(nested?.assigned).toBe(false)
    expect(model.notes.join(' ')).toContain('Token 已知合计含继承历史')
    expect(model.ariaLabel).toContain('Token 已知合计 7.7k（含继承，可能重复）（1 个未知）')
  })

  it('keeps the graph aria-label a summary and moves member detail to ariaLabels on cards', () => {
    const model = buildFormationGraph(liveSnapshot(), 720)
    expect(model.ariaLabel).toContain('编队图（宽布局）：主理人 → 4 阶段 / 5 席位')
    expect(model.ariaLabel).toContain('已入图成员：已归位 4，未归位 1，机动 8；运行中 2，状态未知 1')
    expect(model.ariaLabel).toContain('成员详情见后附可读列表')
    expect(model.ariaLabel).not.toContain('成员：架构甲')
    expect(model.ariaLabel.length).toBeLessThan(1200)
    expect(model.ariaLabel).not.toContain('a-impl-a')
    const seat = model.stages[1]?.seats[0]
    expect(seat?.ariaLabel).toContain('已归位 · 实现甲')
    expect(seat?.ariaLabel).toContain('登记归位')
    expect(seat?.ariaLabel).toContain('继承上下文')
    const mobile = model.mobile.roots.find((root) => root.agentId === 'a-helper')
    expect(mobile?.ariaLabel).toContain('机动（直属） · 机动分析：运行中')
    expect(mobile?.ariaLabel).toContain('Token 800')
  })
})

describe('formationGraphModel — fleet timeline', () => {
  it('builds one row per member with recorded start/end and a shared axis ending at the latest record', () => {
    const model = buildFleetTimeline(liveSnapshot())
    expect(model.available).toBe(true)
    expect(model.canDraw).toBe(true)
    expect(model.axisStart).toBe(T0)
    expect(model.axisEnd).toBe(OBSERVED_MS)
    expect(model.axisSpanMs).toBe(300_000)
    expect(model.rows).toHaveLength(12)
    // assigned in seat order, then mobile in catalog order
    expect(model.rows.map((row) => row.agentId)).toEqual([
      'a-arch', 'a-impl-a', 'a-impl-b', 'a-verify',
      'a-helper', 'a-nested', 'a-nested-2', 'a-orphan', 'a-cycle-a', 'a-cycle-b', 'a-dup', 'a-stale',
    ])
    const arch = model.rows[0]
    expect(arch?.kind).toBe('ended')
    expect(arch?.endAt).toBe(T0 + 60_000)
    expect(arch?.startPercent).toBe(0)
    expect(arch?.endPercent).toBe(20)
    expect(arch?.text).toBe(`起点 ${new Date(T0).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} → ${new Date(T0 + 60_000).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}（最近回合结束）`.replace('（最近回合结束）', '（最近回合结束）'))
  })

  it('extends a running member to the observation time even when its previous turn ended earlier', () => {
    const model = buildFleetTimeline(liveSnapshot())
    const implA = model.rows.find((row) => row.agentId === 'a-impl-a')
    expect(implA?.kind).toBe('running')
    expect(implA?.endAt).toBe(OBSERVED_MS)
    expect(implA?.endAt).not.toBe(T0 + 90_000)
    expect(implA?.endPercent).toBe(100)
    expect(implA?.activeSincePercent).toBeCloseTo(((T0 + 120_000 - T0) / 300_000) * 100, 5)
    expect(implA?.text).toContain('运行中，延伸至观察时间')
    expect(implA?.text).toContain('本轮开始')
    expect(implA?.inherited).toBe(true)
    expect(implA?.inheritedText).toBe('继承上下文')
    expect(implA?.ariaLabel).toContain('Token（含继承） 5k')
    expect(implA?.ariaLabel).toContain('运行中不等于完成')
    const helper = model.rows.find((row) => row.agentId === 'a-helper')
    expect(helper?.kind).toBe('running')
    expect(helper?.endAt).toBe(OBSERVED_MS)
  })

  it('draws a start-only row when there is no endpoint, and never fabricates one', () => {
    const model = buildFleetTimeline(liveSnapshot())
    const implB = model.rows.find((row) => row.agentId === 'a-impl-b')
    expect(implB?.kind).toBe('start')
    expect(implB?.trackState).toBe('drawn')
    expect(implB?.startPercent).toBeCloseTo(((T0 + 40_000 - T0) / 300_000) * 100, 5)
    expect(implB?.endAt).toBeNull()
    expect(implB?.endPercent).toBeNull()
    expect(implB?.text).toMatch(/无终点，仅画起点/)
    expect(implB?.ariaLabel).toContain('仅画起点')
    // real 0 is preserved, unknown stays —
    const nested2 = model.rows.find((row) => row.agentId === 'a-nested-2')
    expect(nested2?.tokens).toBe(0)
    expect(nested2?.tokensText).toBe('0')
    expect(nested2?.tokenPercent).toBe(0)
    expect(implB?.tokens).toBeNull()
    expect(implB?.tokensText).toBe('—')
    expect(implB?.tokenPercent).toBeNull()
  })

  it('does NOT pull observedAt into the axis when every member already has an endpoint', () => {
    const endedNodes = liveNodes().filter((item) => ['a-arch', 'a-verify'].includes(item.agentId))
    const model = buildFleetTimeline(snapshot({
      agentNodes: endedNodes,
      subagentCount: 2,
      runtimeCatalog: 'ok',
      runtimeObservedAt: at(OBSERVED_MS + 900_000),
    }))
    expect(model.canDraw).toBe(true)
    expect(model.axisStart).toBe(T0)
    // latest endpoint is a-verify at T0+100k; observedAt (T0+1.2M) must not stretch the axis
    expect(model.axisEnd).toBe(T0 + 100_000)
    expect(model.rows.every((row) => row.kind === 'ended')).toBe(true)
  })

  it('observedAt missing → nothing is drawn and the current clock is never substituted', () => {
    const model = buildFleetTimeline(liveSnapshot({ runtimeObservedAt: null }))
    expect(model.canDraw).toBe(false)
    expect(model.axisStart).toBeNull()
    expect(model.axisEnd).toBeNull()
    expect(model.rows).toHaveLength(12)
    expect(model.rows.every((row) => row.startPercent === null && row.endPercent === null)).toBe(true)
    expect(model.rows.every((row) => row.trackState === 'missing-observed')).toBe(true)
    const implA = model.rows.find((row) => row.agentId === 'a-impl-a')
    expect(implA?.kind).toBe('start')
    expect(implA?.endAt).toBeNull()
    expect(implA?.text).toContain('观察时间缺失，未绘制轨道')
    expect(model.notes.join(' ')).toContain('观察时间缺失：时间线不绘制（不使用当前时间代替）。')
    expect(model.ariaLabel).toContain('观察时间缺失，未绘制轨道')
    expect(model.notes.join(' ')).not.toContain('目录共 12')
  })

  it('missing createdAt → unknown row; rows still show status/tokens but no track', () => {
    const model = buildFleetTimeline(snapshot({
      agentNodes: [
        node('no-created', '无起点成员', { running: false, tokens: 42, lastTurnEndedAt: T0, timelineEnd: T0 }),
        node('has-created', '有起点成员', { running: false, tokens: 7, createdAt: T0, lastTurnEndedAt: T0 + 10_000, timelineEnd: T0 + 10_000 }),
      ],
      subagentCount: 2,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    }))
    expect(model.canDraw).toBe(true)
    const missing = model.rows.find((row) => row.agentId === 'no-created')
    expect(missing?.kind).toBe('unknown')
    expect(missing?.trackState).toBe('missing-created')
    expect(missing?.startPercent).toBeNull()
    expect(missing?.text).toContain('缺少创建时间')
    expect(missing?.tokens).toBe(42)
    expect(model.notes.join(' ')).toContain('部分成员缺少创建时间，未绘制轨道：无起点成员。')
    expect(model.axisStart).toBe(T0)
    expect(model.axisEnd).toBe(T0 + 10_000)
  })

  it('honest empty/unavailable states and truncation notes', () => {
    const oldHost = buildFleetTimeline(snapshot({ subagentCount: null }))
    expect(oldHost.available).toBe(true)
    expect(oldHost.rows).toEqual([])
    expect(oldHost.canDraw).toBe(false)
    expect(oldHost.notes.join(' ')).toContain('旧 Host 或缺少 agentNodes')
    expect(oldHost.ariaLabel).toContain('不可用')

    const unavailable = buildFleetTimeline(snapshot({ runtimeCatalog: 'unavailable', agentNodes: liveNodes(), runtimeObservedAt: OBSERVED }))
    expect(unavailable.rows).toEqual([])
    expect(unavailable.notes.join(' ')).toContain('子代理目录不可用')

    const empty = buildFleetTimeline(snapshot({ agentNodes: [], runtimeCatalog: 'ok', subagentCount: 0, runtimeObservedAt: OBSERVED }))
    expect(empty.rows).toEqual([])
    expect(empty.notes.join(' ')).toContain('尚无子代理成员')

    const ambiguous = buildFleetTimeline(snapshot({ agentNodes: [], runtimeCatalog: 'partial', subagentCount: 2, runtimeObservedAt: OBSERVED }))
    expect(ambiguous.notes.join(' ')).toContain('可读范围内暂无可识别成员')
    expect(ambiguous.notes.join(' ')).not.toContain('尚无子代理成员')

    const truncated = buildFleetTimeline(snapshot({
      agentNodes: liveNodes().slice(0, 2),
      subagentCount: 40,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    }))
    expect(truncated.rows).toHaveLength(2)
    expect(truncated.notes.join(' ')).toContain('最多显示 32 个，另有 38 个未入图')
    expect(truncated.ariaLabel).not.toContain('40 个成员')
  })

  it('flags inherited tokens in timeline notes/aria', () => {
    const model = buildFleetTimeline(liveSnapshot())
    expect(model.notes.join(' ')).toContain('Token 读数含继承历史')
    expect(model.rows.find((row) => row.agentId === 'a-impl-a')?.ariaLabel).toContain('含继承')
  })
})

describe('formationGraphModel — token share and formatting helpers', () => {
  it('sums known tokens, keeps unknown separate and exposes coverage plus inherited caveat', () => {
    const model = tokenShare(liveNodes(), plannedSeatIdsOf(build))
    expect(model.total).toBe(7730)
    expect(model.totalText).toBe('7.7k')
    expect(model.counts).toMatchObject({
      total: 12,
      assigned: 4,
      mobile: 8,
      running: 2,
      idle: 9,
      unknownStatus: 1,
      knownTokens: 11,
      unknownTokens: 1,
    })
    expect(model.assignedTokens).toBe(6400)
    expect(model.mobileTokens).toBe(1330)
    expect(model.assignedPercent).toBe(82.8)
    expect(model.mobilePercent).toBe(17.2)
    expect(model.runningTokens).toBe(5800)
    expect(model.inheritedCount).toBe(1)
    expect(model.inheritedKnown).toBe(1)
    expect(model.inheritedTokens).toBe(5000)
    expect(model.empty).toBe(false)
    expect(model.members.map((member) => member.agentId).slice(0, 4)).toEqual(['a-impl-a', 'a-arch', 'a-helper', 'a-nested'])
    expect(model.members.find((member) => member.agentId === 'a-impl-a')).toMatchObject({ assigned: true, running: true, inherited: true, percent: 64.7 })
    expect(model.members.find((member) => member.agentId === 'a-dup')?.assigned).toBe(false)
    expect(model.members.find((member) => member.agentId === 'a-dup')?.seatId).toBeNull()
    expect(model.members.find((member) => member.agentId === 'a-nested-2')).toMatchObject({ tokens: 0, percent: 0 })
    expect(model.notes.join(' ')).toContain('Token 有读数 11/12 个成员')
    expect(model.notes.join(' ')).toContain('含继承历史')
    expect(model.notes.join(' ')).toContain('合计可能重复')
    expect(model.ariaLabel).toContain('已知合计 7.7k（含继承历史，1 个 fork 成员可能重复）')
    expect(model.ariaLabel).toContain('覆盖 11/12 个成员')
    expect(model.ariaLabel).toContain('已归位 6.4k（82.8%）')
    expect(model.ariaLabel).toContain('机动 1.3k（17.2%）')
    expect(model.ariaLabel).toContain('运行中 2 人 5.8k')
    expect(model.ariaLabel).toContain('1 个成员 Token 未知（不计入合计，不按 0 计）')
  })

  it('all-unknown tokens → — (not 0, not 100%); real zeros stay 0; empty list is empty', () => {
    const unknown = tokenShare([node('u1', '未知一', { running: false }), node('u2', '未知二', { running: null, seatId: null })])
    expect(unknown.total).toBeNull()
    expect(unknown.totalText).toBe('—')
    expect(unknown.members).toEqual([])
    expect(unknown.empty).toBe(false)
    expect(unknown.notes.join(' ')).toContain('成员均未报告 Token')
    expect(unknown.ariaLabel).toContain('—（覆盖 0/2')
    expect(unknown.ariaLabel).not.toContain('100%')

    const zero = tokenShare([node('z1', '零用量', { tokens: 0, running: false }), node('z2', '无读数', { tokens: null })])
    expect(zero.total).toBe(0)
    expect(zero.totalText).toBe('0')
    expect(zero.members).toHaveLength(1)
    expect(zero.members[0]?.tokens).toBe(0)
    expect(zero.members[0]?.percent).toBe(0)
    expect(zero.ariaLabel).toContain('已知合计 0')
    expect(zero.ariaLabel).toContain('1 个成员 Token 未知')

    const empty = tokenShare([])
    expect(empty.empty).toBe(true)
    expect(empty.total).toBeNull()
    expect(empty.notes.join(' ')).toContain('尚无成员')
    expect(empty.ariaLabel).toBe('Token 构成：尚无成员，无 Token 数据')
  })

  it('scopes 归位 to planned seats and keeps duplicate/stale seat claims as 机动', () => {
    const nodes = [
      node('first', '先占', { seatId: 'build-arch', seatSource: 'name', tokens: 10, running: false }),
      node('second', '后占', { seatId: 'build-arch', seatSource: 'tool', tokens: 20, running: false }),
      node('stale', '外席', { seatId: 'review-logic', seatSource: 'name', tokens: 30, running: false }),
    ]
    const model = tokenShare(nodes, new Set(['build-arch']))
    expect(model.counts).toMatchObject({ assigned: 1, mobile: 2 })
    expect(model.members.find((member) => member.agentId === 'first')?.assigned).toBe(true)
    expect(model.members.find((member) => member.agentId === 'second')?.assigned).toBe(false)
    expect(model.members.find((member) => member.agentId === 'stale')?.assigned).toBe(false)
    expect(model.assignedTokens).toBe(10)
    expect(model.mobileTokens).toBe(50)
  })

  it('formats compact tokens, durations, model labels and status words consistently', () => {
    expect(formatCompactTokens(0)).toBe('0')
    expect(formatCompactTokens(999)).toBe('999')
    expect(formatCompactTokens(12_345)).toBe('12.3k')
    expect(formatCompactTokens(1_234_567)).toBe('1.2M')
    expect(formatCompactTokens(null)).toBe('—')
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(850)).toBe('850ms')
    expect(formatDuration(12_400)).toBe('12.4s')
    expect(formatDuration(10_000)).toBe('10s')
    expect(formatDuration(125_000)).toBe('2m 05s')
    expect(formatDuration(3_780_000)).toBe('1h 03m')
    expect(actualModelOf('deepseek-chat', 'deepseek', 'high')).toBe('deepseek/deepseek-chat · high')
    expect(actualModelOf('deepseek-chat', null, null)).toBe('deepseek-chat')
    expect(actualModelOf(null, 'deepseek', 'high')).toBe('—')
    expect(statusTextOf('running')).toBe('运行中')
    expect(statusTextOf('idle')).toBe('未运行')
    expect(statusTextOf('unknown')).toBe('状态未知')
    expect(statusTextOf('planned')).toBe('未归位')
    expect(agentStatusOf({ running: true })).toBe('running')
    expect(agentStatusOf({ running: false })).toBe('idle')
    expect(agentStatusOf({ running: null })).toBe('unknown')
  })
})

// ---------------------------------------------------------------------------
// DOM — FormationNetwork
// ---------------------------------------------------------------------------

/** 32 displayed members: the 12-node crew + 20 extra mobile roots (26 roots total). */
function largeSnapshot(): FormationSnapshot {
  const extra = Array.from({ length: 20 }, (_, index) => node(`m-${index}`, `机动-${index}`, {
    parentId: ROOT_SESSION,
    running: index === 0,
    live: true,
    tokens: 10 * (index + 1),
    steps: 1,
    turns: 1,
    createdAt: T0 + 10_000 + index * 1_000,
    lastTurnEndedAt: T0 + 20_000 + index * 1_000,
    timelineEnd: T0 + 20_000 + index * 1_000,
  }))
  return liveSnapshot({ agentNodes: [...liveNodes(), ...extra], subagentCount: 32 })
}

function runningDetailsOf(container: HTMLElement): HTMLDetailsElement {
  const details = container.querySelector<HTMLDetailsElement>('details[data-running-details]')
  if (details === null) throw new Error('running details missing')
  return details
}

describe('FormationNetwork — wide layout', () => {
  it('renders a neutral ledger: lead row, stage columns, seat cards, nested descendants and edges', () => {
    const { container } = render(<FormationNetwork snapshot={liveSnapshot()} width={720} />)
    const network = networkOf(container)
    expect(network.getAttribute('data-layout')).toBe('wide')
    expect(network.getAttribute('data-execution')).toBe('live')
    expect(network.getAttribute('data-has-agent-data')).toBe('true')
    expect(network.getAttribute('data-swarm-v09')).toBe('network')
    expect(network.querySelectorAll('[data-graph-columns] > [data-chart="graph-stage"]')).toHaveLength(4)

    // neutral ledger sheet: SW.sheet + 1px border + RADIUS.sheet, no gradient/shadow
    const visual = network.querySelector<HTMLElement>('[data-graph-visual="true"]') as HTMLElement
    expect(visual.getAttribute('role')).toBe('img')
    expect(visual.style.background).toContain('--sw-sheet')
    expect(visual.style.borderRadius).toBe('12px')
    expect(visual.style.border).toContain('1px solid')
    expect(visual.style.boxShadow).toBe('')

    // lead row: brand mark + 主理人 + note; the old English LEAD eyebrow is gone
    const lead = network.querySelector<HTMLElement>('[data-node="lead"]') as HTMLElement
    expect(lead.textContent).toContain('主理人')
    expect(lead.textContent).toContain('编队 12 人 · 运行中 2（1 未知）')
    expect(lead.textContent).not.toContain('LEAD')
    expect(lead.querySelector('svg')).not.toBeNull()
    expect(lead.querySelector('[data-lead-counts]')?.textContent).toBe('已入图 12 · 机动 8')
    expect(network.textContent).not.toContain('SWARM')
    expect(network.textContent).not.toContain('v0.9')

    // bus: 4 static paths (1 active accent, 3 neutral), static ticks, no SVG gradients or flow overlays
    const bus = network.querySelector<HTMLElement>('[data-graph-bus]') as HTMLElement
    const busPaths = [...bus.querySelectorAll('path[data-edge^="lead-stage:"]')]
    expect(busPaths).toHaveLength(4)
    expect(busPaths.filter((path) => path.getAttribute('data-active') === 'true')).toHaveLength(1)
    expect(bus.querySelector('linearGradient, radialGradient, defs')).toBeNull()
    expect(bus.querySelectorAll('path[data-swarm-flow]')).toHaveLength(0)
    expect(busPaths.filter((path) => path.getAttribute('data-active') === 'true')[0]?.getAttribute('stroke')).toContain('--sw-accent')
    expect(busPaths.filter((path) => path.getAttribute('data-active') === 'false')[0]?.getAttribute('stroke')).toContain('--sw-edge')
    expect(bus.querySelectorAll('rect')).toHaveLength(4)
    expect(network.querySelectorAll('[data-edge-kind="stage-seat"]')).toHaveLength(5)
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(6)
    expect(network.querySelector('[data-edge="lead-mobile"]')).not.toBeNull()
    expect(network.querySelectorAll('[data-edge^="parent-child:"]')).toHaveLength(2)
    expect(network.querySelectorAll('[data-parent-edge^="parent-child:"]')).toHaveLength(1)
    expect(network.querySelectorAll('[data-edge]')).toHaveLength(22)

    // stage headers: mono accent number + 14/600 name + 归位 x/y; neutral progress; no lane colour bar
    const stages = [...network.querySelectorAll<HTMLElement>('[data-chart="graph-stage"]')]
    expect(stages).toHaveLength(4)
    expect(stages.map((stage) => stage.querySelector('[data-stage-number]')?.textContent)).toEqual(['01', '02', '03', '04'])
    expect(stages.map((stage) => stage.querySelector('[data-stage-name]')?.textContent)).toEqual(['架构', '实现', '集成', '验收'])
    expect(stages.map((stage) => stage.querySelector('[data-stage-bound]')?.textContent)).toEqual(['归位 1/1', '归位 2/2', '归位 0/1', '归位 1/1'])
    expect(stages[0]?.querySelector('[data-stage-number]')?.getAttribute('style')).toContain('--sw-accent-ink')
    expect(stages[0]?.querySelector('[data-stage-name]')?.getAttribute('style')).toContain('14px')
    expect(stages[0]?.querySelector('[data-stage-name]')?.getAttribute('style')).toContain('font-weight: 600')
    const progress = stages[1]?.querySelector<HTMLElement>('[data-stage-progress] > span') as HTMLElement
    expect(progress.style.width).toBe('100%')
    expect(progress.style.background).toContain('--sw-accent')
    const emptyProgress = stages[2]?.querySelector<HTMLElement>('[data-stage-progress] > span') as HTMLElement
    expect(emptyProgress.style.width).toBe('0%')
    expect(network.querySelectorAll('[data-stage-running]')).toHaveLength(1)
    expect(stages[1]?.querySelector('[data-stage-running]')?.textContent).toContain('1 运行中')
    expect(stages[1]?.querySelector('[data-stage-running] [data-state-shape="solid"]')).not.toBeNull()
    expect(stages[2]?.querySelector('[data-stage-unfilled]')?.textContent).toBe('1 席未归位')

    // running seat: static 2px green left bar + solid dot + 运行中; no pulse/halo/glow/shadow
    const implA = seatCard(container, 'build-impl-a')
    expect(implA.getAttribute('data-bound')).toBe('true')
    expect(implA.getAttribute('data-status')).toBe('running')
    expect(implA.getAttribute('data-running')).toBe('true')
    expect(implA.textContent).toContain('实现甲')
    expect(implA.textContent).toContain('运行中')
    expect(implA.textContent).toContain('登记归位')
    expect(implA.textContent).toContain('5k')
    expect(implA.textContent).toContain('deepseek/deepseek-chat · medium')
    expect(implA.textContent).toContain('W backend/**')
    expect(implA.querySelector('[data-state-shape="solid"]')).not.toBeNull()
    expect(implA.querySelector('[data-swarm-pulse="true"]')).toBeNull()
    expect(implA.querySelector('[data-running-bar="true"]')).not.toBeNull()
    expect(implA.querySelector('[data-running-bar="true"]')?.getAttribute('style')).toContain('--sw-green')
    expect(implA.style.backgroundColor).toContain('--sw-card')
    expect(implA.style.boxShadow).toBe('')
    const inherited = implA.querySelector('[data-badge="inherited"]')
    expect(inherited?.getAttribute('aria-label')).toBe('继承上下文：token/回合/步数含继承历史')
    expect(inherited?.textContent).toBe('↳ 继承上下文 · 4 事件')
    expect(inherited?.getAttribute('style') ?? '').not.toContain('violet')

    // idle seat: hollow ring, no green bar, R chip
    const arch = seatCard(container, 'build-arch')
    expect(arch.getAttribute('data-status')).toBe('idle')
    expect(arch.textContent).toContain('未运行')
    expect(arch.textContent).toContain('架构甲')
    expect(arch.textContent).toContain('1.2k')
    expect(arch.textContent).toContain('R 只读')
    expect(arch.querySelector('[data-state-shape="ring"]')).not.toBeNull()
    expect(arch.getAttribute('data-running')).toBe('false')
    expect(arch.querySelector('[data-running-bar="true"]')).toBeNull()
    expect(arch.innerHTML).not.toContain('--sw-green')

    // unknown projection: dashed ring + 状态未知 + —, never 0
    const implB = seatCard(container, 'build-impl-b')
    expect(implB.getAttribute('data-status')).toBe('unknown')
    expect(implB.textContent).toContain('状态未知')
    expect(implB.textContent).toContain('实现乙')
    expect(implB.querySelector('[data-state-shape="dashed-ring"]')).not.toBeNull()
    expect(implB.querySelector('[data-token-value="true"]')?.textContent).toBe('—')
    expect(implB.textContent).toContain('模型')
    expect(implB.querySelector('[data-agent-model="true"]')?.textContent).toBe('—')
    expect(implB.textContent).not.toContain('0 回合')

    // planned seat: dashed card, dashed square, 未归位, planned model, no agent name
    const integrate = seatCard(container, 'build-integrate')
    expect(integrate.getAttribute('data-bound')).toBe('false')
    expect(integrate.getAttribute('data-status')).toBe('planned')
    expect(integrate.textContent).toContain('未归位')
    expect(integrate.querySelector('[data-state-shape="planned-ring"]')).not.toBeNull()
    expect(integrate.style.border).toContain('dashed')
    expect(integrate.style.backgroundColor).toBe('transparent')
    expect(integrate.textContent).toContain('计划模型')
    expect(integrate.textContent).toContain('主模型')
    expect(integrate.textContent).toContain('medium')
    expect(integrate.querySelector('[data-agent]')).toBeNull()
    expect(integrate.querySelector('[data-running-bar="true"]')).toBeNull()

    // nested descendant under the assigned agent (inside the seat card), with its own nested child
    expect(within(implA).getByText('嵌套侦察')).toBeTruthy()
    expect(within(implA).getByText('二级嵌套')).toBeTruthy()
    const nestedEdge = implA.querySelector('[data-edge="parent-child:a-impl-a->a-nested"]') as HTMLElement
    expect(nestedEdge).not.toBeNull()
    expect(nestedEdge.querySelector('[data-edge="parent-child:a-nested->a-nested-2"]')).not.toBeNull()
    expect(nestedEdge.getAttribute('data-edge-kind')).toBe('parent-child')
    expect(nestedEdge.textContent).toContain('↳ 来自 实现甲')
    // nested children carry their own state shape + text (never colour alone)
    expect(nestedEdge.querySelector('[data-state-inline]')?.textContent).toContain('未运行')
    expect(nestedEdge.querySelector('[data-state-shape="ring"]')).not.toBeNull()

    // assigned child of an agent keeps its seat and names its parent
    const verify = seatCard(container, 'build-verify')
    expect(verify.getAttribute('data-bound')).toBe('true')
    expect(verify.textContent).toContain('验收执行')
    expect(verify.textContent).toContain('↳ 父级 实现甲')
    expect(verify.textContent).toContain('R 只读')
    expect(verify.querySelector('[data-parent-edge="parent-child:a-impl-a->a-verify"]')).not.toBeNull()

    // mobile group: default-closed disclosure OUTSIDE role=img; summary carries the counts,
    // the plain 2-column list stays in the DOM (members/cards/fold controls preserved).
    const mobileDetails = network.querySelector<HTMLDetailsElement>('details[data-mobile-details]') as HTMLDetailsElement
    expect(mobileDetails).not.toBeNull()
    expect(mobileDetails.open).toBe(false)
    expect(visual.contains(mobileDetails)).toBe(false)
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('机动 / 未归位：8 人 · 1 运行中')
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('直属未归位 + 嵌套后代')
    const mobile = network.querySelector<HTMLElement>('[data-node="mobile"]') as HTMLElement
    expect(mobile).not.toBeNull()
    expect(mobileDetails.contains(mobile)).toBe(true)
    expect(mobile.getAttribute('data-empty')).toBe('false')
    expect(mobile.textContent).toContain('1 个席位已占')
    expect(mobile.textContent).toContain('1 个席位不在当前编队')
    expect(mobile.textContent).toContain('2 个父级成环/自指')
    expect(within(mobile).getByText('机动分析')).toBeTruthy()
    expect(within(mobile).getByText('缺失父级')).toBeTruthy()
    expect(within(mobile).getByText('环甲')).toBeTruthy()
    expect(within(mobile).getByText('环乙')).toBeTruthy()
    expect(within(mobile).getByText('占位重复')).toBeTruthy()
    expect(within(mobile).getByText('外部席位')).toBeTruthy()
    const helper = mobile.querySelector<HTMLElement>('[data-edge="mobile-agent:a-helper"]') as HTMLElement
    expect(helper.textContent).toContain('机动分析')
    expect(helper.getAttribute('data-running')).toBe('true')
    expect(helper.querySelector('[data-state-shape="solid"]')).not.toBeNull()
    expect(helper.querySelector('[data-running-bar="true"]')).not.toBeNull()
    expect(mobile.querySelector('[data-edge="mobile-agent:a-nested"]')).toBeNull()
    expect(mobile.querySelector('[data-badge="duplicate-seat"]')?.textContent).toBe('席位已占')
    expect(mobile.querySelector('[data-badge="unknown-seat"]')?.textContent).toBe('未知席位')
    expect(mobile.querySelector('[data-badge="orphan"]')?.textContent).toBe('父级成环')
    expect(mobile.textContent).toContain('父级成环/自指')
    expect(mobile.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(6)
    expect(mobile.querySelector('[data-mobile-roots="true"]')?.getAttribute('style')).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0(px)?,\s*1fr\)\)/)

    // legend + W/R/lineage key are ONE real text row outside role=img (the sheet foot is merged
    // into it; the four states stay visible and never rely on colour alone)
    const legend = network.querySelector<HTMLElement>('[data-graph-legend="true"]') as HTMLElement
    expect(legend).not.toBeNull()
    expect(visual.contains(legend)).toBe(false)
    expect(legend.querySelectorAll('[data-state-shape]')).toHaveLength(4)
    expect(legend.textContent).toContain('运行中')
    expect(legend.textContent).toContain('未运行')
    expect(legend.textContent).toContain('状态未知')
    expect(legend.textContent).toContain('未归位')
    expect(legend.textContent).toContain('↳ 继承 / 嵌套')
    expect(legend.textContent).toContain('连线 = 归属 · 只读')
    const foot = network.querySelector<HTMLElement>('[data-graph-foot="true"]') as HTMLElement
    expect(foot).toBe(legend)
    expect(foot.textContent).toContain('W 写域 · R 只读 · ↳ 继承 / 嵌套 · 虚线 = 计划席位')
    expect(foot.textContent).not.toContain('未入图')

    // ONE compact visible summary note; the full caveat list stays in the aria-label + 数据来源与口径
    const summaryNotes = [...network.querySelectorAll<HTMLElement>('[data-note="graph"]')]
    expect(summaryNotes).toHaveLength(1)
    expect(summaryNotes[0]?.textContent).toContain('Token 已知合计含继承历史（可能重复）')
    expect(summaryNotes[0]?.textContent).toContain('Token 口径见「会话成本」与「数据来源与口径」')
    expect(network.textContent).toContain('不在当前编队')
    expect(network.textContent).not.toContain('非计费')
    expect(network.textContent).not.toContain('四桶合计')
    expect(network.querySelector('[data-note="graph-token-scope"]')).toBeNull()
    const img = within(network).getByRole('img', { name: /编队图（宽布局）/ })
    const label = img.getAttribute('aria-label') ?? ''
    expect(label).toContain('主理人 → 4 阶段 / 5 席位')
    expect(label).toContain('已入图成员：已归位 4，未归位 1，机动 8')
    expect(label).toContain('运行中 2，状态未知 1')
    expect(label).toContain('Token 已知合计 7.7k（含继承，可能重复）')
    expect(label).toContain('成员详情见后附可读列表')
    expect(label).not.toContain('a-impl-a')
    // full notes stay in the image aria-label (no visible repetition)
    expect(label).toContain('指向已占用席位')
    expect(label).toContain('当前编队之外')
    expect(label).toContain('四桶合计')
    expect(label).toContain('非计费')
    // readable hidden list carries every seat/member detail and sits outside role=img
    const readable = within(network).getByRole('list', { name: '编队成员可读列表' })
    expect(visual.contains(readable)).toBe(false)
    expect(readable.textContent).toContain('席位 实现 A（build-impl-a）：已归位 · 实现甲')
    expect(readable.textContent).toContain('席位 集成与构建（build-integrate）：未归位')
    expect(readable.textContent).toContain('机动 / 未归位：机动（直属） · 机动分析：运行中')
    expect(readable.textContent).toContain('父级 实现甲')

    // QP: panel injects the shared stylesheet once; the chart never injects its own
    expect(network.querySelector('style[data-swarm-graph-style]')).toBeNull()
    expectNoLegacyDecoration(network)
    expectTypeScale(network)
  })

  it('renders honest plan-only fallback for an old Host and for an unavailable catalog', () => {
    const { container, unmount } = render(<FormationNetwork snapshot={snapshot({ subagentCount: null })} width={720} />)
    let network = networkOf(container)
    expect(network.getAttribute('data-layout')).toBe('wide')
    expect(network.getAttribute('data-execution')).toBe('unavailable')
    expect(network.getAttribute('data-has-agent-data')).toBe('false')
    expect(network.querySelectorAll('[data-chart="graph-seat"]')).toHaveLength(5)
    expect(network.querySelectorAll('[data-chart="graph-seat"][data-bound="false"]')).toHaveLength(5)
    expect(network.querySelectorAll('[data-chart="graph-seat"][data-status="planned"]')).toHaveLength(5)
    expect(network.querySelectorAll('[data-chart="graph-seat"] [data-agent]')).toHaveLength(0)
    expect(network.querySelector('[data-node="mobile"]')).toBeNull()
    expect(network.textContent).toContain('未归位')
    expect(network.textContent).toContain('执行数据不可用')
    // visible note trims the duplicated "旧 Host" wording; the full note stays in the aria-label
    expect(network.textContent).toContain('缺少 agentNodes：编队图/执行数据不可用，仅显示计划层')
    expect(network.textContent).not.toContain('旧 Host')
    expect(network.textContent).not.toContain('运行中')
    expect(network.textContent).not.toContain('已派')
    expect(network.textContent).not.toContain('实现甲')
    // no state legend for plan-only (no 运行中) and no green anywhere
    const legend = network.querySelector<HTMLElement>('[data-graph-legend="true"]') as HTMLElement
    expect(legend).not.toBeNull()
    expect(legend.querySelectorAll('[data-state-shape]')).toHaveLength(0)
    expect(legend.textContent).toContain('W 写域 · R 只读 · ↳ 继承 / 嵌套 · 虚线 = 计划席位')
    expect(legend.textContent).not.toContain('运行中')
    expect(network.querySelectorAll('[data-state-shape="solid"]')).toHaveLength(0)
    expect(network.querySelectorAll('[data-running-bar]')).toHaveLength(0)
    expect(network.innerHTML).not.toContain('--sw-green')
    expect(network.querySelector('[data-graph-foot]')?.textContent).not.toContain('已入图')
    const label = within(network).getByRole('img', { name: /编队图（宽布局）/ }).getAttribute('aria-label') ?? ''
    expect(label).toContain('旧 Host 或缺少 agentNodes')
    expect(label).toContain('执行数据不可用，仅计划层；未归位 5')
    expect(label).not.toContain('运行中')
    // only lead→stage + stage→seat edges
    expect(network.querySelectorAll('[data-edge]')).toHaveLength(9)
    expectNoLegacyDecoration(network)
    expectTypeScale(network)
    unmount()

    const stale = render(<FormationNetwork snapshot={liveSnapshot({ runtimeCatalog: 'unavailable' })} width={720} />)
    network = networkOf(stale.container)
    expect(network.getAttribute('data-execution')).toBe('unavailable')
    expect(network.textContent).toContain('子代理目录不可用')
    expect(network.textContent).not.toContain('实现甲')
    expect(network.querySelectorAll('[data-chart="graph-seat"][data-bound="true"]')).toHaveLength(0)
    expect(network.textContent).not.toContain('0/5')
  })

  it('shows empty and ambiguous empty listings honestly (no fabricated 0)', () => {
    const { container, unmount } = render(<FormationNetwork
      snapshot={snapshot({ agentNodes: [], runtimeCatalog: 'ok', subagentCount: 0, runtimeObservedAt: OBSERVED })}
      width={720}
    />)
    let network = networkOf(container)
    expect(network.getAttribute('data-execution')).toBe('empty')
    expect(network.textContent).toContain('当前没有子代理成员')
    expect(network.querySelector('[data-node="mobile"]')?.textContent).toContain('无机动成员')
    expect(network.querySelectorAll('[data-chart="graph-seat"][data-bound="true"]')).toHaveLength(0)
    expect(network.querySelector('[data-lead-counts]')?.textContent).toBe('已入图 0 · 机动 0')
    expect(network.querySelector('[data-graph-foot]')?.textContent).not.toContain('已入图')
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('机动 / 未归位：0 人')
    expect(network.querySelector('[data-note="graph-empty"]')?.textContent).toContain('当前没有子代理成员')
    unmount()

    const ambiguous = render(<FormationNetwork
      snapshot={snapshot({ agentNodes: [], runtimeCatalog: 'partial', subagentCount: 3, runtimeObservedAt: OBSERVED })}
      width={720}
    />)
    network = networkOf(ambiguous.container)
    expect(network.getAttribute('data-execution')).toBe('empty')
    expect(network.textContent).toContain('可读范围内暂无可识别成员')
    expect(network.textContent).not.toContain('当前没有子代理成员')
    expect(network.textContent).toContain('不据此判断为 0')
    expect(network.querySelector('[data-node="lead"]')?.textContent).toContain('可读范围内无成员')
    expect(network.querySelector('[data-lead-counts]')?.textContent).toBe('成员计数 —')
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('机动 / 未归位：成员计数 —')
    expect(network.querySelector('[data-note="graph-empty"]')?.textContent).toContain('不据此判断为 0')
    expect(network.querySelector('[data-graph-foot]')?.textContent).not.toContain('已入图')
    expect(within(network).getByRole('img', { name: /编队图/ }).getAttribute('aria-label')).toContain('可读范围内无成员（不能据此判断为 0）')
  })

  it('notes truncation and missing visible assignments without inventing nodes', () => {
    const nodes = liveNodes().slice(0, 3)
    const { container } = render(<FormationNetwork
      snapshot={snapshot({
        agentNodes: nodes,
        subagentCount: 40,
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
        seatAssignments: [{ seatId: 'build-verify', agentId: 'a-verify', agentName: '验收执行', source: 'tool', boundAt: '2026-12-30T02:00:00.000Z' }],
      })}
      width={720}
    />)
    const network = networkOf(container)
    const summaryNote = network.querySelector<HTMLElement>('[data-note="graph"]') as HTMLElement
    expect(summaryNote).not.toBeNull()
    expect(summaryNote.textContent).toContain('最多显示 32 个，另有 37 个未入图')
    expect(summaryNote.textContent).toContain('计数仅基于已入图 3 个成员')
    expect(summaryNote.textContent).toContain('含 1 个已归位席未显示在成员列表中')
    expect(summaryNote.textContent).toContain('Token 口径见「会话成本」与「数据来源与口径」')
    expect(network.querySelector('[data-lead-counts]')?.textContent).toBe('已入图 3 · 机动 0')
    expect(network.querySelector('[data-graph-foot]')?.textContent).not.toContain('未入图')
    expect(network.querySelectorAll('[data-chart="graph-seat"][data-bound="true"]')).toHaveLength(3)
    expect(network.querySelector('[data-seat="build-verify"]')?.textContent).toContain('未归位')
    expect(network.querySelector('[data-seat="build-verify"] [data-agent]')).toBeNull()
    expect(within(network).getByRole('img', { name: /编队图/ }).getAttribute('aria-label')).toContain('另有 37 个未入图')
    expectTypeScale(network)
  })
})

describe('FormationNetwork — narrow 420px layout and overflow safety', () => {
  it('uses the neutral vertical rail layout with no SVG bus and keeps every node/edge', () => {
    const { container } = render(<FormationNetwork snapshot={liveSnapshot()} width={420} />)
    const network = networkOf(container)
    expect(network.getAttribute('data-layout')).toBe('narrow')
    expect(network.querySelector('[data-graph-bus]')).toBeNull()
    expect(network.querySelector('[data-graph-columns]')).toBeNull()
    const rail = network.querySelector<HTMLElement>('[data-graph-rail="true"]') as HTMLElement
    expect(rail).not.toBeNull()
    expect(rail.style.borderLeft).toContain('--sw-edge')
    expect(rail.getAttribute('style') ?? '').not.toContain('gradient')
    expect(network.querySelectorAll('[data-edge^="lead-stage:"]')).toHaveLength(4)
    expect(network.querySelectorAll('[data-edge]')).toHaveLength(22)
    expect(network.querySelectorAll('[data-parent-edge]')).toHaveLength(1)
    expect(network.querySelectorAll('[data-chart="graph-stage"]')).toHaveLength(4)
    expect(network.querySelectorAll('[data-chart="graph-seat"]')).toHaveLength(5)
    const mobile = network.querySelector('[data-node="mobile"]')
    expect(mobile).not.toBeNull()
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ })).toBeTruthy()
    expectNoHorizontalScroll(network)
    expectNoLegacyDecoration(network)
    expectTypeScale(network)
    expect(smallestFontSize(network)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  })

  it('does not introduce horizontal scrolling at 420px with long names, long models and the full 12-node crew', () => {
    const longName = '超长成员名称'.repeat(10)
    const longModel = 'very-long-provider-name/very-long-model-identifier-'.repeat(4)
    const nodes = liveNodes().map((item, index) => index === 1
      ? { ...item, agentName: longName, model: longModel }
      : index === 0
        ? { ...item, model: longModel }
        : item)
    const { container } = render(<FormationNetwork snapshot={liveSnapshot({ agentNodes: nodes })} width={420} />)
    const network = networkOf(container)
    expect(network.textContent).toContain(longName)
    const longSeat = seatCard(container, 'build-impl-a')
    expect(longSeat.textContent).toContain(longName)
    expect(longSeat.textContent).toContain(longModel)
    expectNoHorizontalScroll(network)
    expectNoLegacyDecoration(network)
    expectTypeScale(network)
    // wrapping/breaking is declared on the long text instead of forcing width
    const nameEls = [...network.querySelectorAll<HTMLElement>('[data-chart="graph-seat"] span')].filter((el) => el.textContent === longName)
    expect(nameEls.length).toBeGreaterThan(0)
    expect(nameEls.every((el) => el.style.overflowWrap === 'anywhere' && el.style.wordBreak === 'break-word')).toBe(true)
    const modelEl = network.querySelector<HTMLElement>('[data-agent-model="true"]') as HTMLElement
    expect(modelEl.style.overflowWrap).toBe('anywhere')
    expect(modelEl.style.wordBreak).toBe('break-word')
  })

  it('folds mobile roots beyond 6 with the control outside role=img and a complete readable list', () => {
    const { container } = render(<FormationNetwork snapshot={largeSnapshot()} width={420} />)
    const network = networkOf(container)
    const visual = network.querySelector<HTMLElement>('[data-graph-visual="true"]') as HTMLElement
    const mobileDetails = network.querySelector<HTMLDetailsElement>('details[data-mobile-details]') as HTMLDetailsElement
    expect(mobileDetails).not.toBeNull()
    expect(mobileDetails.open).toBe(false)
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('机动 / 未归位：28 人 · 2 运行中')
    expect(network.getAttribute('data-mobile-root-count')).toBe('26')
    expect(network.getAttribute('data-mobile-folded')).toBe('true')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe(String(MOBILE_FOLD_LIMIT))
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(network.querySelectorAll('[data-mobile-roots] > [data-node]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(visual.textContent).not.toContain('机动-19')
    expect(visual.querySelector('[data-node="agent:m-19"]')).toBeNull()
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('当前折叠：机动根成员显示前 6/26 个（另 20 个已折叠')
    expect(network.querySelector('[data-note="mobile-folded"]')?.textContent).toContain('已折叠 20 个机动根成员')

    // full readable list is never truncated by folding and sits outside role=img
    const readable = within(network).getByRole('list', { name: '编队成员可读列表' })
    expect(visual.contains(readable)).toBe(false)
    expect(readable.textContent).toContain('机动-19')
    expect(readable.querySelectorAll('li').length).toBeGreaterThan(32)

    // the fold control is a real button outside role=img, wired with aria-expanded/aria-controls
    const button = within(network).getByRole('button', { name: '展开其余 20 个机动成员' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.closest('[role="img"]')).toBeNull()
    expect(visual.contains(button)).toBe(false)
    const targetId = button.getAttribute('aria-controls') as string
    const target = network.querySelector<HTMLElement>(`[id="${targetId}"]`)
    expect(target?.hasAttribute('data-mobile-roots')).toBe(true)

    fireEvent.click(button)
    expect(network.getAttribute('data-mobile-folded')).toBe('false')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe('26')
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(26)
    expect(network.querySelectorAll('[data-mobile-roots] > [data-node]')).toHaveLength(26)
    expect(network.querySelector('[data-node="agent:m-19"]')).not.toBeNull()
    expect(mobileDetails.textContent).toContain('机动-19')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain('收起机动成员（保留前 6 个）')
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).not.toContain('当前折叠')
    expectNoLegacyDecoration(network)
    expectTypeScale(network)
  })
})

// ---------------------------------------------------------------------------
// DOM — FleetTimeline / TokenShareBar / MiniFormationGraph
// ---------------------------------------------------------------------------

describe('FleetTimeline', () => {
  it('renders real-text rows (no duplicate role=img), keeps folded rows in one readable list, and uses static QP marks', () => {
    const { container } = render(<FleetTimeline snapshot={liveSnapshot()} width={720} />)
    const timeline = container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.getAttribute('data-can-draw')).toBe('true')
    expect(timeline.getAttribute('data-row-count')).toBe('12')
    // Collapse by default: 12 rows > 8 → show the first 8, fold control outside the rows list.
    expect(timeline.getAttribute('data-row-folded')).toBe('true')
    expect(timeline.getAttribute('data-shown-row-count')).toBe(String(TIMELINE_FOLD_LIMIT))
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(within(timeline).getByRole('group', { name: /舰队时间线：12 个成员/ })).toBeTruthy()
    const fold = within(timeline).getByRole('button', { name: '展开其余 4 行' })
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    expect(fold.closest('[role="img"]')).toBeNull()
    const rowsId = fold.getAttribute('aria-controls') ?? ''
    expect(rowsId).not.toBe('')
    const rowsUl = timeline.querySelector<HTMLElement>(`[id="${rowsId}"]`) as HTMLElement
    expect(rowsUl).not.toBeNull()
    expect(rowsUl.tagName).toBe('UL')
    expect(rowsUl.hasAttribute('data-timeline-rows')).toBe(true)
    expect(rowsUl.contains(fold)).toBe(false)

    // a11y fix: rows are real text (no role=img / aria-label / title); only folded rows live in the readable list.
    const rowsFolded = [...timeline.querySelectorAll<HTMLElement>('[data-chart="fleet-row"]')]
    expect(rowsFolded.every((row) => row.tagName === 'LI')).toBe(true)
    expect(rowsFolded.every((row) => row.getAttribute('role') === null && row.getAttribute('aria-label') === null && row.getAttribute('title') === null)).toBe(true)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"][role="img"]')).toHaveLength(0)
    const readableRows = timeline.querySelectorAll('[data-timeline-readable-list] li')
    expect(readableRows).toHaveLength(4)
    const readableText = [...readableRows].map((row) => row.textContent).join('\n')
    expect(readableText).toContain('环甲')
    expect(readableText).toContain('外部席位')
    expect(readableText).not.toContain('架构甲')
    expect(readableText).not.toContain('实现甲')
    // group label states the fold so hidden rows are discoverable
    expect(within(timeline).getByRole('group', { name: /舰队时间线：12 个成员/ }).getAttribute('aria-label')).toContain('当前折叠：显示前 8/12 行（另 4 行在可读列表中')

    // collapsing hides rows from the DOM; expanding renders every row as text and removes the hidden list
    fireEvent.click(fold)
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(fold.textContent).toContain('收起至前 8 行')
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(12)
    expect(timeline.querySelector('[data-timeline-readable-list]')).toBeNull()
    expect(timeline.querySelector('[data-note="timeline-fold"]')).toBeNull()
    expect(within(timeline).getByRole('group', { name: /舰队时间线：12 个成员/ }).getAttribute('aria-label')).not.toContain('当前折叠')
    fireEvent.click(fold)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(timeline.querySelector('[data-note="timeline-fold"]')?.textContent).toContain('已折叠 4 行（默认显示前 8 行）')
    const rows = [...timeline.querySelectorAll<HTMLElement>('[data-chart="fleet-row"]')]
    expect(rows.map((row) => row.getAttribute('data-agent'))).toEqual([
      'a-arch', 'a-impl-a', 'a-impl-b', 'a-verify',
      'a-helper', 'a-nested', 'a-nested-2', 'a-orphan',
    ])
    const rowOf = (agentId: string): HTMLElement => rows.find((row) => row.getAttribute('data-agent') === agentId) as HTMLElement

    // running: static accent bar + static green dot/end marker + green left bar + active-since tick
    const implA = rowOf('a-impl-a')
    expect(implA.getAttribute('data-kind')).toBe('running')
    expect(implA.getAttribute('data-status')).toBe('running')
    expect(implA.querySelector('[data-timeline-bar]')?.getAttribute('data-bar-style')).toBe('running')
    expect(implA.querySelector('[data-timeline-end="running"]')).not.toBeNull()
    expect(implA.querySelector('[data-timeline-end="running"] [data-swarm-pulse]')).toBeNull()
    expect(implA.querySelector('[data-running-bar="true"]')).not.toBeNull()
    expect(implA.querySelector('[data-running-bar="true"]')?.getAttribute('style')).toContain('--sw-green')
    expect(implA.querySelector('[data-timeline-active-since="true"]')).not.toBeNull()
    expect(implA.textContent).toContain('运行中，延伸至观察时间')
    expect(implA.textContent).toContain('本轮开始')
    expect(implA.textContent).toContain('5k')
    expect(implA.textContent).toContain('3 回合 · 7 步')
    expect(implA.querySelector('[data-badge="inherited"]')?.textContent).toBe('↳ 继承上下文')
    expect(implA.querySelector('[data-row-tail]')?.textContent).toBe('运行中不等于完成')
    expect(implA.querySelector('[data-token-value="true"]')?.textContent).toBe('5k')
    const implALabel = implA.textContent ?? ''
    expect(implALabel).toContain('实现甲')
    expect(implALabel).toContain('实现 A · build-impl-a')
    expect(implALabel).toContain('运行中')
    // ended: neutral bar + diamond end; explicit text caveat
    const arch = rowOf('a-arch')
    expect(arch.getAttribute('data-kind')).toBe('ended')
    expect(arch.querySelector('[data-timeline-end="ended"]')?.getAttribute('data-end-status')).toBe('idle')
    expect(arch.querySelector('[data-timeline-bar]')).not.toBeNull()
    expect(arch.querySelector('[data-row-tail]')?.textContent).toBe('时间线终点不代表完成')
    expect(arch.textContent).toContain('最近回合结束')
    expect(arch.querySelector('[data-running-bar="true"]')).toBeNull()
    // start-only: no bar, no end marker, explicit text
    const implB = rowOf('a-impl-b')
    expect(implB.getAttribute('data-kind')).toBe('start')
    expect(implB.getAttribute('data-track-state')).toBe('drawn')
    expect(implB.querySelector('[data-timeline-bar]')).toBeNull()
    expect(implB.querySelector('[data-timeline-end]')).toBeNull()
    expect(implB.querySelector('[data-timeline-start]')).not.toBeNull()
    expect(implB.textContent).toContain('无终点，仅画起点')
    expect(implB.querySelector('[data-row-tail]')?.textContent).toBe('仅画起点')
    expect(implB.querySelector('[data-token-value="true"]')?.textContent).toBe('—')
    // real zero preserved
    const nested2 = rowOf('a-nested-2')
    expect(nested2.querySelector('[data-token-value="true"]')?.textContent).toBe('0')
    // idle row
    const verify = rowOf('a-verify')
    expect(verify.getAttribute('data-status')).toBe('idle')
    // notes + caption + axis
    expect(timeline.textContent).toContain('Token 读数含继承历史')
    expect(timeline.textContent).toContain(FLEET_TIMELINE_CAPTION)
    expect(timeline.querySelector('[data-axis-start]')?.textContent).toBeTruthy()
    expect(timeline.querySelector('[data-axis-end]')?.textContent).toBeTruthy()
    expectNoLegacyDecoration(timeline)
    expectTypeScale(timeline)
    expectNoHorizontalScroll(timeline)
    expect(smallestFontSize(timeline)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  })

  it('draws no bars and no axis when observedAt is missing; says why', () => {
    const { container } = render(<FleetTimeline snapshot={liveSnapshot({ runtimeObservedAt: null })} width={720} />)
    const timeline = container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.getAttribute('data-can-draw')).toBe('false')
    expect(timeline.querySelector('[data-axis]')).toBeNull()
    expect(timeline.querySelectorAll('[data-timeline-bar]')).toHaveLength(0)
    expect(timeline.querySelectorAll('[data-timeline-end]')).toHaveLength(0)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"][data-track-state="missing-observed"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    fireEvent.click(within(timeline).getByRole('button', { name: '展开其余 4 行' }))
    expect(timeline.querySelectorAll('[data-chart="fleet-row"][data-track-state="missing-observed"]')).toHaveLength(12)
    expect(timeline.textContent).toContain('观察时间缺失：时间线不绘制（不使用当前时间代替）。')
    expect(timeline.textContent).toContain('观察时间缺失：未绘制轨道（不使用当前时间代替）')
    // running rows are start-only in the model, never terminated at an earlier timelineEnd
    const implA = timeline.querySelector<HTMLElement>('[data-chart="fleet-row"][data-agent="a-impl-a"]') as HTMLElement
    expect(implA.getAttribute('data-kind')).toBe('start')
    expect(implA.textContent).toContain('观察时间缺失，未绘制轨道')
    expect(implA.querySelector('[data-row-tail]')?.textContent).toBe('未绘制轨道')
    expect(implA.textContent).not.toContain('最近回合结束')
    expectNoLegacyDecoration(timeline)
    expectTypeScale(timeline)
  })

  it('missing createdAt rows show — and a note; old Host / empty / truncated states are explicit', () => {
    const missing = render(<FleetTimeline snapshot={snapshot({
      agentNodes: [node('no-created', '无起点成员', { running: false, tokens: 42, timelineEnd: T0, lastTurnEndedAt: T0 })],
      subagentCount: 1,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
    })} width={420} />)
    let timeline = missing.container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.getAttribute('data-can-draw')).toBe('false')
    const row = timeline.querySelector<HTMLElement>('[data-chart="fleet-row"]') as HTMLElement
    expect(row.getAttribute('data-track-state')).toBe('missing-created')
    expect(row.querySelector('[data-track="none"]')?.textContent).toContain('缺少创建时间：未绘制轨道')
    expect(row.textContent).toContain('缺少创建时间')
    expect(timeline.textContent).toContain('部分成员缺少创建时间，未绘制轨道：无起点成员。')
    missing.unmount()

    const oldHost = render(<FleetTimeline snapshot={snapshot({ subagentCount: null })} width={720} />)
    timeline = oldHost.container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.getAttribute('data-row-count')).toBe('0')
    expect(timeline.textContent).toContain('旧 Host 或缺少 agentNodes：舰队时间线不可用。')
    expect(timeline.textContent).not.toContain('运行中')
    oldHost.unmount()

    const empty = render(<FleetTimeline snapshot={snapshot({ agentNodes: [], runtimeCatalog: 'ok', subagentCount: 0, runtimeObservedAt: OBSERVED })} width={720} />)
    timeline = empty.container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.textContent).toContain('尚无子代理成员：暂无时间线数据。')
    empty.unmount()

    const truncated = render(<FleetTimeline snapshot={snapshot({ agentNodes: liveNodes().slice(0, 2), subagentCount: 40, runtimeCatalog: 'ok', runtimeObservedAt: OBSERVED })} width={720} />)
    timeline = truncated.container.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(timeline.textContent).toContain('最多显示 32 个，另有 38 个未入图')
    expectNoHorizontalScroll(timeline)
    expectTypeScale(timeline)
  })
})

describe('TokenShareBar', () => {
  it('renders accent/neutral segments and chips; only the bar is role=img and the member legend is a real list outside it', () => {
    const { container } = render(<TokenShareBar
      nodes={liveNodes()}
      plannedSeatIds={plannedSeatIdsOf(build)}
      execution="live"
    />)
    const bar = container.querySelector<HTMLElement>('[data-chart="token-share"]') as HTMLElement
    expect(bar.getAttribute('data-execution')).toBe('live')
    const img = within(bar).getByRole('img', { name: /Token 构成/ })
    expect(img.getAttribute('data-token-share-bar')).toBe('true')
    expect(img.getAttribute('data-token-share-visual')).toBe('true')
    const label = img.getAttribute('aria-label') ?? ''
    expect(label).toContain('已知合计 7.7k（含继承历史，1 个 fork 成员可能重复）')
    expect(label).toContain('覆盖 11/12 个成员')
    expect(label).toContain('已归位 6.4k（82.8%）')
    expect(label).toContain('机动 1.3k（17.2%）')
    expect(label).toContain('运行中 2 人 5.8k')
    expect(label).toContain('1 个成员 Token 未知（不计入合计，不按 0 计）')
    // a11y fix: chips and legend are NOT inside role=img, so member names/tokens are read
    expect(img.querySelector('[data-token-legend]')).toBeNull()
    expect(img.querySelector('[data-token-chips]')).toBeNull()
    expect(img.querySelector('[data-token-member]')).toBeNull()
    expect(bar.querySelector('[data-token-total]')?.textContent).toBe('已知合计 7.7k（含继承）')

    const segments = [...bar.querySelectorAll<HTMLElement>('[data-token-segment]')]
    expect(segments).toHaveLength(11)
    expect(bar.querySelector('[data-token-segment="a-impl-a"]')?.getAttribute('data-inherited')).toBe('true')
    expect(bar.querySelector('[data-token-segment="a-impl-a"]')?.getAttribute('data-assigned')).toBe('true')
    expect(bar.querySelector('[data-token-segment="a-helper"]')?.getAttribute('data-assigned')).toBe('false')
    expect(bar.querySelector('[data-token-segment="a-dup"]')?.getAttribute('data-assigned')).toBe('false')
    expect(bar.querySelector('[data-token-segment="a-nested-2"]')?.getAttribute('data-assigned')).toBe('false')
    // running members get a static green underline; non-running segments do not
    expect(bar.querySelector('[data-token-segment="a-impl-a"] [data-running-underline="true"]')).not.toBeNull()
    expect(bar.querySelector('[data-token-segment="a-arch"] [data-running-underline="true"]')).toBeNull()
    expect(bar.querySelector('[data-token-segment="a-arch"]')?.getAttribute('style')).toContain('--sw-accent')
    expect(bar.querySelector('[data-token-segment="a-helper"]')?.getAttribute('style')).toContain('--sw-edge-strong')

    // chips (real text outside role=img)
    const chips = bar.querySelector<HTMLElement>('[data-token-chips="true"]') as HTMLElement
    expect(chips.closest('[role="img"]')).toBeNull()
    expect(bar.querySelector('[data-chip="token-assigned"]')?.textContent).toContain('已归位 4 人 · 6.4k（82.8%）')
    expect(bar.querySelector('[data-chip="token-mobile"]')?.textContent).toContain('机动 8 人 · 1.3k（17.2%）')
    expect(bar.querySelector('[data-chip="token-running"]')?.textContent).toContain('运行中 2 人 · 5.8k')
    expect(bar.querySelector('[data-chip="token-coverage"]')?.textContent).toBe('有读数 11/12')
    expect(bar.querySelector('[data-chip="token-inherited"]')?.textContent).toBe('含继承 1 人（合计可能重复）')
    expect(bar.querySelector('[data-chip="token-unknown"]')?.textContent).toContain('Token 未知 1 人（不计入合计，不按 0 计）')

    // legend: top 8 by tokens, inherited badge, running marker, zero-token member after the cut
    const legend = within(bar).getByRole('list', { name: 'Token 构成成员图例' })
    expect(legend.closest('[role="img"]')).toBeNull()
    expect(legend.querySelectorAll('[data-token-member]')).toHaveLength(8)
    const implALegend = legend.querySelector('[data-token-member="a-impl-a"]') as HTMLElement
    expect(implALegend.textContent).toContain('实现甲')
    expect(implALegend.textContent).toContain('↳ 含继承')
    expect(implALegend.textContent).toContain('运行中')
    expect(implALegend.textContent).toContain('5k · 64.7%')
    expect(legend.querySelector('[data-token-member="a-arch"]')?.textContent).toContain('1.2k · 15.5%')
    expect(legend.textContent).toContain('+3 个较小成员')
    // member names + tokens are in real accessible text outside role=img
    expect(legend.textContent).toContain('实现甲')
    expect(legend.textContent).toContain('5k · 64.7%')

    // notes
    expect(bar.textContent).toContain('Token 有读数 11/12 个成员')
    expect(bar.textContent).toContain('含继承历史')
    expect(bar.textContent).toContain('不是成本结论')
    expectNoLegacyDecoration(bar)
    expectTypeScale(bar)
    expect(smallestFontSize(bar)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  })

  it('unavailable / empty / ambiguous empty / all-unknown states never fabricate 0 or 100%', () => {
    const unavailable = render(<TokenShareBar execution="unavailable" />)
    expect(unavailable.container.textContent).toContain('旧 Host 或目录不可读：Token 构成不可用（不显示 0）。')
    expect(unavailable.container.querySelector('[data-token-segment]')).toBeNull()
    unavailable.unmount()

    const empty = render(<TokenShareBar nodes={[]} execution="empty" plannedSeatIds={plannedSeatIdsOf(build)} />)
    expect(empty.container.textContent).toContain('尚无子代理成员：暂无 Token 数据。')
    expect(within(empty.container).getByRole('img', { name: /Token 构成/ }).getAttribute('aria-label')).toContain('尚无成员')
    empty.unmount()

    const ambiguous = render(<TokenShareBar nodes={[]} execution="empty" ambiguous plannedSeatIds={plannedSeatIdsOf(build)} />)
    expect(ambiguous.container.textContent).toContain('可读范围内暂无可识别成员')
    expect(ambiguous.container.textContent).not.toContain('尚无子代理成员')
    expect(ambiguous.container.querySelector('[data-chart="token-share"]')?.getAttribute('data-ambiguous')).toBe('true')
    expect(within(ambiguous.container).getByRole('img', { name: /Token 构成/ }).getAttribute('aria-label')).toContain('无法判断是否为空')
    ambiguous.unmount()

    const unknown = render(<TokenShareBar
      nodes={[
        node('u1', '未知一', { running: false, tokens: null }),
        node('u2', '未知二', { running: null, tokens: null }),
      ]}
      execution="live"
    />)
    const img = within(unknown.container).getByRole('img', { name: /Token 构成/ })
    expect(img.getAttribute('aria-label')).toContain('—（覆盖 0/2')
    expect(img.getAttribute('aria-label')).not.toContain('100%')
    expect(unknown.container.querySelector('[data-token-segment]')).toBeNull()
    expect(unknown.container.querySelector('[data-token-share-bar]')?.textContent).toContain('—')
    expect(unknown.container.textContent).toContain('不显示 0')
    expect(unknown.container.textContent).toContain('覆盖 0/2')
    expectTypeScale(unknown.container)
    unknown.unmount()
  })
})

describe('MiniFormationGraph', () => {
  it('renders only the compact 4-stage rail: number/name, bound x/y, state shape + text, with aria and a hidden readable list', () => {
    const { container } = render(<MiniFormationGraph snapshot={liveSnapshot()} />)
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini.getAttribute('data-execution')).toBe('live')
    expect(mini.getAttribute('data-has-agent-data')).toBe('true')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="running"]')).toHaveLength(1)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="idle"]')).toHaveLength(2)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="unknown"]')).toHaveLength(1)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="planned"]')).toHaveLength(1)

    // stage columns: number + name + bound x/y + aggregate state (running > unknown > idle > planned)
    expect([...mini.querySelectorAll('[data-mini-stage]')].map((stage) => stage.getAttribute('data-mini-stage'))).toEqual(['01', '02', '03', '04'])
    expect([...mini.querySelectorAll('[data-mini-bound]')].map((el) => el.textContent)).toEqual(['1/1', '2/2', '0/1', '1/1'])
    expect([...mini.querySelectorAll('[data-mini-status]')].map((el) => el.textContent)).toEqual(['未运行', '运行中', '未归位', '未运行'])
    expect(mini.querySelector('[data-mini-stage="01"]')?.textContent).toContain('01')
    expect(mini.querySelector('[data-mini-stage="01"]')?.textContent).toContain('架构')
    expect(mini.querySelector('[data-mini-stage="02"]')?.textContent).toContain('实现')
    expect(mini.querySelector('[data-mini-status="02"]')?.getAttribute('style')).toContain('--sw-green-ink')
    // state shapes on the aggregate rail + per-seat dots
    expect(mini.querySelector('[data-mini-stage="01"] [data-mini-status]')?.parentElement?.querySelector('[data-state-shape="ring"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-stage="02"] [data-mini-status]')?.parentElement?.querySelector('[data-state-shape="solid"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-stage="03"] [data-mini-status]')?.parentElement?.querySelector('[data-state-shape="planned-ring"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-seat="build-impl-a"] [data-state-shape="solid"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-seat="build-arch"] [data-state-shape="ring"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-seat="build-impl-b"] [data-state-shape="dashed-ring"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-seat="build-integrate"] [data-state-shape="planned-ring"]')).not.toBeNull()
    expect(mini.querySelector('[data-mini-seat="build-verify"] [data-state-shape="ring"]')).not.toBeNull()

    // role=img aria keeps execution, four states, unknown, inheritance and subagent scope
    const img = within(mini).getByRole('img', { name: /迷你编队图/ })
    const label = img.getAttribute('aria-label') ?? ''
    expect(label).toContain('主理人 → 4 阶段 / 5 个席位')
    expect(label).toContain('已派 12 人')
    expect(label).toContain('运行中 2（1 未知）')
    expect(label).toContain('已归位 4/5')
    expect(label).toContain('Token 7.7k')
    expect(label).toContain('含继承历史，可能重复')
    expect(label).toContain('实现甲（实现 A，运行中）')
    expect(label).toContain('机动分析（机动，运行中）')
    expect(label).not.toContain('a-impl-a')

    // compact rail only: no dark mini hero, member chips, KPI list, legend or scope note
    expect(mini.querySelector('[data-mini-hero]')).toBeNull()
    expect(mini.querySelector('[data-mini-kpis]')).toBeNull()
    expect(mini.querySelector('[data-mini-legend]')).toBeNull()
    expect(mini.querySelector('[data-mini-member]')).toBeNull()
    expect(mini.querySelector('[data-note="mini-token-scope"]')).toBeNull()
    expect(mini.textContent).not.toContain('SWARM')
    expect(mini.textContent).not.toContain('v0.9')
    expect(mini.textContent).not.toContain('蜂群编队 / 编队与执行')
    expect(mini.textContent).not.toContain('编队总览')
    expect(mini.textContent).not.toContain('已派 12')

    // hidden readable list outside role=img carries every member, nested child, scope and caveat once
    const readable = mini.querySelector<HTMLElement>('[data-mini-readable-list="true"]') as HTMLElement
    expect(readable).not.toBeNull()
    expect(readable.closest('[role="img"]')).toBeNull()
    expect(img.contains(readable)).toBe(false)
    const readableText = readable.textContent ?? ''
    expect(readableText).toContain('主理人：编队 12 人 · 运行中 2（1 未知）')
    expect(readableText).toContain('阶段 01 架构：归位 1/1，未运行')
    expect(readableText).toContain('阶段 02 实现：归位 2/2，运行中')
    expect(readableText).toContain('阶段 03 集成：归位 0/1，未归位')
    expect(readableText).toContain('阶段 04 验收：归位 1/1，未运行')
    expect(readableText).toContain('席位 实现 A（build-impl-a）：已归位 · 实现甲')
    expect(readableText).toContain('运行中')
    expect(readableText).toContain('状态未知')
    expect(readableText).toContain('继承上下文')
    expect(readableText).toContain('嵌套侦察')
    expect(readableText).toContain('二级嵌套')
    expect(readableText).toContain('机动 / 未归位：机动（直属） · 机动分析：运行中')
    expect(readableText).toContain('含继承历史')
    // full Token scope lives in the role=img aria + CostMiniRow, not twice in the card
    expect(label).toContain('四桶合计、含缓存读、fork 含继承、不含主理人、非计费')
    expect(readableText).not.toContain('非计费')
    expect(readableText).not.toContain('四桶合计')

    expectNoLegacyDecoration(mini)
    expectTypeScale(mini)
    expectNoHorizontalScroll(mini)
  })

  it('falls back to a plan-only rail with — in the aria for an old Host and never shows names or 0', () => {
    const { container } = render(<MiniFormationGraph snapshot={snapshot({ subagentCount: null })} />)
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini.getAttribute('data-execution')).toBe('unavailable')
    expect(mini.getAttribute('data-has-agent-data')).toBe('false')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="planned"]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-member]')).toHaveLength(0)
    expect([...mini.querySelectorAll('[data-mini-bound]')].map((el) => el.textContent)).toEqual(['0/1', '0/2', '0/1', '0/1'])
    expect([...mini.querySelectorAll('[data-mini-status]')].map((el) => el.textContent)).toEqual(['未归位', '未归位', '未归位', '未归位'])
    const label = within(mini).getByRole('img', { name: /迷你编队图/ }).getAttribute('aria-label') ?? ''
    expect(label).toContain('执行数据不可用')
    expect(label).toContain('已派 —，运行中 —，归位 —，Token —')
    expect(label).not.toContain('0/5')
    expect(mini.textContent).toContain('未归位')
    expect(mini.textContent).not.toContain('已归位')
    expect(mini.textContent).not.toContain('运行中')
    expect(mini.textContent).not.toContain('已派')
    expect(mini.textContent).not.toContain('实现甲')
    expect(mini.textContent).not.toContain('执行态')
    expect(mini.textContent).not.toContain('0/5')
    const readableText = mini.querySelector('[data-mini-readable-list]')?.textContent ?? ''
    expect(readableText).toContain('主理人：仅计划 · 执行数据不可用')
    expect(readableText).toContain('旧 Host 或缺少 agentNodes')
    expect(readableText).not.toContain('实现甲')
    expectNoLegacyDecoration(mini)
    expectTypeScale(mini)
    expectNoHorizontalScroll(mini)
  })

  it('does not treat an ambiguous empty listing as zero and notes truncation', () => {
    const ambiguous = render(<MiniFormationGraph snapshot={snapshot({ agentNodes: [], runtimeCatalog: 'partial', subagentCount: 2, runtimeObservedAt: OBSERVED })} />)
    let mini = ambiguous.container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini.getAttribute('data-ambiguous')).toBe('true')
    expect(mini.querySelectorAll('[data-mini-member]')).toHaveLength(0)
    expect(mini.textContent).toContain('未归位')
    expect(mini.textContent).not.toContain('当前无子代理')
    const label = within(mini).getByRole('img', { name: /迷你编队图/ }).getAttribute('aria-label') ?? ''
    expect(label).toContain('可读范围内暂无可识别成员，无法判断是否为空；已派 —，运行中 —，归位 —，Token —')
    const readableText = mini.querySelector('[data-mini-readable-list]')?.textContent ?? ''
    expect(readableText).toContain('可读范围内暂无可识别成员（目录部分可读）；无法判断没有子代理，不显示 0。')
    expect(readableText).not.toContain('当前没有子代理成员')
    ambiguous.unmount()

    const truncated = render(<MiniFormationGraph snapshot={liveSnapshot({ subagentCount: 40 })} />)
    mini = truncated.container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini.textContent).toContain('另有 28 个未入图')
    expect(within(mini).getByRole('img', { name: /迷你编队图/ }).getAttribute('aria-label')).toContain('另有 28 个未入图')
    expect(truncated.container.textContent).not.toContain('40 人')
    expect(truncated.container.querySelector('[data-mini-readable-list]')?.textContent).toContain('最多显示 32 个，另有 28 个未入图')
    expectTypeScale(mini)
    expectNoHorizontalScroll(mini)
  })

  it('fits a 300–360px card: four flexible columns, no fixed widths and no container-query hiding', () => {
    const { container } = render(<div style={{ width: 300 }}><MiniFormationGraph snapshot={liveSnapshot()} /></div>)
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    const stages = mini.querySelector<HTMLElement>('[data-mini-stages="true"]') as HTMLElement
    expect(stages.style.gridTemplateColumns).toMatch(/repeat\(4,\s*minmax\(0(px)?,\s*1fr\)\)/)
    expect(stages.style.overflowX).not.toBe('auto')
    expect(mini.style.width).toBe('')
    for (const el of [mini, ...mini.querySelectorAll<HTMLElement>('[data-mini-stage]')]) {
      expect(el.style.width).toBe('')
    }
    // the rail is always rendered; nothing is hidden behind a container query
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelector('style[data-swarm-graph-style]')).toBeNull()
    expect(SWARM_STYLE_CSS).not.toContain('@container')
    expectNoHorizontalScroll(mini)
    expectNoLegacyDecoration(mini)
    expectTypeScale(mini)
  })
})

// ---------------------------------------------------------------------------
// Panel integration (sidebar overview + running details + aside compact rail)
// ---------------------------------------------------------------------------

describe('FormationPanel integration with the formation graph', () => {
  it('sidebar: 编队总览 holds only FormationNetwork; Token 构成/舰队时间线 live in the closed 运行明细 details after the receipt', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullLiveSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const overview = screen.getByRole('region', { name: '编队总览' })
    expect(within(overview).getByText('编队总览')).toBeTruthy()
    expect(within(overview).getByRole('img', { name: /编队图（窄布局）/ })).toBeTruthy()
    // first screen: overview contains ONLY the network — no charts inside the region
    expect(within(overview).queryByRole('img', { name: /Token 构成/ })).toBeNull()
    expect(within(overview).queryByRole('group', { name: /舰队时间线/ })).toBeNull()
    expect(overview.querySelector('[data-chart="token-share"]')).toBeNull()
    expect(overview.querySelector('[data-chart="fleet-timeline"]')).toBeNull()

    // both charts stay in the DOM, globally queryable, inside the default-closed 运行明细 details
    const tokenImg = screen.getByRole('img', { name: /Token 构成/ })
    const timelineGroup = screen.getByRole('group', { name: /舰队时间线/ })
    const running = runningDetailsOf(container)
    expect(running.open).toBe(false)
    expect(running.querySelector('summary')?.textContent).toBe('运行明细：Token 构成 / 舰队时间线')
    expect(running.contains(tokenImg)).toBe(true)
    expect(running.contains(timelineGroup)).toBe(true)

    // DOM order: header → overview → session cost → receipt → 运行明细 → 计划与约束
    const header = container.querySelector('header') as HTMLElement
    const cost = screen.getByRole('region', { name: '会话成本' })
    const receipt = screen.getByRole('region', { name: '交付回执' })
    const constraints = screen.getByRole('region', { name: '计划与约束' })
    expect(header.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(overview.compareDocumentPosition(cost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cost.compareDocumentPosition(receipt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(receipt.compareDocumentPosition(running) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(running.compareDocumentPosition(constraints) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // all descendants (assigned + unassigned + nested) are named in the overview
    for (const name of ['实现甲', '机动分析', '嵌套侦察', '二级嵌套', '环甲', '缺失父级']) {
      expect(within(overview).getAllByText(name).length, name).toBeGreaterThan(0)
    }
    expect(overview.querySelector('[data-note="overview-fallback"]')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
    expectTypeScale(overview)
    expectTypeScale(running)
    // shared stylesheet is injected once by the panel, never per chart
    expect(container.querySelectorAll('style[data-swarm-graph-style]').length).toBeLessThanOrEqual(1)
    expect(within(overview).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('成员详情见后附可读列表')
  })

  it('keeps plan/execution details and guidance folded, constraints visible, and the running details closed by default', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullLiveSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const overview = screen.getByRole('region', { name: '编队总览' })
    const constraints = screen.getByRole('region', { name: '计划与约束' })
    const running = runningDetailsOf(container)
    const planDetails = container.querySelector<HTMLDetailsElement>('details[data-plan-details]') as HTMLDetailsElement
    const execDetails = container.querySelector<HTMLDetailsElement>('details[data-execution-details]') as HTMLDetailsElement
    expect(planDetails).not.toBeNull()
    expect(execDetails).not.toBeNull()
    expect(running.open).toBe(false)
    expect(planDetails.open).toBe(false)
    expect(execDetails.open).toBe(false)
    expect(overview.compareDocumentPosition(constraints) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(constraints.compareDocumentPosition(planDetails) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // "what counts as done" stays visible outside any details
    expect(constraints.querySelector('details')).toBeNull()
    expect(within(constraints).getByText('计划闸门')).toBeTruthy()
    expect(within(constraints).getByText('模式要求')).toBeTruthy()
    expect(within(constraints).getByText('写域边界')).toBeTruthy()
    expect(within(constraints).getByText('交付物')).toBeTruthy()
    expect(constraints.querySelectorAll('[data-card]')).toHaveLength(4)
    // running details sits between receipt and constraints and holds both charts
    const receipt = screen.getByRole('region', { name: '交付回执' })
    expect(receipt.compareDocumentPosition(running) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(running.compareDocumentPosition(constraints) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(running).getByRole('img', { name: /Token 构成/ })).toBeTruthy()
    expect(within(running).getByRole('group', { name: /舰队时间线/ })).toBeTruthy()
    // plan details summary + hidden content
    expect(planDetails.querySelector('summary')?.textContent).toBe('计划层详情：阵型 / 席位 / 预算')
    expect(planDetails.textContent).toContain('计划 vs 预算')
    expect(planDetails.querySelector('[data-chart="budget-ruler"]')).not.toBeNull()
    expect(planDetails.querySelector('[data-chart="stage-flow"]')).not.toBeNull()
    fireEvent.click(planDetails.querySelector('summary') as HTMLElement)
    expect(planDetails.open).toBe(true)
    expect(within(planDetails).getByRole('region', { name: '阵型' })).toBeTruthy()
    expect(within(planDetails).getByRole('region', { name: '席位' })).toBeTruthy()
    // legacy seat-runtime aggregate is folded for a new Host (agentNodes present)
    expect(execDetails.querySelector('summary')?.textContent).toBe('已归位席位执行明细（旧聚合）')
    fireEvent.click(execDetails.querySelector('summary') as HTMLElement)
    expect(execDetails.open).toBe(true)
    expect(within(execDetails).getByRole('region', { name: '执行态（只读聚合）' })).toBeTruthy()
    // guidance + data-source notes are folded; sources keep the graph/timeline/token scope
    const guidance = container.querySelector<HTMLDetailsElement>('details[data-lead-guidance]') as HTMLDetailsElement
    const sources = container.querySelector<HTMLDetailsElement>('details[data-source-notes]') as HTMLDetailsElement
    expect(guidance.open).toBe(false)
    expect(sources.open).toBe(false)
    expect(guidance.querySelector('summary')?.textContent).toBe('主理人指引')
    expect(sources.querySelector('summary')?.textContent).toBe('数据来源与口径')
    expect(guidance.textContent).toContain(build.leadGuidance)
    expect(within(sources).getByText(/编队图 \/ 舰队时间线 \/ Token 构成/)).toBeTruthy()
    expectNoHorizontalScroll(mainOf(container))
    expectTypeScale(overview)
    expectTypeScale(running)
  })

  it('sidebar keeps the plan-only fallback for an old Host; unavailable Token/timeline notes live in the running details outside the overview', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build, subagentCount: null }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const overview = screen.getByRole('region', { name: '编队总览' })
    expect(within(overview).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('执行数据不可用，仅计划层')
    expect(within(overview).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('旧 Host 或缺少 agentNodes')
    expect(within(overview).getByText(/缺少 agentNodes：编队图\/执行数据不可用/)).toBeTruthy()
    expect(overview.querySelector<HTMLElement>('[data-chart="formation-network"]')?.textContent).not.toContain('旧 Host')
    expect(overview.querySelector('[data-note="overview-fallback"]')).not.toBeNull()
    // charts are no longer in the overview region
    expect(within(overview).queryByRole('img', { name: /Token 构成/ })).toBeNull()
    expect(within(overview).queryByRole('group', { name: /舰队时间线/ })).toBeNull()
    const running = runningDetailsOf(container)
    expect(running.open).toBe(false)
    expect(within(running).getByText('旧 Host 或目录不可读：Token 构成不可用（不显示 0）。')).toBeTruthy()
    expect(within(running).getByText('旧 Host 或缺少 agentNodes：舰队时间线不可用。')).toBeTruthy()
    expect(within(overview).queryByText('运行中')).toBeNull()
    expect(within(overview).queryByText('已派')).toBeNull()
    expect(within(overview).queryByText('已归位')).toBeNull()
    // plan details closed; no runtime fields → no execution details; plan constraints visible
    expect((container.querySelector('details[data-plan-details]') as HTMLDetailsElement).open).toBe(false)
    expect(container.querySelector('details[data-execution-details]')).toBeNull()
    expect(screen.getByRole('region', { name: '计划与约束' })).toBeTruthy()
    expectNoHorizontalScroll(mainOf(container))
    expectTypeScale(overview)
  })

  it('folds the legacy execution aggregate for an old Host with runtime fields while the network stays plan-only', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 2,
        subagentRunning: 1,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: [{ seatId: 'build-impl-a', agentId: 'agent-impl-a', agentName: '实现甲', source: 'name', boundAt: '2026-12-30T02:00:00.000Z' }],
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const execDetails = container.querySelector<HTMLDetailsElement>('details[data-execution-details]') as HTMLDetailsElement
    expect(execDetails).not.toBeNull()
    expect(execDetails.open).toBe(false)
    expect(execDetails.querySelector('summary')?.textContent).toBe('已归位席位执行明细（旧聚合）')
    expect(within(execDetails).getByRole('region', { name: '执行态（只读聚合）' })).toBeTruthy()
    // old Host network stays plan-only; the aggregate names never leak into it
    const overview = screen.getByRole('region', { name: '编队总览' })
    expect(within(overview).queryByText('实现甲')).toBeNull()
    expect(within(overview).queryByRole('img', { name: /Token 构成/ })).toBeNull()
    expect(within(overview).queryByRole('group', { name: /舰队时间线/ })).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
  })

  it('folds 32 nodes: 6 mobile roots + 8 timeline rows by default, with controls outside role=img and full readable lists', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(largeSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const network = container.querySelector<HTMLElement>('[data-chart="formation-network"]') as HTMLElement
    expect(network.getAttribute('data-mobile-root-count')).toBe('26')
    expect(network.getAttribute('data-mobile-folded')).toBe('true')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe(String(MOBILE_FOLD_LIMIT))
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(network.querySelectorAll('[data-mobile-roots] > [data-node]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(network.querySelector('[data-node="agent:m-19"]')).toBeNull()
    const fold = within(network).getByRole('button', { name: '展开其余 20 个机动成员' })
    expect(fold.closest('[role="img"]')).toBeNull()
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    const rootsId = fold.getAttribute('aria-controls') as string
    expect(network.querySelector(`[id="${rootsId}"]`)?.hasAttribute('data-mobile-roots')).toBe(true)
    const readable = within(network).getByRole('list', { name: '编队成员可读列表' })
    expect(readable.textContent).toContain('机动-19')
    expect(readable.querySelectorAll('li').length).toBeGreaterThan(32)
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('当前折叠：机动根成员显示前 6/26 个（另 20 个已折叠')

    // timeline lives in the folded 运行明细 details; 32 rows → 8 visible + 24 hidden readable rows
    const running = runningDetailsOf(container)
    const tl = running.querySelector<HTMLElement>('[data-chart="fleet-timeline"]') as HTMLElement
    expect(tl).not.toBeNull()
    expect(tl.getAttribute('data-row-count')).toBe('32')
    expect(tl.getAttribute('data-shown-row-count')).toBe(String(TIMELINE_FOLD_LIMIT))
    expect(tl.getAttribute('data-row-folded')).toBe('true')
    expect(tl.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    const hiddenList = tl.querySelector<HTMLElement>('[data-timeline-readable-list]') as HTMLElement
    expect(hiddenList.querySelectorAll('li')).toHaveLength(24)
    expect(hiddenList.textContent).toContain('机动-19')
    const tlFold = within(tl).getByRole('button', { name: '展开其余 24 行' })
    expect(tlFold.closest('[role="img"]')).toBeNull()
    expect(tl.querySelector('[data-timeline-rows]')?.contains(tlFold)).toBe(false)

    // expand both folds
    fireEvent.click(fold)
    expect(network.getAttribute('data-mobile-folded')).toBe('false')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe('26')
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(26)
    expect(network.querySelector('[data-node="agent:m-19"]')).not.toBeNull()
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(fold.textContent).toContain('收起机动成员（保留前 6 个）')
    fireEvent.click(tlFold)
    expect(tl.getAttribute('data-row-folded')).toBe('false')
    expect(tl.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(32)
    expect(tl.querySelector('[data-timeline-readable-list]')).toBeNull()
    expect(tlFold.getAttribute('aria-expanded')).toBe('true')
    expect(tlFold.textContent).toContain('收起至前 8 行')
    expectNoHorizontalScroll(mainOf(container))
  })

  it('aside: compact 4-stage rail only; ReadyAside owns brand/title/facts/CTA/next/footer', async () => {
    const openSidebar = vi.fn()
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullLiveSnapshot())}
      variant="aside"
      openSidebar={openSidebar}
    />)
    expect(await screen.findByText('工程交付')).toBeTruthy()
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.getAttribute('data-execution')).toBe('live')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="running"]')).toHaveLength(1)
    expect(within(mini).getByRole('img', { name: /迷你编队图/ })).toBeTruthy()
    // the mini is a compact stage rail only — no member chips, KPI list, legend, mini hero or scope note
    expect(mini.querySelectorAll('[data-mini-member]')).toHaveLength(0)
    expect(within(mini).queryByRole('list', { name: '编队 KPI' })).toBeNull()
    expect(mini.querySelector('[data-mini-legend]')).toBeNull()
    expect(mini.querySelector('[data-mini-hero]')).toBeNull()
    expect(mini.querySelector('[data-note="mini-token-scope"]')).toBeNull()
    // all members stay accessible in the hidden readable list outside role=img
    const readable = mini.querySelector<HTMLElement>('[data-mini-readable-list="true"]') as HTMLElement
    expect(readable).not.toBeNull()
    expect(readable.closest('[role="img"]')).toBeNull()
    expect(readable.textContent).toContain('实现甲')
    expect(readable.textContent).toContain('机动分析')
    expect(readable.textContent).toContain('嵌套侦察')
    // ReadyAside owns the card frame, brand, title, facts, next step, CTA and self-report footer
    expect(container.querySelector('[data-aside-card]')).not.toBeNull()
    expect(container.querySelector('[data-aside-brand]')?.textContent).toContain('蜂群编队')
    expect(container.querySelector('[data-aside-title]')).not.toBeNull()
    expect(container.querySelector('[data-aside-facts]')).not.toBeNull()
    expect(container.querySelector('[data-aside-next]')).not.toBeNull()
    expect(container.querySelector('[data-aside-self-report]')?.textContent).toContain('主理人自报 + 证据 · 非自动验收')
    expect(mini.textContent).not.toContain('蜂群编队 / 编队与执行')
    expect(mini.textContent).not.toContain('SWARM')
    expect(mini.textContent).not.toContain('v0.9')
    // no legacy plan/exec tables or sections in the compact card
    expect(container.querySelector('[data-chart="exec-mini"]')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('模板岗位')).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
    expectTypeScale(mini)
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('aside keeps the plan-only mini rail for an old Host without member names, fabricated 0 or legacy exec-mini', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 3,
        subagentRunning: 1,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: [{ seatId: 'build-impl-a', agentId: 'agent-impl-a', agentName: '实现甲', source: 'name', boundAt: '2026-12-30T02:00:00.000Z' }],
        runtimeCatalog: 'partial',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('工程交付')).toBeTruthy()
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.getAttribute('data-execution')).toBe('unavailable')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="planned"]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-member]')).toHaveLength(0)
    expect(mini.querySelector('[data-mini-readable-list]')?.textContent).toContain('执行数据不可用')
    expect(mini.textContent).not.toContain('实现甲')
    expect(mini.textContent).not.toContain('已归位')
    expect(mini.textContent).not.toContain('运行中')
    expect(mini.textContent).not.toContain('已派')
    expect(mini.textContent).not.toContain('0/5')
    expect(container.querySelector('[data-chart="exec-mini"]')).toBeNull()
    expect(container.textContent).not.toContain('实现甲')
    expect(container.textContent).not.toContain('执行态')
    expectNoHorizontalScroll(mainOf(container))
    expectTypeScale(mini)
  })

  it('keeps agent nodes through a failed poll, drops them on session switch, and still pauses polling while hidden', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    let calls = 0
    const formation = vi.fn(async (_sessionId: string): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1 ? ok(liveSnapshot()) : { ok: false, code: 'remote', error: 'boom' }
    })
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(await screen.findByText('编队总览')).toBeTruthy()
      expect(screen.getAllByText('实现甲').length).toBeGreaterThan(0)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(await screen.findByText('刷新失败，显示上次读取。')).toBeTruthy()
      // old snapshot incl. member names is retained
      expect(screen.getAllByText('实现甲').length).toBeGreaterThan(0)
      expect(screen.getAllByText('机动分析').length).toBeGreaterThan(0)
      expect(formation).toHaveBeenCalledTimes(2)
      // hidden → no poll
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    } finally {
      view.unmount()
      cleanup()
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })

  it('drops the previous session’s graph members while the next session loads', async () => {
    let resolveSecond: ((outcome: FormationOutcome) => void) | undefined
    const first = async (): Promise<FormationOutcome> => ok(liveSnapshot())
    const second = (): Promise<FormationOutcome> => new Promise((resolve) => { resolveSecond = resolve })
    const { rerender } = render(<FormationPanel sessionId="s1" formation={first} variant="sidebar" />)
    expect((await screen.findAllByText('机动分析')).length).toBeGreaterThan(0)
    rerender(<FormationPanel sessionId="s2" formation={second} variant="sidebar" />)
    expect(screen.queryByText('机动分析')).toBeNull()
    expect(screen.queryByText('实现甲')).toBeNull()
    expect(screen.queryByRole('region', { name: '编队总览' })).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('正在读取蜂群编队…')
    resolveSecond?.({ ok: true, snapshot: snapshot({ direction: review, agentNodes: [], runtimeCatalog: 'ok', subagentCount: 0, runtimeObservedAt: OBSERVED }) })
    expect(await screen.findByText('编队总览')).toBeTruthy()
    expect(screen.getByRole('region', { name: '编队总览' }).textContent).toContain('当前没有子代理成员')
    expect(screen.queryByText('机动分析')).toBeNull()
  })

  it('does not render a formation graph for a non-swarm conversation', async () => {
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ swarm: false, preset: 'standard', mode: null, direction: null, agentNodes: [], runtimeCatalog: 'ok' }))}
      variant="sidebar"
    />)
    expect(await screen.findByText('当前会话不是蜂群模式')).toBeTruthy()
    expect(screen.queryByRole('region', { name: '编队总览' })).toBeNull()
    expect(screen.queryByRole('img', { name: /编队图/ })).toBeNull()
  })
})

function mainOf(container: HTMLElement): HTMLElement {
  const first = container.firstElementChild
  if (!(first instanceof HTMLElement)) throw new Error('panel root missing')
  return first
}
