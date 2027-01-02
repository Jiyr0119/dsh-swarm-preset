import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import {
  AccessMixChart,
  BudgetRulerChart,
  ConstraintOverview,
  GateRail,
  ModelMixChart,
  StageFlow,
  VerificationMeter,
} from '../../src/client/PlanCharts'
import { MIN_FONT_SIZE } from '../../src/client/tokens'
import { TYPE_SIZES, TYPE_WEIGHTS } from '../../src/client/typography'
import {
  accessMix,
  accessMixAriaLabel,
  accessMixLegend,
  budgetRulerModel,
  chooseStageFlowLayout,
  constraintOverviewModel,
  estimateTextWidth,
  gateRailModel,
  GATE_NOTE,
  modelMix,
  modelMixAriaLabel,
  modelMixLegend,
  parallelWidth,
  plannedSeats,
  slotsOf,
  stageFlowAriaLabel,
  stageFlowLayout,
  STAGE_FLOW_FALLBACK_WIDTH,
  verificationLevel,
  verificationMeterLabel,
  wrapSvgText,
} from '../../src/client/planModel'
import { loadDirections, loadModes } from '../../src/host/data'
import type { DirectionSpec, ModeSpec, SeatAssignment } from '../../src/shared'

const directions = loadDirections()
const modes = loadModes()
const directionOf = (id: string): DirectionSpec => {
  const found = directions.find((direction) => direction.id === id)
  if (found === undefined) throw new Error(`missing direction ${id}`)
  return found
}
const build = directionOf('build')
const review = directionOf('review')
const research = directionOf('research')

const MODE_STANDARD: ModeSpec = {
  id: 'swarm',
  name: '蜂群模式',
  description: '日常默认。',
  order: 10,
  verification: 'recommended',
  budget: { direct: 0, default: [4, 6], complex: [6, 10], max: 12 },
}
/** Synthetic optional-verification mode: the shipped presets are only standard / pro. */
const MODE_OPTIONAL: ModeSpec = {
  id: 'legacy-optional',
  name: '可选验收模式',
  description: '可选验收。',
  order: 8,
  verification: 'optional',
  budget: { direct: 0, default: [0, 2], complex: [2, 4], max: 4 },
}
const MODE_PRO: ModeSpec = {
  id: 'swarm-pro',
  name: '蜂群 · 专业模式',
  description: '专业。',
  order: 12,
  verification: 'required',
  budget: { direct: 0, default: [6, 8], complex: [8, 12], max: 16 },
}

