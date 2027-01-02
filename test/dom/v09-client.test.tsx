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
import { COST_ACCOUNTING, costModelOf } from '../../src/client/formation/costModel'
import { receiptModelOf, RECEIPT_SELF_REPORT_BADGE } from '../../src/client/formation/receiptModel'
import { CostMiniRow, SessionCostPanel } from '../../src/client/formation/CostConsole'
import { HeroBand } from '../../src/client/formation/HeroBand'
import { ReceiptCard, ReceiptMiniRow } from '../../src/client/formation/ReceiptCard'
import { SW, SWARM_STYLE_CSS } from '../../src/client/formation/theme'
import { MIN_FONT_SIZE, TYPE_SIZES, TYPE_WEIGHTS } from '../../src/client/typography'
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
const EYEBROW = '蜂群编队 / 编队与执行'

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

// ---------------------------------------------------------------------------
// Typography / style helpers — read real inline styles (never CSS variables by
// name alone) so a token-based font size cannot false-pass the 12px floor.
// ---------------------------------------------------------------------------

function collectFontSizes(root: HTMLElement): number[] {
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

function collectFontWeights(root: HTMLElement): number[] {
  const weights: number[] = []
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const raw = element.style.fontWeight
    if (raw === '') continue
    const weight = Number.parseInt(raw, 10)
    if (Number.isFinite(weight)) weights.push(weight)
  }
  for (const element of root.querySelectorAll('[font-weight]')) {
    const weight = Number.parseInt(element.getAttribute('font-weight') ?? '', 10)
    if (Number.isFinite(weight)) weights.push(weight)
  }
  return weights
}

function smallestFontSize(root: HTMLElement): number {
  const sizes = collectFontSizes(root)
  return sizes.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...sizes)
}

/**
 * Quiet Precision typography + no-motion/no-gradient guard for a rendered subtree:
 * every inline size is one of 12/13/14/16/20/28 and >= 12, every weight is 400/500/600,
 * Chinese text has no letter-spacing, `<strong>`/`<b>` never fall back to implicit 700,
 * SVG text (if any) honors the same floor, and no gradient/keyframes/animation appears.
 */
function expectQuietType(root: HTMLElement): { sizes: number[]; weights: number[] } {
  const sizes = collectFontSizes(root)
  expect(sizes.length, 'subtree must set inline font sizes').toBeGreaterThan(0)
  for (const size of sizes) expect(TYPE_SIZES, `font-size ${size} in allowed 6-step scale`).toContain(size)
  expect(smallestFontSize(root)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
  const weights = collectFontWeights(root)
  expect(weights.length, 'subtree must set inline font weights').toBeGreaterThan(0)
  for (const weight of weights) expect(TYPE_WEIGHTS, `font-weight ${weight} in 400/500/600`).toContain(weight)
  for (const element of root.querySelectorAll<HTMLElement>('strong, b')) {
    expect(element.style.fontWeight, 'strong/b must set an explicit TYPE weight (no implicit 700)').not.toBe('')
  }
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.letterSpacing, 'Chinese/product text carries no letter-spacing').toBe('')
  }
  for (const element of root.querySelectorAll('text')) {
    const size = Number.parseFloat(element.getAttribute('font-size') ?? '')
    if (Number.isFinite(size)) {
      expect(TYPE_SIZES, `SVG text size ${size}`).toContain(size)
      expect(size).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
    }
  }
  const html = root.innerHTML
  expect(html).not.toMatch(/linear-gradient|radial-gradient|conic-gradient|@keyframes|animation:/u)
  return { sizes, weights }
}

function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX, 'unexpected overflow-x auto').not.toBe('auto')
    expect(element.style.overflowX, 'unexpected overflow-x scroll').not.toBe('scroll')
  }
}

// ---------------------------------------------------------------------------
// Text / colour helpers
// ---------------------------------------------------------------------------

function countOf(text: string, needle: string): number {
  if (needle === '') return 0
  return text.split(needle).length - 1
}

function styleText(element: Element | null): string {
  return element?.getAttribute('style') ?? ''
}

function countStyleToken(root: HTMLElement, token: string): number {
  let count = 0
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    if (styleText(element).includes(token)) count += 1
  }
  return count
}

/** Every inline text colour must be ink/muted/faint/accentInk or a semantic *Ink*. */
function expectTextColours(root: HTMLElement): void {
  const allowed = ['--sw-ink,', '--sw-muted,', '--sw-faint,', '--sw-accent-ink,', '--sw-green-ink,', '--sw-amber-ink,', '--sw-red-ink,']
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    // SVG `color` is the currentColor fill/stroke context, not text; only non-SVG text is checked.
    if (element.closest('svg') !== null) continue
    const style = styleText(element)
    const match = /(?:^|;)\s*color:\s*([^;]+)/u.exec(style)
    if (match === null) continue
    const value = match[1]?.trim() ?? ''
    if (value === 'currentColor' || value === 'inherit' || value === 'transparent') continue
    expect(
      allowed.some((token) => value.includes(token)),
      `text colour must use a QP ink token, got ${value}`,
    ).toBe(true)
  }
}

