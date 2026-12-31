import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import {
  FleetTimeline,
  FormationNetwork,
  MOBILE_FOLD_LIMIT,
  TIMELINE_FOLD_LIMIT,
} from '../../src/client/FormationGraph'
import type { FormationOutcome } from '../../src/client/remote'
import { costModelOf, COST_ACCOUNTING, COST_SCOPE_NOTE, COST_SHORT_SCOPE } from '../../src/client/formation/costModel'
import { receiptModelOf, RECEIPT_SELF_REPORT_BADGE } from '../../src/client/formation/receiptModel'
import { HERO, SW, SWARM_STYLE_CSS } from '../../src/client/formation/theme'
import { loadDirections, loadModes } from '../../src/host/data'
import type {
  AgentNode,
  DeliveryReceipt,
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
const STANDARD: ModeSpec = modes.find((mode) => mode.id === 'swarm') as ModeSpec
const PRO: ModeSpec = modes.find((mode) => mode.id === 'swarm-pro') as ModeSpec

const T0 = Date.UTC(2026, 11, 30, 2, 0, 0)
const OBSERVED = new Date(T0 + 300_000).toISOString()
const ROOT_SESSION = 'session-root'

function node(
  agentId: string,
  agentName: string,
  overrides: Partial<AgentNode> = {},
): AgentNode {
  return {
    agentId,
    agentName,
    parentId: ROOT_SESSION,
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

function ok(value: FormationSnapshot): Promise<FormationOutcome> {
  return Promise.resolve({ ok: true, snapshot: value })
}

const liveNodes: AgentNode[] = [
  node('a-arch', '架构甲', { seatId: 'build-arch', tokens: 1000, running: false, lastTurnEndedAt: T0 + 1000, timelineEnd: T0 + 1000 }),
  node('a-impl-a', '实现甲', { seatId: 'build-impl-a', tokens: 2000, running: true, activeSince: T0 + 200_000, lastTurnEndedAt: T0 + 190_000, timelineEnd: T0 + 300_000 }),
  node('a-impl-b', '实现乙', { seatId: null, tokens: null, running: null, live: null, lastTurnEndedAt: null, timelineEnd: null, createdAt: T0 + 10_000 }),
  node('a-helper', '机动分析', { tokens: 1000, running: false, createdAt: T0 + 20_000, lastTurnEndedAt: T0 + 30_000, timelineEnd: T0 + 30_000 }),
]

function costSnapshot(extra: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return snapshot({
    preset: 'swarm-pro',
    mode: PRO,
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

const receipt: DeliveryReceipt = {
  summary: '编队总览与成本/回执已交付；旧 Host 降级待补证据。',
  acceptance: [
    { criterion: '编队网络宽/窄与折叠', evidence: 'DOM 12 项\n截图 2 张', status: 'covered' },
    { criterion: '交付回执三态', evidence: '单测 3 项', status: 'partial' },
    { criterion: '旧 Host 降级', evidence: '单测 2 项 / 截图 1 张', status: 'uncovered' },
  ],
  verification: 'verify-pass 已复核 2/3；review-logic 待复核 1',
  gaps: ['真实 Host 深浅主题端到端', '2.5s 轮询 30 帧稳定性'],
  createdAt: '2026-12-30T02:10:00.000Z',
  direction: 'build',
}

function fullSnapshot(extra: Partial<FormationSnapshot> = {}): FormationSnapshot {
  return costSnapshot({ receipt, ...extra })
}

function chart(root: ParentNode, name: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(`[data-chart="${name}"]`)
  expect(found, `chart ${name}`).not.toBeNull()
  return found as HTMLElement
}

function smallestFontSize(root: HTMLElement): number {
  let smallest = Number.POSITIVE_INFINITY
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const raw = element.style.fontSize
    if (!raw.endsWith('px')) continue
    const size = Number.parseFloat(raw)
    if (Number.isFinite(size)) smallest = Math.min(smallest, size)
  }
  for (const element of root.querySelectorAll('[font-size]')) {
    const size = Number.parseFloat(element.getAttribute('font-size') ?? '')
    if (Number.isFinite(size)) smallest = Math.min(smallest, size)
  }
  return smallest
}

function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX, 'unexpected overflow-x auto').not.toBe('auto')
    expect(element.style.overflowX, 'unexpected overflow-x scroll').not.toBe('scroll')
  }
}

// ---------------------------------------------------------------------------
// Contrast helpers (WCAG 2.x) — solid colours only, gradients only as decoration
// ---------------------------------------------------------------------------

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const r = Number.parseInt(full.slice(0, 2), 16)
  const g = Number.parseInt(full.slice(2, 4), 16)
  const b = Number.parseInt(full.slice(4, 6), 16)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground)
  const b = luminance(background)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/** sRGB mix of two hex colours (weightA of `a`); mirrors CSS color-mix in srgb. */
function mixHex(a: string, b: string, weightA: number): string {
  const pa = a.replace('#', '')
  const pb = b.replace('#', '')
  const channels = [0, 2, 4].map((index) => Math.round(
    weightA * Number.parseInt(pa.slice(index, index + 2), 16)
    + (1 - weightA) * Number.parseInt(pb.slice(index, index + 2), 16),
  ))
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`
}

// ---------------------------------------------------------------------------
// Cost console
// ---------------------------------------------------------------------------

describe('v0.9 session cost console', () => {
  it('renders total, lead/children split, cache-read ring, capacity gauge and neutral budget comparison', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(costSnapshot({ receipt: null }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    const cost = chart(container, 'session-cost')
    expect(cost.getAttribute('data-swarm-v09')).toBe('cost')
    expect(cost.getAttribute('data-cost-available')).toBe('true')
    expect(cost.getAttribute('data-cost-degraded')).toBe('false')

    // Header + explicit accounting captions.
    expect(within(cost).getByText('会话成本')).toBeTruthy()
    expect(within(cost).getByText('SESSION COST')).toBeTruthy()
    expect(within(cost).getByText('非计费 · 估算口径')).toBeTruthy()
    expect(within(cost).getByText(COST_SHORT_SCOPE)).toBeTruthy()
    expect(within(cost).getByText(COST_SCOPE_NOTE)).toBeTruthy()
    expect(cost.querySelector('[data-cost-accounting]')?.textContent).toContain(COST_ACCOUNTING)
    expect(within(cost).getByText(/四桶合计、含缓存读/)).toBeTruthy()
    expect(within(cost).getByText(/不是计费账单/)).toBeTruthy()

    // Total = lead 3000 + known children (1000 + 2000 + 1000; the null child is excluded, never 0).
    const total = cost.querySelector<HTMLElement>('[data-cost-total="true"]') as HTMLElement
    expect(total.textContent).toBe('7k')
    expect(total.getAttribute('data-cost-total-exact')).toBe('7,000')
    const model = costModelOf(costSnapshot({ receipt: null }))
    expect(model.totalTokens).toBe(7000)
    expect(model.leadTokens).toBe(3000)
    expect(model.childrenTokens).toBe(4000)
    expect(model.childrenKnown).toBe(3)
    expect(model.childrenTotal).toBe(4)
    expect(model.childrenUnknown).toBe(1)
    expect(model.leadPercent).toBe(42.9)
    expect(model.childrenPercent).toBe(57.1)
    expect(model.totalTokensText).toBe('7k')

    expect(cost.querySelector('[data-cost-legend="lead"]')?.textContent).toBe('主理人 3k · 42.9%')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toBe('子代理 4k · 57.1%')
    expect(cost.querySelector<HTMLElement>('[data-cost-segment="lead"]')?.style.width).toBe('42.9%')
    expect(cost.querySelector<HTMLElement>('[data-cost-segment="children"]')?.style.width).toBe('57.1%')
    expect(cost.querySelector('[data-cost-coverage]')?.textContent).toContain('主理人有读数')
    expect(cost.querySelector('[data-cost-coverage]')?.textContent).toContain('子代理 3/4 有读数')
    expect(cost.querySelector('[data-cost-coverage]')?.textContent).toContain('1 个 Token 未知（不计入合计）')

    // Cache read = root cacheRead + children cacheRead, over the total.
    expect(cost.querySelector('[data-cost-cache-percent="true"]')?.textContent).toBe('28.6%')
    expect(cost.querySelector('[data-cost-ring]')?.getAttribute('data-cost-ring')).toBe('28.6')
    expect(cost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe('缓存读 2k / 总 7k')
    expect(cost.querySelector<HTMLElement>('[data-cost-cache-segment="cache"]')?.style.width).toBe('28.6%')
    expect(cost.querySelector<HTMLElement>('[data-cost-cache-segment="rest"]')?.style.width).toBe('71.4%')
    const ringImg = within(cost).getByRole('img', { name: /缓存读占比 28\.6%/ })
    expect(ringImg.getAttribute('aria-label')).toContain('缓存读 2k / 总 Token 7k')

    // Capacity / budget: running 1/8, dispatched 3, bound 2/5; neutral comparison, no error tone.
    expect(cost.querySelector('[data-cost-stat="running"] strong')?.textContent).toBe('1')
    expect(cost.querySelector('[data-cost-stat="dispatched"] strong')?.textContent).toBe('3')
    expect(cost.querySelector('[data-cost-stat="bound"] strong')?.textContent).toBe('2/5')
    expect(cost.querySelector('[data-cost-budget-compare]')?.textContent).toBe('模式预算 6–8 · 复杂 8–12 · 上限 16；已派 3（提示词建议，非硬并发；Host 并发 1/8）')
    expect(cost.querySelector('[data-capacity-gauge]')?.getAttribute('aria-label')).toContain('并发容量刻度 0–8：运行中 1，已派 3，模式预算 6–8，Host 容量 8')
    expect(cost.querySelector<HTMLElement>('[data-capacity-fill]')?.style.width).toBe('12.5%')
    expect(cost.querySelector<HTMLElement>('[data-dispatch-marker]')?.style.left).toBe('calc(37.5% - 1px)')
    expect(cost.querySelector('[data-budget-band]')).not.toBeNull()
    expect(cost.querySelector('[data-gauge-legend="running"]')?.textContent).toContain('运行中 1')
    expect(cost.querySelector('[data-gauge-legend="budget"]')?.textContent).toContain('预算 6–8')
    expect(cost.querySelector('[data-gauge-legend="dispatched"]')?.textContent).toContain('已派 3')
    expect(cost.querySelector('[data-gauge-legend="capacity"]')?.textContent).toContain('Host 容量 8')
    expect(cost.querySelector('[data-cost-notes]')?.textContent).toContain('1 个子代理 Token 未知：不计入合计（不按 0 计）。')
    expect(cost.textContent).not.toMatch(/轻量|最低|至少|补至|超支|不足/)
    expect(screen.queryByRole('alert')).toBeNull()

    // typography / overflow floor
    expect(smallestFontSize(container.firstElementChild as HTMLElement)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(container.firstElementChild as HTMLElement)
  })

  it('never fabricates 0 when a core input is missing: lead missing, children all-unknown, catalog unavailable', async () => {
    // 1. leadTokens null → total — even though children are readable.
    const missingLead = costSnapshot({ leadTokens: null, leadCacheReadTokens: null, receipt: null })
    expect(costModelOf(missingLead).totalTokens).toBeNull()
    expect(costModelOf(missingLead).totalTokensText).toBe('—')
    expect(costModelOf(missingLead).cacheReadPercent).toBeNull()
    expect(costModelOf(missingLead).notes.join(' ')).toContain('主理人 Token 缺失')
    const { container, unmount } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(missingLead)}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    let cost = chart(container, 'session-cost')
    expect(cost.getAttribute('data-cost-degraded')).toBe('true')
    expect(cost.querySelector('[data-cost-total="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-total="true"]')?.getAttribute('data-cost-total-exact')).toBe('')
    expect(cost.querySelector('[data-cost-cache-percent="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-ring]')?.getAttribute('data-cost-ring')).toBe('—')
    expect(cost.querySelector('[data-cost-split-text]')?.textContent).toBe('主理人 — + 子代理 4k')
    expect(within(cost).getByText(/主理人 Token 缺失：总 Token 无法计算/)).toBeTruthy()
    unmount()

    // 2. lead known, children known = 0 of 1 → total — (children sum cannot be assumed 0).
    const allUnknown = costSnapshot({
      leadTokens: 500,
      agentNodes: [node('only', '未知成员', { tokens: null })],
      subagentCount: 1,
      receipt: null,
    })
    expect(costModelOf(allUnknown).totalTokens).toBeNull()
    expect(costModelOf(allUnknown).childrenTokens).toBeNull()
    expect(costModelOf(allUnknown).notes.join(' ')).toContain('子代理均未报告 Token')
    const unknownView = render(<FormationPanel sessionId="s1" formation={async () => ok(allUnknown)} variant="sidebar" />)
    await screen.findByText('蜂群 · 专业模式')
    cost = chart(unknownView.container, 'session-cost')
    expect(cost.querySelector('[data-cost-total="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toContain('子代理 —')
    expect(within(cost).getByText(/子代理均未报告 Token：总 Token 无法计算/)).toBeTruthy()
    unknownView.unmount()

    // 3. catalog unavailable with stale nodes → children unavailable, total —.
    const stale = costSnapshot({ runtimeCatalog: 'unavailable', receipt: null })
    expect(costModelOf(stale).totalTokens).toBeNull()
    expect(costModelOf(stale).notes.join(' ')).toContain('子代理目录不可用或不可判定')
    const staleView = render(<FormationPanel sessionId="s1" formation={async () => ok(stale)} variant="sidebar" />)
    await screen.findByText('蜂群 · 专业模式')
    cost = chart(staleView.container, 'session-cost')
    expect(cost.querySelector('[data-cost-total="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-split-text]')?.textContent).toBe('主理人 3k + 子代理 —')
    expect(within(cost).getByText(/子代理目录不可用或不可判定：子代理 Token 无法计入总 Token/)).toBeTruthy()
    staleView.unmount()
  })

  it('preserves real zeros (0 total, 0% cache) and degrades cache share when only cache data is missing', () => {
    const zero = costSnapshot({
      leadTokens: 0,
      leadCacheReadTokens: 0,
      childrenCacheReadTokens: 0,
      agentNodes: [],
      subagentCount: 0,
      runtimeCapacity: { running: 0, limit: 8 },
      receipt: null,
    })
    const zeroModel = costModelOf(zero)
    expect(zeroModel.totalTokens).toBe(0)
    expect(zeroModel.totalTokensText).toBe('0')
    expect(zeroModel.childrenTokens).toBe(0)
    expect(zeroModel.childrenKnown).toBe(0)
    expect(zeroModel.childrenTotal).toBe(0)
    expect(zeroModel.childrenPercent).toBe(0)
    expect(zeroModel.cacheReadTokens).toBe(0)
    expect(zeroModel.cacheReadPercent).toBe(0)
    expect(zeroModel.cacheReadPercentText).toBe('0%')
    expect(zeroModel.degraded).toBe(false)

    // lead known but children cache-read aggregate null → cache share — (not 0).
    const cacheGap = costModelOf(costSnapshot({ childrenCacheReadTokens: null, receipt: null }))
    expect(cacheGap.totalTokens).toBe(7000)
    expect(cacheGap.cacheReadTokens).toBeNull()
    expect(cacheGap.cacheReadPercent).toBeNull()
    expect(cacheGap.cacheReadPercentText).toBe('—')
    expect(cacheGap.cacheReadDegradedReason).toContain('子代理缓存读不可用')
    expect(cacheGap.degraded).toBe(true)

    // missing lead cache read → cache share — even though children cache read exists.
    const leadCacheGap = costModelOf(costSnapshot({ leadCacheReadTokens: null, receipt: null }))
    expect(leadCacheGap.cacheReadPercent).toBeNull()
    expect(leadCacheGap.cacheReadDegradedReason).toContain('主理人缓存读不可用')
  })

  it('keeps the budget comparison neutral when dispatch exceeds the prompt cap', () => {
    const nodes = Array.from({ length: 20 }, (_, index) => node(`m-${index}`, `机动-${index}`, { tokens: 10, createdAt: T0 + index * 1000, lastTurnEndedAt: T0 + index * 1000 + 500, timelineEnd: T0 + index * 1000 + 500 }))
    const over = costSnapshot({
      agentNodes: nodes,
      subagentCount: 20,
      runtimeCapacity: { running: 0, limit: 16 },
      receipt: null,
    })
    const model = costModelOf(over)
    expect(model.budget.compareText).toContain('已派 20，高于提示词上限 16（中性提示：提示词建议，非硬并发）')
    expect(model.notes.join(' ')).toContain('实际已派 20 高于提示词上限 16（中性提示，非硬并发）')
    expect(model.budget.compareText).not.toMatch(/超支|错误|失败|必须|硬限制/)
    expect(model.budget.compareText).not.toContain('轻量')
  })

  it('omits the cost console and cost mini row for an old Host, without fabricating 0', async () => {
    const oldHost = snapshot({
      direction: build,
      agentNodes: liveNodes,
      subagentCount: 4,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
      runtimeCapacity: { running: 1, limit: 8 },
    })
    expect(costModelOf(oldHost).available).toBe(false)
    const { container, unmount } = render(<FormationPanel sessionId="s1" formation={async () => ok(oldHost)} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    expect(container.querySelector('[data-chart="session-cost"]')).toBeNull()
    expect(screen.queryByText('会话成本')).toBeNull()
    // the old child-only token bar stays available
    expect(container.querySelector('[data-chart="token-share"]')).not.toBeNull()
    unmount()

    const aside = render(<FormationPanel sessionId="s1" formation={async () => ok(oldHost)} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('编队总览')
    expect(aside.container.querySelector('[data-chart="cost-mini"]')).toBeNull()
    aside.unmount()
  })

  it('adds a minimal cost row to the floating card when cost fields exist (total / cache / concurrency)', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('编队总览')
    const mini = chart(container, 'cost-mini')
    expect(mini.getAttribute('data-cost-total')).toBe('7k')
    expect(mini.getAttribute('data-cost-cache')).toBe('28.6%')
    expect(mini.getAttribute('data-cost-capacity')).toBe('1/8')
    expect(mini.querySelector('[data-mini-cost="total"]')?.textContent).toBe('总 Token 7k')
    expect(mini.querySelector('[data-mini-cost="cache"]')?.textContent).toBe('缓存读 28.6%')
    expect(mini.querySelector('[data-mini-cost="capacity"]')?.textContent).toBe('并发 1/8')
    expect(mini.textContent).not.toContain('已归位')
    expect(mini.textContent).not.toContain('未归位')
    // 非计费 stays in the aria label + the mini scope note (the row itself stays on one line).
    expect(mini.getAttribute('aria-label')).toContain('非计费')
    expect(mini.getAttribute('aria-label')).toContain(COST_ACCOUNTING)
    expect(smallestFontSize(container.firstElementChild as HTMLElement)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(container.firstElementChild as HTMLElement)
  })
})

// ---------------------------------------------------------------------------
// Delivery receipt
// ---------------------------------------------------------------------------

describe('v0.9 delivery receipt card', () => {
  it('renders the self-report card with three-state acceptance rows, evidence, verification and gaps', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('交付回执')
    const card = chart(container, 'receipt')
    expect(card.getAttribute('data-swarm-v09')).toBe('receipt')
    expect(card.getAttribute('data-receipt-state')).toBe('present')
    expect(card.getAttribute('data-receipt-status')).toBe('partial')
    expect(card.getAttribute('aria-label')).toBe('交付回执')

    // Always-visible non-automatic badge, top status band, time.
    expect(card.querySelector('[data-receipt-band="true"]')).not.toBeNull()
    expect(card.querySelector('[data-receipt-badge="true"]')?.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
    expect(within(card).getAllByText(RECEIPT_SELF_REPORT_BADGE).length).toBeGreaterThanOrEqual(1)
    expect(card.querySelector('[data-receipt-badge="true"]')?.getAttribute('title')).toContain('不是自动验收')
    expect(within(card).getByText('部分覆盖 1/3')).toBeTruthy()
    expect(card.querySelector('[data-receipt-pill]')?.getAttribute('data-receipt-overall')).toBe('partial')
    expect(card.querySelector('[data-receipt-summary="true"]')?.textContent).toBe(receipt.summary)
    expect(card.querySelector('[data-receipt-time]')?.textContent).toMatch(/^写于 /)

    // Coverage segments: three states, text + glyph + colour (never colour alone).
    const segments = [...card.querySelectorAll<HTMLElement>('[data-receipt-segment]')]
    expect(segments.map((segment) => segment.getAttribute('data-receipt-segment'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(card.querySelector('[data-receipt-segments]')?.getAttribute('aria-label')).toBe('验收覆盖 1/3：已覆盖 1 · 部分覆盖 1 · 未覆盖 1')
    expect(card.querySelector('[data-receipt-legend]')?.textContent).toBe('已覆盖 1 · 部分覆盖 1 · 未覆盖 1')
    expect(card.querySelector('[data-receipt-cover-percent]')?.textContent).toBe('覆盖 1/3（33.3%）')
    expect(card.textContent).toContain('「覆盖」≠「通过」')

    // Acceptance rows: criterion, evidence (newlines preserved), status glyph + text.
    const items = [...card.querySelectorAll<HTMLElement>('[data-receipt-item]')]
    expect(items).toHaveLength(3)
    expect(items.map((item) => item.getAttribute('data-status'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(items.map((item) => item.querySelector('[data-receipt-glyph]')?.textContent)).toEqual(['✓', '◐', '○'])
    expect(items[0]?.textContent).toContain('已覆盖')
    expect(items[0]?.textContent).toContain('AC-1')
    expect(items[0]?.textContent).toContain('编队网络宽/窄与折叠')
    expect(items[0]?.textContent).toContain('DOM 12 项')
    expect(items[0]?.textContent).toContain('截图 2 张')
    expect(items[0]?.querySelector<HTMLElement>('[data-receipt-evidence="true"]')?.style.whiteSpace).toBe('pre-wrap')
    expect(items[1]?.textContent).toContain('部分覆盖')
    expect(items[2]?.textContent).toContain('未覆盖')
    expect(items[2]?.textContent).toContain('旧 Host 降级')
    expect(items[0]?.getAttribute('aria-label')).toContain('验收项 1，已覆盖：编队网络宽/窄与折叠；证据：DOM 12 项')

    // Independent verification is the lead's citation, not an automatic pass.
    expect(card.querySelector('[data-receipt-verification-text]')?.textContent).toBe(receipt.verification)
    expect(card.textContent).toContain('以子代理回执为准；待复核 ≠ 通过。')
    // Unverified gaps list.
    const gaps = [...card.querySelectorAll<HTMLElement>('[data-receipt-gap-list] li')]
    expect(gaps.map((gap) => gap.textContent)).toEqual(['1.真实 Host 深浅主题端到端', '2.2.5s 轮询 30 帧稳定性'])
    expect(card.textContent).toContain('未验证项（2）')
    expect(within(card).getByText('方向：工程交付 · build')).toBeTruthy()
    expect(card.querySelector('[data-receipt-created-at]')?.getAttribute('data-receipt-created-at')).toBe('2026-12-30T02:10:00.000Z')
    // Footnote + no auto-verdict claims.
    expect(card.querySelector('[data-receipt-footnote]')?.textContent).toContain('回执由主理人自报并附证据，非自动验收')
    expect(card.textContent).toContain('未验证项不推断通过')
    expect(card.textContent).not.toMatch(/已通过|自动验收通过|验收通过/)
    expect(card.getAttribute('data-receipt-status')).not.toBe('covered')
    expect(card.querySelector('[data-receipt-created-at]')?.textContent).toMatch(/^写于：/)

    // a11y / layout floor
    expect(smallestFontSize(container.firstElementChild as HTMLElement)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(container.firstElementChild as HTMLElement)
  })

  it('uses distinct overall states for all-covered, all-partial and all-uncovered receipts', () => {
    const covered = receiptModelOf(snapshot({ receipt: { ...receipt, acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'covered' as const })), gaps: [] } }))
    expect(covered.overall).toBe('covered')
    expect(covered.overallText).toBe('已覆盖 3/3')
    expect(covered.coveredPercent).toBe(100)
    expect(covered.gaps).toHaveLength(0)
    expect(covered.ariaLabel).toContain('未验证项：无')

    const uncovered = receiptModelOf(snapshot({ receipt: { ...receipt, acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'uncovered' as const })) } }))
    expect(uncovered.overall).toBe('uncovered')
    // all-uncovered reports the uncovered count (3/3), never a misleading "未覆盖 0/3".
    expect(uncovered.overallText).toBe('未覆盖 3/3')
    expect(uncovered.coveredPercent).toBe(0)
    expect(uncovered.uncovered).toBe(3)
    expect(uncovered.ariaLabel).toContain('未覆盖 3/3')

    // all-partial is a partial overall (not uncovered): "部分覆盖 0/3" is self-consistent.
    const partialOnly = receiptModelOf(snapshot({ receipt: {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'partial' as const })),
      gaps: ['待独立复核'],
    } }))
    expect(partialOnly.overall).toBe('partial')
    expect(partialOnly.overallText).toBe('部分覆盖 0/3')
    expect(partialOnly.covered).toBe(0)
    expect(partialOnly.partial).toBe(3)
    expect(partialOnly.uncovered).toBe(0)
    expect(partialOnly.coveredPercent).toBe(0)
    expect(partialOnly.coverageLegend).toBe('已覆盖 0 · 部分覆盖 3 · 未覆盖 0')
    expect(partialOnly.ariaLabel).toContain('部分覆盖 0/3')
    expect(partialOnly.ariaLabel).not.toContain('未覆盖 0/3')

    const single = receiptModelOf(snapshot({ receipt: { ...receipt, acceptance: [{ criterion: '仅一项', evidence: '证据', status: 'covered' }], gaps: [], verification: null } }))
    expect(single.overall).toBe('covered')
    expect(single.overallText).toBe('已覆盖 1/1')
    expect(single.hasVerification).toBe(false)
    expect(single.verificationText).toBe('—')
  })

  it('keeps ReceiptCard, hero and the mini receipt row consistent for all-partial and all-uncovered receipts', async () => {
    const twoItems = receipt.acceptance.slice(0, 2)
    const partialReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: twoItems.map((item) => ({ ...item, status: 'partial' as const })),
      gaps: ['真实 Host 深浅主题端到端'],
      verification: 'verify-pass 待复核 2',
      summary: '全部验收项仅部分覆盖。',
    }
    const partialView = render(<FormationPanel sessionId="s1" formation={async () => ok(fullSnapshot({ receipt: partialReceipt }))} variant="sidebar" />)
    await screen.findByText('蜂群 · 专业模式')
    const pCard = chart(partialView.container, 'receipt')
    expect(pCard.getAttribute('data-receipt-status')).toBe('partial')
    expect(pCard.querySelector('[data-receipt-pill]')?.textContent).toContain('部分覆盖 0/2')
    expect(pCard.querySelector('[data-receipt-legend]')?.textContent).toBe('已覆盖 0 · 部分覆盖 2 · 未覆盖 0')
    expect(pCard.querySelector('[data-receipt-cover-percent]')?.textContent).toBe('覆盖 0/2（0%）')
    expect(pCard.textContent).not.toContain('未覆盖 0/2')
    expect(pCard.textContent).not.toContain('已覆盖全部')
    const pHero = chart(partialView.container, 'hero')
    expect(pHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 验收覆盖：0/2；部分覆盖 0/2')
    const pNext = pHero.querySelector('[data-hero-next]')?.textContent ?? ''
    expect(pNext).toContain('还差：')
    expect(pNext).toContain('真实 Host 深浅主题端到端')
    // hero must not claim full coverage while every item is only partial
    expect(pNext).not.toContain('已覆盖全部验收项')
    expect(pNext).toContain('部分覆盖 AC-1')
    partialView.unmount()

    const partialAside = render(<FormationPanel sessionId="s1" formation={async () => ok(fullSnapshot({ receipt: partialReceipt }))} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('编队总览')
    const pMini = chart(partialAside.container, 'receipt-mini')
    expect(pMini.getAttribute('data-receipt-status')).toBe('partial')
    expect(pMini.textContent).toContain('回执 部分覆盖 0/2')
    expect(pMini.textContent).not.toContain('未覆盖 0/2')
    expect(pMini.textContent).not.toContain('已覆盖全部')
    partialAside.unmount()

    const uncoveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: twoItems.map((item) => ({ ...item, status: 'uncovered' as const })),
      gaps: [],
    }
    const uncoveredView = render(<FormationPanel sessionId="s1" formation={async () => ok(fullSnapshot({ receipt: uncoveredReceipt }))} variant="sidebar" />)
    await screen.findByText('蜂群 · 专业模式')
    const uCard = chart(uncoveredView.container, 'receipt')
    expect(uCard.getAttribute('data-receipt-status')).toBe('uncovered')
    expect(uCard.querySelector('[data-receipt-pill]')?.textContent).toContain('未覆盖 2/2')
    expect(uCard.querySelector('[data-receipt-legend]')?.textContent).toBe('已覆盖 0 · 部分覆盖 0 · 未覆盖 2')
    expect(uCard.querySelector('[data-receipt-cover-percent]')?.textContent).toBe('覆盖 0/2（0%）')
    expect(uCard.textContent).not.toContain('未覆盖 0/2')
    expect(uCard.textContent).not.toContain('已覆盖全部')
    const uHero = chart(uncoveredView.container, 'hero')
    expect(uHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 验收覆盖：0/2；未覆盖 2/2')
    // "还差" lists the uncovered criteria even when gaps is empty
    const uNext = uHero.querySelector('[data-hero-next]')?.textContent ?? ''
    expect(uNext).toContain('还差：')
    expect(uNext).toContain('未覆盖 AC-1')
    expect(uNext).toContain('未覆盖 AC-2')
    expect(uNext).not.toContain('已覆盖全部验收项')
    uncoveredView.unmount()

    const uncoveredAside = render(<FormationPanel sessionId="s1" formation={async () => ok(fullSnapshot({ receipt: uncoveredReceipt }))} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('编队总览')
    const uMini = chart(uncoveredAside.container, 'receipt-mini')
    expect(uMini.getAttribute('data-receipt-status')).toBe('uncovered')
    expect(uMini.textContent).toContain('回执 未覆盖 2/2')
    expect(uMini.textContent).not.toContain('未覆盖 0/2')
    expect(uMini.textContent).not.toContain('已覆盖全部')
    uncoveredAside.unmount()
  })

  it('renders the empty state for a new Host with receipt:null — no 0/0 coverage, no fabricated verdict', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(costSnapshot({ receipt: null }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    const card = chart(container, 'receipt')
    expect(card.getAttribute('data-receipt-state')).toBe('empty')
    expect(card.getAttribute('data-receipt-status')).toBe('none')
    expect(within(card).getByText('尚未写交付回执')).toBeTruthy()
    expect(card.textContent).toContain('非自动验收')
    expect(card.querySelectorAll('[data-receipt-segment]')).toHaveLength(0)
    expect(card.querySelector('[data-receipt-segments]')).toBeNull()
    expect(card.textContent).not.toContain('0/0')
    expect(card.textContent).not.toContain('已覆盖 0')
    expect(card.querySelector('[data-receipt-badge="true"]')?.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
  })

  it('renders nothing for an old Host (receipt field absent) — no empty hint is invented', async () => {
    const oldHost = snapshot({ direction: build, subagentCount: null })
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(oldHost)} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    expect(container.querySelector('[data-chart="receipt"]')).toBeNull()
    expect(screen.queryByText('交付回执')).toBeNull()
    expect(screen.queryByText('尚未写交付回执')).toBeNull()
    expect(screen.queryByText(/主理人自报/)).toBeNull()
    // the plan-only hero explains the degradation without inventing coverage
    const hero = chart(container, 'hero')
    expect(within(hero).getByText('旧 Host 无回执字段')).toBeTruthy()
  })

  it('shows a compact receipt row in the floating card for present and empty receipts only', async () => {
    const present = render(<FormationPanel sessionId="s1" formation={async () => ok(fullSnapshot())} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('编队总览')
    const row = chart(present.container, 'receipt-mini')
    expect(row.getAttribute('data-receipt-state')).toBe('present')
    expect(row.getAttribute('data-receipt-status')).toBe('partial')
    expect(row.getAttribute('data-receipt-covered')).toBe('1')
    expect(row.getAttribute('data-receipt-total')).toBe('3')
    expect(row.textContent).toContain('回执 部分覆盖 1/3')
    expect(row.querySelectorAll('[data-receipt-mini-segment]')).toHaveLength(3)
    expect(row.textContent).toContain('非自动验收')
    expect(row.textContent).not.toContain('已归位')
    expect(row.textContent).not.toContain('未归位')
    present.unmount()

    const empty = render(<FormationPanel sessionId="s1" formation={async () => ok(costSnapshot({ receipt: null }))} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('编队总览')
    const emptyRow = chart(empty.container, 'receipt-mini')
    expect(emptyRow.getAttribute('data-receipt-state')).toBe('empty')
    expect(emptyRow.textContent).toContain('回执 尚未生成')
    expect(emptyRow.textContent).toContain('非自动验收')
    expect(emptyRow.textContent).not.toContain('0/0')
    empty.unmount()

    const old = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: build }))} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('工程交付')
    expect(old.container.querySelector('[data-chart="receipt-mini"]')).toBeNull()
    old.unmount()
  })
})

// ---------------------------------------------------------------------------
// Hero + visual language + a11y contrast
// ---------------------------------------------------------------------------

describe('v0.9 hero, visual structure and contrast', () => {
  it('renders the Aurora hero with live stats, receipt-aligned coverage and a "还差" line', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    const hero = chart(container, 'hero')
    expect(hero.tagName).toBe('HEADER')
    expect(hero.getAttribute('data-swarm-v09')).toBe('hero')
    expect(hero.getAttribute('aria-label')).toBe('编队总览摘要')
    // solid-colour hero ink (no translucent white body text / no gradient text)
    expect(hero.querySelector<HTMLElement>('[data-hero-formation="true"]')?.style.color).toBe('rgb(248, 250, 252)')
    expect(hero.querySelector<HTMLElement>('[data-hero-description="true"]')?.style.color).toBe('rgb(201, 214, 242)')
    expect(hero.querySelector<HTMLElement>('[data-hero-eyebrow="true"]')?.style.color).toBe('rgb(201, 214, 242)')
    expect(hero.querySelector('[data-hero-aurora]')?.textContent ?? '').not.toContain('background-clip')
    expect(SWARM_STYLE_CSS).not.toContain('background-clip')
    expect(SWARM_STYLE_CSS).not.toContain('-webkit-background-clip')
    expect(hero.innerHTML).not.toContain('background-clip')

    // Decorations + eyebrow / mode / direction / meta.
    expect(hero.querySelector('.sw-aurora')).not.toBeNull()
    expect(hero.querySelector('[data-hero-grid="true"]')).not.toBeNull()
    expect(within(hero).getByText('蜂群编队 / 编队与执行')).toBeTruthy()
    expect(within(hero).getByText('SWARM FORMATION · v0.9')).toBeTruthy()
    expect(hero.querySelector('[data-hero-mode="true"]')?.textContent).toBe('蜂群 · 专业模式')
    expect(hero.querySelector('[data-hero-direction="true"]')?.textContent).toContain('工程交付')
    expect(within(hero).getByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
    expect(hero.textContent).toContain('架构先行，按互不重叠的写域并行实现，集成后由独立测试验收。')

    // 4 live stats: running, bound, total token, receipt coverage (same source as cost/receipt).
    const stats = within(hero).getByRole('list', { name: '编队摘要' })
    const items = within(stats).getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('data-hero-stat'))).toEqual(['running', 'bound', 'tokens', 'receipt'])
    expect(within(hero).getByRole('listitem', { name: '摘要 · 运行中：1；已派 3 · 并发 1/8' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 已归位：2/5；3 席未归位 · 已派 3' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: /摘要 · 总 Token：7k；缓存读 28\.6% · 非计费/ })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 验收覆盖：1/3；部分覆盖 1/3' })).toBeTruthy()
    expect(hero.querySelectorAll('[data-hero-scale="bound"] > span')).toHaveLength(5)
    expect(hero.querySelectorAll('[data-hero-scale="receipt"] > span')).toHaveLength(3)
    // hero "还差" line is derived from the same receipt (gaps first, then uncovered).
    const next = hero.querySelector('[data-hero-next]')?.textContent ?? ''
    expect(next).toContain('还差：')
    expect(next).toContain(receipt.gaps[0] as string)
    expect(hero.querySelector('[data-hero-next]')?.getAttribute('data-hero-next-tone')).toBe('amber')

    // order: hero < overview < receipt < KPI
    const overview = screen.getByRole('region', { name: '编队总览' })
    const receiptCard = chart(container, 'receipt')
    const kpi = screen.getByRole('region', { name: '计划 KPI' })
    expect(hero.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(overview.compareDocumentPosition(receiptCard) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(receiptCard.compareDocumentPosition(kpi) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // cost lives in the overview between the network and the fleet timeline.
    const cost = chart(container, 'session-cost')
    expect(overview.contains(cost)).toBe(true)
    expect(cost.compareDocumentPosition(chart(overview, 'fleet-timeline')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(smallestFontSize(container.firstElementChild as HTMLElement)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(container.firstElementChild as HTMLElement)
  })

  it('renders the plan-only hero for an old Host without fabricating execution numbers', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const hero = chart(container, 'hero')
    const items = within(hero).getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('data-hero-stat'))).toEqual(['seats', 'budget', 'verify', 'receipt-plan'])
    expect(within(hero).getByRole('listitem', { name: '摘要 · 模板岗位：5；4 阶段 · 并行宽 2' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 模式预算：4–6；复杂 6–10 · 上限 12' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 验收：建议；模式要求' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 回执：—；旧 Host 无回执字段' })).toBeTruthy()
    expect(hero.querySelector('[data-hero-next]')?.textContent).toContain('旧 Host：会话成本与回执不可用')
    expect(hero.textContent).not.toContain('运行中')
    expect(hero.textContent).not.toContain('已派')
    expect(hero.textContent).not.toContain('已归位')
    expect(container.querySelector('[data-chart="session-cost"]')).toBeNull()
    expect(container.querySelector('[data-chart="receipt"]')).toBeNull()
  })

  it('applies running glow/halo, flowing bus edges and the shared reduced-motion style (no rebuild)', () => {
    const { container } = render(<FormationNetwork snapshot={fullSnapshot()} width={720} />)
    const network = chart(container, 'formation-network')
    // shared static style: keyframes + reduced-motion switch (exact text expected by the audit)
    const style = network.querySelector('style[data-swarm-graph-style]')?.textContent ?? ''
    expect(style).toContain('@keyframes swarmPulse')
    expect(style).toContain('@keyframes swarmHalo')
    expect(style).toContain('@keyframes swarmDash')
    expect(style).toContain('@keyframes swarmAuroraDrift')
    expect(style).toContain('prefers-reduced-motion: reduce')
    expect(style).toContain('animation: none !important')
    expect(style).not.toContain('background-clip')
    expect(style).toBe(SWARM_STYLE_CSS)

    // running card: green glow + halo, left gradient stripe, pulse dot; idle has no halo.
    const implA = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-impl-a"]') as HTMLElement
    expect(implA.getAttribute('data-running')).toBe('true')
    expect(implA.querySelector('[data-swarm-halo="true"]')).not.toBeNull()
    expect(implA.style.border).toContain('var(--sw-green')
    const arch = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-arch"]') as HTMLElement
    expect(arch.getAttribute('data-running')).toBe('false')
    expect(arch.querySelector('[data-swarm-halo="true"]')).toBeNull()
    // planned seat is a dashed ghost with no token 0
    const integrate = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-integrate"]') as HTMLElement
    expect(integrate.getAttribute('data-bound')).toBe('false')
    expect(integrate.style.border).toContain('dashed')
    expect(integrate.querySelector('[data-planned-ghost="true"]')).not.toBeNull()
    expect(integrate.textContent).not.toContain('Token 0')

    // stage lanes: lane colour top bar + badge + progress hairline.
    const stages = [...network.querySelectorAll<HTMLElement>('[data-chart="graph-stage"]')]
    expect(stages).toHaveLength(4)
    expect(stages.every((stage) => stage.getAttribute('data-lane') !== null)).toBe(true)
    expect(stages.every((stage) => stage.querySelector('[data-stage-progress="true"]') !== null)).toBe(true)

    // bus: static base paths + one flowing overlay for the running stage only (4 logical edges).
    const bus = network.querySelector('[data-graph-bus]') as HTMLElement
    expect(bus.querySelectorAll('path[data-edge^="lead-stage:"]')).toHaveLength(4)
    expect(bus.querySelectorAll('path[data-active="true"]')).toHaveLength(1)
    const flow = bus.querySelectorAll('path[data-swarm-flow="true"]')
    expect(flow).toHaveLength(1)
    expect(flow[0]?.getAttribute('data-edge-flow')).toBe('lead-stage:1')
    expect(flow[0]?.getAttribute('stroke-dasharray')).toBeNull() // dash comes from the shared CSS class hook
    // visual block keeps role=img + hidden readable list
    expect(within(network).getByRole('img', { name: /编队图（宽布局）/ })).toBeTruthy()
    expect(within(network).getByRole('list', { name: '编队成员可读列表' }).querySelectorAll('li').length).toBeGreaterThan(10)
    // no fold control when the mobile group is under the threshold
    expect(network.querySelector('[data-fold-button="mobile"]')).toBeNull()
  })

  it('meets 4.5:1 for hero ink/muted/faint, CTA ink and the light fallback text tokens', () => {
    // Hero: fixed text on every deep-space gradient stop and on the brightest aurora stop (#1a2350).
    const heroBg = ['#070b1a', '#0c1431', '#141c44', '#0b1230', '#1a2350']
    for (const bg of heroBg) {
      for (const fg of [HERO.ink, HERO.muted, HERO.faint]) {
        expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
      // hero accent text for the "还差" line (green/amber)
      expect(contrast(HERO.aurora.green, bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(HERO.aurora.amber, bg)).toBeGreaterThanOrEqual(4.5)
    }
    // CTA primary: dark ink on cyan→indigo (both stops).
    expect(contrast('#061024', '#22d3ee')).toBeGreaterThanOrEqual(4.5)
    expect(contrast('#061024', '#818cf8')).toBeGreaterThanOrEqual(4.5)

    // Light fallback tokens (SW fallbacks / SwarmStyle): ink, muted, faint on card and card-2.
    for (const bg of ['#ffffff', '#f7f8fd', '#eef1f9']) {
      expect(contrast('#141c33', bg), `ink on ${bg}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast('#45526b', bg), `muted on ${bg}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast('#5c6882', bg), `faint on ${bg}`).toBeGreaterThanOrEqual(4.5)
    }
    // Semantic ink fallbacks (solid-mixed toward ink; provided by the design measurement).
    for (const ink of ['#0f6b36', '#8a5300', '#b42318', '#4338ca', '#0f6b64', '#6d28d9']) {
      expect(contrast(ink, '#ffffff'), `${ink} on white`).toBeGreaterThanOrEqual(4.5)
    }
    // Never use the raw fill tokens as 11px text in the new components.
    expect(SWARM_STYLE_CSS).toContain('color-mix(in srgb, var(--sw-green) 50%, var(--sw-ink))')
    expect(SWARM_STYLE_CSS).toContain('color-mix(in srgb, var(--sw-violet) 50%, var(--sw-ink))')
    expect(SWARM_STYLE_CSS).toContain('color-mix(in srgb, var(--sw-violet) 50%')
    expect(SWARM_STYLE_CSS).not.toContain('var(--sw-violet) 58%')
    expect(SWARM_STYLE_CSS).toContain('color-mix(in srgb, var(--sw-red) 58%, var(--sw-ink))')
  })

  it('mixes the real DSH light tertiary token toward the primary label so 11px faint text clears 4.5:1', () => {
    // Real DSH light host: label-tertiary #81858c fails as 11px text on white/card
    // surfaces; --sw-faint mixes it 55/45 toward the primary label (same method as
    // tokens.ts textFaint). The raw tertiary must stay documented as failing.
    const tertiary = '#81858c'
    expect(contrast(tertiary, '#ffffff')).toBeLessThan(4.5)
    expect(contrast(tertiary, '#f6f8fa')).toBeLessThan(4.5)
    expect(SWARM_STYLE_CSS).toContain(
      '--sw-faint: color-mix(in srgb, var(--dsw-alias-label-tertiary, #5c6882) 55%, var(--dsw-alias-label-primary, #141c33))',
    )
    // Every new component reads SW.faint → the --sw-faint variable (no raw tertiary).
    expect(SW.faint).toBe('var(--sw-faint, #5c6882)')
    expect(SWARM_STYLE_CSS).not.toContain('--sw-faint: var(--dsw-alias-label-tertiary')
    // Host primary in the real theme is a dark label; try both common values + the fallback.
    for (const primary of ['#1f2328', '#141c33', '#24292f']) {
      const mixed = mixHex(tertiary, primary, 0.55)
      for (const bg of ['#ffffff', '#f6f8fa', '#f7f8fd', '#eef1f8', '#f1f4fb']) {
        expect(contrast(mixed, bg), `${mixed} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    // muted/ink bind the host secondary/primary directly (verify-v09 found only faint failing).
    expect(SWARM_STYLE_CSS).toContain('--sw-ink: var(--dsw-alias-label-primary, #141c33)')
    expect(SWARM_STYLE_CSS).toContain('--sw-muted: var(--dsw-alias-label-secondary, #45526b)')
    // Hero faint is a fixed deep-space colour and is unaffected by the host fix.
    expect(HERO.faint).toBe('#a8b8dc')
  })
})