function seatOf(direction: DirectionSpec, roleName: string): string {
  const role = direction.stages.flatMap((stage) => stage.roles).find((item) => item.name === roleName)
  if (role?.id === undefined) throw new Error(`missing seat id for ${roleName}`)
  return role.id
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

const CJK = /[\u3400-\u9fff]/u
const ALLOWED_RADII = new Set(['2px', '4px', '5px', '8px', '12px', '50%'])
// Semantic bands 1.15 / 1.3 / 1.4 / 1.45 / 1.5 / 1.6, the glyph 1, and body 13/21px.
const LINE_HEIGHT_BANDS = new Set(['1', '1.15', '1.3', '1.4', '1.45', '1.5', '1.6', '21px'])

function parsePixel(value: string | null | undefined): number | null {
  if (value === null || value === undefined || !value.endsWith('px')) return null
  const size = Number.parseFloat(value)
  return Number.isFinite(size) ? size : null
}

/** Every typed size in the render: SVG `font-size` attributes plus inline `style.fontSize`. */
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

/**
 * Typography guard: every rendered size is one of the six TYPE tiers (≥12, never 11),
 * every weight is 400/500/600, and the set is non-empty so a token/class refactor can
 * never make the floor pass silently.
 */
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

/** No gradients, shadows, patterns, filters, animations or 999px text pills. */
function assertQpDecoration(root: HTMLElement): void {
  const html = root.innerHTML
  expect(html).not.toMatch(/gradient\(/i)
  expect(html).not.toMatch(/box-shadow|boxShadow|text-shadow|drop-shadow/i)
  expect(html).not.toMatch(/@keyframes|animation:/i)
  expect(html).not.toMatch(/url\(#/i)
  expect(root.querySelector('linearGradient, radialGradient, pattern, filter')).toBeNull()
  for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
    const radius = element.style.borderRadius
    expect(radius).not.toBe('999px')
    if (radius !== '') expect(ALLOWED_RADII, `border-radius ${radius}`).toContain(radius)
    expect(element.style.letterSpacing === '' || element.style.letterSpacing === 'normal').toBe(true)
    const lineHeight = element.style.lineHeight
    if (lineHeight !== '' && lineHeight !== 'normal') expect(LINE_HEIGHT_BANDS, `line-height ${lineHeight}`).toContain(lineHeight)
  }
  // SVG fills/strokes come from COLORS tokens only (or none) — never raw hex/rgb.
  for (const shape of root.querySelectorAll('svg [fill], svg [stroke]')) {
    for (const attribute of ['fill', 'stroke'] as const) {
      const value = shape.getAttribute(attribute)
      if (value === null) continue
      expect(value, `${attribute} on ${shape.tagName}`).toMatch(/^(none|transparent|inherit|var\(|color-mix\(|currentColor)/)
    }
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

function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX).not.toBe('auto')
    expect(element.style.overflowX).not.toBe('scroll')
  }
}

describe('stage flow layout (pure)', () => {
  it('lays out the build plan wide at 440: 4 stage columns, 5 nodes, fan-out / merge / direct links', () => {
    const layout = stageFlowLayout(build, [], 440)
    expect(layout).not.toBeNull()
    if (layout === null) return
    expect(layout.layout).toBe('wide')
    expect(layout.width).toBe(440)
    expect(layout.height).toBeGreaterThan(0)
    expect(layout.stages).toHaveLength(4)
    expect(layout.nodes).toHaveLength(5)
    expect(layout.rails).toHaveLength(0)
    expect(layout.stages.map((stage) => stage.number)).toEqual(['01', '02', '03', '04'])
    expect(layout.stages.map((stage) => stage.parallel)).toEqual([1, 2, 1, 1])
    expect(layout.stages.map((stage) => stage.accessSummary)).toEqual(['只读', '写域', '写域', '只读'])
    expect(layout.connectors.map((connector) => connector.kind)).toEqual(['fanOut', 'merge', 'direct'])
    expect(layout.connectors.map((connector) => connector.label)).toEqual([
      '扇出（1→2）',
      '汇流（2→1）',
      '直连（1→1）',
    ])
    for (const connector of layout.connectors) {
      expect(connector.paths.length).toBeGreaterThan(0)
      expect(connector.arrows.length).toBe(connector.toCount)
    }
    // every node is inside the viewBox and has geometry from its wrapped text
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(layout.width + 0.01)
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height + 0.01)
      expect(node.height).toBeGreaterThan(60)
      for (const run of node.runs) {
        expect(run.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
        expect(TYPE_SIZES, `run font size ${run.fontSize}`).toContain(run.fontSize)
        expect(TYPE_WEIGHTS, `run font weight ${run.fontWeight}`).toContain(run.fontWeight)
        expect(run.top).toBeGreaterThanOrEqual(node.y)
        expect(run.top + run.fontSize).toBeLessThanOrEqual(node.y + node.height + 0.01)
        expect(run.x + estimateTextWidth(run.text, run.fontSize, run.mono === true)).toBeLessThanOrEqual(node.x + node.width + 0.5)
      }
      if (node.sourceBox !== null) {
        expect(node.sourceBox.x).toBeGreaterThanOrEqual(node.x)
        expect(node.sourceBox.x + node.sourceBox.width).toBeLessThanOrEqual(node.x + node.width + 0.01)
        expect(node.sourceBox.y + node.sourceBox.height).toBeLessThanOrEqual(node.y + node.height + 0.01)
      }
    }
    const byId = new Map(layout.nodes.filter((node) => node.seatId !== undefined).map((node) => [node.seatId as string, node]))
    expect(byId.get(seatOf(build, '架构 / 接口'))?.accessKind).toBe('read')
    expect(byId.get(seatOf(build, '架构 / 接口'))?.lines.access).toEqual(['R 只读'])
    expect(byId.get(seatOf(build, '实现 A'))?.lines.access).toEqual(['W backend/**'])
    expect(byId.get(seatOf(build, '实现 A'))?.accessKind).toBe('write')
    expect(byId.get(seatOf(build, '实现 B'))?.lines.access).toEqual(['W frontend/**'])
    expect(byId.get(seatOf(build, '集成与构建'))?.lines.access).toEqual(['W 集成 /', '构建产物'])
    expect(byId.get(seatOf(build, '集成与构建'))?.lines.seatId).toEqual(['build-', 'integrate'])
    // wrapping a node makes it taller; no node is clipped
    expect((byId.get(seatOf(build, '集成与构建'))?.height ?? 0)).toBeGreaterThan(byId.get(seatOf(build, '架构 / 接口'))?.height ?? 0)
    for (const node of layout.nodes) {
      expect(node.lines.binding).toEqual(['未归位'])
      expect(node.bound).toBe(false)
      expect(node.lines.source).toBeNull()
    }
  })

  it('lays out a narrow vertical rail at 352 with wrapped node cards and branch/merge paths', () => {
    const layout = stageFlowLayout(build, [], 352)
    expect(layout).not.toBeNull()
    if (layout === null) return
    expect(layout.layout).toBe('narrow')
    expect(layout.width).toBe(352)
    expect(layout.stages).toHaveLength(4)
    expect(layout.nodes).toHaveLength(5)
    expect(layout.rails).toHaveLength(3)
    expect(layout.connectors.map((connector) => connector.kind)).toEqual(['fanOut', 'merge', 'direct'])
    expect(layout.connectors.every((connector) => connector.bus === null)).toBe(true)
    expect(layout.stages.every((stage) => stage.column === null && stage.band !== null && stage.dot !== null)).toBe(true)
    for (const node of layout.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(352 + 0.01)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.y + node.height).toBeLessThanOrEqual(layout.height + 0.01)
      for (const run of node.runs) {
        expect(run.top + run.fontSize).toBeLessThanOrEqual(node.y + node.height + 0.01)
        expect(run.x + estimateTextWidth(run.text, run.fontSize, run.mono === true)).toBeLessThanOrEqual(node.x + node.width + 0.5)
      }
    }
    // stage 02's two roles sit side by side in the 2-column grid
    const implA = layout.nodes.find((node) => node.seatId === seatOf(build, '实现 A'))
    const implB = layout.nodes.find((node) => node.seatId === seatOf(build, '实现 B'))
    expect(implA?.y).toBe(implB?.y)
    expect(implA?.x).not.toBe(implB?.x)
    // every connector path stays inside the canvas
    for (const connector of layout.connectors) {
      for (const path of connector.paths) {
        const numbers = path.match(/-?\d+(?:\.\d+)?/gu)?.map(Number) ?? []
        for (const value of numbers) {
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeLessThanOrEqual(Math.max(352, layout.height) + 0.01)
        }
      }
    }
    // header bands sit above their first node and the rail dots are aligned
    for (const stage of layout.stages) {
      const stageNodes = layout.nodes.filter((node) => node.stageIndex === stage.index)
      if (stageNodes.length > 0 && stage.band !== null) {
        expect(stageNodes.every((node) => node.y > stage.band!.y + stage.band!.height)).toBe(true)
      }
    }
    const railXs = new Set(layout.rails.map((rail) => rail.x))
    expect(railXs.size).toBe(1)
    expect(layout.stages.every((stage) => stage.dot?.cx === [...railXs][0])).toBe(true)
  })

  it('chooses wide only for ≥400px, ≤4 stages and ≤3 roles per stage; empty plans return null', () => {
    expect(chooseStageFlowLayout(build, 399)).toBe('narrow')
    expect(chooseStageFlowLayout(build, 400)).toBe('wide')
    expect(chooseStageFlowLayout(build, 352)).toBe('narrow')
    expect(chooseStageFlowLayout(build, Number.NaN)).toBe('wide') // fallback 440
    expect(STAGE_FLOW_FALLBACK_WIDTH).toBe(440)

    // five stages force the narrow rail even at a wide width
    const fiveStages: DirectionSpec = {
      ...build,
      stages: [...build.stages, { name: '复盘', roles: [{ id: 'extra-review', name: '复盘', model: '主模型', effort: 'low', write: '只读' }] }],
    }
    const fiveLayout = stageFlowLayout(fiveStages, [], 440)
    expect(fiveLayout?.layout).toBe('narrow')
    expect(chooseStageFlowLayout(fiveStages, 800)).toBe('narrow')

    // four roles in one stage force the narrow rail as well
    const fourRoles: DirectionSpec = {
      ...build,
      stages: [{
        name: '宽阶段',
        roles: ['a', 'b', 'c', 'd'].map((suffix) => ({ id: `wide-${suffix}`, name: `席位 ${suffix}`, model: '主模型', effort: 'low', write: '只读' })),
      }],
    }
    expect(chooseStageFlowLayout(fourRoles, 800)).toBe('narrow')
    const fourLayout = stageFlowLayout(fourRoles, [], 440)
    expect(fourLayout?.layout).toBe('narrow')
    expect(fourLayout?.nodes).toHaveLength(4)

    // a 5-role stage at 440 wraps into 2 columns × 3 rows without horizontal overflow
    const fiveRoles: DirectionSpec = {
      ...build,
      stages: [{
        name: '五席阶段',
        roles: ['a', 'b', 'c', 'd', 'e'].map((suffix) => ({ id: `five-${suffix}`, name: `岗位 ${suffix}`, model: '主模型', effort: 'low', write: '只读' })),
      }],
    }
    const fiveNodeLayout = stageFlowLayout(fiveRoles, [], 352)
    expect(fiveNodeLayout?.layout).toBe('narrow')
    expect(fiveNodeLayout?.nodes).toHaveLength(5)
    for (const node of fiveNodeLayout?.nodes ?? []) expect(node.x + node.width).toBeLessThanOrEqual(352.01)
    // rows: 2 + 2 + 1
    expect(new Set(fiveNodeLayout?.nodes.map((node) => node.y)).size).toBe(3)

    expect(stageFlowLayout({ ...build, stages: [] }, [], 440)).toBeNull()
  })

  it('renders bound seats with agent name, source chip and an aria label that spells out every link', () => {
    const assignments: SeatAssignment[] = [
      bind(seatOf(build, '实现 A'), '实现甲', 'name'),
      bind(seatOf(build, '实现 B'), '实现乙', 'tool'),
      // unmatched seat ids and names must never reach the layout
      bind('review-logic', '漏出名字', 'name'),
    ]
    const layout = stageFlowLayout(build, assignments, 440)
    expect(layout).not.toBeNull()
    if (layout === null) return
    const implA = layout.nodes.find((node) => node.seatId === seatOf(build, '实现 A'))
    const implB = layout.nodes.find((node) => node.seatId === seatOf(build, '实现 B'))
    expect(implA?.bound).toBe(true)
    expect(implA?.agentName).toBe('实现甲')
    expect(implA?.sourceLabel).toBe('命名归位')
    expect(implA?.lines.binding).toEqual(['已归位 · 实现甲'])
    expect(implA?.lines.source).toBe('命名归位')
    expect(implA?.sourceBox).not.toBeNull()
    expect(implB?.lines.binding).toEqual(['已归位 · 实现乙'])
    expect(implB?.lines.source).toBe('登记归位')
    expect(layout.nodes.filter((node) => node.bound)).toHaveLength(2)
    expect(layout.nodes.filter((node) => node.lines.binding[0] === '未归位')).toHaveLength(3)

    const label = layout.label
    expect(label).toBe(stageFlowAriaLabel(build, assignments, 'wide'))
    expect(label).toContain('阶段流（宽布局）：共 4 阶段 5 席')
    expect(label).toContain('02 实现（并行宽 2，写域）：实现 A（席位 build-impl-a，W backend/**，已归位 · 实现甲，命名归位）、实现 B（席位 build-impl-b，W frontend/**，已归位 · 实现乙，登记归位）')
    expect(label).toContain('03 集成（并行宽 1，写域）：集成与构建（席位 build-integrate，W 集成 / 构建产物，未归位）')
    expect(label).toContain('阶段连接：01→02 扇出（1→2）；02→03 汇流（2→1）；03→04 直连（1→1）')
    expect(label).not.toContain('漏出名字')
    expect(label).not.toContain('构建通过')
    // nodes are tall enough for the wrapped binding/source
    for (const node of layout.nodes.filter((entry) => entry.bound)) {
      for (const run of node.runs) {
        expect(run.top + run.fontSize).toBeLessThanOrEqual(node.y + node.height + 0.01)
      }
    }
  })

  it('keeps the 12px binding single-line at 440 and wraps it inside the node at the 400px wide threshold', () => {
    const assignments = [bind(seatOf(build, '实现 A'), '实现甲', 'name')]
    const wide = stageFlowLayout(build, assignments, 440)
    const wideImplA = wide?.nodes.find((node) => node.seatId === seatOf(build, '实现 A'))
    expect(wideImplA?.lines.binding).toEqual(['已归位 · 实现甲'])
    // Widened node: 98.5px outer / 88.5px inner at 440 so the 86.4px 12px label fits.
    expect(wideImplA?.width).toBeGreaterThan(95)
    expect(wideImplA?.sourceBox?.height).toBe(18)

    const edge = stageFlowLayout(build, assignments, 400)
    expect(edge?.layout).toBe('wide')
    if (edge === null) return
    const implA = edge.nodes.find((node) => node.seatId === seatOf(build, '实现 A'))
    expect(implA?.lines.binding).toEqual(['已归位 ·', '实现甲'])
    expect(implA?.height).toBeGreaterThan(wideImplA?.height ?? 0)
    for (const node of edge.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(edge.width + 0.01)
      expect(node.y + node.height).toBeLessThanOrEqual(edge.height + 0.01)
      for (const run of node.runs) {
        expect(run.fontSize).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
        expect(TYPE_SIZES).toContain(run.fontSize)
        expect(TYPE_WEIGHTS).toContain(run.fontWeight)
        expect(run.top).toBeGreaterThanOrEqual(node.y)
        expect(run.top + run.fontSize).toBeLessThanOrEqual(node.y + node.height + 0.01)
        expect(run.x + estimateTextWidth(run.text, run.fontSize, run.mono === true)).toBeLessThanOrEqual(node.x + node.width + 0.5)
      }
      if (node.sourceBox !== null) {
        expect(node.sourceBox.x + node.sourceBox.width).toBeLessThanOrEqual(node.x + node.width + 0.01)
        expect(node.sourceBox.y + node.sourceBox.height).toBeLessThanOrEqual(node.y + node.height + 0.01)
      }
    }
  })

  it('derives the direct 2→2 link for research and the 3→1 merge for review', () => {
    const researchLayout = stageFlowLayout(research, [], 440)
    expect(researchLayout?.layout).toBe('wide')
    expect(researchLayout?.connectors.map((connector) => connector.kind)).toEqual(['direct', 'merge'])
    expect(researchLayout?.connectors[0]?.label).toBe('直连（同宽逐席对连，2→2）')
    expect(researchLayout?.connectors[1]?.label).toBe('汇流（2→1）')
    expect(researchLayout?.nodes).toHaveLength(5)

    const reviewLayout = stageFlowLayout(review, [], 440)
    expect(reviewLayout?.layout).toBe('wide')
    expect(reviewLayout?.connectors.map((connector) => connector.kind)).toEqual(['merge', 'direct'])
    expect(reviewLayout?.connectors[0]?.label).toBe('汇流（3→1）')
    expect(reviewLayout?.stages[0]?.parallel).toBe(3)
    expect(reviewLayout?.nodes.every((node) => node.accessKind === 'read')).toBe(true)
    expect(reviewLayout?.nodes.every((node) => node.lines.access[0] === 'R 只读')).toBe(true)
  })
})

describe('wrapSvgText / estimateTextWidth', () => {
  it('returns a fitting line verbatim and wraps long text without losing content', () => {
    expect(wrapSvgText('W backend/**', 88.5, 12)).toEqual(['W backend/**'])
    expect(wrapSvgText('build-arch', 88.5, 12, { mono: true })).toEqual(['build-arch'])
    expect(wrapSvgText('', 80, 12)).toEqual([''])

    const access = wrapSvgText('W 集成 / 构建产物', 88.5, 12)
    expect(access.length).toBeGreaterThan(1)
    expect(access[0]).toBe('W 集成 /')
    expect(access.join('').replace(/\s+/gu, '')).toBe('W集成/构建产物')
    for (const line of access) expect(estimateTextWidth(line, 12)).toBeLessThanOrEqual(88.5)

    const id = wrapSvgText('build-integrate', 88.5, 12, { mono: true })
    expect(id).toEqual(['build-', 'integrate'])
    expect(id.join('')).toBe('build-integrate')
    // hyphenated ids break at the separator instead of mid-word where possible
    expect(wrapSvgText('ops-hypothesis', 88.5, 12, { mono: true })).toEqual(['ops-', 'hypothesis'])
    // 78.5px is the inner width at the 400px wide-layout threshold.
    expect(wrapSvgText('build-impl-a', 78.5, 12, { mono: true })).toEqual(['build-', 'impl-a'])
    expect(wrapSvgText('research-fact-check', 121, 12, { mono: true })).toEqual(['research-fact-', 'check'])

    const cjk = wrapSvgText('这是一个非常长的阶段名称需要换行', 60, 12)
    expect(cjk.length).toBeGreaterThan(1)
    expect(cjk.join('')).toBe('这是一个非常长的阶段名称需要换行')
    for (const line of cjk) expect(estimateTextWidth(line, 12)).toBeLessThanOrEqual(60)

    // a single glyph wider than the limit still renders (never dropped / never clipped)
    expect(wrapSvgText('中', 5, 12)).toEqual(['中'])
    // explicit newlines are honoured
    expect(wrapSvgText('第一行\n第二行', 200, 12)).toEqual(['第一行', '第二行'])
  })

  it('measures CJK as 1em and keywords conservatively enough for the node widths', () => {
    expect(estimateTextWidth('中', 12)).toBe(12)
    expect(estimateTextWidth('', 12)).toBe(0)
    expect(estimateTextWidth('build-impl-a', 12, true)).toBeCloseTo(12 * 7.2, 5)
    expect(estimateTextWidth('W backend/**', 12)).toBeLessThanOrEqual(88.5)
    expect(estimateTextWidth('W frontend/**', 12)).toBeLessThanOrEqual(88.5)
    // At 12px the binding label is 86.4px, so the 440px wide node keeps an 88.5px inner
    // width (was 83.5px at 11px); narrower wide layouts wrap it instead of shrinking text.
    expect(estimateTextWidth('已归位 · 实现甲', 12)).toBeGreaterThan(83.5)
    expect(estimateTextWidth('已归位 · 实现甲', 12)).toBeLessThanOrEqual(88.5)
    expect(wrapSvgText('已归位 · 实现甲', 88.5)).toEqual(['已归位 · 实现甲'])
    // Default fontSize is the 12px meta tier: 85px would fit at 11px but must wrap at 12px.
    expect(wrapSvgText('已归位 · 实现甲', 85)).toEqual(['已归位 ·', '实现甲'])
  })
})

describe('StageFlow component (explicit width)', () => {
  it('renders wide at 440 and narrow at 352 with data attributes, SVG fonts ≥12 on the TYPE scale and no horizontal scroll', () => {
    const wide = render(<StageFlow direction={build} assignments={[]} width={440} />)
    const wideSvg = wide.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
    expect(wideSvg).not.toBeNull()
    expect(wideSvg?.getAttribute('role')).toBe('img')
    expect(wideSvg?.getAttribute('data-layout')).toBe('wide')
    expect(wideSvg?.getAttribute('data-width')).toBe('440')
    expect(wideSvg?.getAttribute('viewBox')?.startsWith('0 0 440 ')).toBe(true)
    expect(wideSvg?.getAttribute('width')).toBe('440')
    expect(wideSvg?.querySelectorAll('[data-stage]')).toHaveLength(4)
    expect(wideSvg?.querySelectorAll('[data-seat]')).toHaveLength(5)
    expect(wideSvg?.querySelectorAll('[data-access="write"]')).toHaveLength(3)
    expect(wideSvg?.querySelectorAll('[data-access="read"]')).toHaveLength(2)
    expect(wideSvg?.querySelectorAll('[data-connector]')).toHaveLength(3)
    expect(wideSvg?.getAttribute('aria-label')).toContain('阶段流（宽布局）：共 4 阶段 5 席')
    expect(wideSvg?.getAttribute('aria-label')).toContain('阶段连接：01→02 扇出（1→2）；02→03 汇流（2→1）；03→04 直连（1→1）')
    const wideType = assertQpType(wide.container)
    expect(new Set(wideType.sizes)).toEqual(new Set([12, 13, 14]))
    expect(wideType.weights).toEqual(expect.arrayContaining([400, 500, 600]))
    expect(assertMonoIsAsciiTabular(wide.container)).toBeGreaterThan(0)
    assertQpDecoration(wide.container)
    expectNoHorizontalScroll(wide.container)
    expect(wideSvg?.querySelector('ol')).toBeNull()
    wide.unmount()

    const narrow = render(<StageFlow direction={build} assignments={[]} width={352} />)
    const narrowSvg = narrow.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
    expect(narrowSvg).not.toBeNull()
    expect(narrowSvg?.getAttribute('role')).toBe('img')
    expect(narrowSvg?.getAttribute('data-layout')).toBe('narrow')
    expect(narrowSvg?.getAttribute('data-width')).toBe('352')
    expect(narrowSvg?.getAttribute('viewBox')?.startsWith('0 0 352 ')).toBe(true)
    expect(narrowSvg?.getAttribute('width')).toBe('352')
    expect(narrowSvg?.querySelectorAll('[data-stage]')).toHaveLength(4)
    expect(narrowSvg?.querySelectorAll('[data-seat]')).toHaveLength(5)
    expect(narrowSvg?.querySelectorAll('[data-access="write"]')).toHaveLength(3)
    expect(narrowSvg?.querySelectorAll('[data-access="read"]')).toHaveLength(2)
    expect(narrowSvg?.querySelectorAll('[data-connector]')).toHaveLength(3)
    expect(narrowSvg?.getAttribute('aria-label')).toContain('阶段流（窄布局）：共 4 阶段 5 席')
    expect(narrowSvg?.getAttribute('aria-label')).toContain('W backend/**')
    expect(narrowSvg?.getAttribute('aria-label') ?? '').not.toContain('已归位')
    const narrowType = assertQpType(narrow.container)
    expect(new Set(narrowType.sizes)).toEqual(new Set([12, 13, 14]))
    expect(narrowType.weights).toEqual(expect.arrayContaining([400, 500, 600]))
    expect(assertMonoIsAsciiTabular(narrow.container)).toBeGreaterThan(0)
    assertQpDecoration(narrow.container)
    expectNoHorizontalScroll(narrow.container)
    // no node or text coordinate exceeds the 352px canvas (wrapped, not clipped)
    for (const node of narrowSvg?.querySelectorAll('[data-seat]') ?? []) {
      const rect = node.querySelector('rect')
      const x = Number.parseFloat(rect?.getAttribute('x') ?? '0')
      const width = Number.parseFloat(rect?.getAttribute('width') ?? '0')
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(352.01)
    }
    narrow.unmount()
  })

  it('renders bound nodes with name + source and returns null when there are no stages', () => {
    const assignments = [bind(seatOf(build, '实现 A'), '实现甲', 'name')]
    const view = render(<StageFlow direction={build} assignments={assignments} width={440} />)
    const svg = view.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
    const boundNode = svg?.querySelector('[data-seat="build-impl-a"]')
    expect(boundNode?.getAttribute('data-bound')).toBe('true')
    expect(boundNode?.textContent).toContain('已归位 · 实现甲')
    expect(boundNode?.textContent).toContain('命名归位')
    expect(svg?.getAttribute('aria-label')).toContain('已归位 · 实现甲，命名归位')
    expect(svg?.textContent).not.toContain('漏出名字')
    view.unmount()

    const empty = render(<StageFlow direction={{ ...build, stages: [] }} assignments={[]} width={440} />)
    expect(empty.container.firstChild).toBeNull()
    expect(empty.container.textContent).toBe('')
    empty.unmount()
  })

  it('measures the container with ResizeObserver and re-lays out from wide to narrow without scaling fonts', async () => {
    const scope = globalThis as { ResizeObserver?: typeof ResizeObserver }
    const original = scope.ResizeObserver
    let notify: ResizeObserverCallback | null = null
    class FakeResizeObserver {
      constructor(callback: ResizeObserverCallback) { notify = callback }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    scope.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver
    const view = render(<StageFlow direction={build} assignments={[]} />)
    try {
      // No measurable width yet → fallback 440 → wide.
      const initial = view.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
      expect(initial?.getAttribute('data-layout')).toBe('wide')
      expect(initial?.getAttribute('data-width')).toBe('440')
      const wideType = assertQpType(view.container)

      await act(async () => {
        notify?.([{ contentRect: { width: 352 } } as ResizeObserverEntry], {} as ResizeObserver)
      })
      const narrow = view.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
      expect(narrow?.getAttribute('data-layout')).toBe('narrow')
      expect(narrow?.getAttribute('data-width')).toBe('352')
      expect(narrow?.getAttribute('viewBox')?.startsWith('0 0 352 ')).toBe(true)
      const narrowType = assertQpType(view.container)
      // Re-layout changes geometry, never the type scale.
      expect(new Set(narrowType.sizes)).toEqual(new Set(wideType.sizes))
      expect(new Set(narrowType.weights)).toEqual(new Set(wideType.weights))
      assertQpDecoration(view.container)
      expectNoHorizontalScroll(view.container)

      await act(async () => {
        notify?.([{ contentRect: { width: 480 } } as ResizeObserverEntry], {} as ResizeObserver)
      })
      const wideAgain = view.container.querySelector<SVGElement>('[data-chart="stage-flow"]')
      expect(wideAgain?.getAttribute('data-layout')).toBe('wide')
      expect(wideAgain?.getAttribute('data-width')).toBe('480')
      expect(wideAgain?.getAttribute('aria-label')).toContain('阶段流（宽布局）')
    } finally {
      view.unmount()
      if (original === undefined) delete scope.ResizeObserver
      else scope.ResizeObserver = original
    }
  })
})

describe('Quiet Precision plan charts (HTML typography and flat decoration)', () => {
  function renderPlanCharts() {
    return render(
      <div>
        <AccessMixChart direction={build} />
        <ModelMixChart direction={build} />
        <BudgetRulerChart direction={build} mode={MODE_STANDARD} preset="swarm" />
        <ConstraintOverview direction={build} mode={MODE_STANDARD} />
        <GateRail direction={build} />
        <VerificationMeter mode={MODE_STANDARD} />
      </div>,
    )
  }

  it('maps chart HTML to TYPE roles: 12/13/14 only, weights 400/500/600, no 11px and no mono Chinese', () => {
    const view = renderPlanCharts()
    try {
      const type = assertQpType(view.container)
      expect(new Set(type.sizes)).toEqual(new Set([12, 13, 14]))
      expect(new Set(type.weights)).toEqual(new Set([400, 500, 600]))
      expect(Math.min(...type.sizes)).toBeGreaterThanOrEqual(MIN_FONT_SIZE)
      expect(assertMonoIsAsciiTabular(view.container)).toBeGreaterThan(0)
      for (const chart of ['access-mix', 'model-mix', 'budget-ruler', 'constraint-overview', 'gate-rail', 'verification-meter']) {
        expect(view.container.querySelector(`[data-chart="${chart}"]`), chart).not.toBeNull()
      }
      // Chart titles use the 14/600 card role (never a smaller label role).
      const headings = [...view.container.querySelectorAll<HTMLElement>('h4')]
      expect(headings.length).toBeGreaterThan(0)
      for (const heading of headings) {
        expect(heading.style.fontSize).toBe('14px')
        expect(heading.style.fontWeight).toBe('600')
      }
    } finally {
      view.unmount()
    }
  })

  it('draws flat semantic fills with no gradients, shadows, patterns, 999 pills or animations', () => {
    const view = renderPlanCharts()
    try {
      assertQpDecoration(view.container)
      // Access: write = accent, read = lighter accent tint; no four-colour palette.
      const write = view.container.querySelector<HTMLElement>('[data-access-kind="write"]')
      const read = view.container.querySelector<HTMLElement>('[data-access-kind="read"]')
      expect(write?.style.background).toContain('--dsw-alias-button-info-fill')
      expect(read?.style.background).toContain('--dsw-alias-button-info-fill')
      expect(read?.style.background).toContain('color-mix')
      // Model groups use accent/ink/neutral, never green (running) or amber (partial).
      for (const group of view.container.querySelectorAll<HTMLElement>('[data-model-group]')) {
        expect(group.style.background).not.toMatch(/state-success|state-warn|state-error/)
      }
      // Gate diamonds are amber (awaiting review); the meter label stays 12/600 text.
      for (const path of view.container.querySelectorAll<SVGPathElement>('[data-overview="gates"] path')) {
        expect(path.getAttribute('fill')).toContain('state-warn')
      }
      expect(view.container.querySelector('[data-chart="verification-meter"]')?.textContent).toContain('建议（2/3 级）')
    } finally {
      view.unmount()
    }
  })
})

describe('access / model composition models', () => {
  it('computes R/W composition with percentages and neutral other', () => {
    const buildMix = accessMix(build)
    expect(buildMix.total).toBe(5)
    expect(buildMix.groups.map((group) => `${group.key}:${group.count}:${group.percent}`)).toEqual(['write:3:60', 'read:2:40'])
    expect(buildMix.groups.map(accessMixLegend)).toEqual(['W 写域 3 · 60%', 'R 只读 2 · 40%'])
    expect(accessMixAriaLabel(buildMix)).toBe('读写构成：W 写域 3 席（60%）；R 只读 2 席（40%）')

    const reviewMix = accessMix(review)
    expect(reviewMix.groups.map(accessMixLegend)).toEqual(['W 写域 0 · 0%', 'R 只读 5 · 100%'])
    expect(accessMixAriaLabel(reviewMix)).toBe('读写构成：W 写域 0 席（0%）；R 只读 5 席（100%）')

    const custom: DirectionSpec = {
      ...build,
      stages: [{ name: '自定义', roles: [{ name: '岗位', model: '自定义模型', effort: 'high', write: '人工确认' }] }],
    }
    const customMix = accessMix(custom)
    expect(customMix.groups.map(accessMixLegend)).toEqual(['W 写域 0 · 0%', 'R 只读 0 · 0%', '其他 1 · 100%'])
    expect(accessMixAriaLabel(customMix)).toBe('读写构成：W 写域 0 席（0%）；R 只读 0 席（0%）；其他 1 席（100%）')
  })

  it('groups models as primary → independent → light → other while keeping custom names', () => {
    const buildMix = modelMix(build)
    expect(buildMix.total).toBe(5)
    expect(buildMix.groups.map((group) => `${group.key}:${group.count}:${group.percent}`)).toEqual(['primary:4:80', 'independent:1:20'])
    expect(buildMix.groups.map(modelMixLegend)).toEqual(['主模型 4 · 80%', '独立模型 1 · 20%'])
    expect(modelMixAriaLabel(buildMix)).toBe('模型分布：主模型 4 席（80%）；独立模型 1 席（20%）')

    const researchMix = modelMix(research)
    expect(researchMix.groups.map(modelMixLegend)).toEqual(['主模型 1 · 20%', '独立模型 2 · 40%', '轻量 2 · 40%'])
    expect(modelMixAriaLabel(researchMix)).toBe('模型分布：主模型 1 席（20%）；独立模型 2 席（40%）；轻量 2 席（40%）')

    const reviewMix = modelMix(review)
    expect(reviewMix.groups.map((group) => group.key)).toEqual(['independent'])
    expect(reviewMix.groups[0]?.percent).toBe(100)
    expect(modelMixAriaLabel(reviewMix)).toBe('模型分布：独立模型 5 席（100%）')

    const custom: DirectionSpec = {
      ...build,
      stages: [
        { name: '一', roles: [{ name: 'A', model: '自定义模型', effort: 'high', write: '只读' }] },
        { name: '二', roles: [{ name: 'B', model: '另一模型', effort: 'high', write: '只读' }] },
        { name: '三', roles: [{ name: 'C', model: '主模型', effort: 'high', write: '只读' }] },
      ],
    }
    const customMix = modelMix(custom)
    expect(customMix.groups.map((group) => group.key)).toEqual(['primary', 'other'])
    const other = customMix.groups[1]
    expect(other?.count).toBe(2)
    expect(other?.percent).toBe(67)
    expect(other?.names).toEqual(['自定义模型', '另一模型'])
    expect(other === undefined ? '' : modelMixLegend(other)).toBe('其他 2 · 67%（自定义模型、另一模型）')
    expect(modelMixAriaLabel(customMix)).toBe('模型分布：主模型 1 席（33%）；其他 2 席（67%：自定义模型、另一模型）')
  })
})

describe('budget ruler model', () => {
  it('standard: regular/complex bands on a shared 0..max axis with an in-range plan marker', () => {
    const model = budgetRulerModel(build, MODE_STANDARD, 'swarm')
    expect(model).not.toBeNull()
    if (model === null) return
    expect(model.max).toBe(12)
    expect(model.slots).toBe(5)
    expect(model.regular).toEqual({ low: 4, high: 6, start: 4 / 12, end: 6 / 12 })
    expect(model.complex).toEqual({ low: 6, high: 10, start: 6 / 12, end: 10 / 12 })
    expect(model.markerPercent).toBeCloseTo(5 / 12, 8)
    expect(model.status).toBe('within')
    expect(model.overflow).toBe(false)
    expect(model.hint).toBe('计划 5 席落在常规区间 4–6 内。')
    expect(model.texts).toEqual({ plan: '计划 5 席', regular: '常规 4–6', complex: '复杂 6–10', max: '上限 12' })
    expect(model.ariaLabel).toContain('计划 vs 预算：计划 5 席；常规 4–6；复杂 6–10；上限 12；计划在常规区间内')
    expect(model.ariaLabel).toContain(model.hint)
    expect(model.ariaLabel).not.toMatch(/标准预算|错误|alert/)
  })

  it('over-cap plans get a neutral hint (no lite wording) and clamp the marker at the right edge', () => {
    const tightMode: ModeSpec = {
      id: 'custom-cap',
      name: '紧上限模式',
      description: '自定义紧上限。',
      order: 8,
      verification: 'recommended',
      budget: { direct: 0, default: [0, 2], complex: [2, 4], max: 4 },
    }
    const model = budgetRulerModel(build, tightMode, 'custom-cap')
    expect(model).not.toBeNull()
    if (model === null) return
    expect(model.max).toBe(4)
    expect(model.markerPercent).toBe(1)
    expect(model.status).toBe('above')
    expect(model.overflow).toBe(true)
    expect(model.regular).toEqual({ low: 0, high: 2, start: 0, end: 0.5 })
    expect(model.complex).toEqual({ low: 2, high: 4, start: 0.5, end: 1 })
    expect(model.hint).toBe('计划 5 席 > 提示词上限 4：提示词建议，非硬限制。')
    expect(model.ariaLabel).toContain('计划超过上限（中性提示）')
    expect(model.ariaLabel).not.toContain('标准预算')
    expect(model.ariaLabel).not.toMatch(/轻量|最低|至少|补至/)
    expect(model.ariaLabel).not.toMatch(/错误|失败|阻断/)
  })

  it('pro below the regular band is a neutral hint with the marker left of the band (no floor wording)', () => {
    const model = budgetRulerModel(build, MODE_PRO, 'swarm-pro')
    expect(model).not.toBeNull()
    if (model === null) return
    expect(model.max).toBe(16)
    expect(model.markerPercent).toBeCloseTo(5 / 16, 8)
    expect(model.status).toBe('below')
    expect(model.overflow).toBe(false)
    expect(model.regular).toEqual({ low: 6, high: 8, start: 6 / 16, end: 8 / 16 })
    expect(model.hint).toBe('计划 5 席低于专业常规区间 6–8：可按任务规模增派视角（不强制补员，非硬限制）。')
    expect(model.ariaLabel).toContain('计划低于常规下限（中性提示）')
    expect(model.ariaLabel).not.toMatch(/最低|至少|补至|轻量|硬性下限/)
    expect(model.ariaLabel).not.toMatch(/标准预算|错误|失败/)
  })

  it('ships only the standard and professional presets and never mentions the removed lite mode', () => {
    expect(modes.map((mode) => mode.id)).toEqual(['swarm', 'swarm-pro'])
    for (const mode of modes) {
      expect(mode.name).not.toMatch(/轻量/)
      expect(mode.description).not.toMatch(/轻量/)
      expect(mode.budget?.max).toBeGreaterThan(0)
    }
    const pro = modes.find((mode) => mode.id === 'swarm-pro')
    expect(pro?.description ?? '').not.toMatch(/至少|最低|补至/)
  })

  it('returns null without a positive max and tolerates missing ranges', () => {
    expect(budgetRulerModel(build, null)).toBeNull()
    expect(budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, verification: 'recommended', budget: {} })).toBeNull()
    expect(budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, budget: { max: 0 } })).toBeNull()
    expect(budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, budget: { max: -3 } })).toBeNull()
    expect(budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, budget: { max: Number.NaN } })).toBeNull()

    const noRanges = budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, budget: { max: 8 } })
    expect(noRanges).not.toBeNull()
    expect(noRanges?.regular).toBeNull()
    expect(noRanges?.complex).toBeNull()
    expect(noRanges?.status).toBe('unknown')
    expect(noRanges?.hint).toBeNull()
    expect(noRanges?.texts.regular).toBeNull()
    expect(noRanges?.texts.max).toBe('上限 8')
    expect(noRanges?.ariaLabel).toContain('计划 vs 预算：计划 5 席；常规 —；复杂 —；上限 8')
    expect(noRanges?.markerPercent).toBeCloseTo(5 / 8, 8)

    // bands are clamped to the 0..max axis
    const clamped = budgetRulerModel(build, { id: 'swarm', name: 'x', description: '', order: 1, budget: { default: [10, 20], complex: [8, 30], max: 12 } })
    expect(clamped?.regular?.start).toBeCloseTo(10 / 12, 8)
    expect(clamped?.regular?.end).toBe(1)
    expect(clamped?.complex?.end).toBe(1)

    // a custom direction under the standard mode still gets a neutral outside-range note
    const custom: DirectionSpec = {
      ...build,
      stages: [{ name: '单席', roles: [{ name: '岗位', model: '主模型', effort: 'high', write: '只读' }] }],
    }
    const customRuler = budgetRulerModel(custom, MODE_STANDARD, 'swarm')
    expect(customRuler?.status).toBe('below')
    expect(customRuler?.hint).toBe('计划 1 席低于常规区间 4–6（中性提示：模板岗位可拆分/复用）。')
    expect(customRuler?.ariaLabel).not.toContain('标准预算')
    expect(customRuler?.ariaLabel).not.toContain('错误')
  })
})