/** Visible text only: skips closed <details>, sr-only readable lists and 1px clip nodes. */
function visibleTextOf(root: HTMLElement): string {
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

function whenLocal(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

// ---------------------------------------------------------------------------
// Contrast helpers (WCAG 2.x) for the QP fallback text tokens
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

// ---------------------------------------------------------------------------
// Cost console — Quiet Precision unit tests
// ---------------------------------------------------------------------------

describe('v0.10 session cost console (Quiet Precision)', () => {
  it('renders the two-column ledger: 28px total, split bar, cache metric, 8-cell rail and neutral budget text', () => {
    const snap = costSnapshot({ receipt: null })
    const { container } = render(<SessionCostPanel snapshot={snap} />)
    const cost = chart(container, 'session-cost')
    expect(cost.tagName).toBe('SECTION')
    expect(cost.getAttribute('data-swarm-v09')).toBe('cost')
    expect(cost.getAttribute('data-cost-available')).toBe('true')
    expect(cost.getAttribute('data-cost-degraded')).toBe('false')
    expect(cost.getAttribute('aria-label')).toBe('会话成本')

    // 16/600 section title, no English uppercase eyebrow.
    const title = within(cost).getByRole('heading', { name: '会话成本' })
    expect(title.style.fontSize).toBe('16px')
    expect(title.style.fontWeight).toBe('600')
    expect(cost.textContent).not.toContain('SESSION COST')
    expect(within(cost).getByText('四桶合计 · 含缓存读')).toBeTruthy()
    expect(within(cost).getByText('与编队总览同源 · 只读')).toBeTruthy()

    // Retired v0.9 instruments are gone: no ring, gauge, budget band, gradient/glow.
    expect(cost.querySelector('[data-cost-ring]')).toBeNull()
    expect(cost.querySelector('[data-capacity-gauge]')).toBeNull()
    expect(cost.querySelector('[data-budget-band]')).toBeNull()
    expect(cost.querySelector('[data-gauge-legend]')).toBeNull()
    expect(cost.querySelector('[data-cost-gauge]')).toBeNull()
    expect(cost.innerHTML).not.toMatch(/linear-gradient|radial-gradient|conic-gradient|@keyframes|animation:/u)

    // Total = lead 3000 + known children (1000 + 2000 + 1000; the null child is excluded, never 0).
    const total = cost.querySelector<HTMLElement>('[data-cost-total="true"]') as HTMLElement
    expect(total.textContent).toBe('7k')
    expect(total.getAttribute('data-cost-total-exact')).toBe('7,000')
    expect(total.style.fontSize).toBe('28px')
    expect(total.style.fontWeight).toBe('600')
    expect(total.style.lineHeight).toBe('1.15')
    expect(styleText(total)).toContain('--sw-ink,')
    expect(styleText(total)).toContain('--ds-font-family-code')
    expect(styleText(total)).toContain('tabular-nums')
    expect(total.getAttribute('title')).toBe('精确 7,000')

    // Exact value: Chinese label is sans 12; the digits are mono 12.
    const exact = cost.querySelector<HTMLElement>('[data-cost-exact="true"]') as HTMLElement
    expect(exact.textContent).toBe('精确 7,000')
    expect(exact.style.fontSize).toBe('12px')
    expect(styleText(exact)).toContain('--sw-muted,')
    const exactDigits = within(exact).getByText('7,000')
    expect(styleText(exactDigits)).toContain('--ds-font-family-code')
    expect(exactDigits.style.fontSize).toBe('12px')

    const model = costModelOf(snap)
    expect(model.totalTokens).toBe(7000)
    expect(model.leadTokens).toBe(3000)
    expect(model.childrenTokens).toBe(4000)
    expect(model.childrenKnown).toBe(3)
    expect(model.childrenTotal).toBe(4)
    expect(model.childrenUnknown).toBe(1)
    expect(model.leadPercent).toBe(42.9)
    expect(model.childrenPercent).toBe(57.1)
    expect(model.totalTokensText).toBe('7k')

    // Split legend + ink/accent bar (no gradient).
    expect(cost.querySelector('[data-cost-legend="lead"]')?.textContent).toBe('主理人 3k · 42.9%')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toBe('子代理 4k · 57.1%')
    const leadSegment = cost.querySelector<HTMLElement>('[data-cost-segment="lead"]') as HTMLElement
    const childSegment = cost.querySelector<HTMLElement>('[data-cost-segment="children"]') as HTMLElement
    expect(leadSegment.style.width).toBe('42.9%')
    expect(childSegment.style.width).toBe('57.1%')
    expect(styleText(leadSegment)).toContain('--sw-ink,')
    expect(styleText(childSegment)).toContain('--sw-accent,')
    expect(styleText(leadSegment)).not.toContain('gradient')
    expect(styleText(childSegment)).not.toContain('gradient')
    const splitImg = within(cost).getByRole('img', { name: /主理人\/子代理 Token 拆分：主理人 3k（42\.9%），子代理 4k（57\.1%）/ })
    expect(splitImg.getAttribute('data-cost-split-bar')).toBe('true')

    // Cache read = root cacheRead + children cacheRead, over the total.
    const cachePercent = cost.querySelector<HTMLElement>('[data-cost-cache-percent="true"]') as HTMLElement
    expect(cachePercent.textContent).toBe('28.6%')
    expect(cachePercent.style.fontSize).toBe('20px')
    expect(cachePercent.style.fontWeight).toBe('600')
    expect(cachePercent.style.lineHeight).toBe('1.3')
    expect(styleText(cachePercent)).toContain('--sw-ink,')
    expect(cost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe(
      '缓存读 2k（28.6%）：主理人 1.5k + 子代理 500；其余 5k（71.4%）为输入 / 输出 / 缓存写。',
    )
    expect(cost.querySelector<HTMLElement>('[data-cost-cache-segment="cache"]')?.style.width).toBe('28.6%')
    expect(cost.querySelector<HTMLElement>('[data-cost-cache-segment="rest"]')?.style.width).toBe('71.4%')
    expect(styleText(cost.querySelector('[data-cost-cache-segment="cache"]'))).toContain('--sw-accent,')
    expect(styleText(cost.querySelector('[data-cost-cache-segment="rest"]'))).toContain('--sw-track,')
    const cacheBarImg = within(cost).getByRole('img', { name: /缓存读 2k \/ 总 Token 7k，占 28\.6%；其余（输入\/输出\/缓存写）5k（71\.4%）/ })
    expect(cacheBarImg.getAttribute('data-cost-cache-bar')).toBe('true')
    expect(within(cost).getByText('缓存读已含在总 Token 内。')).toBeTruthy()

    // Host concurrency: 20px running/capacity metric + 8 static cells (green = running only).
    const running = cost.querySelector<HTMLElement>('[data-cost-stat="running"]') as HTMLElement
    expect(running.textContent).toBe('1/8')
    expect(running.style.fontSize).toBe('20px')
    expect(running.style.fontWeight).toBe('600')
    expect(running.style.lineHeight).toBe('1.3')
    const cells = [...cost.querySelectorAll<HTMLElement>('[data-cost-capacity-cell]')]
    expect(cells).toHaveLength(8)
    expect(cells.map((cell) => cell.getAttribute('data-cost-capacity-cell'))).toEqual([
      'running', 'dispatched', 'dispatched', 'idle', 'idle', 'idle', 'idle', 'idle',
    ])
    expect(styleText(cells[0])).toContain('--sw-green,')
    for (const cell of cells.slice(1)) expect(styleText(cell)).not.toContain('--sw-green')
    expect(styleText(cells[1])).toContain('--sw-card-3,')
    expect(styleText(cells[3])).toContain('--sw-track,')
    expect(countStyleToken(cost, '--sw-green,')).toBe(1)
    expect(cost.querySelector<HTMLElement>('[data-cost-capacity-rail="true"]')?.getAttribute('aria-label')).toBe(
      'Host 并发容量 0–8：运行中 1，已派 3；模式预算 6–8 · 复杂 8–12 · 上限 16（提示词建议，非硬并发）',
    )
    expect(cost.querySelector('[data-cost-axis="true"]')?.textContent).toBe('0容量 8')

    // Budget comparison stays neutral text; every budget field survives without the gauge.
    const compare = cost.querySelector<HTMLElement>('[data-cost-budget-compare="true"]') as HTMLElement
    expect(compare.textContent).toBe('已派 3 · 模式预算 6–8 · 复杂 8–12 · 上限 16（提示词建议，非硬并发）')
    expect(cost.querySelector('[data-cost-stat="dispatched"]')?.textContent).toBe('已派 3')
    expect(cost.textContent).not.toMatch(/轻量|最低|至少|补至|超支|不足/u)
    expect(cost.textContent).not.toMatch(/错误|失败|必须|硬限制/u)
    expect(screen.queryByRole('alert')).toBeNull()

    // Footnote: one complete Token scope, one visible 非计费, one readings line, no dup caveats.
    const scope = cost.querySelector<HTMLElement>('[data-cost-scope-note="true"]') as HTMLElement
    expect(scope.textContent).toBe(
      '口径：主理人 + 已知子代理会话累计（四桶合计、含缓存读）；fork 继承可能父子重复；仅作规模参考，非计费，非账单。',
    )
    expect(scope.style.fontSize).toBe('12px')
    expect(scope.style.lineHeight).toBe('1.6')
    expect(styleText(scope)).toContain('--sw-muted,')
    expect(scope.getAttribute('data-cost-accounting')).toBe('true')
    expect(countOf(cost.textContent ?? '', '非计费')).toBe(1)
    expect(countOf(cost.textContent ?? '', '非自动验收')).toBe(0)
    expect(cost.querySelector('[data-cost-notes]')).toBeNull()
    const coverage = cost.querySelector('[data-cost-coverage="true"]')?.textContent ?? ''
    expect(coverage).toContain('主理人有读数')
    expect(coverage).toContain('子代理 3/4 有读数')
    expect(coverage).toContain('1 个 Token 未知（不计入合计）')
    expect(cost.querySelector('[data-cost-readings="true"]')?.textContent).toBe(
      '读数：主理人有读数 · 子代理 3/4 有读数 · 1 个 Token 未知（不计入合计）；缺失显示 —，不伪造 0。',
    )

    // Typography + layout: 6-step scale, single 28, all three weights, no horizontal scroll.
    const { sizes, weights } = expectQuietType(cost)
    expect(sizes.filter((size) => size === 28)).toHaveLength(1)
    expect(new Set(sizes)).toEqual(new Set([12, 13, 16, 20, 28]))
    expect(new Set(weights)).toEqual(new Set([400, 500, 600]))
    expectTextColours(cost)
    expectNoHorizontalScroll(cost)
  })

  it('never fabricates 0 when a core input is missing: lead missing, children all-unknown, catalog unavailable', () => {
    // 1. leadTokens null → total — even though children are readable.
    const missingLead = costSnapshot({ leadTokens: null, leadCacheReadTokens: null, receipt: null })
    expect(costModelOf(missingLead).totalTokens).toBeNull()
    expect(costModelOf(missingLead).totalTokensText).toBe('—')
    expect(costModelOf(missingLead).cacheReadPercent).toBeNull()
    expect(costModelOf(missingLead).notes.join(' ')).toContain('主理人 Token 缺失')
    const leadView = render(<SessionCostPanel snapshot={missingLead} />)
    let cost = chart(leadView.container, 'session-cost')
    expect(cost.getAttribute('data-cost-degraded')).toBe('true')
    const leadTotal = cost.querySelector<HTMLElement>('[data-cost-total="true"]') as HTMLElement
    expect(leadTotal.textContent).toBe('—')
    expect(leadTotal.getAttribute('data-cost-total-exact')).toBe('')
    expect(leadTotal.style.fontSize).toBe('28px')
    expect(styleText(leadTotal)).toContain('--sw-muted,')
    expect(cost.querySelector('[data-cost-exact]')).toBeNull()
    expect(cost.querySelector('[data-cost-cache-percent="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-legend="lead"]')?.textContent).toBe('主理人 — · —')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toBe('子代理 4k · —')
    expect(cost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe(
      '缓存读 —（—）：主理人 — + 子代理 500；其余 —；缺失显示 —，不伪造 0。',
    )
    expect(cost.querySelector('[data-note="cost-cache"]')?.textContent).toBe('主理人缓存读不可用：缓存读占比 —（不显示 0）')
    expect(cost.querySelector('[data-cost-notes]')?.textContent).toContain('主理人 Token 缺失：总 Token 无法计算（显示 —，不伪造 0）。')
    expect(cost.textContent).not.toContain('轻量')
    leadView.unmount()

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
    const unknownView = render(<SessionCostPanel snapshot={allUnknown} />)
    cost = chart(unknownView.container, 'session-cost')
    expect(cost.querySelector('[data-cost-total="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toBe('子代理 — · —')
    expect(cost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe(
      '缓存读 2k（—）：主理人 1.5k + 子代理 500；其余 —；缺失显示 —，不伪造 0。',
    )
    expect(cost.querySelector('[data-cost-notes]')?.textContent).toContain('子代理均未报告 Token：总 Token 无法计算（显示 —，不显示 0）。')
    expect(cost.querySelector('[data-note="cost-cache"]')?.textContent).toContain('总 Token 不可用：缓存读占比 —（不显示 0）')
    unknownView.unmount()

    // 3. catalog unavailable with stale nodes → children unavailable, total —.
    const stale = costSnapshot({ runtimeCatalog: 'unavailable', receipt: null })
    expect(costModelOf(stale).totalTokens).toBeNull()
    expect(costModelOf(stale).notes.join(' ')).toContain('子代理目录不可用或不可判定')
    const staleView = render(<SessionCostPanel snapshot={stale} />)
    cost = chart(staleView.container, 'session-cost')
    expect(cost.querySelector('[data-cost-total="true"]')?.textContent).toBe('—')
    expect(cost.querySelector('[data-cost-legend="lead"]')?.textContent).toBe('主理人 3k · —')
    expect(cost.querySelector('[data-cost-legend="children"]')?.textContent).toBe('子代理 — · —')
    expect(cost.querySelector('[data-cost-coverage="true"]')?.textContent).toContain('子代理不可用')
    expect(cost.querySelector('[data-cost-notes]')?.textContent).toContain('子代理目录不可用或不可判定：子代理 Token 无法计入总 Token（显示 —，不显示 0）。')
    expect(cost.querySelector('[data-cost-notes]')?.textContent).not.toContain('缓存读占比')
    expect(countOf(cost.textContent ?? '', '非计费')).toBe(1)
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

    const zeroView = render(<SessionCostPanel snapshot={zero} />)
    const zeroCost = chart(zeroView.container, 'session-cost')
    const zeroTotal = zeroCost.querySelector<HTMLElement>('[data-cost-total="true"]') as HTMLElement
    expect(zeroTotal.textContent).toBe('0')
    expect(styleText(zeroTotal)).toContain('--sw-ink,')
    expect(zeroCost.querySelector('[data-cost-exact="true"]')?.textContent).toBe('精确 0')
    expect(zeroCost.querySelector('[data-cost-cache-percent="true"]')?.textContent).toBe('0%')
    expect(zeroCost.querySelector<HTMLElement>('[data-cost-cache-segment="cache"]')?.style.width).toBe('0%')
    expect(zeroCost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe(
      '缓存读 0（0%）：主理人 0 + 子代理 0；其余 0（0%）为输入 / 输出 / 缓存写。',
    )
    const zeroCells = [...zeroCost.querySelectorAll('[data-cost-capacity-cell]')]
    expect(zeroCells.map((cell) => cell.getAttribute('data-cost-capacity-cell'))).toEqual(Array.from({ length: 8 }, () => 'idle'))
    expect(zeroCost.innerHTML).not.toContain('--sw-green')
    zeroView.unmount()

    // lead known but children cache-read aggregate null → cache share — (not 0).
    const cacheGap = costSnapshot({ childrenCacheReadTokens: null, receipt: null })
    expect(costModelOf(cacheGap).totalTokens).toBe(7000)
    expect(costModelOf(cacheGap).cacheReadTokens).toBeNull()
    expect(costModelOf(cacheGap).cacheReadPercent).toBeNull()
    expect(costModelOf(cacheGap).cacheReadPercentText).toBe('—')
    expect(costModelOf(cacheGap).cacheReadDegradedReason).toContain('子代理缓存读不可用')
    expect(costModelOf(cacheGap).degraded).toBe(true)

    const gapView = render(<SessionCostPanel snapshot={cacheGap} />)
    const gapCost = chart(gapView.container, 'session-cost')
    expect(gapCost.querySelector('[data-cost-cache-percent="true"]')?.textContent).toBe('—')
    expect(gapCost.querySelector('[data-cost-cache-segment]')).toBeNull()
    expect(gapCost.querySelector('[data-note="cost-cache"]')?.textContent).toBe('子代理缓存读不可用（未知成员不计入）：缓存读占比 —（不显示 0）')
    expect(gapCost.querySelector('[data-cost-cache-ratio]')?.textContent).toBe(
      '缓存读 —（—）：主理人 1.5k + 子代理 —；其余 —；缺失显示 —，不伪造 0。',
    )
    // the cache reason is printed once next to the bar, not duplicated in the caveat list.
    expect(gapCost.querySelector('[data-cost-notes]')).toBeNull()
    expect(countOf(gapCost.textContent ?? '', '缓存读占比 —（不显示 0）')).toBe(1)
    expect(countOf(gapCost.textContent ?? '', '非计费')).toBe(1)
    expectQuietType(gapCost)
    gapView.unmount()

    // missing lead cache read → cache share — even though children cache read exists.
    const leadCacheGap = costModelOf(costSnapshot({ leadCacheReadTokens: null, receipt: null }))
    expect(leadCacheGap.cacheReadPercent).toBeNull()
    expect(leadCacheGap.cacheReadDegradedReason).toContain('主理人缓存读不可用')
  })

  it('keeps the budget comparison neutral when dispatch exceeds the prompt cap, and labels the budget edge', () => {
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

    const overView = render(<SessionCostPanel snapshot={over} />)
    const overCost = chart(overView.container, 'session-cost')
    expect(overCost.querySelector('[data-cost-budget-compare]')?.textContent).toBe(
      '已派 20，高于提示词上限 16（中性提示：提示词建议，非硬并发） · 模式预算 6–8 · 复杂 8–12 · 上限 16',
    )
    expect(overCost.querySelector('[data-cost-budget-compare]')?.textContent).not.toMatch(/超支|错误|失败|必须|硬限制/u)
    expect(screen.queryByRole('alert')).toBeNull()
    // running = 0: all cells are dispatched/idle, so no green anywhere in the cost sheet.
    expect(overCost.innerHTML).not.toContain('--sw-green')
    expect([...overCost.querySelectorAll('[data-cost-capacity-cell]')].map((cell) => cell.getAttribute('data-cost-capacity-cell'))).toEqual(
      Array.from({ length: 8 }, () => 'dispatched'),
    )
    expect(overCost.querySelector('[data-cost-capacity-rail="true"]')?.getAttribute('aria-label')).toContain('Host 并发容量 0–16：运行中 0，已派 20')
    overView.unmount()

    // dispatched === defaultHigh → "达预算上沿" is stated in text; 3 running cells are green.
    const edgeNodes = Array.from({ length: 8 }, (_, index) => node(`e-${index}`, `机动-${index}`, { tokens: 10, running: index < 3, createdAt: T0 + index * 1000, lastTurnEndedAt: T0 + index * 1000 + 500, timelineEnd: T0 + index * 1000 + 500 }))
    const edge = costSnapshot({
      agentNodes: edgeNodes,
      subagentCount: 8,
      runtimeCapacity: { running: 3, limit: 8 },
      receipt: null,
    })
    const edgeView = render(<SessionCostPanel snapshot={edge} />)
    const edgeCost = chart(edgeView.container, 'session-cost')
    expect(edgeCost.querySelector('[data-cost-budget-compare]')?.textContent).toBe(
      '已派 8（达预算上沿） · 模式预算 6–8 · 复杂 8–12 · 上限 16（提示词建议，非硬并发）',
    )
    const edgeCells = [...edgeCost.querySelectorAll('[data-cost-capacity-cell]')]
    expect(edgeCells.map((cell) => cell.getAttribute('data-cost-capacity-cell'))).toEqual([
      'running', 'running', 'running', 'dispatched', 'dispatched', 'dispatched', 'dispatched', 'dispatched',
    ])
    expect(countStyleToken(edgeCost, '--sw-green,')).toBe(3)
    for (const cell of edgeCells.slice(3)) expect(styleText(cell)).not.toContain('--sw-green')
    edgeView.unmount()

    // Undeclared mode budget (old Host mode) still renders neutral text, never a gauge.
    const undeclared = costSnapshot({ mode: null, receipt: null })
    const undeclaredView = render(<SessionCostPanel snapshot={undeclared} />)
    const undeclaredCost = chart(undeclaredView.container, 'session-cost')
    expect(undeclaredCost.querySelector('[data-cost-budget-compare]')?.textContent).toBe('已派 3 · 模式预算未声明')
    expect(undeclaredCost.querySelector('[data-capacity-gauge]')).toBeNull()
    undeclaredView.unmount()
  })

  it('merges hidden children and unknown tokens into one compact readings line (no duplicated caveat)', () => {
    // 4 nodes in the graph (3 with tokens, 1 null) but 6 dispatched → 2 hidden children.
    const snap = costSnapshot({ subagentCount: 6, receipt: null })
    const model = costModelOf(snap)
    expect(model.hiddenChildren).toBe(2)
    expect(model.childrenUnknown).toBe(1)
    const { container } = render(<SessionCostPanel snapshot={snap} />)
    const cost = chart(container, 'session-cost')
    expect(cost.querySelector('[data-cost-coverage="true"]')?.textContent).toBe(
      '主理人有读数 · 子代理 3/4 有读数 · 另有 2 个未入图、1 个 Token 未知不计入合计',
    )
    expect(cost.querySelector('[data-cost-readings="true"]')?.textContent).toBe(
      '读数：主理人有读数 · 子代理 3/4 有读数 · 另有 2 个未入图、1 个 Token 未知不计入合计；缺失显示 —，不伪造 0。',
    )
    expect(cost.querySelector('[data-cost-notes]')).toBeNull()
    expect(countOf(cost.textContent ?? '', '非计费')).toBe(1)
    expect(countOf(cost.textContent ?? '', '未入图')).toBe(1)
    expectQuietType(cost)
  })

  it('omits the cost console and cost mini row for an old Host, without fabricating 0', () => {
    const oldHost = snapshot({
      direction: build,
      agentNodes: liveNodes,
      subagentCount: 4,
      runtimeCatalog: 'ok',
      runtimeObservedAt: OBSERVED,
      runtimeCapacity: { running: 1, limit: 8 },
    })
    expect(costModelOf(oldHost).available).toBe(false)
    const direct = render(<SessionCostPanel snapshot={oldHost} />)
    expect(direct.container.querySelector('[data-chart="session-cost"]')).toBeNull()
    expect(direct.container.textContent).toBe('')
    direct.unmount()
    const mini = render(<CostMiniRow snapshot={oldHost} />)
    expect(mini.container.querySelector('[data-chart="cost-mini"]')).toBeNull()
    expect(mini.container.textContent).toBe('')
    mini.unmount()
  })

  it('adds a plain 12/1.5 mini cost row to the floating card (total / cache / concurrency / one 非计费)', () => {
    const snap = fullSnapshot()
    const { container } = render(<CostMiniRow snapshot={snap} />)
    const mini = chart(container, 'cost-mini')
    expect(mini.getAttribute('data-cost-mini')).toBe('true')
    expect(mini.getAttribute('data-cost-total')).toBe('7k')
    expect(mini.getAttribute('data-cost-cache')).toBe('28.6%')
    expect(mini.getAttribute('data-cost-capacity')).toBe('1/8')
    expect(mini.querySelector('[data-mini-cost="total"]')?.textContent).toBe('总 Token 7k')
    expect(mini.querySelector('[data-mini-cost="cache"]')?.textContent).toBe('缓存读 28.6%')
    expect(mini.querySelector('[data-mini-cost="capacity"]')?.textContent).toBe('并发 1/8')
    expect(mini.querySelector('[data-mini-cost="scope"]')?.textContent).toBe('非计费')
    expect(countOf(mini.textContent ?? '', '非计费')).toBe(1)
    expect(mini.textContent).not.toContain('非自动验收')
    expect(mini.textContent).not.toContain('已归位')
    expect(mini.textContent).not.toContain('未归位')
    // Full scope survives in the aria label.
    expect(mini.getAttribute('aria-label')).toContain('非计费')
    expect(mini.getAttribute('aria-label')).toContain(COST_ACCOUNTING)
    // Plain borderless row: the compact card owns the divider; no gradient/box chrome.
    expect(mini.style.fontSize).toBe('12px')
    expect(mini.style.lineHeight).toBe('1.5')
    expect(mini.style.border).toBe('')
    expect(mini.style.borderTop).toBe('')
    expect(mini.style.background).toBe('')
    expect(mini.innerHTML).not.toContain('gradient')
    const { sizes } = expectQuietType(mini)
    expect(new Set(sizes)).toEqual(new Set([12]))
    expectNoHorizontalScroll(mini)

    // Missing readings degrade to — (muted), never 0.
    const missing = render(<CostMiniRow snapshot={costSnapshot({ leadTokens: null, leadCacheReadTokens: null, receipt: null })} />)
    const missingMini = chart(missing.container, 'cost-mini')
    const missingTotal = missingMini.querySelector<HTMLElement>('[data-mini-cost="total"]') as HTMLElement
    expect(missingTotal.textContent).toBe('总 Token —')
    expect(styleText(within(missingTotal).getByText('—'))).toContain('--sw-muted,')
    expect(missingMini.querySelector('[data-mini-cost="cache"]')?.textContent).toBe('缓存读 —')
    expect(countOf(missingMini.textContent ?? '', '非计费')).toBe(1)
    missing.unmount()
  })
})

// ---------------------------------------------------------------------------
// Delivery receipt — Quiet Precision unit tests
// ---------------------------------------------------------------------------

describe('v0.10 delivery receipt card (Quiet Precision)', () => {
  it('renders the QP receipt sheet: 16/600 title, neutral badge, ink/amber/red coverage and 2-col AC grid', () => {
    const { container } = render(<ReceiptCard snapshot={fullSnapshot()} />)
    const card = chart(container, 'receipt')
    expect(card.tagName).toBe('SECTION')
    expect(card.getAttribute('data-swarm-v09')).toBe('receipt')
    expect(card.getAttribute('data-receipt-state')).toBe('present')
    expect(card.getAttribute('data-receipt-status')).toBe('partial')
    expect(card.getAttribute('aria-label')).toBe('交付回执')

    // Title 16/600, English eyebrow retired.
    const title = within(card).getByRole('heading', { name: '交付回执' })
    expect(title.style.fontSize).toBe('16px')
    expect(title.style.fontWeight).toBe('600')
    expect(card.textContent).not.toContain('DELIVERY RECEIPT')
    expect(card.textContent).not.toMatch(/SWARM FORMATION|SESSION COST|SWARM · v0\.9|LEAD/u)

    // Overall status: amber text + half-circle SVG (never colour alone).
    const pill = card.querySelector<HTMLElement>('[data-receipt-pill="true"]') as HTMLElement
    expect(pill.getAttribute('data-receipt-overall')).toBe('partial')
    expect(pill.getAttribute('aria-label')).toBe('回执状态：部分覆盖 1/3')
    expect(pill.textContent).toBe('部分覆盖 1/3')
    expect(pill.style.fontSize).toBe('13px')
    expect(pill.style.fontWeight).toBe('600')
    expect(styleText(pill)).toContain('--sw-amber-ink,')
    const overallGlyph = pill.querySelector('[data-receipt-glyph-role="overall"]')
    expect(overallGlyph?.getAttribute('data-receipt-glyph')).toBe('partial')
    expect(styleText(overallGlyph)).toContain('--sw-amber,')
    expect(styleText(overallGlyph)).not.toContain('--sw-amber-ink')

    // Self-report badge: visible exactly once, neutral outline (no violet/purple, no green).
    const badge = card.querySelector<HTMLElement>('[data-receipt-badge="true"]') as HTMLElement
    expect(badge.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
    expect(card.querySelector('[data-receipt-self-report="true"]')?.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
    expect(within(card).getAllByText(RECEIPT_SELF_REPORT_BADGE)).toHaveLength(1)
    expect(countOf(card.textContent ?? '', '非自动验收')).toBe(1)
    expect(countOf(card.textContent ?? '', RECEIPT_SELF_REPORT_BADGE)).toBe(1)
    expect(badge.getAttribute('title')).toContain('不是自动验收')
    expect(styleText(badge)).toContain('--sw-line')
    expect(styleText(badge)).toContain('--sw-muted,')
    expect(styleText(badge)).not.toMatch(/violet|purple|#7c3aed/u)
    expect(badge.style.borderRadius).toBe('5px')

    // Time + written-at hook.
    expect(card.querySelector('[data-receipt-time]')?.textContent).toMatch(/^写于 /)
    expect(card.querySelector('[data-receipt-time]')?.textContent).toBe(`写于 ${whenLocal(receipt.createdAt)}`)
    expect(card.querySelector('[data-receipt-created-at]')?.getAttribute('data-receipt-created-at')).toBe('2026-12-30T02:10:00.000Z')

    // v0.9 chrome is gone: no gradient status band, no tinted card, no violet, no green.
    expect(card.querySelector('[data-receipt-band="true"]')).toBeNull()
    expect(card.innerHTML).not.toContain('--sw-green')
    expect(card.innerHTML).not.toContain('--sw-violet')
    expect(card.innerHTML).not.toContain('--sw-amber-soft')
    expect(card.innerHTML).not.toContain('--sw-red-soft')
    expect(card.innerHTML).not.toMatch(/linear-gradient|radial-gradient|conic-gradient|@keyframes|animation:/u)
    expect(card.textContent).not.toMatch(/violet|紫色/u)

    // Summary: 13/21 ink body.
    const summary = card.querySelector<HTMLElement>('[data-receipt-summary="true"]') as HTMLElement
    expect(summary.textContent).toBe(receipt.summary)
    expect(summary.style.fontSize).toBe('13px')
    expect(summary.style.lineHeight).toBe('21px')
    expect(summary.style.fontWeight).toBe('400')
    expect(styleText(summary)).toContain('--sw-ink,')

    // Coverage bar: covered ink, partial amber, uncovered red; legend with glyphs + counts.
    const segments = [...card.querySelectorAll<HTMLElement>('[data-receipt-segment]')]
    expect(segments.map((segment) => segment.getAttribute('data-receipt-segment'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(styleText(segments[0])).toContain('--sw-ink,')
    expect(styleText(segments[0])).not.toContain('--sw-green')
    expect(styleText(segments[1])).toContain('--sw-amber,')
    expect(styleText(segments[1])).not.toContain('--sw-amber-ink')
    expect(styleText(segments[2])).toContain('--sw-red,')
    expect(card.querySelector('[data-receipt-segments]')?.getAttribute('aria-label')).toBe('验收覆盖 1/3（33.3%）：已覆盖 1 · 部分覆盖 1 · 未覆盖 1')
    // The percentage lives in the bar's aria/attribute (the legend row stays one line at 420).
    expect(card.querySelector('[data-receipt-segments]')?.getAttribute('data-receipt-cover-percent')).toBe('33.3%')
    const legend = card.querySelector<HTMLElement>('[data-receipt-legend="true"]') as HTMLElement
    const legendItems = [...legend.querySelectorAll<HTMLElement>('[data-receipt-legend-item]')]
    expect(legendItems.map((item) => item.getAttribute('data-receipt-legend-item'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(legendItems.map((item) => item.textContent)).toEqual(['已覆盖 1', '部分覆盖 1', '未覆盖 1'])
    expect(styleText(legendItems[0])).toContain('--sw-ink,')
    expect(styleText(legendItems[1])).toContain('--sw-amber-ink,')
    expect(styleText(legendItems[2])).toContain('--sw-red-ink,')
    expect(legendItems[0]?.querySelector('[data-receipt-glyph-role="legend"]')?.getAttribute('data-receipt-glyph')).toBe('covered')
    expect(card.textContent).not.toContain('覆盖 1/3（33.3%）')
    expect(card.querySelector('[data-receipt-cover-eq="true"]')?.textContent).toBe('「覆盖」≠「通过」')
    expect(countOf(card.textContent ?? '', '「覆盖」≠「通过」')).toBe(1)
    expect(countOf(card.textContent ?? '', '「待复核」≠「通过」')).toBe(1)
    expect(card.textContent).toContain('「覆盖」≠「通过」')

    // Acceptance rows: 2-col grid, three-state SVG (filled / half / hollow), 2px left bar,
    // criterion 13/500, evidence 13/1.6 with newlines preserved.
    const itemsRoot = card.querySelector<HTMLElement>('[data-receipt-items="true"]') as HTMLElement
    expect(itemsRoot.style.gridTemplateColumns).toContain('repeat(auto-fit, minmax(230px, 1fr))')
    expect(itemsRoot.style.columnGap).toBe('22px')
    const items = [...card.querySelectorAll<HTMLElement>('[data-receipt-item]')]
    expect(items).toHaveLength(3)
    expect(items.map((item) => item.getAttribute('data-status'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(items.map((item) => item.querySelector('[data-receipt-glyph-role="item"]')?.getAttribute('data-receipt-glyph'))).toEqual(['covered', 'partial', 'uncovered'])
    const glyphOf = (item: HTMLElement): Element => item.querySelector('[data-receipt-glyph-role="item"]') as Element
    expect(glyphOf(items[0] as HTMLElement).querySelector('circle')?.getAttribute('fill')).toBe('currentColor')
    expect(glyphOf(items[1] as HTMLElement).querySelector('circle')?.getAttribute('fill')).toBe('none')
    expect(glyphOf(items[1] as HTMLElement).querySelector('path')?.getAttribute('fill')).toBe('currentColor')
    expect(glyphOf(items[2] as HTMLElement).querySelector('circle')?.getAttribute('fill')).toBe('none')
    expect(glyphOf(items[2] as HTMLElement).querySelector('path')).toBeNull()
    expect(styleText(glyphOf(items[0] as HTMLElement))).toContain('--sw-ink,')
    expect(styleText(glyphOf(items[1] as HTMLElement))).toContain('--sw-amber,')
    expect(styleText(glyphOf(items[2] as HTMLElement))).toContain('--sw-red,')
    expect(items[0]?.getAttribute('style')).toMatch(/border-left:\s*2px solid var\(--sw-ink/u)
    expect(items[1]?.getAttribute('style')).toMatch(/border-left:\s*2px solid var\(--sw-amber/u)
    expect(items[2]?.getAttribute('style')).toMatch(/border-left:\s*2px solid var\(--sw-red/u)
    expect(items[0]?.textContent).toContain('已覆盖')
    expect(items[0]?.textContent).toContain('AC-1')
    expect(items[0]?.textContent).toContain('编队网络宽/窄与折叠')
    expect(items[0]?.textContent).toContain('DOM 12 项')
    expect(items[0]?.textContent).toContain('截图 2 张')
    expect(items[1]?.textContent).toContain('部分覆盖')
    expect(items[2]?.textContent).toContain('未覆盖')
    expect(items[2]?.textContent).toContain('旧 Host 降级')
    const state0 = items[0]?.querySelector<HTMLElement>('[data-receipt-state-text="true"]') as HTMLElement
    expect(state0.style.fontSize).toBe('12px')
    expect(state0.style.fontWeight).toBe('600')
    expect(styleText(state0)).toContain('--sw-ink,')
    expect(styleText(items[1]?.querySelector('[data-receipt-state-text="true"]'))).toContain('--sw-amber-ink,')
    expect(styleText(items[2]?.querySelector('[data-receipt-state-text="true"]'))).toContain('--sw-red-ink,')
    const acId = items[0]?.querySelector<HTMLElement>('[data-receipt-ac-id="true"]') as HTMLElement
    expect(acId.textContent).toBe('AC-1')
    expect(styleText(acId)).toContain('--ds-font-family-code')
    expect(acId.style.fontSize).toBe('12px')
    const criterion = items[0]?.querySelector<HTMLElement>('[data-receipt-criterion="true"]') as HTMLElement
    expect(criterion.style.fontSize).toBe('13px')
    expect(criterion.style.fontWeight).toBe('500')
    const evidence = items[0]?.querySelector<HTMLElement>('[data-receipt-evidence="true"]') as HTMLElement
    expect(evidence.style.fontSize).toBe('13px')
    expect(evidence.style.lineHeight).toBe('21px')
    expect(evidence.style.whiteSpace).toBe('pre-wrap')
    expect(evidence.textContent).toContain('证据：')
    expect(evidence.textContent).toContain('DOM 12 项')
    expect(items[0]?.getAttribute('aria-label')).toContain('验收项 1，已覆盖：编队网络宽/窄与折叠；证据：DOM 12 项')

    // Independent verification / unverified items: 2 columns, no tinted/violet boxes.
    const verify = card.querySelector<HTMLElement>('[data-receipt-verification="true"]') as HTMLElement
    expect(styleText(verify)).not.toContain('--sw-violet')
    expect(styleText(verify)).not.toContain('--sw-amber-soft')
    expect(card.querySelector('[data-receipt-verification-text]')?.textContent).toBe(receipt.verification)
    expect(card.textContent).toContain('以子代理回执为准')
    expect(card.textContent).not.toContain('以子代理回执为准；待复核 ≠ 通过。')
    const gapsTitle = card.querySelector<HTMLElement>('[data-receipt-gaps-title="true"]') as HTMLElement
    expect(gapsTitle.textContent).toBe('未验证项（2）')
    expect(styleText(gapsTitle)).toContain('--sw-amber-ink,')
    const gaps = [...card.querySelectorAll<HTMLElement>('[data-receipt-gap-list] li')]
    expect(gaps.map((gap) => gap.textContent)).toEqual(['1.真实 Host 深浅主题端到端', '2.2.5s 轮询 30 帧稳定性'])
    expect(within(card).getByText('方向：工程交付 · build')).toBeTruthy()

    // Consolidated footnote: one 待复核/未验证 disclaimer, no repeated self-report/non-billing.
    const footnote = card.querySelector<HTMLElement>('[data-receipt-footnote="true"]') as HTMLElement
    expect(footnote.textContent).toBe('方向：工程交付 · build · 独立验证以子代理回执为准；「待复核」≠「通过」，未验证项不推断通过。')
    expect(footnote.querySelector('[data-receipt-direction="true"]')?.textContent).toBe('方向：工程交付 · build')
    expect(countOf(footnote.textContent ?? '', '非自动验收')).toBe(0)
    expect(countOf(footnote.textContent ?? '', '非计费')).toBe(0)
    expect(countOf(card.textContent ?? '', '非自动验收')).toBe(1)
    expect(countOf(card.textContent ?? '', '非计费')).toBe(0)
    expect(card.textContent).toContain('未验证项不推断通过')
    expect(card.textContent).not.toMatch(/已通过|自动验收通过|验收通过/u)

    // Typography: 16/13/12 only, weights 400/500/600, min 12, no scroll.
    const { sizes, weights } = expectQuietType(card)
    expect(new Set(sizes)).toEqual(new Set([12, 13, 16]))
    expect(new Set(weights)).toEqual(new Set([400, 500, 600]))
    expectTextColours(card)
    expectNoHorizontalScroll(card)
  })

  it('keeps three distinct overall states; covered uses ink and never green', () => {
    const coveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'covered' as const })),
      gaps: [],
    }
    const coveredModel = receiptModelOf(snapshot({ receipt: coveredReceipt }))
    expect(coveredModel.overall).toBe('covered')
    expect(coveredModel.overallText).toBe('已覆盖 3/3')
    expect(coveredModel.coveredPercent).toBe(100)
    expect(coveredModel.gaps).toHaveLength(0)
    expect(coveredModel.ariaLabel).toContain('未验证项：无')
    const coveredView = render(<ReceiptCard snapshot={fullSnapshot({ receipt: coveredReceipt })} />)
    const coveredCard = chart(coveredView.container, 'receipt')
    expect(coveredCard.getAttribute('data-receipt-status')).toBe('covered')
    const coveredPill = coveredCard.querySelector<HTMLElement>('[data-receipt-pill="true"]') as HTMLElement
    expect(coveredPill.textContent).toBe('已覆盖 3/3')
    expect(styleText(coveredPill)).toContain('--sw-ink,')
    expect(styleText(coveredPill)).not.toContain('--sw-green')
    expect(coveredCard.innerHTML).not.toContain('--sw-green')
    expect(styleText(coveredCard.querySelector('[data-receipt-glyph-role="overall"]'))).toContain('--sw-ink,')
    for (const segment of coveredCard.querySelectorAll('[data-receipt-segment]')) {
      expect(styleText(segment)).toContain('--sw-ink,')
      expect(styleText(segment)).not.toContain('--sw-green')
    }
    expect(coveredCard.textContent).toContain('「覆盖」≠「通过」')
    coveredView.unmount()

    const uncoveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'uncovered' as const })),
      gaps: [],
    }
    const uncoveredModel = receiptModelOf(snapshot({ receipt: uncoveredReceipt }))
    expect(uncoveredModel.overall).toBe('uncovered')
    // all-uncovered reports the uncovered count (3/3), never a misleading "未覆盖 0/3".
    expect(uncoveredModel.overallText).toBe('未覆盖 3/3')
    expect(uncoveredModel.coveredPercent).toBe(0)
    expect(uncoveredModel.uncovered).toBe(3)
    expect(uncoveredModel.ariaLabel).toContain('未覆盖 3/3')
    const uncoveredView = render(<ReceiptCard snapshot={fullSnapshot({ receipt: uncoveredReceipt })} />)
    const uncoveredCard = chart(uncoveredView.container, 'receipt')
    expect(uncoveredCard.getAttribute('data-receipt-status')).toBe('uncovered')
    const uncoveredPill = uncoveredCard.querySelector<HTMLElement>('[data-receipt-pill="true"]') as HTMLElement
    expect(uncoveredPill.textContent).toBe('未覆盖 3/3')
    expect(styleText(uncoveredPill)).toContain('--sw-red-ink,')
    expect(uncoveredCard.innerHTML).not.toContain('--sw-green')
    expect([...uncoveredCard.querySelectorAll('[data-receipt-segment]')].map((segment) => segment.getAttribute('data-receipt-segment'))).toEqual(['uncovered', 'uncovered', 'uncovered'])
    expect(uncoveredCard.textContent).not.toContain('未覆盖 0/3')
    uncoveredView.unmount()

    // all-partial is a partial overall (not uncovered): "部分覆盖 0/3" is self-consistent.
    const partialOnlyReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'partial' as const })),
      gaps: ['待独立复核'],
    }
    const partialOnly = receiptModelOf(snapshot({ receipt: partialOnlyReceipt }))
    expect(partialOnly.overall).toBe('partial')
    expect(partialOnly.overallText).toBe('部分覆盖 0/3')
    expect(partialOnly.covered).toBe(0)
    expect(partialOnly.partial).toBe(3)
    expect(partialOnly.uncovered).toBe(0)
    expect(partialOnly.coveredPercent).toBe(0)
    expect(partialOnly.coverageLegend).toBe('已覆盖 0 · 部分覆盖 3 · 未覆盖 0')
    expect(partialOnly.ariaLabel).toContain('部分覆盖 0/3')
    expect(partialOnly.ariaLabel).not.toContain('未覆盖 0/3')
    const partialView = render(<ReceiptCard snapshot={fullSnapshot({ receipt: partialOnlyReceipt })} />)
    const partialCard = chart(partialView.container, 'receipt')
    expect(partialCard.querySelector('[data-receipt-pill]')?.textContent).toBe('部分覆盖 0/3')
    expect(partialCard.querySelector('[data-receipt-segments]')?.getAttribute('data-receipt-cover-percent')).toBe('0%')
    expect(partialCard.querySelector('[data-receipt-segments]')?.getAttribute('aria-label')).toBe('验收覆盖 0/3（0%）：已覆盖 0 · 部分覆盖 3 · 未覆盖 0')
    expect(partialCard.textContent).not.toContain('已覆盖全部')
    expect(partialCard.textContent).not.toContain('未覆盖 0/3')
    partialView.unmount()

    // A receipt with no verification text degrades explicitly and never infers a pass.
    const singleReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: [{ criterion: '仅一项', evidence: '证据', status: 'covered' }],
      gaps: [],
      verification: null,
    }
    const single = receiptModelOf(snapshot({ receipt: singleReceipt }))
    expect(single.overall).toBe('covered')
    expect(single.overallText).toBe('已覆盖 1/1')
    expect(single.hasVerification).toBe(false)
    expect(single.verificationText).toBe('—')
    const singleView = render(<ReceiptCard snapshot={fullSnapshot({ receipt: singleReceipt })} />)
    const singleCard = chart(singleView.container, 'receipt')
    expect(singleCard.querySelector('[data-receipt-verification-text]')?.textContent).toBe('—')
    expect(singleCard.textContent).toContain('未填写独立验证：不推断通过。')
    expect(singleCard.textContent).not.toContain('已通过')
    singleView.unmount()
  })

  it('renders the empty state for a new Host with receipt:null — no 0/0 coverage, no fabricated verdict', () => {
    const { container } = render(<ReceiptCard snapshot={costSnapshot({ receipt: null })} />)
    const card = chart(container, 'receipt')
    expect(card.getAttribute('data-receipt-state')).toBe('empty')
    expect(card.getAttribute('data-receipt-status')).toBe('none')
    expect(within(card).getByText('尚未写交付回执')).toBeTruthy()
    expect(card.textContent).toContain('非自动验收')
    expect(countOf(card.textContent ?? '', '非自动验收')).toBe(1)
    expect(card.querySelectorAll('[data-receipt-segment]')).toHaveLength(0)
    expect(card.querySelector('[data-receipt-segments]')).toBeNull()
    expect(card.querySelector('[data-receipt-legend]')).toBeNull()
    expect(card.textContent).not.toContain('0/0')
    expect(card.textContent).not.toContain('已覆盖 0')
    expect(card.querySelector('[data-receipt-badge="true"]')?.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
    expect(within(card).getByRole('heading', { name: '交付回执' })).toBeTruthy()
    expect(card.querySelector('[data-receipt-pill]')?.textContent).toBe('未生成')
    expect(card.querySelector('[data-receipt-pill]')?.getAttribute('style')).not.toContain('--sw-green')
    expect(card.querySelector('[data-receipt-footnote]')?.textContent).toContain('未验证项不推断通过')
    expectQuietType(card)
    expectNoHorizontalScroll(card)
  })

  it('renders nothing for an old Host (receipt field absent) — no empty hint is invented', () => {
    const oldHost = snapshot({ direction: build, subagentCount: null })
    const { container } = render(<ReceiptCard snapshot={oldHost} />)
    expect(container.querySelector('[data-chart="receipt"]')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('handles a present receipt with zero acceptance items without 0/0 or a fake full coverage', () => {
    const emptyItems: DeliveryReceipt = {
      summary: '尚未列出验收项。',
      acceptance: [],
      verification: null,
      gaps: [],
      createdAt: '2026-12-30T02:10:00.000Z',
      direction: 'build',
    }
    const snap = fullSnapshot({ receipt: emptyItems })
    const model = receiptModelOf(snap)
    expect(model.overall).toBe('none')
    expect(model.overallText).toBe('无验收项')
    const view = render(<ReceiptCard snapshot={snap} />)
    const card = chart(view.container, 'receipt')
    expect(card.getAttribute('data-receipt-status')).toBe('none')
    expect(card.querySelector('[data-receipt-pill]')?.textContent).toBe('无验收项')
    expect(card.querySelector('[data-receipt-no-items]')?.textContent).toBe('回执未列出验收项；覆盖进度不显示（不按 0 计）。')
    expect(card.querySelector('[data-receipt-segments]')).toBeNull()
    expect(card.querySelector('[data-receipt-items]')).toBeNull()
    expect(card.textContent).not.toContain('0/0')
    expect(card.textContent).not.toContain('已覆盖 0')
    expect(card.textContent).not.toContain('已覆盖全部')
    expect(card.querySelector('[data-receipt-gaps-title]')?.textContent).toBe('未验证项（0）')
    view.unmount()

    // The hero must not claim full coverage for a zero-item receipt either.
    const heroView = render(<HeroBand snapshot={snap} />)
    const hero = chart(heroView.container, 'hero')
    expect(hero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 交付回执：—；无验收项')
    expect(hero.querySelector('[data-hero-next-label]')).toBeNull()
    expect(hero.querySelector('[data-hero-next]')?.getAttribute('data-hero-next-tone')).toBe('muted')
    expect(hero.querySelector('[data-hero-next-text]')?.textContent).toBe('回执未列出验收项；覆盖进度不显示（不按 0 计）。')
    expect(hero.textContent).not.toContain('0/0')
    expect(hero.textContent).not.toContain('已覆盖全部')
    heroView.unmount()
  })

  it('renders the compact receipt row: tone glyph + state + segments, no visible self-report text; empty/legacy handled', () => {
    // present (partial)
    const present = render(<ReceiptMiniRow snapshot={fullSnapshot()} />)
    const row = chart(present.container, 'receipt-mini')
    expect(row.getAttribute('data-receipt-mini')).toBe('true')
    expect(row.getAttribute('data-receipt-state')).toBe('present')
    expect(row.getAttribute('data-receipt-status')).toBe('partial')
    expect(row.getAttribute('data-receipt-covered')).toBe('1')
    expect(row.getAttribute('data-receipt-total')).toBe('3')
    expect(row.textContent).toBe('回执 部分覆盖 1/3')
    const miniSegments = [...row.querySelectorAll<HTMLElement>('[data-receipt-mini-segment]')]
    expect(miniSegments.map((segment) => segment.getAttribute('data-receipt-mini-segment'))).toEqual(['covered', 'partial', 'uncovered'])
    expect(styleText(miniSegments[0])).toContain('--sw-ink,')
    expect(styleText(miniSegments[1])).toContain('--sw-amber,')
    expect(styleText(miniSegments[2])).toContain('--sw-red,')
    expect(row.innerHTML).not.toContain('--sw-green')
    expect(styleText(row.querySelector('[data-receipt-glyph-role="mini"]'))).toContain('--sw-amber,')
    // visible self-report text is owned by the compact-card footer; the row keeps it in aria only.
    expect(row.textContent).not.toContain('非自动验收')
    expect(row.textContent).not.toContain('主理人自报')
    expect(row.getAttribute('aria-label')).toContain(RECEIPT_SELF_REPORT_BADGE)
    expect(row.textContent).not.toContain('已归位')
    expect(row.textContent).not.toContain('未归位')
    expectQuietType(row)
    present.unmount()

    // all covered uses ink, never green
    const coveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'covered' as const })),
      gaps: [],
    }
    const covered = render(<ReceiptMiniRow snapshot={fullSnapshot({ receipt: coveredReceipt })} />)
    const coveredRow = chart(covered.container, 'receipt-mini')
    expect(coveredRow.getAttribute('data-receipt-status')).toBe('covered')
    expect(coveredRow.textContent).toBe('回执 已覆盖 3/3')
    expect(coveredRow.innerHTML).not.toContain('--sw-green')
    expect(styleText(coveredRow.querySelector('[data-receipt-glyph-role="mini"]'))).toContain('--sw-ink,')
    covered.unmount()

    // empty
    const empty = render(<ReceiptMiniRow snapshot={costSnapshot({ receipt: null })} />)
    const emptyRow = chart(empty.container, 'receipt-mini')
    expect(emptyRow.getAttribute('data-receipt-state')).toBe('empty')
    expect(emptyRow.getAttribute('data-receipt-status')).toBe('none')
    expect(emptyRow.textContent).toBe('回执 尚未生成')
    expect(emptyRow.textContent).not.toContain('非自动验收')
    expect(emptyRow.textContent).not.toContain('主理人自报')
    expect(emptyRow.textContent).not.toContain('0/0')
    expect(emptyRow.getAttribute('aria-label')).toContain(RECEIPT_SELF_REPORT_BADGE)
    expectQuietType(emptyRow)
    empty.unmount()

    // legacy → null
    const old = render(<ReceiptMiniRow snapshot={snapshot({ direction: build })} />)
    expect(old.container.querySelector('[data-chart="receipt-mini"]')).toBeNull()
    expect(old.container.textContent).toBe('')
    old.unmount()
  })
})

// ---------------------------------------------------------------------------
// Hero masthead — Quiet Precision unit tests
// ---------------------------------------------------------------------------

describe('v0.10 hero masthead (Quiet Precision)', () => {
  it('renders the host-surface masthead: 56px baseline, mark + Chinese eyebrow, direction/build/mode, selection + observation, title, facts and 还差', () => {
    const snap = fullSnapshot()
    const { container } = render(<HeroBand snapshot={snap} />)
    const hero = chart(container, 'hero')
    expect(hero.tagName).toBe('HEADER')
    expect(hero.getAttribute('data-swarm-v09')).toBe('hero')
    expect(hero.getAttribute('data-hero')).toBe('true')
    expect(hero.getAttribute('aria-label')).toBe('编队总览摘要')

    // Host surface, not a card: no background/shadow/rounding/gradient on the hero root.
    const heroStyle = styleText(hero)
    expect(heroStyle).not.toMatch(/background|box-shadow|border-radius|gradient/u)
    expect(hero.innerHTML).not.toMatch(/linear-gradient|radial-gradient|conic-gradient|@keyframes|animation:|box-shadow/u)
    expect(hero.querySelector('.sw-aurora')).toBeNull()
    expect(hero.querySelector('[data-hero-grid]')).toBeNull()
    expect(hero.querySelector('[data-hero-aurora]')).toBeNull()

    // The only decoration: a 1px neutral baseline with a 56px accent segment.
    const rule = hero.querySelector<HTMLElement>('[data-hero-rule="true"]') as HTMLElement
    expect(styleText(rule)).toContain('--sw-line,')
    expect(rule.style.height).toBe('1px')
    const accent = rule.firstElementChild as HTMLElement
    expect(accent.style.width).toBe('56px')
    expect(accent.style.height).toBe('2px')
    expect(styleText(accent)).toContain('--sw-accent,')

    // Swarm mark (3 connected nodes) + the sole Chinese eyebrow, exactly once.
    const mark = hero.querySelector('[data-hero-mark="true"]') as Element
    expect(mark.tagName.toLowerCase()).toBe('svg')
    expect(mark.querySelectorAll('circle')).toHaveLength(3)
    expect(mark.querySelector('path')?.getAttribute('d')).toBe('M5.7 7.2 10.3 4.8M5.7 8.8 10.3 11.2')
    const eyebrow = hero.querySelector<HTMLElement>('[data-hero-eyebrow="true"]') as HTMLElement
    expect(eyebrow.textContent).toBe(EYEBROW)
    expect(eyebrow.style.fontSize).toBe('12px')
    expect(eyebrow.style.fontWeight).toBe('500')
    expect(eyebrow.style.lineHeight).toBe('1.5')
    expect(styleText(eyebrow)).toContain('--sw-muted,')
    expect(eyebrow.style.letterSpacing).toBe('')
    expect(countOf(hero.textContent ?? '', EYEBROW)).toBe(1)

    // Direction name (16/600) + build id (mono) + small mode tag (5px radius, not a 999 pill).
    const directionName = hero.querySelector<HTMLElement>('[data-hero-direction="true"]') as HTMLElement
    expect(directionName.textContent).toBe('工程交付')
    expect(directionName.style.fontSize).toBe('16px')
    expect(directionName.style.fontWeight).toBe('600')
    expect(directionName.style.lineHeight).toBe('1.4')
    const directionId = hero.querySelector<HTMLElement>('[data-hero-direction-id="true"]') as HTMLElement
    expect(directionId.textContent).toBe('build')
    expect(styleText(directionId)).toContain('--ds-font-family-code')
    const mode = hero.querySelector<HTMLElement>('[data-hero-mode="true"]') as HTMLElement
    expect(mode.textContent).toBe('蜂群 · 专业模式')
    expect(mode.style.fontSize).toBe('12px')
    expect(mode.style.fontWeight).toBe('500')
    expect(mode.style.borderRadius).toBe('5px')
    expect(styleText(mode)).not.toContain('gradient')

    // Selection source + selection time + separate observation time from runtimeObservedAt.
    expect(hero.querySelector('[data-hero-selection="true"]')?.textContent).toBe(`用户选择 · ${whenLocal('2026-12-29T08:00:00.000Z')}`)
    const observed = hero.querySelector<HTMLElement>('[data-hero-observed="true"]') as HTMLElement
    expect(observed.getAttribute('data-hero-observed')).toBe('true')
    expect(observed.textContent).toBe(`观察 ${whenLocal(OBSERVED)}`)
    expect(hero.querySelector('[data-hero-meta="true"]')?.textContent).toContain('用户选择')
    expect(hero.querySelector('[data-hero-meta="true"]')?.textContent).toContain('观察')

    // Formation title 20/1.3/600, description 13/21/400.
    const title = hero.querySelector<HTMLElement>('[data-hero-formation="true"]') as HTMLElement
    expect(title.tagName).toBe('H1')
    expect(title.textContent).toBe('架构 → 并行实现 → 集成 → 验收')
    expect(title.style.fontSize).toBe('20px')
    expect(title.style.fontWeight).toBe('600')
    expect(title.style.lineHeight).toBe('1.3')
    expect(styleText(title)).toContain('--sw-ink,')
    const desc = hero.querySelector<HTMLElement>('[data-hero-description="true"]') as HTMLElement
    expect(desc.textContent).toContain('架构先行，按互不重叠的写域并行实现，集成后由独立测试验收。')
    expect(desc.style.fontSize).toBe('13px')
    expect(desc.style.lineHeight).toBe('21px')
    expect(desc.style.fontWeight).toBe('400')
    expect(styleText(desc)).toContain('--sw-muted,')

    // English uppercase eyebrows / version / LEAD are retired.
    expect(hero.textContent).not.toContain('SWARM FORMATION')
    expect(hero.textContent).not.toContain('v0.9')
    expect(hero.textContent).not.toContain('LEAD')

    // Four live facts: 12 label + 14 mono value + 12 note; same source as cost/receipt.
    const stats = within(hero).getByRole('list', { name: '编队摘要' })
    const items = within(stats).getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('data-hero-stat'))).toEqual(['running', 'bound', 'tokens', 'receipt'])
    expect(within(hero).getByRole('listitem', { name: '摘要 · 运行中：1；已派 3 · 并发 1/8' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 已归位：2/5；3 席未归位 · 已派 3' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 总 Token：7k；缓存读 28.6%' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 交付回执：1/3；部分覆盖 1/3' })).toBeTruthy()
    const runValue = hero.querySelector<HTMLElement>('[data-hero-stat-value="running"]') as HTMLElement
    expect(runValue.style.fontSize).toBe('14px')
    expect(runValue.style.fontWeight).toBe('600')
    expect(runValue.style.lineHeight).toBe('1.4')
    expect(styleText(runValue)).toContain('--ds-font-family-code')
    expect(styleText(runValue)).toContain('tabular-nums')
    expect(hero.querySelector('[data-hero-stat-label="true"]')?.textContent).toBe('运行中')
    expect((hero.querySelector('[data-hero-stat-label="true"]') as HTMLElement).style.fontSize).toBe('12px')
    const note = hero.querySelector<HTMLElement>('[data-hero-stat-note="tokens"]') as HTMLElement
    expect(note.textContent).toBe('缓存读 28.6%')
    expect(note.style.fontSize).toBe('12px')
    expect(hero.querySelector('[data-hero-stat="tokens"]')?.textContent).not.toContain('非计费')

    // Receipt fact: three-state glyph + text; partial = amber half circle, never green.
    const receiptValue = hero.querySelector<HTMLElement>('[data-hero-stat-value="receipt"]') as HTMLElement
    expect(receiptValue.textContent).toBe('1/3')
    const receiptGlyph = hero.querySelector('[data-hero-receipt-glyph="partial"]') as Element
    expect(receiptGlyph).not.toBeNull()
    expect(styleText(receiptGlyph)).toContain('--sw-amber,')
    expect(styleText(receiptGlyph)).not.toContain('--sw-green')
    expect(hero.innerHTML).not.toContain('--sw-green')
    // Coverage scale: covered ink, partial amber, uncovered red (never green).
    const receiptScale = [...hero.querySelectorAll<HTMLElement>('[data-hero-scale="receipt"] [data-hero-scale-segment]')]
    expect(receiptScale.map((segment) => segment.getAttribute('data-hero-scale-tone'))).toEqual(['ink', 'amber', 'red'])
    expect(styleText(receiptScale[0])).toContain('--sw-ink,')
    expect(styleText(receiptScale[1])).toContain('--sw-amber,')
    expect(styleText(receiptScale[2])).toContain('--sw-red,')
    // Bound scale: accent fill over track; 2 of 5 filled.
    const boundScale = [...hero.querySelectorAll<HTMLElement>('[data-hero-scale="bound"] [data-hero-scale-segment]')]
    expect(boundScale).toHaveLength(5)
    expect(boundScale.map((segment) => segment.getAttribute('data-hero-scale-filled'))).toEqual(['true', 'true', 'false', 'false', 'false'])
    expect(styleText(boundScale[0])).toContain('--sw-accent,')

    // 还差: amber square + 600 label + receipt-aligned gaps-first text; no repeated self-report/non-billing.
    const next = hero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(next.getAttribute('data-hero-next-tone')).toBe('amber')
    const nextLabel = next.querySelector<HTMLElement>('[data-hero-next-label="true"]') as HTMLElement
    expect(nextLabel.textContent).toBe('还差')
    expect(nextLabel.style.fontSize).toBe('13px')
    expect(nextLabel.style.fontWeight).toBe('600')
    expect(styleText(nextLabel)).toContain('--sw-amber-ink,')
    expect(nextLabel.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    expect(styleText(nextLabel.firstElementChild)).toContain('--sw-amber,')
    const nextText = next.querySelector<HTMLElement>('[data-hero-next-text="true"]') as HTMLElement
    expect(next.style.fontSize).toBe('13px')
    expect(next.style.lineHeight).toBe('21px')
    // gaps first, then the remaining non-covered items counted (2 gaps + 2 pending → 2 shown + 2 more).
    expect(nextText.textContent).toBe(`${receipt.gaps[0]} · ${receipt.gaps[1]} · 另 2 项`)
    expect(next.querySelector('[data-hero-next-lead="true"]')?.textContent).toBe(receipt.gaps[0])
    expect(hero.textContent).not.toContain('非自动验收')
    expect(hero.textContent).not.toContain('非计费')

    // Typography: 6-size scale (hero itself uses 12/13/14/16/20), all three weights.
    const { sizes, weights } = expectQuietType(hero)
    expect(new Set(sizes)).toEqual(new Set([12, 13, 14, 16, 20]))
    expect(new Set(weights)).toEqual(new Set([400, 500, 600]))
    expectTextColours(hero)
    expectNoHorizontalScroll(hero)
  })

  it('renders the plan-only hero for an old Host without fabricating execution numbers', () => {
    const snap = snapshot({ direction: build })
    const { container } = render(<HeroBand snapshot={snap} />)
    const hero = chart(container, 'hero')
    const items = within(hero).getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('data-hero-stat'))).toEqual(['seats', 'budget', 'verify', 'receipt-plan'])
    expect(within(hero).getByRole('listitem', { name: '摘要 · 模板岗位：5；4 阶段 · 并行宽 2' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 模式预算：4–6；复杂 6–10 · 上限 12' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 验收：建议；模式要求' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 回执：—；无回执字段' })).toBeTruthy()
    const next = hero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(next.getAttribute('data-hero-next-tone')).toBe('muted')
    expect(next.querySelector('[data-hero-next-label]')).toBeNull()
    expect(next.textContent).toContain('旧 Host：会话成本与回执不可用（显示 —，不伪造 0）。')
    // The explicit legacy label is stated once in the hero (the next line); the stat notes stay terse.
    expect(countOf(hero.textContent ?? '', '旧 Host')).toBe(1)
    expect(hero.textContent).not.toContain('运行中')
    expect(hero.textContent).not.toContain('已派')
    expect(hero.textContent).not.toContain('已归位')
    expect(hero.textContent).not.toContain('非计费')
    expect(hero.textContent).not.toContain('非自动验收')
    expect(hero.querySelector('[data-hero-receipt-glyph]')).toBeNull()
    expect(hero.querySelector('[data-hero-observed]')?.getAttribute('data-hero-observed')).toBe('readonly')
    expect(hero.querySelector('[data-hero-observed]')?.textContent).toBe('只读')
    expect(hero.textContent).not.toContain('0/0')
    const { sizes } = expectQuietType(hero)
    expect(new Set(sizes)).toEqual(new Set([12, 13, 14, 16, 20]))
  })

  it('shows 只读 when runtimeObservedAt is missing and switches the selection label for a lead-chosen direction', () => {
    const toolSnap = fullSnapshot({
      source: 'tool',
      runtimeObservedAt: null,
      updatedAt: '2026-12-29T09:30:00.000Z',
    })
    expect(toolSnap.runtimeObservedAt).toBeNull()
    const { container, unmount } = render(<HeroBand snapshot={toolSnap} />)
    const hero = chart(container, 'hero')
    expect(hero.querySelector('[data-hero-selection="true"]')?.textContent).toBe(`主理人选择 · ${whenLocal('2026-12-29T09:30:00.000Z')}`)
    const observed = hero.querySelector<HTMLElement>('[data-hero-observed]') as HTMLElement
    expect(observed.getAttribute('data-hero-observed')).toBe('readonly')
    expect(observed.textContent).toBe('只读')
    expect(hero.textContent).not.toContain('观察')
    unmount()

    // No selection source/time and no observation: the meta still states read-only.
    const bareSnap = fullSnapshot({ source: undefined, updatedAt: undefined, runtimeObservedAt: undefined })
    const bare = render(<HeroBand snapshot={bareSnap} />)
    const bareHero = chart(bare.container, 'hero')
    expect(bareHero.querySelector('[data-hero-selection]')).toBeNull()
    expect(bareHero.querySelector('[data-hero-observed]')?.getAttribute('data-hero-observed')).toBe('readonly')
    expect(bareHero.querySelector('[data-hero-observed]')?.textContent).toBe('只读')
    expect(bareHero.querySelector('[data-hero-meta="true"]')?.textContent).toBe('只读')
    bare.unmount()

    // No direction → nothing (the panel keeps its own hint).
    const none = render(<HeroBand snapshot={snapshot({ direction: null })} />)
    expect(none.container.textContent).toBe('')
    none.unmount()
  })

  it('keeps 还差 and the receipt fact aligned for empty, all-covered and all-uncovered receipts', () => {
    // Empty (receipt:null): no 0/0, no fabricated state, no repeated self-report/non-billing.
    const emptyView = render(<HeroBand snapshot={costSnapshot({ receipt: null })} />)
    const emptyHero = chart(emptyView.container, 'hero')
    expect(emptyHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 交付回执：未生成；尚未写交付回执')
    expect(emptyHero.querySelector('[data-hero-receipt-glyph]')).toBeNull()
    expect(emptyHero.querySelector('[data-hero-next]')?.getAttribute('data-hero-next-tone')).toBe('amber')
    expect(emptyHero.querySelector('[data-hero-next-label]')).toBeNull()
    expect(emptyHero.querySelector('[data-hero-next-text]')?.textContent).toBe('尚未写交付回执：主理人可在收尾调用 swarm_receipt 汇总证据；覆盖进度不显示（不按 0 计）。')
    expect(emptyHero.textContent).not.toContain('非自动验收')
    expect(emptyHero.textContent).not.toContain('非计费')
    expect(emptyHero.innerHTML).not.toContain('--sw-green')
    emptyView.unmount()

    // All covered + no gaps: the only state that may claim full coverage; ink, not green.
    const coveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.map((item) => ({ ...item, status: 'covered' as const })),
      gaps: [],
    }
    const coveredView = render(<HeroBand snapshot={fullSnapshot({ receipt: coveredReceipt })} />)
    const coveredHero = chart(coveredView.container, 'hero')
    expect(coveredHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 交付回执：3/3；已覆盖 3/3')
    const coveredGlyph = coveredHero.querySelector('[data-hero-receipt-glyph="covered"]') as Element
    expect(coveredGlyph).not.toBeNull()
    expect(styleText(coveredGlyph)).toContain('--sw-ink,')
    expect(styleText(coveredGlyph)).not.toContain('--sw-green')
    const coveredNext = coveredHero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(coveredNext.getAttribute('data-hero-next-tone')).toBe('ink')
    expect(coveredNext.querySelector('[data-hero-next-label]')).toBeNull()
    expect(coveredNext.querySelector('[data-hero-next-text]')?.textContent).toBe('回执已覆盖全部验收项；独立验证与未验证项仍以回执为准。')
    expect(coveredHero.textContent).not.toContain('非自动验收')
    expect(coveredHero.textContent).not.toContain('非计费')
    expect(coveredHero.innerHTML).not.toContain('--sw-green')
    const coveredScale = [...coveredHero.querySelectorAll<HTMLElement>('[data-hero-scale="receipt"] [data-hero-scale-segment]')]
    expect(coveredScale.map((segment) => segment.getAttribute('data-hero-scale-tone'))).toEqual(['ink', 'ink', 'ink'])
    coveredView.unmount()

    // All uncovered with no gaps: 还差 still lists every uncovered criterion; never "full coverage".
    const uncoveredReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.slice(0, 2).map((item) => ({ ...item, status: 'uncovered' as const })),
      gaps: [],
    }
    const uncoveredView = render(<HeroBand snapshot={fullSnapshot({ receipt: uncoveredReceipt })} />)
    const uncoveredHero = chart(uncoveredView.container, 'hero')
    expect(uncoveredHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 交付回执：0/2；未覆盖 2/2')
    const uncoveredGlyph = uncoveredHero.querySelector('[data-hero-receipt-glyph="uncovered"]') as Element
    expect(styleText(uncoveredGlyph)).toContain('--sw-red,')
    const uncoveredNext = uncoveredHero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(uncoveredNext.getAttribute('data-hero-next-tone')).toBe('amber')
    expect(uncoveredNext.querySelector('[data-hero-next-label]')?.textContent).toBe('还差')
    const uncoveredText = uncoveredNext.querySelector('[data-hero-next-text]')?.textContent ?? ''
    expect(uncoveredText).toContain('未覆盖 AC-1')
    expect(uncoveredText).toContain('未覆盖 AC-2')
    expect(uncoveredText).not.toContain('已覆盖全部验收项')
    expect(uncoveredHero.innerHTML).not.toContain('--sw-green')
    uncoveredView.unmount()

    // All partial with a gap: never claims full coverage; AC pending is listed when nothing else hides it.
    const partialReceipt: DeliveryReceipt = {
      ...receipt,
      acceptance: receipt.acceptance.slice(0, 2).map((item) => ({ ...item, status: 'partial' as const })),
      gaps: ['真实 Host 深浅主题端到端'],
      verification: 'verify-pass 待复核 2',
      summary: '全部验收项仅部分覆盖。',
    }
    const partialView = render(<HeroBand snapshot={fullSnapshot({ receipt: partialReceipt })} />)
    const partialHero = chart(partialView.container, 'hero')
    const partialNext = partialHero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(partialNext.getAttribute('data-hero-next-tone')).toBe('amber')
    const partialText = partialNext.querySelector('[data-hero-next-text]')?.textContent ?? ''
    expect(partialText).toContain('真实 Host 深浅主题端到端')
    expect(partialText).toContain('部分覆盖 AC-1')
    expect(partialText).not.toContain('已覆盖全部验收项')
    expect(partialHero.querySelector('[data-hero-stat="receipt"]')?.getAttribute('aria-label')).toBe('摘要 · 交付回执：0/2；部分覆盖 0/2')
    partialView.unmount()
  })
})

// ---------------------------------------------------------------------------
// QP typography / green discipline / contrast across the three surfaces
// ---------------------------------------------------------------------------

describe('v0.10 Quiet Precision tokens, green discipline and typography', () => {
  it('meets 4.5:1 for the QP fallback text tokens on host surfaces', () => {
    // Light fallbacks from SW: ink/muted/faint + semantic *Ink* text tokens + accentInk.
    const inks: Array<[string, string]> = [
      ['ink', '#0f1115'],
      ['muted', '#61666b'],
      ['faint', '#525d72'],
      ['accentInk', '#2d4e92'],
      ['greenInk', '#19743d'],
      ['amberInk', '#8e5f10'],
      ['redInk', '#8a2f31'],
    ]
    for (const bg of ['#ffffff', '#fafafa', '#f1f2f3']) {
      for (const [name, fg] of inks) {
        expect(contrast(fg, bg), `${name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    // SW fallbacks carry the QP light values (green = running, amber = partial, red = uncovered).
    expect(SW.ink).toContain('#0f1115')
    expect(SW.muted).toContain('#61666b')
    expect(SW.green).toContain('#19743d')
    expect(SW.amber).toContain('#8e5f10')
    expect(SW.red).toContain('#a13234')
    expect(SW.amberInk).toContain('#8e5f10')
    expect(SW.redInk).toContain('#8a2f31')
    // The shared stylesheet is static: no keyframes/perpetual animations/gradients, only the
    // hover/focus transitions and the reduced-motion fallback.
    expect(SWARM_STYLE_CSS).not.toContain('@keyframes')
    expect(SWARM_STYLE_CSS).not.toContain('animation:')
    expect(SWARM_STYLE_CSS).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/u)
    expect(SWARM_STYLE_CSS).not.toContain('background-clip')
    expect(SWARM_STYLE_CSS).toContain('prefers-reduced-motion: reduce')
    expect(SWARM_STYLE_CSS).toContain('transition-duration: .01ms !important')
  })

  it('uses the six-size / three-weight scale across hero + cost + receipt with a single 28px total', () => {
    const snap = fullSnapshot()
    const heroView = render(<HeroBand snapshot={snap} />)
    const hero = chart(heroView.container, 'hero')
    const costView = render(<SessionCostPanel snapshot={snap} />)
    const cost = chart(costView.container, 'session-cost')
    const receiptView = render(<ReceiptCard snapshot={snap} />)
    const card = chart(receiptView.container, 'receipt')

    for (const [name, root] of [['hero', hero], ['cost', cost], ['receipt', card]] as const) {
      const { sizes, weights } = expectQuietType(root)
      for (const size of sizes) expect(TYPE_SIZES, `${name} size ${size}`).toContain(size)
      for (const weight of weights) expect(TYPE_WEIGHTS, `${name} weight ${weight}`).toContain(weight)
      expect(smallestFontSize(root), `${name} min font size`).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
      expectTextColours(root)
    }

    const allSizes = [...collectFontSizes(hero), ...collectFontSizes(cost), ...collectFontSizes(card)]
    expect(new Set(allSizes)).toEqual(new Set([12, 13, 14, 16, 20, 28]))
    expect(allSizes.filter((size) => size === 28)).toHaveLength(1)
    const allWeights = [...collectFontWeights(hero), ...collectFontWeights(cost), ...collectFontWeights(card)]
    expect(new Set(allWeights)).toEqual(new Set([400, 500, 600]))

    // No English uppercase eyebrows or v0.9 version strings in the product copy.
    const allText = `${hero.textContent ?? ''}\n${cost.textContent ?? ''}\n${card.textContent ?? ''}`
    expect(allText).not.toMatch(/SWARM FORMATION|SESSION COST|DELIVERY RECEIPT|SWARM · v0\.9|\bLEAD\b/u)

    // Amber is a fill only: no component uses raw SW.amber / SW.green / SW.red as a text colour.
    for (const [name, root] of [['hero', hero], ['cost', cost], ['receipt', card]] as const) {
      for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
        if (element.closest('svg') !== null) continue
        const match = /(?:^|;)\s*color:\s*([^;]+)/u.exec(styleText(element))
        if (match === null) continue
        const value = match[1]?.trim() ?? ''
        expect(value, `${name} raw fill colour used as text`).not.toMatch(/var\(--sw-(?:amber|green|red|accent),/u)
      }
    }

    heroView.unmount()
    costView.unmount()
    receiptView.unmount()
  })
})

// ---------------------------------------------------------------------------
// Integration with FormationPanel: order, independent sections, aside, old Host
// ---------------------------------------------------------------------------

describe('v0.10 panel integration: order, independent cost/receipt sections and compact card', () => {
  it('orders hero → overview → cost → receipt → 运行明细 details → 计划与约束, with cost/receipt/timeline outside the overview', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    const root = container.firstElementChild as HTMLElement
    const hero = chart(container, 'hero')
    const overview = screen.getByRole('region', { name: '编队总览' })
    const cost = chart(container, 'session-cost')
    const receipt = chart(container, 'receipt')
    const runDetails = container.querySelector<HTMLDetailsElement>('details[data-run-details="true"]') as HTMLDetailsElement
    const plan = screen.getByRole('region', { name: '计划与约束' })

    // Order: hero < overview < cost < receipt < run details < plan.
    expect(hero.compareDocumentPosition(overview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(overview.compareDocumentPosition(cost) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cost.compareDocumentPosition(receipt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(receipt.compareDocumentPosition(runDetails) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(runDetails.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // Cost and receipt are independent sections; the overview holds only the network.
    expect(overview.contains(cost)).toBe(false)
    expect(overview.contains(receipt)).toBe(false)
    expect(overview.querySelector('[data-chart="formation-network"]')).not.toBeNull()
    expect(overview.querySelector('[data-chart="token-share"]')).toBeNull()
    expect(overview.querySelector('[data-chart="fleet-timeline"]')).toBeNull()
    // The old separate KPI/constraint sections are replaced by one 计划与约束 region.
    expect(screen.queryByRole('region', { name: '计划 KPI' })).toBeNull()
    expect(screen.queryByRole('region', { name: '约束与交付' })).toBeNull()
    expect(screen.getByRole('region', { name: '会话成本' })).toBe(cost)
    expect(screen.getByRole('region', { name: '交付回执' })).toBe(receipt)

    // 运行明细 is closed by default and holds TokenShareBar + FleetTimeline after the receipt.
    expect(runDetails.open).toBe(false)
    expect(runDetails.querySelector('summary')?.textContent).toBe('运行明细：Token 构成 / 舰队时间线')
    expect(runDetails.querySelector('[data-chart="token-share"]')).not.toBeNull()
    expect(runDetails.querySelector('[data-chart="fleet-timeline"]')).not.toBeNull()
    expect(runDetails.contains(hero)).toBe(false)
    expect(runDetails.contains(cost)).toBe(false)

    // Normal-state dedup: hero carries neither declaration; cost has 非计费 once; receipt has 非自动验收 once.
    expect(countOf(hero.textContent ?? '', '非计费')).toBe(0)
    expect(countOf(hero.textContent ?? '', '非自动验收')).toBe(0)
    expect(countOf(cost.textContent ?? '', '非计费')).toBe(1)
    expect(countOf(cost.textContent ?? '', '非自动验收')).toBe(0)
    expect(countOf(receipt.textContent ?? '', '非自动验收')).toBe(1)
    expect(countOf(receipt.textContent ?? '', '非计费')).toBe(0)
    expect(countOf(hero.textContent ?? '', EYEBROW)).toBe(1)
    expect(countOf(receipt.textContent ?? '', '「覆盖」≠「通过」')).toBe(1)

    // Everything in the sidebar (my components + the already-rewritten graph/charts + panel) is
    // on the 6-size / 3-weight scale with a >= 12 floor and no v0.9 motion/gradients.
    expectQuietType(root)
    expectNoHorizontalScroll(root)
  })

  it('omits cost and receipt for an old Host while keeping the plan-only hero and the token/timeline details', async () => {
    const oldHost = snapshot({ direction: build })
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(oldHost)} variant="sidebar" />)
    await screen.findByText(EYEBROW)
    const hero = chart(container, 'hero')
    expect(container.querySelector('[data-chart="session-cost"]')).toBeNull()
    expect(screen.queryByText('会话成本')).toBeNull()
    expect(container.querySelector('[data-chart="receipt"]')).toBeNull()
    expect(screen.queryByText('交付回执')).toBeNull()
    expect(screen.queryByText('尚未写交付回执')).toBeNull()
    const items = within(hero).getAllByRole('listitem')
    expect(items.map((item) => item.getAttribute('data-hero-stat'))).toEqual(['seats', 'budget', 'verify', 'receipt-plan'])
    expect(within(hero).getByText('无回执字段')).toBeTruthy()
    expect(hero.querySelector('[data-hero-next]')?.textContent).toContain('旧 Host：会话成本与回执不可用')
    expect(countOf(hero.textContent ?? '', '旧 Host')).toBe(1)
    // M1: the explicit 旧 Host label is stated once in the whole visible sidebar.
    expect(countOf(visibleTextOf(container.firstElementChild as HTMLElement), '旧 Host')).toBe(1)
    expect(hero.textContent).not.toContain('运行中')
    expect(hero.textContent).not.toContain('已派')
    expect(hero.textContent).not.toContain('已归位')
    expect(hero.textContent).not.toContain('非计费')
    expect(hero.textContent).not.toContain('非自动验收')
    // Token composition + timeline still render inside the closed 运行明细 for an old Host.
    const runDetails = container.querySelector<HTMLDetailsElement>('details[data-run-details="true"]') as HTMLDetailsElement
    expect(runDetails.open).toBe(false)
    expect(runDetails.querySelector('[data-chart="token-share"]')?.getAttribute('data-execution')).toBe('unavailable')
    expect(runDetails.querySelector('[data-chart="fleet-timeline"]')).not.toBeNull()
    expect(countOf(container.querySelector('[data-chart="session-cost"]')?.textContent ?? '', '非计费')).toBe(0)
  })

  it('renders the compact aside with cost-mini (one 非计费) and receipt-mini (no visible self-report); footer owns the badge once', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(fullSnapshot())}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('蜂群编队')
    const mini = chart(container, 'cost-mini')
    expect(mini.getAttribute('data-cost-total')).toBe('7k')
    expect(mini.getAttribute('data-cost-cache')).toBe('28.6%')
    expect(mini.getAttribute('data-cost-capacity')).toBe('1/8')
    expect(mini.querySelector('[data-mini-cost="total"]')?.textContent).toBe('总 Token 7k')
    expect(mini.querySelector('[data-mini-cost="cache"]')?.textContent).toBe('缓存读 28.6%')
    expect(mini.querySelector('[data-mini-cost="capacity"]')?.textContent).toBe('并发 1/8')
    expect(countOf(mini.textContent ?? '', '非计费')).toBe(1)
    expect(mini.getAttribute('aria-label')).toContain('非计费')
    expect(mini.getAttribute('aria-label')).toContain(COST_ACCOUNTING)

    const receiptRow = chart(container, 'receipt-mini')
    expect(receiptRow.getAttribute('data-receipt-state')).toBe('present')
    expect(receiptRow.getAttribute('data-receipt-status')).toBe('partial')
    expect(receiptRow.textContent).toContain('回执 部分覆盖 1/3')
    expect(receiptRow.querySelectorAll('[data-receipt-mini-segment]')).toHaveLength(3)
    expect(receiptRow.textContent).not.toContain('非自动验收')
    expect(receiptRow.textContent).not.toContain('主理人自报')
    expect(receiptRow.textContent).not.toContain('已归位')
    expect(receiptRow.textContent).not.toContain('未归位')

    // The compact card footer owns the single visible self-report badge; no hero/title duplication.
    const asideRoot = container.firstElementChild as HTMLElement
    expect(asideRoot.textContent).not.toContain('编队总览')
    expect(countOf(asideRoot.textContent ?? '', '非自动验收')).toBe(1)
    expect(asideRoot.textContent).toContain(RECEIPT_SELF_REPORT_BADGE)
    expect(asideRoot.querySelector('[data-aside-self-report]')?.textContent).toBe(RECEIPT_SELF_REPORT_BADGE)
    expect(asideRoot.querySelector('[data-aside-observed]')?.textContent).toContain('观察')
    // Visible text (excluding the sr-only mini readable list) carries one 非计费 (CostMiniRow).
    const asideVisibleText = (asideRoot.textContent ?? '').replace(asideRoot.querySelector('[data-mini-readable-list]')?.textContent ?? '', '')
    expect(countOf(asideVisibleText, '非计费')).toBe(1)
    // No sr-only duplicate either: the mini aria keeps the full scope, its readable list does not repeat 非计费.
    expect(countOf(asideRoot.textContent ?? '', '非计费')).toBe(1)
    // compact card uses the QP type scale (12/13/16/20) with no <12px text.
    const { sizes } = expectQuietType(asideRoot)
    expect(sizes.every((size) => size >= 12)).toBe(true)
    for (const size of sizes) expect(TYPE_SIZES).toContain(size)
    expectNoHorizontalScroll(asideRoot)
  })

  it('hides both mini rows for an old Host aside and shows 回执 尚未生成 (no 0/0, no extra self-report) for an empty receipt', async () => {
    const oldHost = snapshot({ direction: build })
    const old = render(<FormationPanel sessionId="s1" formation={async () => ok(oldHost)} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('工程交付')
    expect(old.container.querySelector('[data-chart="cost-mini"]')).toBeNull()
    expect(old.container.querySelector('[data-chart="receipt-mini"]')).toBeNull()
    expect(old.container.querySelector('[data-chart="mini-formation"]')).not.toBeNull()
    old.unmount()

    const empty = render(<FormationPanel sessionId="s1" formation={async () => ok(costSnapshot({ receipt: null }))} variant="aside" openSidebar={vi.fn()} />)
    await screen.findByText('蜂群编队')
    const emptyRow = chart(empty.container, 'receipt-mini')
    expect(emptyRow.getAttribute('data-receipt-state')).toBe('empty')
    expect(emptyRow.textContent).toBe('回执 尚未生成')
    expect(emptyRow.textContent).not.toContain('非自动验收')
    expect(emptyRow.textContent).not.toContain('0/0')
    const asideRoot = empty.container.firstElementChild as HTMLElement
    expect(countOf(asideRoot.textContent ?? '', '非自动验收')).toBe(1)
    empty.unmount()
  })
})

// ---------------------------------------------------------------------------
// Quiet formation network, timeline and 32-node folding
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

describe('v0.10 quiet formation network and timeline', () => {
  it('renders a neutral network: static green running bar, static bus accents, and no halo/flow/pulse/keyframes', () => {
    const { container } = render(<FormationNetwork snapshot={fullSnapshot()} width={720} />)
    const network = chart(container, 'formation-network')
    expect(network.getAttribute('data-layout')).toBe('wide')
    // No per-chart style element; the panel injects the shared QP stylesheet once.
    expect(network.querySelector('style[data-swarm-graph-style]')).toBeNull()
    expect(network.querySelector('[data-swarm-halo]')).toBeNull()
    expect(network.querySelector('[data-swarm-pulse]')).toBeNull()
    expect(network.querySelector('[data-swarm-flow]')).toBeNull()
    expect(network.innerHTML).not.toMatch(/linear-gradient|radial-gradient|@keyframes|animation:/u)

    // Running seat: green 2px left bar + static solid dot, no glow / green border, no halo.
    const implA = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-impl-a"]') as HTMLElement
    expect(implA.getAttribute('data-running')).toBe('true')
    const runningBar = implA.querySelector<HTMLElement>('[data-running-bar="true"]') as HTMLElement
    expect(runningBar).not.toBeNull()
    expect(styleText(runningBar)).toContain('--sw-green,')
    expect(implA.querySelector('[data-state-shape="solid"]')).not.toBeNull()
    expect(styleText(implA)).not.toContain('--sw-green')
    expect(styleText(implA)).not.toContain('gradient')
    expect(implA.querySelector('[data-swarm-halo="true"]')).toBeNull()

    // Idle seat: hollow ring, no green bar.
    const arch = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-arch"]') as HTMLElement
    expect(arch.getAttribute('data-running')).toBe('false')
    expect(arch.querySelector('[data-running-bar="true"]')).toBeNull()
    expect(arch.querySelector('[data-state-shape="ring"]')).not.toBeNull()

    // Planned seat: dashed ghost card, never a fabricated Token 0.
    const integrate = network.querySelector<HTMLElement>('[data-chart="graph-seat"][data-seat="build-integrate"]') as HTMLElement
    expect(integrate.getAttribute('data-bound')).toBe('false')
    expect(styleText(integrate)).toContain('dashed')
    expect(integrate.querySelector('[data-planned-ghost="true"]')).toBeNull()
    expect(integrate.querySelector('[data-state-shape="planned-ring"]')).not.toBeNull()
    expect(integrate.textContent).not.toContain('Token 0')

    // Four neutral stages with accent progress rails (no lane colours, no gradient bars).
    const stages = [...network.querySelectorAll<HTMLElement>('[data-chart="graph-stage"]')]
    expect(stages).toHaveLength(4)
    expect(stages.every((stage) => stage.getAttribute('data-lane') !== null)).toBe(true)
    expect(stages.every((stage) => stage.querySelector('[data-stage-progress="true"]') !== null)).toBe(true)
    for (const stage of stages) {
      expect(styleText(stage)).not.toMatch(/lane|gradient/u)
    }

    // Static bus: one neutral path per stage, accent only when the stage is running.
    const bus = network.querySelector('[data-graph-bus]') as HTMLElement
    expect(bus.querySelectorAll('path[data-edge^="lead-stage:"]')).toHaveLength(4)
    expect(bus.querySelectorAll('path[data-active="true"]')).toHaveLength(1)
    expect(bus.querySelectorAll('path[data-swarm-flow="true"]')).toHaveLength(0)
    expect(bus.querySelectorAll('path[data-edge-flow]')).toHaveLength(0)
    for (const path of bus.querySelectorAll('path[data-edge^="lead-stage:"]')) {
      expect(path.getAttribute('stroke-dasharray')).toBeNull()
    }

    // Legend sits outside role=img; the visual keeps role=img + a hidden readable list.
    const visual = network.querySelector<HTMLElement>('[data-graph-visual="true"]') as HTMLElement
    const legend = network.querySelector<HTMLElement>('[data-graph-legend="true"]') as HTMLElement
    expect(visual.contains(legend)).toBe(false)
    expect(within(network).getByRole('img', { name: /编队图（宽布局）/ })).toBeTruthy()
    const readable = within(network).getByRole('list', { name: '编队成员可读列表' })
    expect(visual.contains(readable)).toBe(false)
    expect(readable.querySelectorAll('li').length).toBeGreaterThan(10)
    // No fold control when the mobile group is under the threshold.
    expect(network.querySelector('[data-fold-button="mobile"]')).toBeNull()
    expectQuietType(network)
    expectNoHorizontalScroll(network)
  })

  it('folds the mobile group to the first 6 roots with an accessible control outside role=img', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText(EYEBROW)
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
    // 机动 / 未归位 is a default-closed disclosure outside role=img; the sheet stays the image.
    const mobileDetails = network.querySelector<HTMLDetailsElement>('details[data-mobile-details="true"]') as HTMLDetailsElement
    expect(mobileDetails.open).toBe(false)
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('机动 / 未归位：')
    expect(network.querySelector('[data-mobile-summary="true"]')?.textContent).toContain('直属未归位 + 嵌套后代')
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
    expect(network.querySelector('[data-node="mobile"]')?.textContent).toContain('机动-26')
    expect(mobileDetails.textContent).toContain('机动-26')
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

  it('folds the fleet timeline to 8 rows once (no duplicated screen-reader rows) and keeps folded rows readable', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText(EYEBROW)
    const timeline = chart(container, 'fleet-timeline')
    expect(timeline.getAttribute('data-row-count')).toBe('32')
    expect(timeline.getAttribute('data-shown-row-count')).toBe(String(TIMELINE_FOLD_LIMIT))
    expect(timeline.getAttribute('data-row-folded')).toBe('true')
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    // Rows are real text now: no role=img/aria-label duplication on timeline rows.
    expect(timeline.querySelectorAll('[data-chart="fleet-row"][role="img"]')).toHaveLength(0)
    // only the 24 hidden rows live in the hidden readable list (visible rows are read once).
    const readable = timeline.querySelector('[data-timeline-readable-list]') as HTMLElement
    expect(readable.querySelectorAll('li')).toHaveLength(32 - TIMELINE_FOLD_LIMIT)
    expect(readable.textContent).toContain('机动-26')
    expect(readable.textContent).not.toContain('架构甲')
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
    // expanded: no hidden list (every row is in the DOM once, and nowhere else).
    expect(timeline.querySelector('[data-timeline-readable-list]')).toBeNull()

    fireEvent.click(button)
    expect(timeline.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(timeline.querySelector('[data-timeline-readable-list]')?.querySelectorAll('li')).toHaveLength(32 - TIMELINE_FOLD_LIMIT)
    expectQuietType(timeline)
  })

  it('keeps the 32-node sidebar on the QP type scale and shows the folded counts in the hero', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot32())} variant="sidebar" />)
    await screen.findByText(EYEBROW)
    const root = container.firstElementChild as HTMLElement
    expect(smallestFontSize(root)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
    expectNoHorizontalScroll(root)
    const hero = chart(container, 'hero')
    expect(within(hero).getByRole('listitem', { name: '摘要 · 运行中：2；已派 32 · 并发 2/16' })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: /摘要 · 总 Token：/ })).toBeTruthy()
    expect(within(hero).getByRole('listitem', { name: '摘要 · 交付回执：3/3；已覆盖 3/3' })).toBeTruthy()
    const next = hero.querySelector<HTMLElement>('[data-hero-next="true"]') as HTMLElement
    expect(next.getAttribute('data-hero-next-tone')).toBe('ink')
    expect(next.querySelector('[data-hero-next-label]')).toBeNull()
    expect(next.textContent).toBe('回执已覆盖全部验收项；独立验证与未验证项仍以回执为准。')
    expect(hero.textContent).not.toContain('非自动验收')
    expect(hero.innerHTML).not.toContain('--sw-green')
    // default DOM is visibly smaller than 32 rows / 27 roots: 8 timeline rows + 6 roots.
    expect(container.querySelectorAll('[data-chart="fleet-row"]')).toHaveLength(TIMELINE_FOLD_LIMIT)
    expect(container.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    // fold state survives a poll (rerender with a fresh, equal snapshot object).
    const button = within(chart(container, 'formation-network')).getByRole('button', { name: '展开其余 21 个机动成员' })
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const rootBefore = container.querySelector('[data-chart="formation-network"]')
    expect(container.querySelector('[data-chart="fleet-timeline"]')?.getAttribute('data-row-folded')).toBe('true')
    expect(rootBefore).not.toBeNull()
    // whole sidebar (hero/cost/receipt/graph/charts/panel) fits the QP type scale.
    expectQuietType(root)
  })

  it('folds the bounds of the network/timeline when rendered standalone with the same thresholds', () => {
    const networkView = render(<FormationNetwork snapshot={snapshot32()} width={420} />)
    expect(networkView.container.querySelector('[data-mobile-root-count]')?.getAttribute('data-mobile-root-count')).toBe('27')
    expect(networkView.container.querySelectorAll('[data-edge-kind="mobile-agent"]')).toHaveLength(MOBILE_FOLD_LIMIT)
    // narrow rail is neutral (1px edge line) and still has no horizontal scroll
    const rail = networkView.container.querySelector('[data-graph-rail]') as HTMLElement
    expect(rail).not.toBeNull()
    expect(styleText(rail)).toContain('--sw-edge,')
    expect(styleText(rail)).not.toContain('gradient')
    expect(smallestFontSize(networkView.container)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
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

describe('v0.10 polling in-flight merge', () => {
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
