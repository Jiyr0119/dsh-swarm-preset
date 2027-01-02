import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  CapacityRow,
  DispatchTimeline,
  MiniExecRow,
  SeatDotsRow,
  SeatRuntimeCards,
} from '../../src/client/ExecutionCharts'
import { MIN_FONT_SIZE } from '../../src/client/tokens'
import { TYPE_SIZES, TYPE_WEIGHTS } from '../../src/client/typography'
import {
  actualModelText,
  AGENTS_UNAVAILABLE_NOTE,
  capacityModel,
  finiteCount,
  formatClock,
  formatTokens,
  hasProjectionGap,
  miniExecModel,
  numberOrNull,
  recentActivityOf,
  resolveSeatExecutions,
  runtimeOf,
  seatCountsText,
  seatDotsModel,
  seatStateOf,
  TIMELINE_CAPTION,
  timelineModel,
  tokenBarModel,
  tokenMax,
  type RuntimeView,
  type SeatExecution,
} from '../../src/client/executionModel'
import { loadDirections } from '../../src/host/data'
import type {
  DirectionSpec,
  FormationSnapshot,
  SeatAssignment,
  SeatRuntime,
} from '../../src/shared'

const directions = loadDirections()
const directionOf = (id: string): DirectionSpec => {
  const found = directions.find((direction) => direction.id === id)
  if (found === undefined) throw new Error(`missing direction ${id}`)
  return found
}
const build = directionOf('build')
const review = directionOf('review')

const T0 = Date.UTC(2026, 11, 30, 2, 0, 0)
const OBSERVED_MS = T0 + 300_000
const OBSERVED = new Date(OBSERVED_MS).toISOString()

function seatOf(direction: DirectionSpec, roleName: string): string {
  const role = direction.stages.flatMap((stage) => stage.roles).find((item) => item.name === roleName)
  if (role?.id === undefined) throw new Error(`missing seat id for ${roleName}`)
  return role.id
}

function bind(seatId: string, agentName: string, source: 'name' | 'tool' = 'name'): SeatAssignment {
  return { seatId, agentId: `agent-${seatId}`, agentName, source, boundAt: '2026-12-30T02:00:00.000Z' }
}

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

function view(over: Partial<FormationSnapshot> = {}): RuntimeView {
  return runtimeOf({
    swarm: true,
    preset: 'swarm',
    mode: null,
    direction: build,
    directions: [],
    ...over,
  })
}

function healthyRuntime(seatId: string, agentName: string, overrides: Partial<SeatRuntime> = {}): SeatRuntime {
  return seatRuntime(seatId, agentName, {
    running: true,
    live: true,
    tokens: 1000,
    steps: 2,
    turns: 1,
    createdAt: T0,
    activeSince: T0 + 1000,
    model: 'm',
    provider: 'p',
    effort: 'high',
    inherited: false,
    timelineEnd: OBSERVED_MS,
    lastTurnCompleted: null,
    lastTurnEndedAt: null,
    durationMs: 1000,
    inheritedEventCount: 0,
    ...overrides,
  })
}

function executionOf(runtime: SeatRuntime, direction: DirectionSpec = build): SeatExecution {
  const seat = direction.stages.flatMap((stage) => stage.roles).find((role) => role.id === runtime.seatId)
  if (seat === undefined) throw new Error(`missing role for ${runtime.seatId}`)
  const stageIndex = direction.stages.findIndex((stage) => stage.roles.includes(seat))
  const stage = direction.stages[stageIndex]
  return {
    seatId: runtime.seatId,
    stageIndex,
    stageName: stage?.name ?? '',
    role: seat,
    access: { kind: 'read', text: 'R 只读' },
    assignment: bind(runtime.seatId, runtime.agentName, 'name'),
    runtime,
  }
}

const CJK = /[\u3400-\u9fff]/u
const ALLOWED_RADII = new Set(['2px', '4px', '5px', '8px', '12px', '50%'])
// Semantic bands 1.15 / 1.3 / 1.4 / 1.45 / 1.5 / 1.6, the glyph 1, and body 13/21px.
const LINE_HEIGHT_BANDS = new Set(['1', '1.15', '1.3', '1.4', '1.45', '1.5', '1.6', '21px'])

function parsePixel(value: string | null | undefined): number | null {
  if (value === null || value === undefined || !value.endsWith('px')) return null
  const size = Number.parseFloat(value)
  return Number.isFinite(size) ? size : null
}

function renderedFontSizes(root: HTMLElement): number[] {
  const sizes: number[] = []
  for (const element of root.querySelectorAll('[font-size]')) {
    const size = Number.parseFloat(element.getAttribute('font-size') ?? '')
    if (Number.isFinite(size)) sizes.push(size)
  }
  for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
    const size = parsePixel(element.style.fontSize)
    if (size !== null) sizes.push(size)
  }
  return sizes
}

function renderedFontWeights(root: HTMLElement): number[] {
  const weights: number[] = []
  for (const element of root.querySelectorAll('[font-weight]')) {
    const weight = Number.parseFloat(element.getAttribute('font-weight') ?? '')
    if (Number.isFinite(weight)) weights.push(weight)
  }
  for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
    const weight = Number.parseFloat(element.style.fontWeight)
    if (Number.isFinite(weight)) weights.push(weight)
  }
  return weights
}

/** Every size is in the six TYPE tiers (≥12, never 11) and every weight is 400/500/600. */
function assertQpType(root: HTMLElement): { sizes: number[]; weights: number[] } {
  const sizes = renderedFontSizes(root)
  const weights = renderedFontWeights(root)
  expect(sizes.length).toBeGreaterThan(0)
  expect(weights.length).toBeGreaterThan(0)
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  for (const size of sizes) expect(TYPE_SIZES, `font size ${size}`).toContain(size)
  for (const weight of weights) expect(TYPE_WEIGHTS, `font weight ${weight}`).toContain(weight)
  return { sizes, weights }
}