describe('constraint overview, gate rail and verification meter models', () => {
  it('summarises gates / verification / W-R / outputs', () => {
    const overview = constraintOverviewModel(build, MODE_STANDARD)
    expect(overview.gates.count).toBe(3)
    expect(overview.gates.value).toBe('3 项')
    expect(overview.gates.ariaLabel).toBe('约束总览 · 计划闸门：3 项（仅清单与计数，不映射阶段流）')
    expect(overview.verification).toMatchObject({ level: 2, short: '建议', label: '建议（2/3 级）', value: '建议' })
    expect(overview.verification.ariaLabel).toContain('验收要求：建议（2/3 级）')
    expect(overview.write).toMatchObject({ write: 3, read: 2, other: 0, value: 'W3 · R2' })
    expect(overview.write.ariaLabel).toBe('约束总览 · 写域边界：W 写域 3 席，R 只读 2 席')
    expect(overview.outputs.count).toBe(3)
    expect(overview.outputs.value).toBe('3 项')
    expect(overview.outputs.ariaLabel).toBe('约束总览 · 交付物：3 项（编号清单）')

    const custom: DirectionSpec = {
      ...build,
      stages: [{ name: '自定义', roles: [{ name: '岗位', model: '自定义模型', effort: 'high', write: '人工确认' }] }],
    }
    const customOverview = constraintOverviewModel(custom, MODE_OPTIONAL)
    expect(customOverview.write.value).toBe('W0 · R0 · 其他1')
    expect(customOverview.write.ariaLabel).toBe('约束总览 · 写域边界：W 写域 0 席，R 只读 0 席，其他 1 席')
    expect(customOverview.verification).toMatchObject({ level: 1, short: '可选', label: '可选（1/3 级）' })
  })

  it('lists gates with ordinals and count only, with no stage/seat attribution or pass state', () => {
    const model = gateRailModel(build)
    expect(model.count).toBe(3)
    expect(model.items).toEqual([
      { index: 1, code: 'G1', text: '构建通过' },
      { index: 2, code: 'G2', text: '相关测试通过' },
      { index: 3, code: 'G3', text: '独立验收' },
    ])
    expect(model.note).toBe(GATE_NOTE)
    expect(model.ariaLabel).toBe('计划闸门清单：共 3 项：G1 构建通过；G2 相关测试通过；G3 独立验收；仅清单与计数：无阶段/席位归属，不映射阶段流，不显示通过状态。')
    expect(model.ariaLabel).not.toMatch(/✓|已通过|阻断/)
    expect(model.ariaLabel).not.toContain('build-')
    expect(model.ariaLabel).not.toContain('实现 A')

    const empty = gateRailModel({ ...build, gates: [] })
    expect(empty.count).toBe(0)
    expect(empty.items).toEqual([])
    expect(empty.ariaLabel).toContain('共 0 项：（无）')
  })

  it('maps verification levels 1/2/3 and unknown', () => {
    expect(verificationLevel(MODE_OPTIONAL)).toBe(1)
    expect(verificationLevel(MODE_STANDARD)).toBe(2)
    expect(verificationLevel(MODE_PRO)).toBe(3)
    expect(verificationLevel(null)).toBe(0)
    expect(verificationLevel({ id: 'x', name: 'x', description: '', order: 1 })).toBe(0)
    expect(verificationMeterLabel(MODE_OPTIONAL)).toBe('可选（1/3 级）')
    expect(verificationMeterLabel(MODE_STANDARD)).toBe('建议（2/3 级）')
    expect(verificationMeterLabel(MODE_PRO)).toBe('强制（3/3 级）')
    expect(verificationMeterLabel(null)).toBe('未声明（0/3 级）')
    expect(verificationMeterLabel({ id: 'x', name: 'x', description: '', order: 1, verification: 'custom' })).toBe('custom（0/3 级）')
  })

  it('keeps the helper counts consistent with the directions data', () => {
    for (const direction of directions) {
      expect(slotsOf(direction)).toBe(5)
      expect(parallelWidth(direction)).toBeGreaterThan(0)
      const seats = plannedSeats(direction)
      expect(seats).toHaveLength(5)
      expect(new Set(seats.map((seat) => seat.seatId)).size).toBe(5)
      for (const seat of seats) expect(seat.seatId).toMatch(/^[a-z][a-z0-9-]{0,31}$/u)
    }
  })
})

