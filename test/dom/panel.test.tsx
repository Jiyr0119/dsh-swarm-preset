import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import { formatClock } from '../../src/client/executionModel'
import type { FormationOutcome } from '../../src/client/remote'
import { loadDirections } from '../../src/host/data'
import type {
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

/**
 * Base snapshot mirrors the pre-M2 Host: only `subagentCount: null` is present,
 * every runtime aggregate field introduced with the subagent catalog is absent.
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

/**
 * Every inline font-size — HTML style and SVG `font-size` attributes — must be ≥11px
 * (the meta floor; SVG text is not allowed to shrink below it to fit).
 */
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

/** The narrow sidebar must never introduce a horizontal scroller. */
function expectNoHorizontalScroll(root: HTMLElement): void {
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    expect(element.style.overflowX, 'unexpected overflow-x auto').not.toBe('auto')
    expect(element.style.overflowX, 'unexpected overflow-x scroll').not.toBe('scroll')
  }
}

const GATE_NOTE = '仅清单与计数：无阶段/席位归属，不映射阶段流，不显示通过状态。'
const TIMELINE_CAPTION = '时间线来自目录创建时间与最近回合结束时间；运行中席位延伸至观察时间，无结束时间仅画起点；不代表阶段进度或完成度。'

describe('FormationPanel sidebar — plan layer', () => {
  it('owns a vertical scroll container so the right-sidebar tab body can scroll', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群编队 / 编队与执行')
    const root = mainOf(container)
    // DSH's `.tabBody` is height:100% + overflow:hidden; the panel root must be
    // the scroll area and fill that fixed-height flex column.
    expect(root.style.overflowY).toBe('auto')
    expect(root.style.overflowX).toBe('hidden')
    expect(root.style.height).toBe('100%')
    expect(root.style.minHeight).toBe('0px')
    expect(root.style.flex).toContain('1')
    expectNoHorizontalScroll(root)
  })

  it('renders the KPI strip, SVG stage flow, composition charts, budget ruler and constraint visuals', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="sidebar"
    />)

    // header: eyebrow, badges, formation, description, source + time
    expect(await screen.findByText('蜂群编队 / 编队与执行')).toBeTruthy()
    expect(screen.getByText('蜂群模式')).toBeTruthy()
    expect(screen.getAllByText('工程交付').length).toBeGreaterThan(0)
    expect(screen.getByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()
    expect(screen.getByText('架构先行，按互不重叠的写域并行实现，集成后由独立测试验收。')).toBeTruthy()
    expect(screen.getByText(/用户选择 · /)).toBeTruthy()

    // KPI strip: template seats / dispatch budget / prompt cap / verification
    expect(screen.getByRole('list', { name: '计划 KPI' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '模板岗位：5；4 阶段 · 并行宽 2' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '派员预算：4–6；复杂 6–10' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '提示词上限：12；提示词建议，非硬并发' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '验收：建议；模式要求' })).toBeTruthy()

    // budget explanation line: explicit reconciliation of 5 template seats and the budget
    expect(screen.getByLabelText('预算口径说明')).toBeTruthy()
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()

    // plan vs. budget ruler sits right after the KPI strip and before the budget note
    const rulerSection = screen.getByRole('region', { name: '计划 vs 预算' })
    expect(within(rulerSection).getByText('计划 vs 预算')).toBeTruthy()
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
    // ruler comes before the budget note in DOM order
    expect(rulerSection.compareDocumentPosition(screen.getByLabelText('预算口径说明')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    // SVG stage flow: region, legend, ordered stages, parallel widths, R/W text, seat ids
    const graph = screen.getByRole('region', { name: '阵型' })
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
    // build-integrate is long enough to wrap at 440px: the full id stays in text + aria label
    expect(stageSvg.textContent).toContain('build-integrate')

    // build has 3 write seats (W) and 2 read-only seats (R), shown by text + solid/dashed border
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
    // gates/progress/current-stage semantics are never painted onto the stage flow
    expect(stageLabel).not.toContain('构建通过')
    expect(stageLabel).not.toMatch(/进度|完成度|当前阶段/)
    expect(stageSvg.textContent).not.toMatch(/构建通过|进度|完成度|当前阶段/)

    const legend = screen.getByLabelText('写域图例')
    expect(within(legend).getByText('W 写域')).toBeTruthy()
    expect(within(legend).getByText('R 只读')).toBeTruthy()
    expect(within(legend).getByText(/实线可写 · 虚线只读/)).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(5)
    expect(within(graph).queryByText(/已归位/)).toBeNull()

    // seat mix cards: R/W composition + grouped model distribution
    const seats = screen.getByRole('region', { name: '席位' })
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
    // auto-fit two-column mix grid, no horizontal scrolling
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
    // seat ids remain in the recommendation matrix
    for (const id of ['build-arch', 'build-impl-a', 'build-impl-b', 'build-integrate', 'build-verify']) {
      expect(within(table).getByText(id)).toBeTruthy()
    }
    expect(within(seats).getByText('模型策略')).toBeTruthy()
    expect(within(seats).getByText(/实现用主模型；测试用独立模型/)).toBeTruthy()

    // constraints: overview + four cards
    const constraints = screen.getByRole('region', { name: '约束与交付' })
    const overview = within(constraints).getByRole('list', { name: '约束总览' })
    expect(within(overview).getByRole('listitem', { name: '约束总览 · 计划闸门：3 项（仅清单与计数，不映射阶段流）' })).toBeTruthy()
    expect(within(overview).getByRole('listitem', { name: '约束总览 · 验收要求：建议（2/3 级）；可选=1 级 / 建议=2 级 / 强制=3 级' })).toBeTruthy()
    expect(within(overview).getByRole('listitem', { name: '约束总览 · 写域边界：W 写域 3 席，R 只读 2 席' })).toBeTruthy()
    expect(within(overview).getByRole('listitem', { name: '约束总览 · 交付物：3 项（编号清单）' })).toBeTruthy()
    const gatesOverview = overview.querySelector<HTMLElement>('[data-overview="gates"]')
    const verificationOverview = overview.querySelector<HTMLElement>('[data-overview="verification"]')
    const writeOverview = overview.querySelector<HTMLElement>('[data-overview="write"]')
    const outputsOverview = overview.querySelector<HTMLElement>('[data-overview="outputs"]')
    expect(within(gatesOverview as HTMLElement).getByText('3 项')).toBeTruthy()
    expect(within(verificationOverview as HTMLElement).getByText('建议')).toBeTruthy()
    expect(within(writeOverview as HTMLElement).getByText('W3 · R2')).toBeTruthy()
    expect(within(outputsOverview as HTMLElement).getByText('3 项')).toBeTruthy()

    const gatesCard = constraints.querySelector<HTMLElement>('[data-card="gates"]') as HTMLElement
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

    const modeCard = constraints.querySelector<HTMLElement>('[data-card="verification"]') as HTMLElement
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

    const writeCard = constraints.querySelector<HTMLElement>('[data-card="write"]') as HTMLElement
    expect(within(writeCard).getByText('写域边界')).toBeTruthy()
    expect(within(writeCard).getByText('总则：按写域分开')).toBeTruthy()
    expect(within(writeCard).getByText('实现 A：backend/**')).toBeTruthy()
    expect(within(writeCard).getByText('其他角色只读或只读复核')).toBeTruthy()

    const outputsCard = constraints.querySelector<HTMLElement>('[data-card="outputs"]') as HTMLElement
    expect(within(outputsCard).getByText('交付物')).toBeTruthy()
    const outputsList = within(outputsCard).getByRole('list', { name: '交付物清单' })
    expect(within(outputsList).getByText('diff 与变更说明')).toBeTruthy()
    expect(within(outputsList).getByText('构建 / 测试结果')).toBeTruthy()
    expect(within(outputsList).getByText('接口与回滚说明')).toBeTruthy()
    expect(within(outputsList).getByText('01')).toBeTruthy()
    expect(within(outputsList).getByText('02')).toBeTruthy()
    expect(within(outputsList).getByText('03')).toBeTruthy()

    // guidance folded in <details>, switch hint, honest boundary, source footnote
    // the lead-guidance details stays closed; plan/execution/source details are separate
    const details = container.querySelector('details[data-lead-guidance]')
    expect(details).not.toBeNull()
    expect(details?.hasAttribute('open')).toBe(false)
    expect(within(details as HTMLElement).getByText('主理人指引')).toBeTruthy()
    expect(within(details as HTMLElement).getByText(build.leadGuidance)).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')).toBeTruthy()
    expect(screen.getByText('编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。')).toBeTruthy()
    expect(screen.getByText('计划层：directions.json · modes.json · 会话 journal（只读快照）；执行态：官方子代理目录与已归位席公开会话投影（只读聚合）。')).toBeTruthy()
    expect(screen.getByText('编队图 / 舰队时间线 / Token 构成：官方子智能体目录（agentNodes）+ 会话投影（只读）；图上统计仅基于已入图成员，截断时注明「另有 N 个未入图」；Token 为子代理会话累计（四桶合计，含缓存读；fork 含继承历史，父子可能重复；不含主理人；非计费），仅作成员占比参考，不是成本结论。')).toBeTruthy()
    expect(screen.getByText('已归位席执行图表：官方公开会话投影（只读）；tokens/回合/步骤为会话累计值（含继承历史与缓存 token），缺失字段显示 —，不伪造 0。')).toBeTruthy()

    // old contradictory copy and old structure are gone; sidebar never offers 打开编队
    expect(screen.queryByText(/不列出子代理名字与运行状态/)).toBeNull()
    expect(screen.queryByText('必须闸门')).toBeNull()
    expect(screen.queryByText('计划槽位')).toBeNull()
    expect(screen.queryByText('打开编队')).toBeNull()

    // no execution block without runtime fields (old Host snapshot)
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()

    // typography floor: body ≥12px, meta ≥11px — including SVG font-size attributes
    expect(smallestFontSize(mainOf(container))).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(mainOf(container))
  })

  it('shows review as read-only across the graph, composition bars, table and summary', async () => {
    const { container } = render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ note: '聚焦发布审查' }))} variant="sidebar" />)
    await screen.findByText('审查审计')
    expect(screen.getByText('备注：聚焦发布审查')).toBeTruthy()
    const graph = screen.getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流（宽布局）/ })
    expect(stageSvg.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="read"]')).toHaveLength(5)
    expect(within(stageSvg).getAllByText('R 只读')).toHaveLength(5)
    expect(within(stageSvg).queryByText(/^W /)).toBeNull()
    expect(within(graph).getByLabelText('并行宽 3')).toBeTruthy()
    expect(stageSvg.getAttribute('aria-label')).toContain('01 独立审查（并行宽 3，只读）')
    expect(stageSvg.getAttribute('aria-label')).toContain('01→02 汇流（3→1）')
    expect(stageSvg.getAttribute('aria-label')).toContain('02→03 直连（1→1）')
    expect(screen.getByRole('listitem', { name: '模板岗位：5；3 阶段 · 并行宽 3' })).toBeTruthy()

    // review is entirely read-only and independent-model: both charts say so
    const seats = screen.getByRole('region', { name: '席位' })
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
    expectNoHorizontalScroll(mainOf(container))
  })

  it('keeps a custom optional-verification mode neutral at its cap and never mentions the removed lite mode', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'legacy-optional', mode: MODE_OPTIONAL, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('可选验收模式')
    expect(screen.getByRole('listitem', { name: '派员预算：0–2；复杂 2–4' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '提示词上限：4；提示词建议，非硬并发' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '验收：可选；模式要求' })).toBeTruthy()
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.getByText('模板 5 岗超过提示词上限 4（中性提示，非硬限制）。')).toBeTruthy()
    expect(screen.getByText('模式验收：验收可选')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
    expect(screen.queryByText(/轻量/)).toBeNull()

    // neutral over-cap ruler: marker clamped at the right edge + neutral hint, never an alert
    const ruler = chart(screen.getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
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
    const constraints = screen.getByRole('region', { name: '约束与交付' })
    const meter = chart(constraints, 'verification-meter')
    expect(meter.getAttribute('data-level')).toBe('1')
    expect(within(meter).getByText('可选（1/3 级）')).toBeTruthy()
    expect(within(constraints).getByRole('img', { name: '验收等级：可选（1/3 级）；可选=1 级，建议=2 级，强制=3 级' })).toBeTruthy()
    expect(within(constraints).getByText(/不可在会话内热切换/)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
  })

  it('explains the pro 5-seat template neutrally (no floor / 至少 6 / 补至) and shows forced verification', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    expect(screen.getByRole('listitem', { name: '派员预算：6–8；复杂 8–12' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '提示词上限：16；提示词建议，非硬并发' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '验收：强制；模式要求' })).toBeTruthy()
    expect(screen.getByText('模板 5 岗低于专业常规区间 6–8：可按任务规模增派视角（不强制补员；复杂 8–12，上限 16）。')).toBeTruthy()
    expect(screen.getByText('模式验收：强制独立验收 + 反方')).toBeTruthy()
    // No floor wording anywhere in the pro sidebar (readme/report claim "不强制补员").
    expect(mainOf(container).textContent).not.toMatch(/至少\s*6|补至|最低\s*6|轻量/)

    // neutral below-band ruler: the plan marker sits left of the regular band
    const ruler = chart(screen.getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('below')
    expect(ruler.getAttribute('data-overflow')).toBe('false')
    expect(ruler.getAttribute('aria-label')).toContain('计划 5 席低于专业常规区间 6–8')
    expect(ruler.getAttribute('aria-label')).not.toMatch(/最低|至少|补至|轻量/)
    expect(within(ruler).getByText('计划 5 席')).toBeTruthy()
    expect(within(ruler).getByText('常规 6–8')).toBeTruthy()
    expect(within(ruler).getByText('复杂 8–12')).toBeTruthy()
    expect(within(ruler).getByText('上限 16')).toBeTruthy()
    expect(within(ruler).getByText('计划 5 席低于专业常规区间 6–8：可按任务规模增派视角（不强制补员，非硬限制）。')).toBeTruthy()

    const constraints = screen.getByRole('region', { name: '约束与交付' })
    const meter = chart(constraints, 'verification-meter')
    expect(meter.getAttribute('data-level')).toBe('3')
    expect(within(meter).getByText('强制（3/3 级）')).toBeTruthy()
    expect(within(overviewOf(constraints)).getByRole('listitem', { name: /验收要求：强制（3\/3 级）/ })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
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
    // stage flow + seat table + the new plan-only formation network
    expect(await screen.findAllByText('自定义阶段')).toHaveLength(3)
    expect(screen.getByRole('listitem', { name: '模板岗位：1；1 阶段 · 并行宽 1' })).toBeTruthy()
    const graph = screen.getByRole('region', { name: '阵型' })
    const stageSvg = within(graph).getByRole('img', { name: /阶段流（宽布局）/ })
    expect(stageSvg.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="read"]')).toHaveLength(0)
    expect(stageSvg.querySelectorAll('[data-access="other"]')).toHaveLength(1)
    expect(within(graph).getByText('· 人工确认')).toBeTruthy()
    expect(within(graph).getByText('自定义模型 · extreme')).toBeTruthy()
    expect(within(graph).getByText('未归位')).toBeTruthy()
    expect(stageSvg.getAttribute('aria-label')).toContain('01 自定义阶段（并行宽 1，其他写域）')
    expect(stageSvg.getAttribute('aria-label')).toContain('· 人工确认，未归位')

    // unknown effort renders the raw wording with zero active segments (0/3)
    const table = screen.getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getByRole('img', { name: '强度条：extreme（0/3）' })).toBeTruthy()
    expect(within(table).getByText('extreme')).toBeTruthy()
    expect(within(table).getByText('· 人工确认')).toBeTruthy()

    // the custom model is folded into "其他" while keeping its original name
    const seats = screen.getByRole('region', { name: '席位' })
    const modelChart = chart(seats, 'model-mix')
    expect(within(modelChart).getByRole('img', { name: '模型分布：其他 1 席（100%：自定义模型）' })).toBeTruthy()
    expect(within(modelChart).getByText('其他 1 · 100%（自定义模型）')).toBeTruthy()
    const accessChart = chart(seats, 'access-mix')
    expect(within(accessChart).getByRole('img', { name: '读写构成：W 写域 0 席（0%）；R 只读 0 席（0%）；其他 1 席（100%）' })).toBeTruthy()
    expect(within(accessChart).getByText('其他 1 · 100%')).toBeTruthy()

    // constraints overview keeps the neutral "other" bucket
    const constraints = screen.getByRole('region', { name: '约束与交付' })
    expect(within(overviewOf(constraints)).getByRole('listitem', { name: '约束总览 · 写域边界：W 写域 0 席，R 只读 0 席，其他 1 席' })).toBeTruthy()
    expect(within(overviewOf(constraints)).getByText('W0 · R0 · 其他1')).toBeTruthy()

    // outside the standard budget range: neutral ruler hint, no "标准预算" wording on the ruler
    const ruler = chart(screen.getByRole('region', { name: '计划 vs 预算' }), 'budget-ruler')
    expect(ruler.getAttribute('data-status')).toBe('below')
    expect(within(ruler).getByText('计划 1 席')).toBeTruthy()
    expect(within(ruler).getByText('计划 1 席低于常规区间 4–6（中性提示：模板岗位可拆分/复用）。')).toBeTruthy()
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
  })

  it('omits the plan-vs-budget ruler when the mode has no positive max', async () => {
    const mode: ModeSpec = { id: 'swarm', name: '蜂群模式', description: '无上限预算', order: 10, verification: 'recommended', budget: { default: [4, 6] } }
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ mode, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群模式')
    expect(screen.queryByRole('region', { name: '计划 vs 预算' })).toBeNull()
    expect(screen.queryByRole('img', { name: /计划 vs 预算/ })).toBeNull()
    // the budget note and the rest of the plan still render
    expect(screen.getByLabelText('预算口径说明')).toBeTruthy()
    expect(screen.getByRole('region', { name: '阵型' })).toBeTruthy()
  })

  it('explains a non-swarm conversation instead of fabricating a formation', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null, updatedAt: undefined, source: undefined,
    }))} variant="sidebar" />)
    expect(await screen.findByText('当前会话不是蜂群模式')).toBeTruthy()
    expect(screen.getByText(/只有以 swarm \/ swarm-pro 创建的会话/)).toBeTruthy()
    expect(screen.queryByText(/轻量|swarm-lite/)).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()
  })

  it('shows the available directions and the switch hint when none is chosen', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: null, source: 'tool' }))} variant="sidebar" />)
    expect(await screen.findByText('尚未选择方向')).toBeTruthy()
    expect(screen.getByText('蜂群编队 / 编队与执行')).toBeTruthy()
    expect(screen.getByText(/主理人选择 · /)).toBeTruthy()
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('Independent · independent')).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')).toBeTruthy()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()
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
        : ok(snapshot())
    })
    render(<FormationPanel sessionId="s1" formation={formation} variant="sidebar" />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('读取编队失败：boom')
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('审查审计')).toBeTruthy()
  })
})

