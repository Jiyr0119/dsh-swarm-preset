/**
 * Pure execution-layer models for the formation charts (no React, no DOM).
 *
 * The client only ever shows seats that are both (a) planned in the current direction
 * and (b) matched by `seatId` **and** `agentId` across `seatAssignments` and
 * `seatRuntime`; the first match per seat wins. Unmatched runtime entries are dropped
 * before any name or field is read, so an unbound agent name can never leak.
 *
 * Honest states and missing data:
 * - `running === true` → 运行中; `running === false` → 未运行; `running === null` →
 *   状态未知 (`live` only records residency and never decides the run state).
 *   Nothing is ever labelled complete/failed.
 * - `null` projection fields render as `—` (never 0), with a footnote.
 * - The timeline never fabricates an end from the current clock: a running seat ends
 *   at the observation time, an ended seat at its last turn end, and a seat without
 *   an end only gets a start dot. Missing observed time / created time → no bars.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/executionModel
 */
import type {
  DirectionSpec,
  FormationSnapshot,
  RoleSpec,
  RuntimeCapacity,
  RuntimeCatalog,
  SeatAssignment,
  SeatRuntime,
} from '../shared'
import { plannedSeats, type Access } from './planModel'

/** Finite non-negative number, otherwise null. Used for counts, tokens and epoch ms. */
export function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

export function finiteCount(value: unknown): number | null {
  return numberOrNull(value)
}

