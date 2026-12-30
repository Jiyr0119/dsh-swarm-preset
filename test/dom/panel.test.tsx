import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { FormationPanel } from '../../src/client/FormationPanel'
import type { FormationOutcome } from '../../src/client/remote'
import { loadDirections } from '../../src/host/data'
import type {
  DirectionSpec,
  FormationSnapshot,
  ModeSpec,
  SeatAssignment,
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

const MODE_LITE: ModeSpec = {
  id: 'swarm-lite',
  name: '蜂群 · 轻量模式',
  description: '快速、低风险任务；简单内容直接完成，必要时 1–2 个互补子智能体，最多 4 个。',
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
    availableModes: ['swarm-lite', 'swarm', 'swarm-pro'],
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

function mainOf(container: HTMLElement): HTMLElement {
  const first = container.firstElementChild
  if (!(first instanceof HTMLElement)) throw new Error('panel root missing')
  return first
}

/** Every inline font-size in the rendered panel must be ≥11px (meta floor). */
function smallestFontSize(root: HTMLElement): number {
  let smallest = Number.POSITIVE_INFINITY
  for (const element of [root, ...root.querySelectorAll<HTMLElement>('[style]')]) {
    const raw = element.style.fontSize
    if (!raw.endsWith('px')) continue
    const size = Number.parseFloat(raw)
    if (Number.isFinite(size)) smallest = Math.min(smallest, size)
  }
  return smallest
}

describe('FormationPanel sidebar — plan layer', () => {
  it('renders the KPI strip, stage graph with R/W markers, seat matrix and the four constraint blocks', async () => {
    const { container } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: build }))}
      variant="sidebar"
    />)

    // header: eyebrow, badges, formation, description, source + time
    expect(await screen.findByText('蜂群编队 / 计划层')).toBeTruthy()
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

    // stage graph: ordered semantics, stage numbers, parallel width, seat ids, R/W markers
    const graph = screen.getByRole('region', { name: '阵型' })
    const stages = within(graph).getByRole('list', { name: '阵型阶段' })
    expect(stages.tagName).toBe('OL')
    expect((stages as HTMLElement).style.flexWrap).toBe('wrap')
    expect((stages as HTMLElement).style.overflowX).not.toBe('auto')
    expect(stages.children).toHaveLength(4)
    expect(within(graph).getByText('01')).toBeTruthy()
    expect(within(graph).getByText('02')).toBeTruthy()
    expect(within(graph).getByText('03')).toBeTruthy()
    expect(within(graph).getByText('04')).toBeTruthy()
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
    expect(within(graph).getByText('build-integrate')).toBeTruthy()
    expect(within(graph).getByText('build-verify')).toBeTruthy()

    // build has 3 write seats (W) and 2 read-only seats (R), shown by text + solid/dashed border
    expect(graph.querySelectorAll('[data-access="write"]')).toHaveLength(3)
    expect(graph.querySelectorAll('[data-access="read"]')).toHaveLength(2)
    expect(within(stages).getByText('W backend/**')).toBeTruthy()
    expect(within(stages).getByText('W frontend/**')).toBeTruthy()
    expect(within(stages).getByText('W 集成 / 构建产物')).toBeTruthy()
    expect(within(stages).getAllByText('R 只读')).toHaveLength(2)
    const legend = screen.getByLabelText('写域图例')
    expect(within(legend).getByText('W 写域')).toBeTruthy()
    expect(within(legend).getByText('R 只读')).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(5)
    expect(within(graph).queryByText(/已归位/)).toBeNull()

    // seat matrix: semantics, model distribution, strength bars (1/2/3), R/W column, model policy
    const seats = screen.getByRole('region', { name: '席位' })
    expect(within(seats).getByText('席位')).toBeTruthy()
    expect(within(seats).getByText('建议配置')).toBeTruthy()
    expect(within(seats).getByText('模型分布：主模型 4 · 独立模型 1')).toBeTruthy()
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
    expect(within(seats).getByText('模型策略')).toBeTruthy()
    expect(within(seats).getByText(/实现用主模型；测试用独立模型/)).toBeTruthy()

    // four constraint blocks: gates / mode requirement / write boundary / outputs
    const constraints = screen.getByRole('region', { name: '约束与交付' })
    expect(within(constraints).getByText('计划闸门')).toBeTruthy()
    expect(within(constraints).getByText('要求（提示词约束，不阻断、不自动验收）')).toBeTruthy()
    expect(within(constraints).getByText('构建通过')).toBeTruthy()
    expect(within(constraints).getByText('相关测试通过')).toBeTruthy()
    expect(within(constraints).getByText('独立验收')).toBeTruthy()
    expect(within(constraints).getByText('模式要求')).toBeTruthy()
    expect(within(constraints).getByText('提示词/流程要求，不是平台门禁')).toBeTruthy()
    expect(within(constraints).getByText('模式验收：建议独立验收')).toBeTruthy()
    expect(within(constraints).getByText(MODE_STANDARD.description)).toBeTruthy()
    expect(within(constraints).getByText(/模式不可在会话内热切换/)).toBeTruthy()
    expect(within(constraints).getByText('写域边界')).toBeTruthy()
    expect(within(constraints).getByText('总则：按写域分开')).toBeTruthy()
    expect(within(constraints).getByText('实现 A：backend/**')).toBeTruthy()
    expect(within(constraints).getByText('其他角色只读或只读复核')).toBeTruthy()
    expect(within(constraints).getByText('交付物')).toBeTruthy()
    expect(within(constraints).getByText('diff 与变更说明')).toBeTruthy()
    expect(within(constraints).getByText('接口与回滚说明')).toBeTruthy()

    // guidance folded in <details>, switch hint, honest boundary, source footnote
    const details = container.querySelector('details')
    expect(details).not.toBeNull()
    expect(details?.hasAttribute('open')).toBe(false)
    expect(within(details as HTMLElement).getByText('主理人指引')).toBeTruthy()
    expect(within(details as HTMLElement).getByText(build.leadGuidance)).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')).toBeTruthy()
    expect(screen.getByText(/未归位名单不显示；执行态仅聚合计数与已归位席/)).toBeTruthy()
    expect(screen.getByText('计划层：directions.json · modes.json · 会话 journal（只读快照）；执行态：官方子代理目录聚合（仅计数与已归位席）。')).toBeTruthy()

    // old contradictory copy and old structure are gone; sidebar never offers 打开编队
    expect(screen.queryByText(/不列出子代理名字与运行状态/)).toBeNull()
    expect(screen.queryByText('必须闸门')).toBeNull()
    expect(screen.queryByText('计划槽位')).toBeNull()
    expect(screen.queryByText('打开编队')).toBeNull()

    // no execution block without runtime fields (old Host snapshot)
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()

    // typography floor: body ≥12px, meta ≥11px — no 9.5/10/10.5 leftovers
    expect(smallestFontSize(mainOf(container))).toBeGreaterThanOrEqual(11)
  })

  it('shows review as read-only across the graph, table and summary', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ note: '聚焦发布审查' }))} variant="sidebar" />)
    await screen.findByText('审查审计')
    expect(screen.getByText('备注：聚焦发布审查')).toBeTruthy()
    const graph = screen.getByRole('region', { name: '阵型' })
    const stageList = within(graph).getByRole('list', { name: '阵型阶段' })
    expect(stageList.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stageList.querySelectorAll('[data-access="read"]')).toHaveLength(5)
    expect(within(stageList).getAllByText('R 只读')).toHaveLength(5)
    expect(within(stageList).queryByText(/^W /)).toBeNull()
    expect(within(graph).getByLabelText('并行宽 3')).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '模板岗位：5；3 阶段 · 并行宽 3' })).toBeTruthy()
    expect(screen.getByText('模型分布：独立模型 5')).toBeTruthy()
    const table = screen.getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getAllByRole('img', { name: '强度条：high（3/3）' })).toHaveLength(3)
    expect(within(table).getAllByRole('img', { name: '强度条：medium（2/3）' })).toHaveLength(2)
    expect(within(table).getAllByText('R 只读')).toHaveLength(5)
    expect(screen.getByText('模板 5 岗在标准预算 4–6 内。')).toBeTruthy()
  })

  it('explains the lite 5-seat template vs the cap of 4 without an error tone', async () => {
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-lite', mode: MODE_LITE, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 轻量模式')
    expect(screen.getByRole('listitem', { name: '派员预算：0–2；复杂 2–4' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '提示词上限：4；提示词建议，非硬并发' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '验收：可选；模式要求' })).toBeTruthy()
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.getByText('模板 5 岗 > 轻量上限 4：轻量模式建议把岗位合并/复用为 ≤4 个实际派员。')).toBeTruthy()
    expect(screen.getByText('模式验收：验收可选')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
    // neutral/muted explanation, never an error banner
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('explains the pro 5-seat template vs the minimum of 6 and shows forced verification', async () => {
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO, direction: build }))}
      variant="sidebar"
    />)
    await screen.findByText('蜂群 · 专业模式')
    expect(screen.getByRole('listitem', { name: '派员预算：6–8；复杂 8–12' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '提示词上限：16；提示词建议，非硬并发' })).toBeTruthy()
    expect(screen.getByRole('listitem', { name: '验收：强制；模式要求' })).toBeTruthy()
    expect(screen.getByText('模板 5 岗 < 专业模式最低 6 个实际派员：建议在模板之外补充独立验收/反方/交叉检查等第 1 个角色（额外角色不参与席位归位）。')).toBeTruthy()
    expect(screen.getByText('模式验收：强制独立验收 + 反方')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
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
    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ direction: custom }))}
      variant="sidebar"
    />)
    expect(await screen.findAllByText('自定义阶段')).toHaveLength(2)
    expect(screen.getByRole('listitem', { name: '模板岗位：1；1 阶段 · 并行宽 1' })).toBeTruthy()
    const graph = screen.getByRole('region', { name: '阵型' })
    const stages = within(graph).getByRole('list', { name: '阵型阶段' })
    expect(stages.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(stages.querySelectorAll('[data-access="read"]')).toHaveLength(0)
    expect(stages.querySelectorAll('[data-access="other"]')).toHaveLength(1)
    expect(within(graph).getByText('· 人工确认')).toBeTruthy()
    expect(within(graph).getByText('自定义模型 · extreme')).toBeTruthy()
    expect(within(graph).getByText('未归位')).toBeTruthy()
    // unknown effort renders the raw wording with zero active segments (0/3)
    const table = screen.getByRole('table', { name: '席位配置（建议）' })
    expect(within(table).getByRole('img', { name: '强度条：extreme（0/3）' })).toBeTruthy()
    expect(within(table).getByText('extreme')).toBeTruthy()
    expect(within(table).getByText('· 人工确认')).toBeTruthy()
    expect(screen.getByText('模型分布：自定义模型 1')).toBeTruthy()
    // outside the standard budget range: only the constant reconciliation line is shown
    expect(screen.getByText('模板岗位可拆分/复用；派员预算与上限是提示词建议，不是硬并发；实际并发受 Host 设置限制。')).toBeTruthy()
    expect(screen.queryByText(/标准预算/)).toBeNull()
  })

  it('explains a non-swarm conversation instead of fabricating a formation', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({
      swarm: false, preset: 'standard', mode: null, direction: null, updatedAt: undefined, source: undefined,
    }))} variant="sidebar" />)
    expect(await screen.findByText('当前会话不是蜂群模式')).toBeTruthy()
    expect(screen.getByText(/只有以 swarm-lite \/ swarm \/ swarm-pro 创建的会话/)).toBeTruthy()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
  })

  it('shows the available directions and the switch hint when none is chosen', async () => {
    render(<FormationPanel sessionId="s1" formation={async () => ok(snapshot({ direction: null, source: 'tool' }))} variant="sidebar" />)
    expect(await screen.findByText('尚未选择方向')).toBeTruthy()
    expect(screen.getByText('蜂群编队 / 计划层')).toBeTruthy()
    expect(screen.getByText(/主理人选择 · /)).toBeTruthy()
    expect(screen.getByText('Research · research')).toBeTruthy()
    expect(screen.getByText('Independent · independent')).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。')).toBeTruthy()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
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

describe('FormationPanel sidebar — execution aggregate (M2)', () => {
  it('renders counts, capacity, bound seats and per-seat bindings when the catalog is ok', async () => {
    const assignments: SeatAssignment[] = [
      bind(seatOf(build, '实现 A'), '实现甲', 'name'),
      bind(seatOf(build, '实现 B'), '实现乙', 'tool'),
      // An unmatched seat id must never leak its agent name or count toward 已归位.
      bind('review-logic', '漏出名字', 'name'),
    ]
    render(<FormationPanel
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
    expect(within(exec).getByText('官方子代理目录聚合')).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已派：4；含下级/已结束' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '运行中：2；当前运行中的子代理' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '占用/上限：2/8；Host 并发容量' })).toBeTruthy()
    expect(within(exec).getByRole('listitem', { name: '已归位：2/5；已绑定模板席 / 5 个模板席（额外派员不入表）' })).toBeTruthy()
    expect(within(exec).getByText(/观察时间：/)).toBeTruthy()
    expect(within(exec).getByText('已归位代理显示在席位旁；不列未归位名单与运行状态控制；实时成员与时间线看官方「子智能体」分栏或 dsh-context 编队。')).toBeTruthy()
    // no progress/completion/percentage or names inside the aggregate
    expect(within(exec).queryByText(/%/)).toBeNull()
    expect(within(exec).queryByText(/实现甲|实现乙|漏出名字/)).toBeNull()
    expect(within(exec).queryByText(/子代理目录不可用/)).toBeNull()
    expect(within(exec).queryByText(/目录部分可读/)).toBeNull()

    // bindings appear next to the matching seats only, with a named/tool source label
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).getByText('已归位 · 实现甲')).toBeTruthy()
    expect(within(graph).getByText('已归位 · 实现乙')).toBeTruthy()
    expect(within(graph).getByText('命名归位')).toBeTruthy()
    expect(within(graph).getByText('登记归位')).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(3)
    expect(within(graph).queryByText(/漏出名字/)).toBeNull()
    expect(within(graph).getByText('已归位 · 实现甲').closest('[data-seat]')?.getAttribute('data-seat')).toBe(seatOf(build, '实现 A'))
    expect(within(graph).getByText('已归位 · 实现乙').closest('[data-seat]')?.getAttribute('data-seat')).toBe(seatOf(build, '实现 B'))
    // the old plan-only rows remain, and the aggregate never replaces them
    expect(screen.getByRole('listitem', { name: '模板岗位：5；4 阶段 · 并行宽 2' })).toBeTruthy()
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
    const graph = screen.getByRole('region', { name: '阵型' })
    expect(within(graph).getByText('已归位 · 架构甲')).toBeTruthy()
    expect(within(graph).getAllByText('未归位')).toHaveLength(4)
  })

  it('renders no execution block for a pre-M2 snapshot (no runtime fields)', async () => {
    const legacy = snapshot({ direction: build, subagentCount: null })
    const { unmount } = render(<FormationPanel sessionId="s1" formation={async () => ok(legacy)} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 计划层')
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
      runtimeCatalog: null,
      runtimeObservedAt: null,
    })
    render(<FormationPanel sessionId="s1" formation={async () => ok(emptyRuntime)} variant="sidebar" />)
    await screen.findByText('蜂群编队 / 计划层')
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText('运行中')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
    expect(screen.queryByText('观察时间：')).toBeNull()
  })
})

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
    expect(screen.getByText('架构 → 并行实现 → 集成 → 验收')).toBeTruthy()

    // mini stage strip: proportional segments labelled 01×N, W stages marked with stripes + W
    const strip = screen.getByRole('img', {
      name: '阵型阶段：01 架构 1 席（只读）；02 实现 2 席（写域）；03 集成 1 席（写域）；04 验收 1 席（只读）',
    })
    expect(within(strip).getByText('01×1')).toBeTruthy()
    expect(within(strip).getByText('02×2')).toBeTruthy()
    expect(within(strip).getByText('03×1')).toBeTruthy()
    expect(within(strip).getByText('04×1')).toBeTruthy()
    expect(within(strip).getAllByText('W')).toHaveLength(2)
    expect(strip.querySelectorAll('[data-access="write"]')).toHaveLength(2)
    expect(strip.querySelectorAll('[data-access="read"]')).toHaveLength(2)

    // read/write totals, explicit budget line and mini budget bar
    expect(screen.getByText('计划 5 席 · 只读 2 · 写域 3')).toBeTruthy()
    expect(screen.getByText('预算 4–6 · 复杂 6–10 · 上限 12')).toBeTruthy()
    expect(screen.getByRole('img', { name: '预算条：计划 5 席，常规 4–6，复杂 6–10，上限 12' })).toBeTruthy()
    expect(screen.getByText('关键闸门：构建通过、相关测试通过、独立验收')).toBeTruthy()
    expect(screen.getByText('验收：建议独立验收')).toBeTruthy()
    expect(screen.getByText(/用户选择 · /)).toBeTruthy()
    expect(screen.getByText('切换方向：/swarm direction <id>')).toBeTruthy()

    // the aside never duplicates the full plan: no table, no stage nodes, no unbound names
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('席位')).toBeNull()
    expect(screen.queryByText('模板岗位')).toBeNull()
    expect(screen.queryByText('计划闸门')).toBeNull()
    expect(screen.queryByText('未归位')).toBeNull()
    expect(screen.queryByText('已归位')).toBeNull()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText(/实现 A|独立测试/)).toBeNull()
    expect(smallestFontSize(mainOf(container))).toBeGreaterThanOrEqual(11)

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
    const strip = screen.getByRole('img', {
      name: '阵型阶段：01 独立审查 3 席（只读）；02 反方 1 席（只读）；03 裁决 1 席（只读）',
    })
    expect(within(strip).getByText('01×3')).toBeTruthy()
    expect(within(strip).getByText('02×1')).toBeTruthy()
    expect(within(strip).getByText('03×1')).toBeTruthy()
    expect(strip.querySelectorAll('[data-access="write"]')).toHaveLength(0)
    expect(within(strip).queryByText('W')).toBeNull()
    expect(screen.getByText('计划 5 席 · 只读 5 · 写域 0')).toBeTruthy()
    expect(screen.getByText('关键闸门：问题按严重度分级、至少一个独立裁决、只读')).toBeTruthy()
    expect(screen.getByText('验收：建议独立验收')).toBeTruthy()
    expect(container.textContent).not.toMatch(/不列出子代理名字与运行状态/)
  })

  it('shows neutral merge/expand hints for lite overflow and pro under-budget plans', async () => {
    const { unmount } = render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-lite', mode: MODE_LITE, direction: build }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('轻量建议合并至 ≤4')).toBeTruthy()
    expect(screen.getByText('预算 0–2 · 复杂 2–4 · 上限 4')).toBeTruthy()
    expect(screen.getByText('验收：验收可选')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    unmount()

    render(<FormationPanel
      sessionId="s1"
      formation={async () => ok(snapshot({ preset: 'swarm-pro', mode: MODE_PRO, direction: build }))}
      variant="aside"
      openSidebar={vi.fn()}
    />)
    expect(await screen.findByText('专业建议补至 ≥6')).toBeTruthy()
    expect(screen.getByText('预算 6–8 · 复杂 8–12 · 上限 16')).toBeTruthy()
    expect(screen.getByText('验收：强制独立验收 + 反方')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('never shows runtime aggregates or unbound agent names in the aside', async () => {
    render(<FormationPanel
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
    expect(await screen.findByText('计划 5 席 · 只读 2 · 写域 3')).toBeTruthy()
    expect(screen.queryByText('执行态（只读聚合）')).toBeNull()
    expect(screen.queryByText(/实现甲/)).toBeNull()
    expect(screen.queryByText('已归位')).toBeNull()
    expect(screen.queryByText('未归位')).toBeNull()
    expect(screen.queryByText('已派')).toBeNull()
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