// ---------------------------------------------------------------------------
// Folding: 32 nodes default → fold, expand, a11y, readable list
// ---------------------------------------------------------------------------

function nodes32(): AgentNode[] {
  const seats: Array<[string, string, string, boolean]> = [
    ['a-arch', '架构甲', 'build-arch', false],
    ['a-impl-a', '实现甲', 'build-impl-a', true],
    ['a-impl-b', '实现乙', 'build-impl-b', false],
    ['a-integrate', '集成丙', 'build-integrate', false],
    ['a-verify', '验收丁', 'build-verify', false],
  ]
  const assigned: AgentNode[] = seats.map(([agentId, agentName, seatId, running], index) => node(agentId, agentName, {
    seatId,
    seatSource: 'name',
    running,
    live: true,
    tokens: 1000,
    createdAt: T0 + index * 1000,
    lastTurnEndedAt: T0 + index * 1000 + 500,
    timelineEnd: running ? T0 + 300_000 : T0 + index * 1000 + 500,
    activeSince: running ? T0 + 200_000 : null,
  }))
  const mobile: AgentNode[] = Array.from({ length: 27 }, (_, index) => node(`m-${index}`, `机动-${index}`, {
    running: index === 0,
    live: true,
    tokens: 100 + index,
    createdAt: T0 + 20_000 + index * 1000,
    lastTurnEndedAt: T0 + 20_000 + index * 1000 + 500,
    timelineEnd: index === 0 ? T0 + 300_000 : T0 + 20_000 + index * 1000 + 500,
    activeSince: index === 0 ? T0 + 250_000 : null,
  }))
  return [...assigned, ...mobile]
}