/** No gradients, shadows, 999px pills, animations, letter-spacing or off-scale radii. */
function assertQpDecoration(root: HTMLElement): void {
  const html = root.innerHTML
  expect(html).not.toMatch(/gradient\(/i)
  expect(html).not.toMatch(/box-shadow|boxShadow|text-shadow|drop-shadow/i)
  expect(html).not.toMatch(/@keyframes|animation:/i)
  expect(html).not.toMatch(/url\(#/i)
  expect(html).not.toMatch(/state-error/)
  for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
    const radius = element.style.borderRadius
    expect(radius).not.toBe('999px')
    if (radius !== '') expect(ALLOWED_RADII, `border-radius ${radius}`).toContain(radius)
    expect(element.style.letterSpacing === '' || element.style.letterSpacing === 'normal').toBe(true)
    const lineHeight = element.style.lineHeight
    if (lineHeight !== '' && lineHeight !== 'normal') expect(LINE_HEIGHT_BANDS, `line-height ${lineHeight}`).toContain(lineHeight)
  }
}

/** Mono is reserved for ASCII ids/numbers and always carries tabular numerals. */
function assertMonoIsAsciiTabular(root: HTMLElement): number {
  let checked = 0
  for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
    if (!/mono/i.test(element.style.fontFamily)) continue
    checked += 1
    const text = element.textContent ?? ''
    expect(CJK.test(text), `CJK inside mono: ${text}`).toBe(false)
    expect(element.style.fontVariantNumeric, `tabular-nums on ${text}`).toBe('tabular-nums')
  }
  return checked
}

function readClientFile(name: string): string {
  return readFileSync(resolve(process.cwd(), 'src/client', name), 'utf8')
}

describe('runtime view projection', () => {
  it('keys "present" off the newer runtime fields, never a bare old-Host subagentCount', () => {
    expect(view().present).toBe(false)
    expect(view({ subagentCount: null }).present).toBe(false)
    expect(view({ subagentCount: 0 }).present).toBe(true)
    expect(view({ runtimeCatalog: 'ok' }).present).toBe(true)
    expect(view({ runtimeCatalog: 'unavailable' }).present).toBe(true)
    expect(view({ runtimeObservedAt: OBSERVED }).present).toBe(true)
    expect(view({ runtimeCapacity: { running: 0, limit: 8 } }).present).toBe(true)
    expect(view({ seatAssignments: [bind(seatOf(build, '实现 A'), '实现甲')] }).present).toBe(true)
    // seatRuntime alone (all other runtime markers empty) keeps the legacy empty-aggregate behaviour
    expect(view({ seatRuntime: [] }).present).toBe(false)
    // a missing seatRuntime is null (old Host); an array (even empty) is preserved
    expect(view({ runtimeCatalog: 'ok' }).seatRuntime).toBeNull()
    expect(view({ runtimeCatalog: 'ok', seatRuntime: [] }).seatRuntime).toEqual([])
    // observedAtMs only exists for a valid ISO timestamp
    expect(view({ runtimeObservedAt: OBSERVED }).observedAtMs).toBe(OBSERVED_MS)
    expect(view({ runtimeObservedAt: 'not-a-date' }).observedAtMs).toBeNull()
    expect(view({ runtimeObservedAt: null }).observedAtMs).toBeNull()
  })

  it('normalises counts and timestamps defensively', () => {
    expect(numberOrNull(0)).toBe(0)
    expect(numberOrNull(-1)).toBeNull()
    expect(numberOrNull(Number.NaN)).toBeNull()
    expect(numberOrNull('3')).toBeNull()
    expect(finiteCount(5)).toBe(5)
    expect(finiteCount(undefined)).toBeNull()
  })
})

describe('capacity model and row', () => {
  it('computes running/limit, percentage, running indicator and aria for an ok catalog', () => {
    const model = capacityModel(view({
      runtimeCatalog: 'ok',
      runtimeCapacity: { running: 2, limit: 8 },
      subagentRunning: 2,
      runtimeObservedAt: OBSERVED,
    }))
    expect(model.unavailable).toBe(false)
    expect(model.text).toBe('2/8')
    expect(model.percent).toBe(25)
    expect(model.showBar).toBe(true)
    expect(model.runningSlots).toBe(2)
    expect(model.runningCount).toBe(2)
    expect(model.runningText).toBe('运行中 2')
    expect(model.dot).toBe('green')
    expect(model.note).toBeNull()
    expect(model.ariaLabel).toBe('Host 并发容量：2/8；运行中 2')
  })

  it('mutes zero running, explains unavailable agents, hides the bar for invalid limits and never shows 0 for an unavailable catalog', () => {
    const zero = capacityModel(view({ runtimeCatalog: 'ok', runtimeCapacity: { running: 0, limit: 8 }, subagentRunning: 0 }))
    expect(zero.text).toBe('0/8')
    expect(zero.runningText).toBe('运行中 0')
    expect(zero.dot).toBe('muted')
    expect(zero.note).toBeNull()

    const unknownAgents = capacityModel(view({ runtimeCatalog: 'ok', runtimeCapacity: { running: 3, limit: 8 }, subagentRunning: null }))
    expect(unknownAgents.text).toBe('3/8')
    expect(unknownAgents.runningCount).toBeNull()
    expect(unknownAgents.runningText).toBe('运行中 —')
    expect(unknownAgents.dot).toBe('muted')
    expect(unknownAgents.note).toBe(AGENTS_UNAVAILABLE_NOTE)
    expect(unknownAgents.ariaLabel).toContain('运行中 —')
    expect(unknownAgents.ariaLabel).toContain(AGENTS_UNAVAILABLE_NOTE)

    for (const bad of [{ running: 2, limit: 0 }, { running: 2, limit: -1 }, { running: 2, limit: Number.NaN }]) {
      const model = capacityModel(view({ runtimeCatalog: 'ok', runtimeCapacity: bad, subagentRunning: 2 }))
      expect(model.text).toBe('—')
      expect(model.showBar).toBe(false)
      expect(model.runningText).toBe('运行中 2') // agents are still readable
      expect(model.ariaLabel).not.toContain('0/')
    }
    expect(capacityModel(view({ runtimeCatalog: 'ok', runtimeCapacity: null, subagentRunning: 0 })).text).toBe('—')

    // over-capacity slots clamp the bar at 100%
    expect(capacityModel(view({ runtimeCatalog: 'ok', runtimeCapacity: { running: 12, limit: 8 }, subagentRunning: 12 })).percent).toBe(100)

    const unavailable = capacityModel(view({
      runtimeCatalog: 'unavailable',
      runtimeCapacity: { running: 0, limit: 8 },
      subagentRunning: 0,
    }))
    expect(unavailable.text).toBe('—')
    expect(unavailable.runningText).toBe('运行中 —')
    expect(unavailable.showBar).toBe(false)
    expect(unavailable.dot).toBe('muted')
    expect(unavailable.note).toBeNull()
    expect(unavailable.ariaLabel).toBe('Host 并发容量：—；运行中 —（子代理目录不可用）')
    expect(unavailable.ariaLabel).not.toContain('0')
  })

  it('renders the capacity row without a bar for a missing limit and never shows 0 for unavailable', () => {
    const invalid = render(<CapacityRow view={view({
      runtimeCatalog: 'ok',
      runtimeCapacity: { running: 2, limit: 0 },
      subagentRunning: 2,
    })} />)
    expect(invalid.container.querySelector('[data-capacity-bar="true"]')).toBeNull()
    expect(invalid.container.querySelector('[data-capacity-value="true"]')?.textContent).toBe('—')
    expect(invalid.container.textContent).toContain('运行中 2')
    expect(invalid.container.textContent).not.toContain('0')
    invalid.unmount()

    const unavailable = render(<CapacityRow view={view({ runtimeCatalog: 'unavailable', runtimeCapacity: { running: 0, limit: 8 }, subagentRunning: 0 })} />)
    expect(unavailable.container.querySelector('[data-capacity-bar="true"]')).toBeNull()
    expect(unavailable.container.textContent).not.toContain('0')
    expect(unavailable.container.querySelector('[data-chart="capacity-row"]')?.getAttribute('aria-label')).toBe('Host 并发容量：—；运行中 —（子代理目录不可用）')
    unavailable.unmount()
  })
})

describe('seat dot matrix', () => {
  it('draws one dot per planned seat in role order and counts only planned bindings (first per seat)', () => {
    const implA = seatOf(build, '实现 A')
    const implB = seatOf(build, '实现 B')
    const model = seatDotsModel(build, [
      bind(implB, '实现乙', 'tool'),
      bind('review-logic', '漏出名字'),
      bind(implA, '实现甲A', 'name'),
      bind(implA, '实现甲B', 'tool'), // duplicate seat → first wins
    ], false)
    expect(model.total).toBe(5)
    expect(model.bound).toBe(2)
    expect(model.text).toBe('2/5')
    expect(model.dots.map((dot) => `${dot.seatId}:${dot.bound}`)).toEqual([
      `${seatOf(build, '架构 / 接口')}:false`,
      `${implA}:true`,
      `${implB}:true`,
      `${seatOf(build, '集成与构建')}:false`,
      `${seatOf(build, '独立测试')}:false`,
    ])
    expect(model.ariaLabel).toContain('归位点阵：2/5')
    expect(model.ariaLabel).toContain(`${implA} 已归位`)
    expect(model.ariaLabel).toContain(`${seatOf(build, '架构 / 接口')} 未归位`)
    expect(model.ariaLabel).not.toContain('漏出名字')
    expect(model.ariaLabel).not.toContain('实现甲')
  })

  it('uses — for an unavailable catalog or a plan without seat ids, never 0', () => {
    const unavailable = seatDotsModel(build, [bind(seatOf(build, '实现 A'), '实现甲')], true)
    expect(unavailable.text).toBe('—')
    expect(unavailable.dots).toHaveLength(0)
    expect(unavailable.bound).toBe(0)
    expect(unavailable.unavailable).toBe(true)
    expect(unavailable.ariaLabel).toBe('归位点阵：—（子代理目录不可用）')
    expect(unavailable.ariaLabel).not.toContain('0')

    const custom: DirectionSpec = {
      ...build,
      stages: [{ name: '无 id', roles: [{ name: '岗位', model: '主模型', effort: 'high', write: '只读' }] }],
    }
    const noSeats = seatDotsModel(custom, [], false)
    expect(noSeats.total).toBe(0)
    expect(noSeats.text).toBe('—')
    expect(noSeats.dots).toHaveLength(0)
    expect(noSeats.ariaLabel).toBe('归位点阵：—（无带 id 的计划席位）')
  })

  it('renders dots and — in the row', () => {
    const dots = render(<SeatDotsRow direction={build} assignments={[bind(seatOf(build, '实现 A'), '实现甲')]} unavailable={false} />)
    expect(dots.container.querySelectorAll('[data-seat-dot]')).toHaveLength(5)
    expect(dots.container.querySelectorAll('[data-seat-dot][data-bound="true"]')).toHaveLength(1)
    expect(dots.container.textContent).toContain('归位')
    expect(dots.container.textContent).toContain('1/5')
    expect(dots.container.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain('归位点阵：1/5')
    dots.unmount()

    const unavailable = render(<SeatDotsRow direction={build} assignments={[]} unavailable />)
    expect(unavailable.container.querySelectorAll('[data-seat-dot]')).toHaveLength(0)
    expect(unavailable.container.textContent).not.toContain('0')
    expect(unavailable.container.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('归位点阵：—（子代理目录不可用）')
    unavailable.unmount()
  })
})

describe('seat execution resolution and states', () => {
  it('matches planned seats + assignments + runtime by seatId and agentId, in role order, first match per seat', () => {
    const implA = seatOf(build, '实现 A')
    const implB = seatOf(build, '实现 B')
    const arch = seatOf(build, '架构 / 接口')
    const assignments: SeatAssignment[] = [
      bind(implB, '实现乙'),
      bind(arch, '架构甲'),
      bind(implA, '实现甲'),
      bind('review-logic', '漏出名字'),
      bind(implA, '实现甲-第二绑定'), // duplicate seat → first assignment wins
    ]
    const runtimes: SeatRuntime[] = [
      seatRuntime(implB, '实现乙', { running: false }),
      seatRuntime(implA, '实现甲', { running: true }),
      seatRuntime(arch, '架构甲', { running: false }),
      // unmatched runtime names/seat ids are ignored
      seatRuntime('review-logic', '泄漏投影', { running: true }),
      seatRuntime(implA, '另一代理', { running: true }),
    ]
    const resolved = resolveSeatExecutions(build, assignments, runtimes)
    expect(resolved.map((entry) => entry.seatId)).toEqual([arch, implA, implB])
    expect(resolved.map((entry) => entry.assignment.agentName)).toEqual(['架构甲', '实现甲', '实现乙'])
    expect(resolved.map((entry) => entry.runtime.agentName)).toEqual(['架构甲', '实现甲', '实现乙'])
    expect(resolved.map((entry) => entry.role.name)).toEqual(['架构 / 接口', '实现 A', '实现 B'])

    // agentId mismatch drops the runtime entry (no fallback name leak)
    const mismatch = resolveSeatExecutions(build, [bind(implA, '实现甲')], [
      { ...seatRuntime(implA, '错误投影名', { running: true }), agentId: 'agent-other' },
    ])
    expect(mismatch).toHaveLength(0)
    // missing seatRuntime / unbound seats
    expect(resolveSeatExecutions(build, [bind(implA, '实现甲')], null)).toHaveLength(0)
    expect(resolveSeatExecutions(build, [bind(implA, '实现甲')], [])).toHaveLength(0)
    expect(resolveSeatExecutions(build, [], [seatRuntime(implA, '实现甲')])).toHaveLength(0)
    // stale direction seat id is ignored under review
    const stale = resolveSeatExecutions(review, [bind(implA, '实现甲')], [seatRuntime(implA, '实现甲')])
    expect(stale).toHaveLength(0)
  })

  it('maps running / known-not-running / unknown into three honest states', () => {
    expect(seatStateOf(seatRuntime('a', 'a', { running: true }))).toEqual({ key: 'running', label: '运行中', shape: 'solid' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: true, live: null }))).toEqual({ key: 'running', label: '运行中', shape: 'solid' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: false, live: true }))).toEqual({ key: 'idle', label: '未运行', shape: 'ring' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: false, live: false }))).toEqual({ key: 'idle', label: '未运行', shape: 'ring' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: false, live: null }))).toEqual({ key: 'idle', label: '未运行', shape: 'ring' })
    // `live` only means resident: an unknown run state (agents unavailable) must
    // stay unknown even when the seat is live.
    expect(seatStateOf(seatRuntime('a', 'a', { running: null, live: true }))).toEqual({ key: 'unknown', label: '状态未知', shape: 'dashed-ring' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: null, live: false }))).toEqual({ key: 'unknown', label: '状态未知', shape: 'dashed-ring' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: null, live: null }))).toEqual({ key: 'unknown', label: '状态未知', shape: 'dashed-ring' })
    expect(seatStateOf(seatRuntime('a', 'a', { running: true, live: false }))).toEqual({ key: 'running', label: '运行中', shape: 'solid' })
  })
})