function overviewOf(constraints: HTMLElement): HTMLElement {
  return within(constraints).getByRole('list', { name: '约束总览' })
}

describe('FormationPanel sidebar — execution aggregate (M2+charts)', () => {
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
    const graph = screen.getByRole('region', { name: '阵型' })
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
    expect(screen.getByRole('listitem', { name: '模板岗位：5；4 阶段 · 并行宽 2' })).toBeTruthy()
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
    expect(smallestFontSize(mainOf(container))).toBeGreaterThanOrEqual(11)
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
    const { unmount } = render(<FormationPanel sessionId="s1" formation={async () => ok(legacy)} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 编队与执行')
    expect(screen.getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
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
    await screen.findByText('蜂群编队 / 编队与执行')
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
    expect(screen.queryByText('观察时间：')).toBeNull()
  })
})

/** Local helper with a clearer name than the `seatRuntime` field. */
function seatRuntimeOf(seatId: string, agentName: string, overrides: Partial<SeatRuntime> = {}): SeatRuntime {
  return seatRuntime(seatId, agentName, overrides)
}

describe('FormationPanel aside', () => {
  it('renders the compact summary with mini stage strip, read/write totals, budget and footer', async () => {
    const openSidebar = vi.fn()
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="aside"
      openSidebar={openSidebar}
    />)
    expect(await screen.findByText('工程交付')).toBeTruthy()
    expect(screen.getByText('蜂群模式')).toBeTruthy()

    // mini formation graph is the primary visual: plan-only dots for an old Host,
    // with KPI dashes (never a fabricated 0) and no unbound names
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.getAttribute('data-execution')).toBe('unavailable')
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(4)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="planned"]')).toHaveLength(5)
    const miniImg = within(mini).getByRole('img', { name: /迷你编队图/ })
    expect(miniImg.getAttribute('aria-label')).toContain('主理人 → 4 阶段 / 5 个席位')
    expect(miniImg.getAttribute('aria-label')).toContain('执行数据不可用')
    const kpiList = within(mini).getByRole('list', { name: '编队 KPI' })
    expect(within(kpiList).getByText('已派 —')).toBeTruthy()
    expect(within(kpiList).getByText('运行中 —')).toBeTruthy()
    expect(within(kpiList).getByText('归位 —')).toBeTruthy()
    expect(within(kpiList).getByText('子代理 —')).toBeTruthy()

    // compact budget line only (plan counts moved into the mini graph / sidebar)
    expect(screen.getByText('预算 4–6 · 复杂 6–10 · 上限 12')).toBeTruthy()
    expect(screen.queryByText(/计划 5 席/)).toBeNull()
    const gateChips = screen.getByLabelText('关键闸门')
    expect(gateChips.querySelectorAll('[data-chip="gate"]')).toHaveLength(3)
    for (const gate of ['构建通过', '相关测试通过', '独立验收']) expect(within(gateChips).getByText(gate)).toBeTruthy()
    expect(screen.getByText('验收：建议独立验收')).toBeTruthy()
    expect(screen.getByText(/用户选择 · /)).toBeTruthy()
    // no runtime fields → no mini execution row
    expect(container.querySelector('[data-chart="exec-mini"]')).toBeNull()

    // the aside never duplicates the full plan: no table, no stage nodes, no unbound names
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
    expect(screen.queryByText('模板岗位')).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('未归位')).toBeNull()
    expect(screen.queryByText('已归位')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText(/实现 A|独立测试/)).toBeNull()
    expect(screen.queryByRole('img', { name: /阶段流/ })).toBeNull()
    expect(smallestFontSize(mainOf(container))).toBeGreaterThanOrEqual(11)
    expectNoHorizontalScroll(mainOf(container))

    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('keeps every review segment read-only and shows the full review totals', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot())}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('审查审计')).toBeTruthy()
    const mini = container.querySelector<HTMLElement>('[data-chart="mini-formation"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.querySelectorAll('[data-mini-stage]')).toHaveLength(3)
    expect(mini.querySelectorAll('[data-mini-seat]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat][data-status="planned"]')).toHaveLength(5)
    const miniImg = within(mini).getByRole('img', { name: /迷你编队图/ })
    expect(miniImg.getAttribute('aria-label')).toContain('主理人 → 3 阶段 / 5 个席位')
    expect(screen.getByText('预算 4–6 · 复杂 6–10 · 上限 12')).toBeTruthy()
    const gateChips = screen.getByLabelText('关键闸门')
    expect(gateChips.querySelectorAll('[data-chip="gate"]')).toHaveLength(3)
    for (const gate of review.gates) expect(within(gateChips).getByText(gate)).toBeTruthy()
    expect(screen.getByText('验收：建议独立验收')).toBeTruthy()
    expect(container.textContent).not.toMatch(/不列出子代理名字与运行状态/)
  })

  it('shows a neutral professional hint (no 至少/补至 floor) and no hint for the standard plan', async () => {
    const aside = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO, direction: build }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('专业模式：复杂 8–12，上限 16')).toBeTruthy()
    expect(screen.getByText('预算 6–8 · 复杂 8–12 · 上限 16')).toBeTruthy()
    expect(screen.getByText('验收：强制独立验收 + 反方')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(aside.container.textContent).not.toMatch(/至少|补至|≥\s*6|最低\s*6|轻量/)
    aside.unmount()

    // With a readable capacity the neutral hint appends Host concurrency.
    const withCapacity = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        preset: 'swarm-pro',
        mode: MODE_PRO,
        direction: build,
        runtimeCapacity: { running: 2, limit: 8 },
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('专业模式：复杂 8–12，上限 16；Host 并发 2/8')).toBeTruthy()
    withCapacity.unmount()

    // Standard 5-seat plan is inside 4–6: no hint row at all.
    const standard = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm', mode: MODE_STANDARD, direction: build }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('预算 4–6 · 复杂 6–10 · 上限 12')
    expect(standard.container.querySelector('[data-aside-hint]')).toBeNull()
    expect(standard.container.textContent).not.toMatch(/轻量/)
    standard.unmount()
  })

  it('never shows runtime aggregates or unbound agent names in the aside', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 4,
        subagentRunning: 2,
        runtimeCapacity: { running: 2, limit: 8 },
        seatAssignments: [bind(seatOf(build, '实现 A'), '实现甲', 'name')],
        runtimeCatalog: 'ok',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('预算 4–6 · 复杂 6–10 · 上限 12')).toBeTruthy()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText(/实现甲/)).toBeNull()
    expect(screen.queryByText('已归位')).toBeNull()
    expect(screen.queryByText('未归位')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
    // mini execution row: 并发 2/8 + green dot, 归位 1/5 dots, no names/tokens/steps/timeline
    const mini = container.querySelector<HTMLElement>('[data-chart="exec-mini"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.textContent).toContain('并发')
    expect(mini.textContent).toContain('2/8')
    expect(mini.textContent).toContain('归位')
    expect(mini.textContent).toContain('1/5')
    expect(mini.getAttribute('aria-label')).toBe('执行概览：Host 并发 2/8，运行中 2；归位 1/5')
    expect(mini.querySelector('[data-mini-running-dot="green"]')).not.toBeNull()
    expect(mini.querySelectorAll('[data-mini-seat-dot]')).toHaveLength(5)
    expect(mini.querySelectorAll('[data-mini-seat-dot][data-bound="true"]')).toHaveLength(1)
    expect(mini.querySelector('[data-mini-capacity-bar="true"]')).not.toBeNull()
    expect(within(mini).queryByText(/已归位|已派|未归位|执行态|实现甲|Token|回合|步|时间线/)).toBeNull()
    expect(container.querySelector('[data-chart="exec-mini"] [data-seat]')).toBeNull()
    expectNoHorizontalScroll(mainOf(container))
  })

  it('adds · 部分 to the mini execution row on a partial catalog and hides the row when unavailable', async () => {
    const { unmount } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 3,
        subagentRunning: 1,
        runtimeCapacity: { running: 1, limit: 8 },
        seatAssignments: [bind(seatOf(build, '实现 A'), '实现甲', 'name')],
        runtimeCatalog: 'partial',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    const mini = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-chart="exec-mini"]')
      if (found === null) throw new Error('mini row missing')
      return found
    })
    expect(mini.textContent).toContain('· 部分')
    expect(within(mini).getByText('1/8')).toBeTruthy()
    expect(within(mini).getByText('1/5')).toBeTruthy()
    expect(mini.getAttribute('aria-label')).toBe('执行概览：Host 并发 1/8，运行中 1；归位 1/5；目录部分可读')
    expect(screen.queryByText(/已归位/)).toBeNull()
    expect(screen.queryByText(/未归位/)).toBeNull()
    unmount()

    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 0,
        subagentRunning: 0,
        runtimeCapacity: { running: 0, limit: 8 },
        seatAssignments: [],
        runtimeCatalog: 'unavailable',
        runtimeObservedAt: '2026-12-30T02:00:00.000Z',
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('预算 4–6 · 复杂 6–10 · 上限 12')).toBeTruthy()
    expect(container.querySelector('[data-chart="exec-mini"]')).toBeNull()
    expect(container.textContent).not.toContain('0/8')
    expect(container.textContent).not.toContain('0/5')
    expect(container.textContent).not.toContain('已归位')
    expect(container.textContent).not.toContain('未归位')
    expect(container.textContent).not.toContain('执行态')
  })

  it('shows the mini row with a capacity dash when capacity is missing but seats are readable, and a muted dot for zero running', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({
        direction: build,
        subagentCount: 1,
        subagentRunning: 0,
        runtimeCapacity: null,
        seatAssignments: [bind(seatOf(build, '实现 A'), '实现甲', 'name')],
        runtimeCatalog: 'ok',
        runtimeObservedAt: OBSERVED,
      }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    await screen.findByText('预算 4–6 · 复杂 6–10 · 上限 12')
    const mini = container.querySelector<HTMLElement>('[data-chart="exec-mini"]') as HTMLElement
    expect(mini).not.toBeNull()
    expect(mini.querySelector('[data-mini-capacity-bar]')).toBeNull()
    expect(mini.querySelector('[data-mini-running-dot="muted"]')).not.toBeNull()
    expect(within(mini).getByText('—')).toBeTruthy()
    expect(within(mini).getByText('1/5')).toBeTruthy()
  })

  it('shows the no-direction hint, available directions and the open button', async () => {
    const openSidebar = vi.fn()
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: null }))}
      variant="aside"
      openSidebar={openSidebar}
    />)
    expect(await screen.findByText('尚未选择方向。')).toBeTruthy()
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>')).toBeTruthy()
    expect(screen.queryByRole('img', { name: /阵型阶段/ })).toBeNull()
    expect(screen.queryByText(/计划 5 席/)).toBeNull()
    expect(screen.queryByText(/执行概览/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '打开编队' }))
    expect(openSidebar).toHaveBeenCalledTimes(1)
  })

  it('shows an error with retry in the aside and recovers on retry', async () => {
    let calls = 0
    const formation = vi.fn(async (): Promise<FormationOutcome> => {
      calls += 1
      return calls === 1
        ? { ok: false, code: 'remote', error: 'boom' }
        : ok(snapshot())
    })
    render(<FormationPanel sessionId="s1" formation={formation} variant="aside" openSidebar={vi.fn()} />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('读取编队失败：boom')
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByText('审查审计')).toBeTruthy()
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

  it('keeps the last snapshot when a poll fails and shows the refresh error', async () => {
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
      expect(await screen.findByText('刷新失败，显示上次读取。')).toBeTruthy()
      expect(screen.getByText('审查审计')).toBeTruthy()
      expect(formation).toHaveBeenCalledTimes(2)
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