export function timestampOf(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (typeof value === 'string') {
    if (value === '') return null
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return numberOrNull(value)
}

export interface RuntimeView {
  readonly present: boolean
  readonly catalog: RuntimeCatalog | null
  readonly observedAt: string | null
  readonly observedAtMs: number | null
  readonly dispatched: number | null
  readonly running: number | null
  readonly capacity: RuntimeCapacity | null
  readonly assignments: readonly SeatAssignment[]
  /** `null` when the snapshot predates the seat projection (old Host). */
  readonly seatRuntime: readonly SeatRuntime[] | null
}

/**
 * Read the optional runtime aggregate. A pre-M2 Host only sent `subagentCount`
 * (usually null) and has neither `runtimeCatalog` nor `seatRuntime`, so "has runtime"
 * keys off the newer fields; an old snapshot renders no execution block.
 */
export function runtimeOf(snapshot: FormationSnapshot): RuntimeView {
  const catalog = snapshot.runtimeCatalog ?? null
  const observedAt = typeof snapshot.runtimeObservedAt === 'string' && snapshot.runtimeObservedAt !== ''
    ? snapshot.runtimeObservedAt
    : null
  const observedAtMs = typeof observedAt === 'string' ? timestampOf(observedAt) : null
  const capacity = snapshot.runtimeCapacity !== undefined && snapshot.runtimeCapacity !== null
    ? snapshot.runtimeCapacity
    : null
  const assignments = Array.isArray(snapshot.seatAssignments) ? snapshot.seatAssignments : []
  const seatRuntime = Array.isArray(snapshot.seatRuntime) ? snapshot.seatRuntime : null
  const dispatched = finiteCount(snapshot.subagentCount)
  const running = finiteCount(snapshot.subagentRunning)
  const present = catalog !== null
    || observedAt !== null
    || capacity !== null
    || assignments.length > 0
    || running !== null
    || dispatched !== null
  return { present, catalog, observedAt, observedAtMs, dispatched, running, capacity, assignments, seatRuntime }
}

// ---------------------------------------------------------------------------
// Capacity row + seat dot matrix
// ---------------------------------------------------------------------------

export interface CapacityModel {
  readonly unavailable: boolean
  /** `2/8` or `—` (never a fabricated 0). */
  readonly text: string
  readonly percent: number
  readonly showBar: boolean
  readonly limit: number | null
  readonly runningSlots: number | null
  readonly runningCount: number | null
  readonly runningText: string
  readonly dot: 'green' | 'muted'
  readonly note: string | null
  readonly ariaLabel: string
}

export const AGENTS_UNAVAILABLE_NOTE = '子代理状态不可用：运行中未知，显示 —（不代表 0）。'

/** Host concurrency capacity: running/limit bar, `2/8`, and a running indicator. */
export function capacityModel(view: RuntimeView): CapacityModel {
  const unavailable = view.catalog === 'unavailable'
  const limitRaw = view.capacity?.limit
  const runningRaw = view.capacity?.running
  const limit = typeof limitRaw === 'number' && Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : null
  const runningSlots = numberOrNull(runningRaw)
  const runningCount = view.running
  if (unavailable) {
    return {
      unavailable: true,
      text: '—',
      percent: 0,
      showBar: false,
      limit: null,
      runningSlots: null,
      runningCount: null,
      runningText: '运行中 —',
      dot: 'muted',
      note: null,
      ariaLabel: 'Host 并发容量：—；运行中 —（子代理目录不可用）',
    }
  }
  const showBar = limit !== null && runningSlots !== null
  const text = showBar && limit !== null && runningSlots !== null ? `${runningSlots}/${limit}` : '—'
  const percent = showBar && limit !== null && runningSlots !== null
    ? Math.max(0, Math.min(100, (runningSlots / limit) * 100))
    : 0
  let runningText: string
  let dot: 'green' | 'muted'
  let note: string | null = null
  if (runningCount === null) {
    runningText = '运行中 —'
    dot = 'muted'
    note = AGENTS_UNAVAILABLE_NOTE
  } else if (runningCount > 0) {
    runningText = `运行中 ${runningCount}`
    dot = 'green'
  } else {
    runningText = '运行中 0'
    dot = 'muted'
  }
  const ariaLabel = `Host 并发容量：${text}；${runningText}${note === null ? '' : `；${note}`}`
  return { unavailable, text, percent, showBar, limit, runningSlots, runningCount, runningText, dot, note, ariaLabel }
}

export interface SeatDot {
  readonly seatId: string
  readonly bound: boolean
}

export interface SeatDotsModel {
  readonly total: number
  readonly bound: number
  readonly dots: readonly SeatDot[]
  readonly text: string
  readonly unavailable: boolean
  readonly ariaLabel: string
}

/** First assignment per planned seat id; unmatched seat ids are ignored. */
export function boundAssignmentsBySeat(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
): Map<string, SeatAssignment> {
  const plannedIds = new Set(plannedSeats(direction).map((seat) => seat.seatId))
  const bySeat = new Map<string, SeatAssignment>()
  for (const assignment of assignments) {
    if (typeof assignment.seatId !== 'string' || assignment.seatId === '') continue
    if (typeof assignment.agentId !== 'string' || assignment.agentId === '') continue
    if (!plannedIds.has(assignment.seatId)) continue
    if (!bySeat.has(assignment.seatId)) bySeat.set(assignment.seatId, assignment)
  }
  return bySeat
}

/** Planned seats in role order: solid = bound, hollow = unbound. Unavailable → `—`. */
export function seatDotsModel(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
  unavailable: boolean,
): SeatDotsModel {
  const planned = plannedSeats(direction)
  if (planned.length === 0) {
    return {
      total: 0,
      bound: 0,
      dots: [],
      text: '—',
      unavailable,
      ariaLabel: '归位点阵：—（无带 id 的计划席位）',
    }
  }
  if (unavailable) {
    return {
      total: planned.length,
      bound: 0,
      dots: [],
      text: '—',
      unavailable: true,
      ariaLabel: '归位点阵：—（子代理目录不可用）',
    }
  }
  const bound = boundAssignmentsBySeat(direction, assignments)
  const dots: SeatDot[] = planned.map((seat) => ({ seatId: seat.seatId, bound: bound.has(seat.seatId) }))
  const boundCount = dots.filter((dot) => dot.bound).length
  const detail = dots.map((dot) => `${dot.seatId} ${dot.bound ? '已归位' : '未归位'}`).join('；')
  return {
    total: planned.length,
    bound: boundCount,
    dots,
    text: `${boundCount}/${planned.length}`,
    unavailable: false,
    ariaLabel: `归位点阵：${boundCount}/${planned.length}（${detail}）`,
  }
}

// ---------------------------------------------------------------------------
// Seat execution resolution + state
// ---------------------------------------------------------------------------

export interface SeatExecution {
  readonly seatId: string
  readonly stageIndex: number
  readonly stageName: string
  readonly role: RoleSpec
  readonly access: Access
  readonly assignment: SeatAssignment
  readonly runtime: SeatRuntime
}

/**
 * Match planned seats (role order) with `seatAssignments` and `seatRuntime` by both
 * `seatId` and `agentId`; first match per seat wins. Unmatched entries never appear.
 */
export function resolveSeatExecutions(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
  seatRuntime: readonly SeatRuntime[] | null | undefined,
): SeatExecution[] {
  if (!Array.isArray(seatRuntime) || seatRuntime.length === 0) return []
  const assignmentBySeat = boundAssignmentsBySeat(direction, assignments)
  const runtimeBySeat = new Map<string, SeatRuntime[]>()
  for (const runtime of seatRuntime) {
    if (typeof runtime?.seatId !== 'string' || runtime.seatId === '') continue
    if (typeof runtime.agentId !== 'string' || runtime.agentId === '') continue
    const list = runtimeBySeat.get(runtime.seatId)
    if (list === undefined) runtimeBySeat.set(runtime.seatId, [runtime])
    else list.push(runtime)
  }
  const out: SeatExecution[] = []
  for (const seat of plannedSeats(direction)) {
    const assignment = assignmentBySeat.get(seat.seatId)
    if (assignment === undefined) continue
    const candidates = runtimeBySeat.get(seat.seatId) ?? []
    const runtime = candidates.find((entry) => entry.agentId === assignment.agentId)
    if (runtime === undefined) continue
    out.push({
      seatId: seat.seatId,
      stageIndex: seat.stageIndex,
      stageName: seat.stageName,
      role: seat.role,
      access: seat.access,
      assignment,
      runtime,
    })
  }
  return out
}

export type SeatStateKey = 'running' | 'idle' | 'unknown'

export interface SeatState {
  readonly key: SeatStateKey
  readonly label: '运行中' | '未运行' | '状态未知'
  readonly shape: 'solid' | 'ring' | 'dashed-ring'
}

/**
 * Three honest states only: running (solid green dot), known-not-running
 * (hollow ring, 未运行; `running === false`) and unknown (dashed ring,
 * 状态未知; `running === null`). `live` describes residency and must never
 * turn an unknown run state into a certain "未运行". Never "completed"/"failed".
 */
export function seatStateOf(runtime: SeatRuntime): SeatState {
  if (runtime.running === true) return { key: 'running', label: '运行中', shape: 'solid' }
  if (runtime.running === false) return { key: 'idle', label: '未运行', shape: 'ring' }
  return { key: 'unknown', label: '状态未知', shape: 'dashed-ring' }
}

// ---------------------------------------------------------------------------
// Token / counts / model / recent activity
// ---------------------------------------------------------------------------

/** Compact token count: `12.3k`, `1.2M`, `999`, `0`; null → `—`. */
export function formatTokens(tokens: number | null | undefined): string {
  if (typeof tokens !== 'number' || !Number.isFinite(tokens) || tokens < 0) return '—'
  if (tokens < 1000) return String(Math.round(tokens))
  if (tokens < 999_950) {
    const rounded = Math.round((tokens / 1000) * 10) / 10
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}k`
  }
  const rounded = Math.round((tokens / 1_000_000) * 10) / 10
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}M`
}

/** Local HH:mm for an epoch-ms timestamp; invalid → `—`. */
export function formatClock(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—'
  try {
    const date = new Date(ms)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  } catch {
    return '—'
  }
}

export interface TokenBarModel {
  readonly text: string
  readonly percent: number
  readonly exact: number | null
  readonly max: number | null
  readonly ariaLabel: string
}

/** Token bar relative to the max among bound seats; exact value is exposed via aria. */
export function tokenBarModel(runtime: SeatRuntime, maxTokens: number | null, seatId: string): TokenBarModel {
  const exact = numberOrNull(runtime.tokens)
  if (exact === null) {
    return {
      text: '—',
      percent: 0,
      exact: null,
      max: maxTokens,
      ariaLabel: `Token 用量 · ${seatId}：—（投影缺失，不代表 0）`,
    }
  }
  const max = maxTokens !== null && maxTokens > 0 ? maxTokens : null
  const percent = max === null ? 0 : Math.max(0, Math.min(100, (exact / max) * 100))
  const text = formatTokens(exact)
  return {
    text,
    percent,
    exact,
    max,
    ariaLabel: `Token 用量 · ${seatId}：精确 ${exact}（${text}）；相对已归位席最大值 ${max === null ? '—' : max}`,
  }
}

/** Max token value among matched executions, or null when no seat reports tokens. */
export function tokenMax(executions: readonly SeatExecution[]): number | null {
  let max: number | null = null
  for (const execution of executions) {
    const tokens = numberOrNull(execution.runtime.tokens)
    if (tokens === null) continue
    max = max === null ? tokens : Math.max(max, tokens)
  }
  return max
}

/** `{turns} 回合 · {steps} 步`; missing fields show `—` (never 0 unless truly 0). */
export function seatCountsText(runtime: SeatRuntime): string {
  const turns = numberOrNull(runtime.turns)
  const steps = numberOrNull(runtime.steps)
  return `${turns === null ? '—' : turns} 回合 · ${steps === null ? '—' : steps} 步`
}

/** `provider/model · effort` from the actual projection, or `—`. */
export function actualModelText(runtime: SeatRuntime): string {
  const model = typeof runtime.model === 'string' && runtime.model.trim() !== '' ? runtime.model.trim() : null
  const provider = typeof runtime.provider === 'string' && runtime.provider.trim() !== '' ? runtime.provider.trim() : null
  const effort = typeof runtime.effort === 'string' && runtime.effort.trim() !== '' ? runtime.effort.trim() : null
  // Without a model id there is no "actual model" to show; provider/effort alone is not one.
  const base = model === null ? null : provider === null ? model : `${provider}/${model}`
  if (base === null) return '—'
  return effort === null ? base : `${base} · ${effort}`
}

export interface RecentActivity {
  readonly kind: 'started' | 'ended' | 'none'
  readonly at: number | null
  readonly text: string
}

/**
 * Recent activity in words: a running seat's open turn start (`activeSince`) wins;
 * otherwise its last turn end; otherwise `—`.
 */
export function recentActivityOf(runtime: SeatRuntime): RecentActivity {
  const activeSince = numberOrNull(runtime.activeSince)
  if (runtime.running === true && activeSince !== null) {
    return { kind: 'started', at: activeSince, text: `本轮开始 ${formatClock(activeSince)}` }
  }
  const ended = numberOrNull(runtime.lastTurnEndedAt)
  if (ended !== null) {
    return { kind: 'ended', at: ended, text: `最近回合结束 ${formatClock(ended)}` }
  }
  return { kind: 'none', at: null, text: '—' }
}

/**
 * Whether any displayed projection field is missing for this seat, so the section can
 * show the `— 不代表 0` footnote. Healthy ended seats (no `activeSince`) do not count
 * as missing; a running seat with `activeSince` does not need `lastTurnEndedAt`.
 */
export function hasProjectionGap(runtime: SeatRuntime): boolean {
  if (seatStateOf(runtime).key === 'unknown') return true
  if (numberOrNull(runtime.tokens) === null) return true
  if (numberOrNull(runtime.turns) === null || numberOrNull(runtime.steps) === null) return true
  if (numberOrNull(runtime.createdAt) === null) return true
  if (recentActivityOf(runtime).kind === 'none') return true
  if (actualModelText(runtime) === '—') return true
  if (runtime.inherited === null) return true
  return false
}

// ---------------------------------------------------------------------------
// Dispatch timeline
// ---------------------------------------------------------------------------

export const TIMELINE_CAPTION = '时间线来自目录创建时间与最近回合结束时间；运行中席位延伸至观察时间，无结束时间仅画起点；不代表阶段进度或完成度。'

export type TimelineKind = 'running' | 'ended' | 'start'

export interface TimelineRow {
  readonly seatId: string
  readonly roleName: string
  readonly agentName: string
  readonly kind: TimelineKind
  readonly createdAt: number
  readonly endAt: number | null
  readonly startPercent: number
  readonly endPercent: number
  readonly text: string
  readonly ariaLabel: string
}

export interface TimelineModel {
  readonly canDraw: boolean
  readonly rows: readonly TimelineRow[]
  readonly observedAtMs: number | null
  readonly axisStart: number | null
  readonly axisEnd: number | null
  readonly missingCreated: readonly string[]
  readonly notes: readonly string[]
  readonly caption: string
}

/**
 * Per-seat timeline: start = catalog createdAt; end = observation time while running,
 * last turn end when ended, or none (start dot only). No current clock is ever used.
 * Missing observation time or created time → no bars + an explicit note.
 */
export function timelineModel(
  direction: DirectionSpec,
  assignments: readonly SeatAssignment[],
  seatRuntime: readonly SeatRuntime[] | null | undefined,
  observedAt: string | null,
): TimelineModel {
  const executions = resolveSeatExecutions(direction, assignments, seatRuntime)
  const observedAtMs = timestampOf(observedAt)
  const missingCreated: string[] = []
  if (observedAtMs === null) {
    return {
      canDraw: false,
      rows: [],
      observedAtMs: null,
      axisStart: null,
      axisEnd: null,
      missingCreated,
      notes: ['观察时间缺失，时间线不绘制（不使用当前时间代替）。'],
      caption: TIMELINE_CAPTION,
    }
  }
  const raw: Array<{ execution: SeatExecution; createdAt: number; endAt: number | null; kind: TimelineKind }> = []
  for (const execution of executions) {
    const createdAt = numberOrNull(execution.runtime.createdAt)
    if (createdAt === null) {
      missingCreated.push(execution.role.name)
      continue
    }
    let kind: TimelineKind
    let endAt: number | null
    if (execution.runtime.running === true) {
      kind = 'running'
      endAt = observedAtMs
    } else {
      const ended = numberOrNull(execution.runtime.lastTurnEndedAt)
      if (ended !== null) {
        kind = 'ended'
        endAt = ended
      } else {
        const timelineEnd = numberOrNull(execution.runtime.timelineEnd)
        if (timelineEnd !== null) {
          kind = 'ended'
          endAt = timelineEnd
        } else {
          kind = 'start'
          endAt = null
        }
      }
    }
    if (endAt !== null) endAt = Math.max(createdAt, endAt)
    raw.push({ execution, createdAt, endAt, kind })
  }
  if (raw.length === 0) {
    return {
      canDraw: false,
      rows: [],
      observedAtMs,
      axisStart: null,
      axisEnd: null,
      missingCreated,
      notes: ['缺少目录创建时间，时间线不绘制。'],
      caption: TIMELINE_CAPTION,
    }
  }
  const notes: string[] = []
  if (missingCreated.length > 0) notes.push(`部分席位缺少目录创建时间，未绘制其时间线：${missingCreated.join('、')}。`)
  const starts = raw.map((item) => item.createdAt)
  const axisStart = Math.min(...starts)
  let axisEnd = Math.max(...starts)
  for (const item of raw) {
    axisEnd = Math.max(axisEnd, item.endAt ?? observedAtMs)
  }
  const span = axisEnd - axisStart
  const pct = (value: number): number => (span > 0 ? Math.max(0, Math.min(100, ((value - axisStart) / span) * 100)) : 0)
  const rows: TimelineRow[] = raw.map(({ execution, createdAt, endAt, kind }) => {
    const startPercent = pct(createdAt)
    const endPercent = endAt === null ? startPercent : pct(endAt)
    const startClock = formatClock(createdAt)
    const endClock = endAt === null ? null : formatClock(endAt)
    let text: string
    if (kind === 'running') text = `起点 ${startClock} → 观察 ${endClock ?? '—'}（运行中，延伸至观察时间）`
    else if (kind === 'ended') text = `起点 ${startClock} → ${endClock ?? '—'}（最近回合结束）`
    else text = `起点 ${startClock}（无结束时间，仅画起点）`
    const tail = kind === 'running' ? '运行中不等于完成' : kind === 'ended' ? '最近回合结束不代表完成' : '仅画起点'
    const agentName = execution.assignment.agentName === '' ? execution.runtime.agentName : execution.assignment.agentName
    return {
      seatId: execution.seatId,
      roleName: execution.role.name,
      agentName,
      kind,
      createdAt,
      endAt,
      startPercent,
      endPercent,
      text,
      ariaLabel: `时间线 · ${execution.role.name}：${text}；${tail}`,
    }
  })
  return { canDraw: true, rows, observedAtMs, axisStart, axisEnd, missingCreated, notes, caption: TIMELINE_CAPTION }
}

// ---------------------------------------------------------------------------
// Compact summary (aside) execution row
// ---------------------------------------------------------------------------

export interface MiniExecModel {
  readonly visible: boolean
  readonly capacityText: string
  readonly capacityPercent: number
  readonly capacityBar: boolean
  readonly runningCount: number | null
  readonly runningDot: 'green' | 'muted'
  readonly bound: number
  readonly total: number
  readonly dots: readonly SeatDot[]
  readonly dotsText: string
  readonly partial: boolean
  readonly ariaLabel: string
}

/**
 * Summary row: only when the catalog is readable (ok/partial) and either capacity or
 * planned seats are readable. Unavailable → hidden (never shows 0). No names, tokens,
 * steps or timeline; visible wording uses 并发 / 归位 / 部分 only.
 */
export function miniExecModel(view: RuntimeView, direction: DirectionSpec): MiniExecModel {
  const readableCatalog = view.catalog === 'ok' || view.catalog === 'partial'
  const limit = view.capacity?.limit
  const runningSlots = numberOrNull(view.capacity?.running)
  const limitValid = typeof limit === 'number' && Number.isFinite(limit) && limit > 0
  const capacityReadable = limitValid && runningSlots !== null
  const seatDots = seatDotsModel(direction, view.assignments, false)
  const seatsReadable = seatDots.total > 0
  const visible = readableCatalog && (capacityReadable || seatsReadable)
  const capacityText = capacityReadable && limitValid && runningSlots !== null ? `${runningSlots}/${limit}` : '—'
  const capacityPercent = capacityReadable && limitValid && runningSlots !== null
    ? Math.max(0, Math.min(100, (runningSlots / limit) * 100))
    : 0
  const runningCount = view.running
  const runningDot: 'green' | 'muted' = runningCount !== null && runningCount > 0 ? 'green' : 'muted'
  const dots = capacityReadable || seatsReadable ? seatDots.dots : []
  const dotsText = seatsReadable ? seatDots.text : '—'
  const partial = view.catalog === 'partial'
  if (!visible) {
    return {
      visible: false,
      capacityText,
      capacityPercent,
      capacityBar: capacityReadable,
      runningCount,
      runningDot,
      bound: seatDots.bound,
      total: seatDots.total,
      dots: [],
      dotsText,
      partial,
      ariaLabel: '',
    }
  }
  const runningPart = runningCount === null ? '运行中未知' : `运行中 ${runningCount}`
  const ariaLabel = `执行概览：Host 并发 ${capacityText}，${runningPart}；归位 ${dotsText}${partial ? '；目录部分可读' : ''}`
  return {
    visible: true,
    capacityText,
    capacityPercent,
    capacityBar: capacityReadable,
    runningCount,
    runningDot,
    bound: seatDots.bound,
    total: seatDots.total,
    dots,
    dotsText,
    partial,
    ariaLabel,
  }
}