describe('token / counts / model / recent activity', () => {
  it('formats tokens compactly and never invents 0', () => {
    expect(formatTokens(0)).toBe('0')
    expect(formatTokens(999)).toBe('999')
    expect(formatTokens(1000)).toBe('1k')
    expect(formatTokens(1234)).toBe('1.2k')
    expect(formatTokens(12_345)).toBe('12.3k')
    expect(formatTokens(12_000)).toBe('12k')
    expect(formatTokens(999_949)).toBe('999.9k')
    expect(formatTokens(999_950)).toBe('1M')
    expect(formatTokens(1_000_000)).toBe('1M')
    expect(formatTokens(1_234_567)).toBe('1.2M')
    expect(formatTokens(null)).toBe('—')
    expect(formatTokens(undefined)).toBe('—')
    expect(formatTokens(-5)).toBe('—')
    expect(formatTokens(Number.NaN)).toBe('—')
  })

  it('computes token bars relative to the max among matched seats and exposes exact values in aria', () => {
    const runtime = seatRuntime('s', 'a', { tokens: 12_345 })
    const bar = tokenBarModel(runtime, 12_345, 'build-impl-a')
    expect(bar.text).toBe('12.3k')
    expect(bar.exact).toBe(12_345)
    expect(bar.percent).toBe(100)
    expect(bar.ariaLabel).toBe('Token 用量 · build-impl-a：精确 12345（12.3k）；相对已归位席最大值 12345')

    const smaller = tokenBarModel(seatRuntime('s', 'a', { tokens: 3_000 }), 12_345, 'build-impl-b')
    expect(smaller.text).toBe('3k')
    expect(smaller.percent).toBeCloseTo((3000 / 12345) * 100, 6)
    expect(smaller.ariaLabel).toContain('精确 3000')

    const zero = tokenBarModel(seatRuntime('s', 'a', { tokens: 0 }), 0, 's')
    expect(zero.text).toBe('0')
    expect(zero.exact).toBe(0)
    expect(zero.percent).toBe(0)
    expect(zero.ariaLabel).toContain('精确 0（0）')

    const missing = tokenBarModel(seatRuntime('s', 'a', { tokens: null }), 1234, 's')
    expect(missing.text).toBe('—')
    expect(missing.exact).toBeNull()
    expect(missing.percent).toBe(0)
    expect(missing.ariaLabel).toBe('Token 用量 · s：—（投影缺失，不代表 0）')
    expect(missing.ariaLabel).not.toContain('精确 0')

    const implA = seatOf(build, '实现 A')
    const implB = seatOf(build, '实现 B')
    const arch = seatOf(build, '架构 / 接口')
    expect(tokenMax([executionOf(healthyRuntime(implA, '实现甲', { tokens: 10 })), executionOf(healthyRuntime(implB, '实现乙', { tokens: 30 })), executionOf(healthyRuntime(arch, '架构甲', { tokens: 20 }))])).toBe(30)
    expect(tokenMax([executionOf(healthyRuntime(implA, '实现甲', { tokens: null }))])).toBeNull()
    expect(tokenMax([executionOf(healthyRuntime(implA, '实现甲', { tokens: 0 }))])).toBe(0)
  })

  it('renders turns · steps with — for missing fields, keeping a real 0', () => {
    expect(seatCountsText(seatRuntime('s', 'a', { turns: 3, steps: 7 }))).toBe('3 回合 · 7 步')
    expect(seatCountsText(seatRuntime('s', 'a', { turns: 0, steps: 0 }))).toBe('0 回合 · 0 步')
    expect(seatCountsText(seatRuntime('s', 'a', { turns: null, steps: 7 }))).toBe('— 回合 · 7 步')
    expect(seatCountsText(seatRuntime('s', 'a', { turns: 3, steps: null }))).toBe('3 回合 · — 步')
    expect(seatCountsText(seatRuntime('s', 'a', { turns: null, steps: null }))).toBe('— 回合 · — 步')
    expect(seatCountsText(seatRuntime('s', 'a', { turns: -1, steps: Number.NaN }))).toBe('— 回合 · — 步')
  })

  it('formats the actual model from the projection and falls back to —', () => {
    expect(actualModelText(seatRuntime('s', 'a', { model: 'deepseek-chat', provider: 'deepseek', effort: 'high' }))).toBe('deepseek/deepseek-chat · high')
    expect(actualModelText(seatRuntime('s', 'a', { model: 'deepseek-chat', provider: 'deepseek', effort: null }))).toBe('deepseek/deepseek-chat')
    expect(actualModelText(seatRuntime('s', 'a', { model: 'deepseek-chat', provider: null, effort: 'high' }))).toBe('deepseek-chat · high')
    expect(actualModelText(seatRuntime('s', 'a', { model: 'deepseek-chat', provider: '  ', effort: '' }))).toBe('deepseek-chat')
    expect(actualModelText(seatRuntime('s', 'a', { model: null, provider: 'deepseek', effort: 'high' }))).toBe('—')
    expect(actualModelText(seatRuntime('s', 'a', { model: null, provider: null, effort: 'high' }))).toBe('—')
    expect(actualModelText(seatRuntime('s', 'a', {}))).toBe('—')
  })

  it('derives recent activity: open-turn start only while running, else last turn end, else —', () => {
    const activeSince = T0 + 60_000
    const lastEnd = T0 + 120_000
    expect(recentActivityOf(seatRuntime('s', 'a', { running: true, activeSince, lastTurnEndedAt: lastEnd }))).toEqual({
      kind: 'started',
      at: activeSince,
      text: `本轮开始 ${formatClock(activeSince)}`,
    })
    // activeSince without running is ignored
    expect(recentActivityOf(seatRuntime('s', 'a', { running: false, live: true, activeSince, lastTurnEndedAt: lastEnd }))).toEqual({
      kind: 'ended',
      at: lastEnd,
      text: `最近回合结束 ${formatClock(lastEnd)}`,
    })
    expect(recentActivityOf(seatRuntime('s', 'a', { running: true, activeSince: null, lastTurnEndedAt: lastEnd }))).toEqual({
      kind: 'ended',
      at: lastEnd,
      text: `最近回合结束 ${formatClock(lastEnd)}`,
    })
    expect(recentActivityOf(seatRuntime('s', 'a', { running: false, live: true, lastTurnEndedAt: null }))).toEqual({
      kind: 'none',
      at: null,
      text: '—',
    })
    expect(recentActivityOf(seatRuntime('s', 'a', { running: null, live: null }))).toEqual({ kind: 'none', at: null, text: '—' })
  })

  it('flags a projection gap only when a displayed field is actually missing', () => {
    expect(hasProjectionGap(healthyRuntime('s', 'a'))).toBe(false)
    const healthyEnded = healthyRuntime('s', 'a', {
      running: false,
      live: true,
      activeSince: null,
      lastTurnEndedAt: T0 + 5000,
      tokens: 0,
      steps: 0,
      turns: 0,
    })
    expect(hasProjectionGap(healthyEnded)).toBe(false)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { tokens: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { steps: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { turns: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { model: null, provider: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { running: null, live: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { running: true, activeSince: null, lastTurnEndedAt: null }))).toBe(true)
    expect(hasProjectionGap(healthyRuntime('s', 'a', { createdAt: null }))).toBe(true)
  })
})

describe('dispatch timeline model', () => {
  const implA = seatOf(build, '实现 A')
  const implB = seatOf(build, '实现 B')
  const arch = seatOf(build, '架构 / 接口')

  function threeRowData() {
    const assignments = [bind(implA, '实现甲'), bind(implB, '实现乙', 'tool'), bind(arch, '架构甲')]
    const runtimes = [
      seatRuntime(implA, '实现甲', {
        running: true,
        live: true,
        createdAt: T0,
        activeSince: T0 + 60_000,
        timelineEnd: OBSERVED_MS,
      }),
      seatRuntime(implB, '实现乙', {
        running: false,
        live: true,
        createdAt: T0 - 60_000,
        lastTurnEndedAt: T0 + 120_000,
        timelineEnd: T0 + 120_000,
      }),
      seatRuntime(arch, '架构甲', {
        running: false,
        live: false,
        createdAt: T0 + 30_000,
        lastTurnEndedAt: null,
        timelineEnd: null,
      }),
    ]
    return { assignments, seatRuntime: runtimes }
  }

  it('draws running → observedAt, ended → lastTurnEndedAt and start-only on one shared axis', () => {
    const { assignments, seatRuntime } = threeRowData()
    const model = timelineModel(build, assignments, seatRuntime, OBSERVED)
    expect(model.canDraw).toBe(true)
    expect(model.caption).toBe(TIMELINE_CAPTION)
    expect(model.notes).toEqual([])
    expect(model.missingCreated).toEqual([])
    expect(model.observedAtMs).toBe(OBSERVED_MS)
    expect(model.axisStart).toBe(T0 - 60_000)
    expect(model.axisEnd).toBe(OBSERVED_MS)
    expect(model.rows.map((row) => row.kind)).toEqual(['start', 'running', 'ended'])
    expect(model.rows.map((row) => row.seatId)).toEqual([arch, implA, implB]) // role order

    const [startRow, runningRow, endedRow] = model.rows as [typeof model.rows[number], typeof model.rows[number], typeof model.rows[number]]
    expect(startRow.roleName).toBe('架构 / 接口')
    expect(startRow.createdAt).toBe(T0 + 30_000)
    expect(startRow.endAt).toBeNull()
    expect(startRow.startPercent).toBeCloseTo(25, 6)
    expect(startRow.endPercent).toBeCloseTo(25, 6)
    expect(startRow.text).toBe(`起点 ${formatClock(T0 + 30_000)}（无结束时间，仅画起点）`)
    expect(startRow.ariaLabel).toContain('仅画起点')

    expect(runningRow.roleName).toBe('实现 A')
    expect(runningRow.agentName).toBe('实现甲')
    expect(runningRow.createdAt).toBe(T0)
    expect(runningRow.endAt).toBe(OBSERVED_MS)
    expect(runningRow.startPercent).toBeCloseTo((60_000 / 360_000) * 100, 6)
    expect(runningRow.endPercent).toBe(100)
    expect(runningRow.text).toBe(`起点 ${formatClock(T0)} → 观察 ${formatClock(OBSERVED_MS)}（运行中，延伸至观察时间）`)
    expect(runningRow.ariaLabel).toContain('运行中不等于完成')
    expect(runningRow.ariaLabel).toContain('实现 A')

    expect(endedRow.roleName).toBe('实现 B')
    expect(endedRow.createdAt).toBe(T0 - 60_000)
    expect(endedRow.endAt).toBe(T0 + 120_000)
    expect(endedRow.startPercent).toBeCloseTo(0, 6)
    expect(endedRow.endPercent).toBeCloseTo(50, 6)
    expect(endedRow.text).toBe(`起点 ${formatClock(T0 - 60_000)} → ${formatClock(T0 + 120_000)}（最近回合结束）`)
    expect(endedRow.ariaLabel).toContain('最近回合结束不代表完成')
    // no row ever ends at "now": the axis stops at observedAt / last turn end
    expect(model.axisEnd).toBe(OBSERVED_MS)
  })

  it('falls back to timelineEnd for ended seats and clamps an end earlier than the start', () => {
    const assignments = [bind(implA, '实现甲')]
    const viaTimelineEnd = timelineModel(build, assignments, [
      seatRuntime(implA, '实现甲', { running: false, live: true, createdAt: T0, lastTurnEndedAt: null, timelineEnd: T0 + 90_000 }),
    ], OBSERVED)
    expect(viaTimelineEnd.rows[0]?.kind).toBe('ended')
    expect(viaTimelineEnd.rows[0]?.endAt).toBe(T0 + 90_000)
    expect(viaTimelineEnd.axisEnd).toBe(T0 + 90_000)

    const clamped = timelineModel(build, assignments, [
      seatRuntime(implA, '实现甲', { running: false, live: true, createdAt: T0 + 50_000, lastTurnEndedAt: T0 }),
    ], OBSERVED)
    expect(clamped.rows[0]?.endAt).toBe(T0 + 50_000)
    expect(clamped.rows[0]?.endPercent).toBe(clamped.rows[0]?.startPercent)
  })

  it('draws nothing and explains when observedAt is missing (never using the current clock)', () => {
    const { assignments, seatRuntime } = threeRowData()
    const model = timelineModel(build, assignments, seatRuntime, null)
    expect(model.canDraw).toBe(false)
    expect(model.rows).toEqual([])
    expect(model.observedAtMs).toBeNull()
    expect(model.notes).toEqual(['观察时间缺失，时间线不绘制（不使用当前时间代替）。'])
    expect(model.caption).toBe(TIMELINE_CAPTION)

    const invalid = timelineModel(build, assignments, seatRuntime, 'not-a-date')
    expect(invalid.canDraw).toBe(false)
    expect(invalid.notes).toHaveLength(1)
  })

  it('draws nothing and explains when no matched seat has a createdAt; partial gaps are noted', () => {
    const { assignments } = threeRowData()
    const none = timelineModel(build, assignments, [
      seatRuntime(implA, '实现甲', { running: true, live: true, createdAt: null }),
      seatRuntime(implB, '实现乙', { running: false, live: true, createdAt: null }),
    ], OBSERVED)
    expect(none.canDraw).toBe(false)
    expect(none.rows).toEqual([])
    expect(none.notes).toEqual(['缺少目录创建时间，时间线不绘制。'])
    expect(none.missingCreated).toEqual(['实现 A', '实现 B'])

    const partial = timelineModel(build, assignments, [
      seatRuntime(implA, '实现甲', { running: true, live: true, createdAt: T0 }),
      seatRuntime(implB, '实现乙', { running: false, live: true, createdAt: null }),
    ], OBSERVED)
    expect(partial.canDraw).toBe(true)
    expect(partial.rows.map((row) => row.seatId)).toEqual([implA])
    expect(partial.notes).toEqual(['部分席位缺少目录创建时间，未绘制其时间线：实现 B。'])
    expect(partial.missingCreated).toEqual(['实现 B'])
  })
})

describe('compact summary mini execution model', () => {
  it('shows capacity + binding counts for ok/partial catalogs and marks partial', () => {
    const implA = seatOf(build, '实现 A')
    const ok = miniExecModel(view({
      runtimeCatalog: 'ok',
      runtimeCapacity: { running: 2, limit: 8 },
      subagentRunning: 2,
      seatAssignments: [bind(implA, '实现甲')],
    }), build)
    expect(ok.visible).toBe(true)
    expect(ok.capacityText).toBe('2/8')
    expect(ok.capacityBar).toBe(true)
    expect(ok.capacityPercent).toBe(25)
    expect(ok.runningCount).toBe(2)
    expect(ok.runningDot).toBe('green')
    expect(ok.bound).toBe(1)
    expect(ok.total).toBe(5)
    expect(ok.dots).toHaveLength(5)
    expect(ok.dotsText).toBe('1/5')
    expect(ok.partial).toBe(false)
    expect(ok.ariaLabel).toBe('执行概览：Host 并发 2/8，运行中 2；归位 1/5')

    const partial = miniExecModel(view({
      runtimeCatalog: 'partial',
      runtimeCapacity: { running: 1, limit: 8 },
      subagentRunning: 1,
      seatAssignments: [bind(implA, '实现甲')],
    }), build)
    expect(partial.visible).toBe(true)
    expect(partial.partial).toBe(true)
    expect(partial.ariaLabel).toBe('执行概览：Host 并发 1/8，运行中 1；归位 1/5；目录部分可读')
  })

  it('stays hidden for unavailable and old-Host snapshots and never exposes names', () => {
    const implA = seatOf(build, '实现 A')
    const unavailable = miniExecModel(view({
      runtimeCatalog: 'unavailable',
      runtimeCapacity: { running: 0, limit: 8 },
      subagentRunning: 0,
      seatAssignments: [bind(implA, '实现甲')],
    }), build)
    expect(unavailable.visible).toBe(false)
    expect(unavailable.ariaLabel).toBe('')

    const oldHost = miniExecModel(view({ subagentCount: null }), build)
    expect(oldHost.visible).toBe(false)

    const catalogNull = miniExecModel(view({ subagentCount: 4, runtimeCapacity: { running: 2, limit: 8 } }), build)
    expect(catalogNull.visible).toBe(false)

    const noCapacity = miniExecModel(view({
      runtimeCatalog: 'ok',
      runtimeCapacity: null,
      subagentRunning: 0,
      seatAssignments: [bind(implA, '实现甲')],
    }), build)
    expect(noCapacity.visible).toBe(true)
    expect(noCapacity.capacityText).toBe('—')
    expect(noCapacity.capacityBar).toBe(false)
    expect(noCapacity.dotsText).toBe('1/5')
    expect(noCapacity.ariaLabel).toBe('执行概览：Host 并发 —，运行中 0；归位 1/5')

    const runningUnknown = miniExecModel(view({
      runtimeCatalog: 'ok',
      runtimeCapacity: { running: 0, limit: 8 },
      subagentRunning: null,
      seatAssignments: [],
    }), build)
    expect(runningUnknown.runningDot).toBe('muted')
    expect(runningUnknown.ariaLabel).toBe('执行概览：Host 并发 0/8，运行中未知；归位 0/5')

    // a plan with no seat ids and no readable capacity has nothing to show
    const custom: DirectionSpec = {
      ...build,
      stages: [{ name: '无 id', roles: [{ name: '岗位', model: '主模型', effort: 'high', write: '只读' }] }],
    }
    expect(miniExecModel(view({ runtimeCatalog: 'ok', runtimeCapacity: null, subagentRunning: 0 }), custom).visible).toBe(false)
  })

  it('renders the mini row only when visible', () => {
    const visible = render(<MiniExecRow view={view({
      runtimeCatalog: 'partial',
      runtimeCapacity: { running: 2, limit: 8 },
      subagentRunning: 2,
      seatAssignments: [bind(seatOf(build, '实现 A'), '实现甲')],
    })} direction={build} />)
    expect(visible.container.querySelector('[data-chart="exec-mini"]')).not.toBeNull()
    expect(visible.container.textContent).toContain('并发')
    expect(visible.container.textContent).toContain('2/8')
    expect(visible.container.textContent).toContain('归位')
    expect(visible.container.textContent).toContain('1/5')
    expect(visible.container.textContent).toContain('· 部分')
    expect(visible.container.querySelector('[data-mini-running-dot="green"]')).not.toBeNull()
    expect(visible.container.querySelectorAll('[data-mini-seat-dot]')).toHaveLength(5)
    expect(visible.container.textContent).not.toMatch(/实现甲|已归位|未归位|已派|执行态|Token|回合|时间线/)
    visible.unmount()

    const hidden = render(<MiniExecRow view={view({ runtimeCatalog: 'unavailable', runtimeCapacity: { running: 0, limit: 8 }, subagentRunning: 0 })} direction={build} />)
    expect(hidden.container.firstChild).toBeNull()
    hidden.unmount()
  })
})

describe('timeline component missing-data notes', () => {
  it('renders a note and the fixed caption instead of bars when observedAt is missing', () => {
    const implA = seatOf(build, '实现 A')
    const assignments = [bind(implA, '实现甲')]
    const runtimes = [seatRuntime(implA, '实现甲', { running: true, live: true, createdAt: T0 })]
    const view = render(<DispatchTimeline direction={build} assignments={assignments} seatRuntime={runtimes} observedAt={null} />)
    expect(view.container.querySelectorAll('[data-chart="timeline-row"]')).toHaveLength(0)
    expect(view.container.textContent).toContain('观察时间缺失，时间线不绘制（不使用当前时间代替）。')
    expect(view.container.textContent).toContain(TIMELINE_CAPTION)
    view.unmount()
  })
})

describe('Quiet Precision execution charts (typography, flat decoration and semantics)', () => {
  function renderExecutionCharts() {
    const implA = seatOf(build, '实现 A')
    const implB = seatOf(build, '实现 B')
    const arch = seatOf(build, '架构 / 接口')
    const assignments = [bind(implA, '实现甲'), bind(implB, '实现乙', 'tool'), bind(arch, '架构甲')]
    const runtimes = [
      healthyRuntime(implA, '实现甲', { activeSince: T0 + 60_000, timelineEnd: OBSERVED_MS, lastTurnEndedAt: null }),
      healthyRuntime(implB, '实现乙', {
        running: false,
        live: true,
        activeSince: null,
        createdAt: T0 - 60_000,
        lastTurnEndedAt: T0 + 120_000,
        timelineEnd: T0 + 120_000,
        tokens: 3000,
        steps: 1,
        turns: 1,
      }),
      seatRuntime(arch, '架构甲', { running: false, live: false, createdAt: T0 + 30_000, lastTurnEndedAt: null, timelineEnd: null }),
    ]
    const executions = runtimes.map((runtime) => executionOf(runtime))
    return render(
      <div>
        <CapacityRow view={view({ runtimeCatalog: 'ok', runtimeCapacity: { running: 2, limit: 8 }, subagentRunning: 2 })} />
        <SeatDotsRow direction={build} assignments={assignments} unavailable={false} />
        <SeatRuntimeCards executions={executions} />
        <DispatchTimeline direction={build} assignments={assignments} seatRuntime={runtimes} observedAt={OBSERVED} />
        <MiniExecRow
          view={view({
            runtimeCatalog: 'partial',
            runtimeCapacity: { running: 2, limit: 8 },
            subagentRunning: 2,
            seatAssignments: [bind(implA, '实现甲')],
          })}
          direction={build}
        />
      </div>,
    )
  }

  it('maps execution chart text to TYPE roles: 12/13/14 only, weights 400/500/600, no 11px, mono ASCII tabular', () => {
    const rendered = renderExecutionCharts()
    try {
      const type = assertQpType(rendered.container)
      expect(new Set(type.sizes)).toEqual(new Set([12, 13, 14]))
      expect(new Set(type.weights)).toEqual(new Set([400, 500, 600]))
      expect(Math.min(...type.sizes)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
      expect(assertMonoIsAsciiTabular(rendered.container)).toBeGreaterThan(0)
      // Headings are the 14/600 card role; the 12/13/14 values map to the shared tiers.
      for (const heading of rendered.container.querySelectorAll<HTMLElement>('h4')) {
        expect(heading.style.fontSize).toBe('14px')
        expect(heading.style.fontWeight).toBe('600')
      }
      expect(rendered.container.querySelector<HTMLElement>('[data-capacity-value="true"]')?.style.fontSize).toBe('14px')
      expect(rendered.container.querySelector<HTMLElement>('[data-seat-dots-value="true"]')?.style.fontSize).toBe('14px')
      expect(rendered.container.querySelector<HTMLElement>('[data-token-value="true"]')?.style.fontSize).toBe('14px')
      expect(rendered.container.querySelector<HTMLElement>('[data-mini-capacity="true"]')?.style.fontSize).toBe('13px')
      expect(rendered.container.querySelector<HTMLElement>('[data-mini-dots="true"]')?.style.fontSize).toBe('13px')
      expect(rendered.container.querySelector<HTMLElement>('[data-counts="true"]')?.style.fontSize).toBe('12px')
      // No 650/700 weights anywhere in the rendered tree.
      expect(rendered.container.innerHTML).not.toMatch(/font-weight:\s*(?:550|650|660|680|700)\b/)
    } finally {
      rendered.unmount()
    }
  })

  it('draws flat semantic tokens: green only for running, amber only for partial, accent bars, no 999 or shadows', () => {
    const rendered = renderExecutionCharts()
    try {
      assertQpDecoration(rendered.container)
      // Green (success token) appears only inside running-scoped elements.
      const runningScope = '[data-running-indicator="true"], [data-mini-running-dot="green"], [data-mini-running-text="true"], [data-state="running"], [data-kind="running"]'
      let greenCount = 0
      for (const element of rendered.container.querySelectorAll<HTMLElement>('[style]')) {
        if (!/state-success/.test(element.getAttribute('style') ?? '')) continue
        greenCount += 1
        expect(element.closest(runningScope), `green outside running: ${element.outerHTML.slice(0, 140)}`).not.toBeNull()
      }
      expect(greenCount).toBeGreaterThan(0)
      // Timeline: running bar is green; ended bar is accent.
      expect(rendered.container.querySelector<HTMLElement>('[data-kind="running"] [data-timeline-bar="true"]')?.style.background).toContain('state-success')
      const endedBar = rendered.container.querySelector<HTMLElement>('[data-kind="ended"] [data-timeline-bar="true"]')
      expect(endedBar?.style.background).toContain('button-info-fill')
      expect(endedBar?.style.background).not.toContain('state-success')
      // Seat states: running = solid green; idle = hollow ring, never green.
      expect(rendered.container.querySelector<HTMLElement>('[data-state="running"] [data-state-shape="solid"]')?.style.background).toContain('state-success')
      const idleRing = rendered.container.querySelector<HTMLElement>('[data-state="idle"] [data-state-shape="ring"]')
      expect(idleRing?.style.background).not.toContain('state-success')
      expect(idleRing?.style.border).not.toContain('state-success')
      // Amber marks the partial catalog row only; never a running or completed seat.
      const warnElements = [...rendered.container.querySelectorAll<HTMLElement>('[style]')]
        .filter((element) => /state-warn/.test(element.getAttribute('style') ?? ''))
      expect(warnElements).toHaveLength(1)
      expect(warnElements[0]?.getAttribute('data-mini-partial')).toBe('true')
      expect(warnElements[0]?.textContent).toBe('· 部分')
      // Data bars are flat accent fills (no four-colour palette).
      for (const track of rendered.container.querySelectorAll<HTMLElement>('[data-capacity-bar="true"], [data-token-bar="true"], [data-mini-capacity-bar="true"]')) {
        const fill = track.firstElementChild as HTMLElement | null
        expect(fill?.style.background).toContain('button-info-fill')
        expect(fill?.style.background).not.toMatch(/state-success|state-warn|state-error/)
      }
    } finally {
      rendered.unmount()
    }
  })
})

describe('Quiet Precision source guard (ExecutionCharts)', () => {
  it('keeps the 12px floor tied to MIN_FONT_SIZE and the first TYPE tier', () => {
    expect(MIN_FONT_SIZE).toBe(12)
    expect(Math.min(...TYPE_SIZES)).toBe(MIN_FONT_SIZE)
  })

  it('keeps flat tokens and TYPE-derived sizes/weights with no 999 pills, raw hex/rgb or motion', () => {
    const source = readClientFile('ExecutionCharts.tsx')
    expect(source).not.toMatch(/linear-gradient\(|radial-gradient\(|conic-gradient\(|repeating-linear-gradient\(/i)
    expect(source).not.toMatch(/boxShadow|box-shadow|text-shadow|drop-shadow/i)
    expect(source).not.toMatch(/borderRadius:\s*999/)
    expect(source).not.toMatch(/letterSpacing/)
    expect(source).not.toMatch(/@keyframes|animation:/)
    expect(source).not.toMatch(/fontSize:\s*\d/)
    expect(source).not.toMatch(/fontWeight:\s*(?:550|650|660|680|700)\b/)
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(source).not.toMatch(/\brgba?\(/)
  })
})