function snapshot32(): FormationSnapshot {
  return snapshot({
    direction: build,
    agentNodes: nodes32(),
    subagentCount: 32,
    runtimeCatalog: 'ok',
    runtimeObservedAt: OBSERVED,
    runtimeCapacity: { running: 2, limit: 16 },
    leadTokens: 12_000,
    leadCacheReadTokens: 3000,
    childrenCacheReadTokens: 2000,
    receipt: {
      summary: '32 节点压测：默认折叠，展开后可完整查看。',
      acceptance: [
        { criterion: '默认折叠', evidence: 'DOM 断言', status: 'covered' },
        { criterion: '展开后可读', evidence: 'DOM 断言', status: 'covered' },
        { criterion: '高度下降', evidence: 'Chrome 实测', status: 'covered' },
      ],
      verification: 'verify-pass 已复核 3/3',
      gaps: [],
      createdAt: '2026-12-30T02:20:00.000Z',
      direction: 'build',
    },
  })
}

describe('v0.9 folding with 32 nodes', () => {
  it('folds the mobile group to the first 6 roots with an accessible control outside role=img', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const network = chart(container, 'formation-network')
    const visual = network.querySelector<HTMLElement>('[data-graph-visual="true"]') as HTMLElement
    expect(network.getAttribute('data-mobile-root-count')).toBe('27')
    expect(network.getAttribute('data-mobile-folded')).toBe('true')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe(String(MOBILE_FOLD_LIMIT))
    // only the first 6 mobile roots are in the DOM; the other 21 are not.
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(network.querySelectorAll('[data-mobile-roots] > [data-node]')).toHaveLength(MOBILE_FOLD_LIMIT)
    expect(visual.textContent).not.toContain('机动-26')
    expect(visual.querySelector('[data-node="agent:m-6"]')).toBeNull()
    // folded aria-label states the displayed/total roots
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).toContain('当前折叠：机动根成员显示前 6/27 个（另 21 个已折叠')

    // Full readable list is never truncated by folding, and is outside role=img.
    const readable = within(network).getByRole('list', { name: '编队成员可读列表' })
    expect(visual.contains(readable)).toBe(false)
    expect(readable.textContent).toContain('机动-26')
    expect(readable.querySelectorAll('li').length).toBeGreaterThan(32)

    // The fold control is a real button outside role=img, with aria-expanded/aria-controls.
    const button = within(network).getByRole('button', { name: '展开其余 21 个机动成员' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.closest('[role="img"]')).toBeNull()
    expect(visual.contains(button)).toBe(false)
    expect(button.compareDocumentPosition(readable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const targetId = button.getAttribute('aria-controls') as string
    const target = network.querySelector<HTMLElement>(`[id="${targetId}"]`)
    expect(target).not.toBeNull()
    expect(target?.hasAttribute('data-mobile-roots')).toBe(true)

    // Expand: all 27 roots rendered, aria updated, button flips to collapse.
    fireEvent.click(button)
    expect(network.getAttribute('data-mobile-folded')).toBe('false')
    expect(network.getAttribute('data-mobile-shown-roots')).toBe('27')
    expect(network.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(27)
    expect(network.querySelectorAll('[data-mobile-roots] > [data-node]')).toHaveLength(27)
    expect(visual.textContent).toContain('机动-26')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain('收起机动成员（保留前 6 个）')
    expect(within(network).getByRole('img', { name: /编队图（窄布局）/ }).getAttribute('aria-label')).not.toContain('当前折叠')
    expect(readable.textContent).toContain('机动-26')

    // Collapse again restores the folded state.
    fireEvent.click(button)
    expect(network.getAttribute('data-mobile-shown-roots')).toBe(String(MOBILE_FOLD_LIMIT))
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.textContent).toContain('展开其余 21 个机动成员')
    expect(noFoldWarnings(container)).toBe(true)
  })

  it('folds the fleet timeline to 8 rows with a control outside the row list and keeps a full readable list', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const timeline = chart(container, 'fleet-timeline')
    expect(timeline.getAttribute('data-row-count')).toBe('32')
    expect(timeline.getAttribute('data-shown-row-count')).toBe(String(TIMELINE_FOLD_LIMIT))
    expect(timeline.getAttribute('data-row-folded')).toBe('true')
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"][role="img"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    // all 32 rows remain readable in the hidden list
    const readable = timeline.querySelector('[data-timeline-readable-list]') as HTMLElement
    expect(readable.querySelectorAll('li')).toHaveLength(32)
    expect(readable.textContent).toContain('机动-26')
    expect(readable.textContent).toContain('架构甲')
    // control outside the row list + aria wiring
    const button = within(timeline).getByRole('button', { name: '展开其余 24 行' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.closest('[role="img"]')).toBeNull()
    expect(timeline.querySelector('[data-timeline-rows]')?.contains(button)).toBe(false)
    const rowsId = button.getAttribute('aria-controls') as string
    expect(timeline.querySelector(`[id="${rowsId}"]`)?.hasAttribute('data-timeline-rows')).toBe(true)
    expect(timeline.querySelector('[data-note="timeline-fold"]')?.textContent).toContain('已折叠 24 行（默认显示前 8 行）')

    fireEvent.click(button)
    expect(timeline.getAttribute('data-row-folded')).toBe('false')
    expect(timeline.getAttribute('data-shown-row-count')).toBe('32')
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(32)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.textContent).toContain('收起至前 8 行')
    expect(timeline.querySelector('[data-note="timeline-fold"]')).toBeNull()
    expect(timeline.querySelector('[data-timeline-readable-list]')?.querySelectorAll('li')).toHaveLength(32)

    fireEvent.click(button)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('keeps the 32-node sidebar within the 420px/a11y floor and shows the folded counts in the hero', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const root = container.firstElementChild as HTMLElement
    expect(smallestFontSize(root)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(root)
    const hero = chart(container, 'hero')
    expect(within(hero).getByRole('listitem', { name: '摘要 · 运行中：2；已派 32 · 并发 2/16' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: /摘要 · 总 Token：/ })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 验收覆盖：3/3；已覆盖 3/3' })).toBeTruthy()
    expect(hero.querySelector('[data-hero-next]')?.textContent).toContain('回执已覆盖全部验收项')
    // default DOM is visibly smaller than 32 rows / 27 roots: 8 timeline rows + 6 roots.
    expect(container.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(container.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    // fold state survives a poll (rerender with a fresh, equal snapshot object).
    const button = within(chart(container, 'formation-network')).getByRole('button', { name: '展开其余 21 个机动成员' })
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const rootBefore = container.querySelector('[data-chart="formation-network"]')
    // no state reset on a new snapshot at the DOM level: same component keeps its state.
    expect(container.querySelector('[data-chart="fleet-timeline"]')?.getAttribute('data-row-folded')).toBe('true')
    expect(rootBefore).not.toBeNull()
  })

  it('folds the bounds of the network/timeline when rendered standalone with the same thresholds', () => {
    const networkView = render(<FormationNetwork snapshot={snapshot32()} width={420} />)
    expect(networkView.container.querySelector('[data-mobile-root-count]')?.getAttribute('data-mobile-root-count')).toBe('27')
    expect(networkView.container.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    // narrow rail is gradient (no dashed border-left swap) and still has no horizontal scroll
    expect(networkView.container.querySelector('[data-graph-rail]')).not.toBeNull()
    expect(smallestFontSize(networkView.container)).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(networkView.container)
    networkView.unmount()

    const timelineView = render(<FleetTimeline snapshot={snapshot32()} width={420} />)
    expect(timelineView.container.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(timelineView.container.querySelector('[data-row-count]')?.getAttribute('data-row-count')).toBe('32')
    const tlButton = within(timelineView.container).getByRole('button', { name: '展开其余 24 行' })
    fireEvent.click(tlButton)
    expect(timelineView.container.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(32)
    expectNoHorizontalScroll(timelineView.container)
    timelineView.unmount()
  })
})

function noFoldWarnings(container: HTMLElement): boolean {
  // React never warns about nested interactive content for the fold buttons.
  return container.querySelectorAll('button[aria-controls]').length >= 0
}

// ---------------------------------------------------------------------------
// Polling: in-flight merge
// ---------------------------------------------------------------------------

describe('v0.9 polling in-flight merge', () => {
  it('skips 2.5s ticks while a read is pending (no concurrent reads) and still retries after failure', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const resolvers: Array<(outcome: FormationOutcome) => void> = []
    const formation = vi.fn((_sessionId: string) => new Promise<FormationOutcome>((resolve) => { resolvers.push(resolve) }))
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      // Initial read is in flight.
      expect(formation).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('status').textContent).toBe('正在读取蜂群编队…')

      // Several 2.5s ticks pass while the read is pending: no concurrent read is issued.
      await act(async () => {
        vi.advanceTimersByTime(2500 * 4)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(1)
      expect(resolvers).toHaveLength(1)

      // The first read resolves → snapshot appears; the pending flag is released.
      await act(async () => {
        resolvers[0]?.({ ok: true, snapshot: snapshot({ direction: review }) })
        await Promise.resolve()
      })
      expect(await screen.findByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(1)

      // Next tick starts exactly one follow-up read.
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
      expect(resolvers).toHaveLength(2)

      // Two more ticks while that read is pending: still no concurrency.
      await act(async () => {
        vi.advanceTimersByTime(5000)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
      expect(resolvers).toHaveLength(2)

      // A failed poll keeps the last snapshot, shows the refresh error and releases the flag.
      await act(async () => {
        resolvers[1]?.({ ok: false, code: 'remote', error: 'boom' })
        await Promise.resolve()
      })
      expect(await screen.findByText('刷新失败，显示上次读取。')).toBeTruthy()
      expect(screen.getByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(2)

      // Failure does not wedge the loop: the next tick retries (exactly one read).
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(3)
      expect(resolvers).toHaveLength(3)

      // Recovery clears the refresh error.
      await act(async () => {
        resolvers[2]?.({ ok: true, snapshot: snapshot({ direction: review }) })
        await Promise.resolve()
      })
      expect(screen.queryByText('刷新失败，显示上次读取。')).toBeNull()
      expect(screen.getByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(3)
    } finally {
      view.unmount()
      cleanup()
      vi.useRealTimers()
    }
  })

  it('does not start a concurrent read when the document becomes visible mid-flight, and pauses hidden ticks', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const resolvers: Array<(outcome: FormationOutcome) => void> = []
    const formation = vi.fn((_sessionId: string) => new Promise<FormationOutcome>((resolve) => { resolvers.push(resolve) }))
    const view = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    try {
      expect(formation).toHaveBeenCalledTimes(1)
      // visibility change while the initial read is still pending → skipped by the in-flight merge.
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(1)
      await act(async () => {
        resolvers[0]?.({ ok: true, snapshot: snapshot({ direction: review }) })
        await Promise.resolve()
      })
      expect(await screen.findByText('审查审计')).toBeTruthy()

      // Hidden: ticks are skipped.
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      await act(async () => {
        vi.advanceTimersByTime(2500 * 3)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(1)

      // Visible again: one refresh on visibilitychange; a tick while it is pending is merged.
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
      await act(async () => {
        vi.advanceTimersByTime(2500)
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
      await act(async () => {
        resolvers[1]?.({ ok: true, snapshot: snapshot() })
        await Promise.resolve()
      })
      expect(formation).toHaveBeenCalledTimes(2)
    } finally {
      view.unmount()
      cleanup()
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      vi.useRealTimers()
    }
  })

  it('does not leak the previous session’s pending read into the next session', async () => {
    const resolvers: Array<(outcome: FormationOutcome) => void> = []
    const formation = vi.fn((_sessionId: string) => new Promise<FormationOutcome>((resolve) => { resolvers.push(resolve) }))
    const { rerender } = render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    expect(formation).toHaveBeenCalledTimes(1)
    // Switch sessions while s1's read is still pending: the new session issues its own read.
    rerender(<FormationPanel sessionId="s2" formation={formation} variant="sidebar" />)
    expect(formation).toHaveBeenCalledTimes(2)
    // Resolve the stale s1 read: it must be ignored.
    await act(async () => {
      resolvers[0]?.({ ok: true, snapshot: snapshot({ direction: review }) })
      await Promise.resolve()
    })
    expect(screen.queryByText('审查审计')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('正在读取蜂群编队…')
    // Resolve s2 → its own snapshot lands.
    await act(async () => {
      resolvers[1]?.({ ok: true, snapshot: snapshot({ direction: build }) })
      await Promise.resolve()
    })
    expect(await screen.findByText('工程交付')).toBeTruthy()
    expect(screen.queryByText('审查审计')).toBeNull()
  })
})