describe('Quiet Precision source guard (PlanCharts / planModel)', () => {
  it('keeps the 12px floor tied to MIN_FONT_SIZE and the first TYPE tier', () => {
    expect(MIN_FONT_SIZE).toBe(12)
    expect(Math.min(...TYPE_SIZES)).toBe(MIN_FONT_SIZE)
  })

  it('keeps flat tokens and TYPE-derived sizes/weights with no 999 pills, raw hex/rgb or motion', () => {
    for (const name of ['PlanCharts.tsx', 'planModel.ts']) {
      const source = readClientFile(name)
      expect(source, name).not.toMatch(/linear-gradient\(|radial-gradient\(|conic-gradient\(|repeating-linear-gradient\(/i)
      expect(source, name).not.toMatch(/boxShadow|box-shadow|text-shadow|drop-shadow/i)
      expect(source, name).not.toMatch(/borderRadius:\s*999/)
      expect(source, name).not.toMatch(/letterSpacing/)
      expect(source, name).not.toMatch(/@keyframes|animation:/)
      expect(source, name).not.toMatch(/fontSize:\s*\d/)
      expect(source, name).not.toMatch(/fontWeight:\s*(?:550|650|660|680|700)\b/)
      expect(source, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(source, name).not.toMatch(/\brgba?\(/)
    }
  })
})
