/**
 * Pure models for the Swarm Formation network, fleet timeline and token share.
 *
 * The network is driven by `snapshot.agentNodes` (every descendant: assigned seats,
 * unassigned direct/nested members and nested descendants). It is deliberately
 * separate from the legacy seat-runtime projection: when `agentNodes` is absent
 * (old Host) or the catalog is unavailable, the graph falls back to the plan layer
 * and says so — it never invents members, run states, tokens or timeline ends.
 *
 * Honest-state rules:
 * - `execution`: `live` (agentNodes non-empty and catalog not unavailable),
 *   `empty` (catalog readable, zero members) or `unavailable` (old Host /
 *   catalog unavailable → plan-only, counts render as `—`, never `0`).
 * - Member status: running=true → 运行中; running=false → 未运行;
 *   running=null → 状态未知; planned seat with no member → 未归位.
 * - `parentId` → an agent present in `agentNodes` is nested under that agent.
 *   Otherwise depth ≤ 1 (or a null parentId) is treated as direct under the lead
 *   (the root session id); a deeper member with a missing parent falls back to the
 *   `机动 / 未归位` group with an explicit note.
 * - Seat assignment is claimed once, in catalog order; duplicate or out-of-plan
 *   seat ids become mobile members instead of silently overwriting a seat.
 * - Timelines use only recorded timestamps: start = createdAt; end = observation
 *   time (running) or timelineEnd / lastTurnEndedAt (closed/unknown); no end →
 *   start dot only; missing observed time never falls back to the current clock.
 * - Token totals only add known values; unknown values are counted separately and
 *   are never treated as 0.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formationGraphModel
 */
import {
  MAX_AGENT_NODES,
  type AgentNode,
  type DirectionSpec,
  type FormationSnapshot,
  type RoleSpec,
} from '../shared'
import {
  accessOf,
  pad2,
  plannedSeats,
  seatIdOf,
  sourceLabel,
  stageHasWrite,
  type AccessKind,
} from './planModel'
import { formatClock, formatTokens, numberOrNull, timestampOf } from './executionModel'

/** Fallback width when the DOM cannot be measured (jsdom, SSR, hidden tab). */
export const FORMATION_GRAPH_FALLBACK_WIDTH = 440
/** At or above this container width the network uses the wide column layout. */
export const FORMATION_GRAPH_WIDE_MIN_WIDTH = 560
/** Hard cap on members drawn from a snapshot (mirrors the Host contract). */
export const FORMATION_GRAPH_MAX_NODES = MAX_AGENT_NODES
/** Shared token scope wording for the graph, timeline, token bar, mini card and aria. */
export const TOKEN_SCOPE_NOTE = 'Token 口径：子代理会话累计（四桶合计，含缓存读；fork 含继承历史，父子可能重复计入；不含主理人，主理人总量另见「会话成本」；非计费）。'

export type AgentStatus = 'running' | 'idle' | 'unknown' | 'planned'
export type FormationLayout = 'wide' | 'narrow'
export type GraphExecution = 'live' | 'empty' | 'unavailable'
export type GraphEdgeKind =
  | 'lead-stage'
  | 'stage-seat'
  | 'seat-agent'
  | 'lead-mobile'
  | 'mobile-agent'
  | 'parent-child'
export type GraphUnassignedReason = 'none' | 'no-seat' | 'duplicate-seat' | 'unknown-seat'

/** Same status words as the legacy seat cards, plus the plan-only `planned` state. */
export function statusTextOf(status: AgentStatus): string {
  if (status === 'running') return '运行中'
  if (status === 'idle') return '未运行'
  if (status === 'unknown') return '状态未知'
  return '未归位'
}

/** Derive the visual status of a member; `running === null` is unknown, never idle. */
export function agentStatusOf(node: Pick<AgentNode, 'running'>): AgentStatus {
  if (node.running === true) return 'running'
  if (node.running === false) return 'idle'
  return 'unknown'
}

/** Compact token count (`12.3k`, `1.2M`, `999`, `0`; null → `—`). */
export function formatCompactTokens(tokens: number | null | undefined): string {
  return formatTokens(tokens)
}

/** Compact duration: `850ms`, `12.4s`, `2m 05s`, `1h 03m`; null → `—`. */
export function formatDuration(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  const seconds = ms / 1000
  if (seconds < 59.95) return `${Math.round(seconds * 10) / 10}s`
  const totalSeconds = Math.round(seconds)
  const minutes = Math.floor(totalSeconds / 60)
  const restSeconds = totalSeconds % 60
  if (minutes < 60) return `${minutes}m ${pad2(restSeconds)}s`
  const hours = Math.floor(minutes / 60)
  return `${hours}h ${pad2(minutes % 60)}m`
}

/** Normalise a measured/fallback width to a positive integer. */
export function normalizeGraphWidth(width: number | null | undefined): number {
  return typeof width === 'number' && Number.isFinite(width) && width > 0
    ? Math.round(width)
    : FORMATION_GRAPH_FALLBACK_WIDTH
}

/** Wide (columns) at ≥ 560px; narrow (vertical stack) below. */
export function chooseFormationLayout(width: number | null | undefined): FormationLayout {
  return normalizeGraphWidth(width) >= FORMATION_GRAPH_WIDE_MIN_WIDTH ? 'wide' : 'narrow'
}

/**
 * Whether `snapshot.agentNodes` is a trustworthy execution listing.
 *
 * - `runtimeCatalog === 'unavailable'` → `unavailable` (even if a stale array is
 *   present; callers must show `—`, never 0).
 * - no `agentNodes` array → `unavailable` (old Host or unreadable catalog).
 * - empty array → `empty` (catalog readable, no descendants).
 * - non-empty array → `live`.
 */
export function executionStateOf(snapshot: FormationSnapshot): GraphExecution {
  if (snapshot.runtimeCatalog === 'unavailable') return 'unavailable'
  if (!Array.isArray(snapshot.agentNodes)) return 'unavailable'
  return snapshot.agentNodes.length === 0 ? 'empty' : 'live'
}

/**
 * Whether an `empty` execution listing cannot be read as "zero members":
 * a partial catalog, a positive `subagentCount`, or rows that were not usable.
 */
export function emptyCountsAmbiguous(snapshot: FormationSnapshot): boolean {
  if (executionStateOf(snapshot) !== 'empty') return false
  const raw = Array.isArray(snapshot.agentNodes) ? snapshot.agentNodes : []
  const count = typeof snapshot.subagentCount === 'number' && Number.isFinite(snapshot.subagentCount)
    ? snapshot.subagentCount
    : 0
  return snapshot.runtimeCatalog === 'partial' || count > 0 || raw.length > 0
}

/** Planned seat ids of a direction (roles without an id cannot bind and are skipped). */
export function plannedSeatIdsOf(direction: DirectionSpec | null | undefined): ReadonlySet<string> {
  if (direction === null || direction === undefined) return new Set<string>()
  return new Set(plannedSeats(direction).map((seat) => seat.seatId))
}

// ---------------------------------------------------------------------------
// Shared derivation: seat claims + parent links
// ---------------------------------------------------------------------------

interface DerivedAgent {
  readonly node: AgentNode
  readonly agentId: string
  readonly status: AgentStatus
  readonly assigned: boolean
  readonly seatId: string | null
  /** Seat id the member declared (even when the claim was rejected). */
  readonly rawSeatId: string | null
  readonly roleName: string | null
  readonly stageIndex: number | null
  readonly seatSource: 'name' | 'tool' | null
  readonly parentAgentId: string | null
  readonly parentKind: 'lead' | 'agent'
  readonly parentName: string | null
  readonly orphan: boolean
  readonly unassignedReason: GraphUnassignedReason
  readonly children: DerivedAgent[]
}

interface DerivedFormation {
  readonly available: boolean
  readonly execution: GraphExecution
  /** Empty listing that cannot be read as "zero members" (partial catalog, rows, count). */
  readonly ambiguous: boolean
  readonly catalogUnavailable: boolean
  readonly partial: boolean
  readonly truncated: boolean
  readonly hiddenByLimit: number | null
  readonly atLimit: boolean
  readonly direction: DirectionSpec | null
  readonly nodes: readonly AgentNode[]
  readonly ordered: readonly DerivedAgent[]
  readonly assigned: readonly DerivedAgent[]
  readonly mobile: readonly DerivedAgent[]
  readonly mobileRoots: readonly DerivedAgent[]
  readonly orphanCount: number
  readonly duplicateCount: number
  readonly unknownSeatCount: number
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/** Deduplicate by agentId (first wins) and drop unusable entries defensively. */
function normaliseNodes(raw: readonly AgentNode[]): AgentNode[] {
  const seen = new Set<string>()
  const out: AgentNode[] = []
  for (const node of raw) {
    if (node === null || node === undefined) continue
    if (!isNonEmptyString(node.agentId) || seen.has(node.agentId)) continue
    seen.add(node.agentId)
    out.push(node)
  }
  return out
}

function deriveFormation(snapshot: FormationSnapshot): DerivedFormation {
  const direction = snapshot.swarm === true && snapshot.direction !== null && snapshot.direction !== undefined
    ? snapshot.direction
    : null
  const rawExecution = executionStateOf(snapshot)
  const catalogUnavailable = snapshot.runtimeCatalog === 'unavailable'
  const partial = snapshot.runtimeCatalog === 'partial'
  const rawNodes = Array.isArray(snapshot.agentNodes) && rawExecution !== 'unavailable' ? snapshot.agentNodes : []
  const nodes = direction !== null && rawExecution !== 'unavailable'
    ? normaliseNodes(rawNodes)
    : []
  // A non-empty raw list whose rows are all unusable is an empty *readable* listing,
  // not a live one; an empty list can still hide members on a partial catalog.
  const execution: GraphExecution = rawExecution === 'live' && nodes.length === 0 ? 'empty' : rawExecution
  const subagentCount = typeof snapshot.subagentCount === 'number' && Number.isFinite(snapshot.subagentCount)
    ? snapshot.subagentCount
    : null
  const ambiguous = execution === 'empty'
    && (partial || (subagentCount !== null && subagentCount > 0) || rawNodes.length > 0)
  const planned = direction === null ? [] : plannedSeats(direction)
  const plannedById = new Map(planned.map((seat) => [seat.seatId, seat]))
  const hiddenByLimit = typeof snapshot.subagentCount === 'number'
    && Number.isFinite(snapshot.subagentCount)
    && snapshot.subagentCount > nodes.length
    ? snapshot.subagentCount - nodes.length
    : null
  const truncated = hiddenByLimit !== null && hiddenByLimit > 0
  const atLimit = nodes.length >= MAX_AGENT_NODES
  if (direction === null || execution === 'unavailable') {
    return {
      available: direction !== null,
      execution: direction === null ? 'unavailable' : execution,
      ambiguous: direction === null ? false : ambiguous,
      catalogUnavailable,
      partial,
      truncated: false,
      hiddenByLimit: null,
      atLimit: false,
      direction,
      nodes: [],
      ordered: [],
      assigned: [],
      mobile: [],
      mobileRoots: [],
      orphanCount: 0,
      duplicateCount: 0,
      unknownSeatCount: 0,
    }
  }

  // Claim each planned seat once, in catalog order.
  const claimedSeatByAgent = new Map<string, string>()
  for (const node of nodes) {
    const seatId = isNonEmptyString(node.seatId) ? node.seatId : null
    if (seatId === null || !plannedById.has(seatId) || claimedSeatByAgent.has(seatId)) continue
    claimedSeatByAgent.set(seatId, node.agentId)
  }
  const assignedSeatByAgent = new Map<string, string>()
  for (const [seatId, agentId] of claimedSeatByAgent) assignedSeatByAgent.set(agentId, seatId)

  const byId = new Map<string, AgentNode>()
  for (const node of nodes) byId.set(node.agentId, node)

  /** Walk the parent chain to detect cycles (a malformed tree must never loop). */
  const cycleReaches = (startParentId: string, selfId: string): boolean => {
    let cursor: string | null = startParentId
    const seen = new Set<string>()
    while (cursor !== null && !seen.has(cursor)) {
      if (cursor === selfId) return true
      seen.add(cursor)
      const parent = byId.get(cursor)
      cursor = parent !== undefined && isNonEmptyString(parent.parentId) ? parent.parentId : null
    }
    return false
  }

  const derivedById = new Map<string, DerivedAgent>()
  const ordered: DerivedAgent[] = []
  for (const node of nodes) {
    const rawSeatId = isNonEmptyString(node.seatId) ? node.seatId : null
    const assignedSeatId = assignedSeatByAgent.get(node.agentId) ?? null
    const assigned = assignedSeatId !== null
    const plannedSeat = assignedSeatId === null ? undefined : plannedById.get(assignedSeatId)
    let unassignedReason: GraphUnassignedReason = 'none'
    if (!assigned) {
      if (rawSeatId === null) unassignedReason = 'no-seat'
      else if (plannedById.has(rawSeatId)) unassignedReason = 'duplicate-seat'
      else unassignedReason = 'unknown-seat'
    }

    const parentId = isNonEmptyString(node.parentId) ? node.parentId.trim() : null
    let parentKind: 'lead' | 'agent'
    let parentAgentId: string | null = null
    let parentName: string | null = null
    let orphan = false
    const parentNode = parentId !== null && parentId !== node.agentId ? byId.get(parentId) : undefined
    const selfOrCycle = parentId === node.agentId
      || (parentNode !== undefined && cycleReaches(parentNode.agentId, node.agentId))
    if (parentNode !== undefined && !selfOrCycle) {
      parentKind = 'agent'
      parentAgentId = parentNode.agentId
      parentName = parentNode.agentName
    } else {
      // Lead-confirmed rule: a parentId that matches no agent in agentNodes (the root
      // session id, a truncated/unreadable parent, null, self or a cycle) is a direct
      // member under the synthetic lead root. There is no "unknown parent" group;
      // self-references/cycles are only flagged so the fallback is visible in a note.
      parentKind = 'lead'
      orphan = selfOrCycle
    }

    const derived: DerivedAgent = {
      node,
      agentId: node.agentId,
      status: agentStatusOf(node),
      assigned,
      seatId: assignedSeatId,
      rawSeatId,
      roleName: plannedSeat === undefined ? null : plannedSeat.role.name,
      stageIndex: plannedSeat === undefined ? null : plannedSeat.stageIndex,
      seatSource: assigned ? node.seatSource : null,
      parentAgentId,
      parentKind,
      parentName,
      orphan,
      unassignedReason,
      children: [],
    }
    derivedById.set(node.agentId, derived)
  }

  // Stable display order: assigned members in planned seat order, then mobile in catalog order.
  const assignedBySeat = new Map<string, DerivedAgent>()
  for (const derived of derivedById.values()) {
    if (derived.assigned && derived.seatId !== null) assignedBySeat.set(derived.seatId, derived)
  }
  const assigned: DerivedAgent[] = []
  for (const seat of planned) {
    const derived = assignedBySeat.get(seat.seatId)
    if (derived !== undefined) assigned.push(derived)
  }
  const mobile: DerivedAgent[] = []
  for (const node of nodes) {
    const derived = derivedById.get(node.agentId)
    if (derived !== undefined && !derived.assigned) mobile.push(derived)
  }
  ordered.push(...assigned, ...mobile)

  // Nest unassigned members under their parent agent (assigned or mobile).
  for (const derived of ordered) {
    if (derived.parentKind !== 'agent' || derived.assigned || derived.parentAgentId === null) continue
    const parent = derivedById.get(derived.parentAgentId)
    if (parent !== undefined) parent.children.push(derived)
  }
  const mobileRoots = mobile.filter((derived) => derived.parentKind !== 'agent')
  const orphanCount = mobile.filter((derived) => derived.orphan).length
  const duplicateCount = mobile.filter((derived) => derived.unassignedReason === 'duplicate-seat').length
  const unknownSeatCount = mobile.filter((derived) => derived.unassignedReason === 'unknown-seat').length

  return {
    available: true,
    execution,
    ambiguous,
    catalogUnavailable,
    partial,
    truncated,
    hiddenByLimit,
    atLimit,
    direction,
    nodes,
    ordered,
    assigned,
    mobile,
    mobileRoots,
    orphanCount,
    duplicateCount,
    unknownSeatCount,
  }
}

/** Honest notes for the graph/timeline; `displayCount` defaults to the raw list length. */
export function modelNotesOf(
  snapshot: FormationSnapshot,
  execution: GraphExecution,
  displayCount?: number,
): string[] {
  const notes: string[] = []
  if (execution === 'unavailable') {
    notes.push(snapshot.runtimeCatalog === 'unavailable'
      ? '子代理目录不可用：编队图/时间线/Token 构成不可用（不显示 0），仅显示计划层。'
      : '旧 Host 或缺少 agentNodes：编队图/执行数据不可用，仅显示计划层。')
    return notes
  }
  const rawNodes = Array.isArray(snapshot.agentNodes) ? snapshot.agentNodes : []
  const shown = displayCount ?? rawNodes.length
  const subagentCount = typeof snapshot.subagentCount === 'number' && Number.isFinite(snapshot.subagentCount)
    ? snapshot.subagentCount
    : null
  const hidden = subagentCount !== null && subagentCount > shown ? subagentCount - shown : 0
  const missingAssigned = (() => {
    const direction = snapshot.direction
    const assignments = Array.isArray(snapshot.seatAssignments) ? snapshot.seatAssignments : []
    if (direction === null || direction === undefined || assignments.length === 0) return 0
    const plannedIds = plannedSeatIdsOf(direction)
    const nodeIds = new Set(rawNodes.map((node) => node.agentId))
    return assignments.filter((assignment) => plannedIds.has(assignment.seatId) && !nodeIds.has(assignment.agentId)).length
  })()
  const inheritedKnown = rawNodes.filter((node) => node.inherited === true && numberOrNull(node.tokens) !== null).length
  const addShared = (): void => {
    if (inheritedKnown > 0) {
      notes.push('Token 已知合计含继承历史：fork 成员 token 含父历史，父+子同时计入时可能重复；仅作成员占比参考，不是成本结论。')
    }
    if (missingAssigned > 0) {
      notes.push(`含 ${missingAssigned} 个已归位席未显示在成员列表中（不伪造节点；以官方目录为准）。`)
    }
  }
  if (execution === 'empty') {
    if (snapshot.runtimeCatalog === 'partial') {
      notes.push('可读范围内暂无可识别成员（目录部分可读）；无法判断没有子代理，不显示 0。')
    } else if (subagentCount !== null && subagentCount > 0) {
      notes.push(`目录共 ${subagentCount} 行，但可读范围内暂无可识别成员（id 缺失/重复或分支不可读）；不显示 0 个成员。`)
    } else if (rawNodes.length > 0) {
      notes.push(`目录有 ${rawNodes.length} 行但均无法识别（id 缺失/重复）；不显示 0 个成员。`)
    } else {
      notes.push('当前没有子代理成员；计划席位均未归位。')
    }
    addShared()
    return notes
  }
  if (snapshot.runtimeCatalog === 'partial') notes.push('目录部分可读（部分分支不可读），成员图可能不完整。')
  if (hidden > 0) {
    notes.push(`最多显示 ${MAX_AGENT_NODES} 个，另有 ${hidden} 个未入图（当前图 ${shown} 个；含超出上限或目录中无法识别的行）。`)
    notes.push(`以下运行中/归位/Token 计数仅基于已入图的 ${shown} 个成员；完整实时成员与运行状态看官方「子智能体」分栏。`)
  }
  // Host caps the node list at MAX_AGENT_NODES, so a full list may still hide members
  // when subagentCount is null (unreadable). Never assert 32 as the only cause of a gap.
  if (shown >= MAX_AGENT_NODES && hidden === 0) {
    notes.push(`最多显示 ${MAX_AGENT_NODES} 个；可能另有成员未入图，完整实时成员请到官方「子智能体」分栏查看。`)
  }
  notes.push(TOKEN_SCOPE_NOTE)
  addShared()
  return notes
}

// ---------------------------------------------------------------------------
// Network model
// ---------------------------------------------------------------------------

export interface GraphEdge {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly kind: GraphEdgeKind
  /** True when the target/segment carries a running member; used for edge highlight. */
  readonly active: boolean
  readonly label: string
}

export interface GraphLead {
  readonly id: 'lead'
  readonly label: string
  readonly status: AgentStatus
  readonly note: string
  /** Total members, or null when execution data is unavailable (never a fake 0). */
  readonly total: number | null
  /** Running members, or null when execution data is unavailable. */
  readonly running: number | null
}

export interface GraphAgentCard {
  readonly kind: 'agent'
  readonly id: string
  readonly agentId: string
  readonly agentName: string
  readonly parentId: string | null
  readonly parentName: string | null
  readonly depth: number
  readonly seatId: string | null
  readonly seatSource: 'name' | 'tool' | null
  readonly sourceText: string | null
  readonly assigned: boolean
  readonly roleName: string | null
  readonly status: AgentStatus
  readonly statusText: string
  readonly running: boolean | null
  readonly live: boolean | null
  readonly tokens: number | null
  readonly tokensText: string
  readonly steps: number | null
  readonly turns: number | null
  readonly countsText: string
  readonly durationMs: number | null
  readonly durationText: string
  readonly createdAt: number | null
  readonly lastTurnEndedAt: number | null
  readonly lastTurnCompleted: boolean | null
  readonly activeSince: number | null
  readonly timelineEnd: number | null
  readonly model: string | null
  readonly provider: string | null
  readonly effort: string | null
  readonly modelText: string
  readonly effortText: string | null
  readonly inherited: boolean | null
  readonly inheritedEventCount: number | null
  readonly inheritedText: string | null
  readonly orphan: boolean
  readonly unassignedReason: GraphUnassignedReason
  readonly children: readonly GraphAgentCard[]
  readonly childCount: number
  readonly descendantCount: number
  readonly ariaLabel: string
}

export interface GraphSeatCard {
  readonly kind: 'seat'
  readonly id: string
  readonly roleKey: string
  readonly seatId: string | null
  readonly roleName: string
  readonly stageIndex: number
  readonly stageName: string
  readonly model: string
  readonly effort: string
  readonly accessKind: AccessKind
  readonly accessText: string
  readonly status: AgentStatus
  readonly statusText: string
  readonly bound: boolean
  readonly agent: GraphAgentCard | null
  readonly ariaLabel: string
}

export interface GraphStageColumn {
  readonly id: string
  readonly index: number
  readonly number: string
  readonly name: string
  readonly parallel: number
  readonly hasWrite: boolean
  readonly seats: readonly GraphSeatCard[]
  readonly boundCount: number
  readonly unfilledCount: number
  readonly runningCount: number
  readonly ariaLabel: string
}

export interface GraphMobileGroup {
  readonly id: 'mobile'
  readonly roots: readonly GraphAgentCard[]
  /** All unassigned members, including nested ones and ones nested under assigned seats. */
  readonly count: number
  readonly rootCount: number
  readonly orphanCount: number
  readonly duplicateCount: number
  readonly unknownSeatCount: number
  readonly runningCount: number
  readonly ariaLabel: string
}

export interface GraphStats {
  readonly totalAgents: number
  readonly assigned: number
  readonly mobile: number
  readonly running: number
  readonly idle: number
  readonly unknown: number
  /** Members whose token/step/turn counts include fork-inherited history. */
  readonly inherited: number
  readonly planned: number
  readonly filledSeats: number
  readonly unfilledSeats: number
  readonly knownTokens: number
  readonly unknownTokens: number
  readonly totalTokens: number | null
  readonly truncated: boolean
  readonly hiddenByLimit: number | null
  readonly orphanCount: number
  readonly duplicateCount: number
  readonly unknownSeatCount: number
}

export interface FormationGraphModel {
  /** False when the conversation is not swarm or no direction is selected. */
  readonly available: boolean
  readonly layout: FormationLayout
  readonly width: number
  readonly execution: GraphExecution
  /** Empty listing that cannot be read as "zero members" (partial catalog / rows / count). */
  readonly ambiguous: boolean
  readonly hasAgentData: boolean
  readonly catalogUnavailable: boolean
  readonly partial: boolean
  readonly truncated: boolean
  readonly hiddenByLimit: number | null
  readonly atLimit: boolean
  readonly lead: GraphLead
  readonly stages: readonly GraphStageColumn[]
  readonly mobile: GraphMobileGroup
  readonly edges: readonly GraphEdge[]
  /** All displayed members in display order (assigned + their nested children, then mobile tree). */
  readonly agents: readonly GraphAgentCard[]
  readonly stats: GraphStats
  readonly notes: readonly string[]
  readonly ariaLabel: string
}

/** `provider/model · effort` from the actual projection; `—` when the model is unknown. */
export function actualModelOf(
  model: string | null | undefined,
  provider: string | null | undefined,
  effort: string | null | undefined,
): string {
  const cleanModel = isNonEmptyString(model) ? model.trim() : null
  const cleanProvider = isNonEmptyString(provider) ? provider.trim() : null
  const cleanEffort = isNonEmptyString(effort) ? effort.trim() : null
  const base = cleanModel === null ? null : cleanProvider === null ? cleanModel : `${cleanProvider}/${cleanModel}`
  if (base === null) return '—'
  return cleanEffort === null ? base : `${base} · ${cleanEffort}`
}

function inheritedTextOf(inherited: boolean | null, count: number | null): string | null {
  if (inherited !== true) return null
  const events = numberOrNull(count)
  return events !== null && events > 0 ? `继承上下文 · ${events} 事件` : '继承上下文'
}

function modelLabelOf(node: Pick<AgentNode, 'model' | 'provider' | 'effort'>): string {
  const base = actualModelOf(node.model, node.provider, node.effort)
  if (base !== '—') return base
  const effort = isNonEmptyString(node.effort) ? node.effort.trim() : null
  return effort === null ? '—' : `—（强度 ${effort}）`
}

function buildAgentCard(derived: DerivedAgent): GraphAgentCard {
  const { node } = derived
  const tokens = numberOrNull(node.tokens)
  const steps = numberOrNull(node.steps)
  const turns = numberOrNull(node.turns)
  const durationMs = numberOrNull(node.durationMs)
  const tokensText = formatCompactTokens(tokens)
  const countsText = `${turns === null ? '—' : turns} 回合 · ${steps === null ? '—' : steps} 步`
  const modelText = modelLabelOf(node)
  const effortText = isNonEmptyString(node.effort) ? node.effort.trim() : null
  const inheritedText = inheritedTextOf(node.inherited, node.inheritedEventCount)
  const status = agentStatusOf(node)
  const statusText = statusTextOf(status)
  const sourceText = derived.assigned && derived.seatSource !== null ? sourceLabel(derived.seatSource) : null
  const children = derived.children.map((child) => buildAgentCard(child))
  const descendantCount = children.reduce((sum, child) => sum + 1 + child.descendantCount, 0)
  const placement = derived.assigned
    ? `席位 ${derived.seatId}（${derived.roleName ?? '角色'}）`
    : derived.orphan
      ? '机动（父级回退）'
      : derived.parentKind === 'agent'
        ? '机动（嵌套）'
        : '机动（直属）'
  const parts: string[] = [
    `${placement} · ${node.agentName}：${statusText}`,
    `Token ${tokensText}`,
    `模型 ${modelText}`,
    countsText,
  ]
  if (sourceText !== null) parts.push(sourceText)
  if (derived.parentKind === 'agent' && derived.parentName !== null) parts.push(`父级 ${derived.parentName}`)
  if (inheritedText !== null) parts.push('继承上下文：token/回合/步数含继承历史')
  if (derived.orphan) parts.push(derived.assigned ? '父级成环或自指（已回退根级登记，不影响席位归位）' : '父级成环或自指，已回退到主理人下')
  if (derived.unassignedReason === 'duplicate-seat') parts.push(`席位 ${derived.rawSeatId ?? '—'} 已被占用，已归入机动`)
  if (derived.unassignedReason === 'unknown-seat') parts.push(`席位 ${derived.rawSeatId ?? '—'} 不在当前编队，已归入机动`)
  return {
    kind: 'agent',
    id: `agent:${node.agentId}`,
    agentId: node.agentId,
    agentName: node.agentName,
    parentId: derived.parentKind === 'agent' ? derived.parentAgentId : null,
    parentName: derived.parentName,
    depth: typeof node.depth === 'number' && Number.isFinite(node.depth) ? node.depth : 0,
    seatId: derived.assigned ? derived.seatId : null,
    seatSource: derived.assigned ? derived.seatSource : null,
    sourceText,
    assigned: derived.assigned,
    roleName: derived.assigned ? derived.roleName : null,
    status,
    statusText,
    running: node.running,
    live: node.live,
    tokens,
    tokensText,
    steps,
    turns,
    countsText,
    durationMs,
    durationText: formatDuration(durationMs),
    createdAt: timestampOf(node.createdAt),
    lastTurnEndedAt: timestampOf(node.lastTurnEndedAt),
    lastTurnCompleted: typeof node.lastTurnCompleted === 'boolean' ? node.lastTurnCompleted : null,
    activeSince: timestampOf(node.activeSince),
    timelineEnd: timestampOf(node.timelineEnd),
    model: isNonEmptyString(node.model) ? node.model.trim() : null,
    provider: isNonEmptyString(node.provider) ? node.provider.trim() : null,
    effort: effortText,
    modelText,
    effortText,
    inherited: typeof node.inherited === 'boolean' ? node.inherited : null,
    inheritedEventCount: numberOrNull(node.inheritedEventCount),
    inheritedText,
    orphan: derived.orphan,
    unassignedReason: derived.unassignedReason,
    children,
    childCount: children.length,
    descendantCount,
    ariaLabel: parts.join('；'),
  }
}

function seatAriaLabel(role: RoleSpec, seatId: string | null, accessText: string, agent: GraphAgentCard | null): string {
  const seat = seatId === null ? '无 id' : seatId
  if (agent !== null) {
    const source = agent.sourceText === null ? '' : `；${agent.sourceText}`
    return `席位 ${role.name}（${seat}）：已归位 · ${agent.agentName}${source}；${agent.statusText}；Token ${agent.tokensText}；模型 ${agent.modelText}；${accessText}${agent.inheritedText === null ? '' : '；继承上下文'}`
  }
  return `席位 ${role.name}（${seat}）：未归位；${accessText}；计划模型 ${role.model} · 强度 ${role.effort}`
}

function flattenCards(cards: readonly GraphAgentCard[]): GraphAgentCard[] {
  const out: GraphAgentCard[] = []
  for (const card of cards) {
    out.push(card, ...flattenCards(card.children))
  }
  return out
}

/**
 * Build the formation network for a snapshot at a container width.
 *
 * Returns `available: false` for non-swarm conversations / no direction; when
 * `agentNodes` is absent or the catalog is unavailable, returns a plan-only graph
 * with `execution: 'unavailable'` and no fabricated members/status/tokens.
 */
export function buildFormationGraph(
  snapshot: FormationSnapshot,
  width: number | null | undefined = FORMATION_GRAPH_FALLBACK_WIDTH,
): FormationGraphModel {
  const normalisedWidth = normalizeGraphWidth(width)
  const layout = chooseFormationLayout(normalisedWidth)
  const derived = deriveFormation(snapshot)
  const direction = derived.direction
  const execution = derived.execution
  const notes = modelNotesOf(snapshot, execution, derived.nodes.length)
  const baseStats: GraphStats = {
    totalAgents: 0,
    assigned: 0,
    mobile: 0,
    running: 0,
    idle: 0,
    unknown: 0,
    inherited: 0,
    planned: 0,
    filledSeats: 0,
    unfilledSeats: 0,
    knownTokens: 0,
    unknownTokens: 0,
    totalTokens: null,
    truncated: derived.truncated,
    hiddenByLimit: derived.hiddenByLimit,
    orphanCount: derived.orphanCount,
    duplicateCount: derived.duplicateCount,
    unknownSeatCount: derived.unknownSeatCount,
  }
  if (direction === null || !derived.available) {
    return {
      available: false,
      layout,
      width: normalisedWidth,
      execution: 'unavailable',
      ambiguous: false,
      hasAgentData: false,
      catalogUnavailable: derived.catalogUnavailable,
      partial: derived.partial,
      truncated: false,
      hiddenByLimit: null,
      atLimit: false,
      lead: { id: 'lead', label: '主理人', status: 'unknown', note: '未选择编队方向', total: null, running: null },
      stages: [],
      mobile: {
        id: 'mobile',
        roots: [],
        count: 0,
        rootCount: 0,
        orphanCount: 0,
        duplicateCount: 0,
        unknownSeatCount: 0,
        runningCount: 0,
        ariaLabel: '机动 / 未归位：无数据',
      },
      edges: [],
      agents: [],
      stats: baseStats,
      notes: ['当前会话不是蜂群模式或尚未选择方向：不展示编队图。'],
      ariaLabel: '编队图：不可用（非蜂群或未选方向）',
    }
  }

  // Cards for assigned members (built once so seats and edges share identities).
  const assignedCards = new Map<string, GraphAgentCard>()
  for (const member of derived.assigned) {
    if (member.seatId !== null) assignedCards.set(member.seatId, buildAgentCard(member))
  }

  const edges: GraphEdge[] = []
  const stages: GraphStageColumn[] = direction.stages.map((stage, stageIndex) => {
    const stageId = `stage:${stageIndex}`
    edges.push({
      id: `lead-stage:${stageIndex}`,
      from: 'lead',
      to: stageId,
      kind: 'lead-stage',
      active: false,
      label: `主理人 → ${pad2(stageIndex + 1)} ${stage.name}`,
    })
    let boundCount = 0
    let runningCount = 0
    const seats: GraphSeatCard[] = stage.roles.map((role, roleIndex) => {
      const seatId = seatIdOf(role) ?? null
      const roleKey = seatId ?? `role-${stageIndex}-${roleIndex}`
      const access = accessOf(role.write)
      const assignedMember = seatId === null
        ? undefined
        : derived.assigned.find((member) => member.seatId === seatId)
      const agent = assignedMember === undefined || seatId === null
        ? null
        : assignedCards.get(seatId) ?? null
      const bound = agent !== null
      if (bound && agent !== null) {
        boundCount += 1
        if (agent.status === 'running') runningCount += 1
        edges.push({
          id: `stage-seat:${roleKey}`,
          from: stageId,
          to: `seat:${roleKey}`,
          kind: 'stage-seat',
          active: agent.status === 'running',
          label: `${pad2(stageIndex + 1)} ${stage.name} → ${role.name}`,
        })
        edges.push({
          id: `seat-agent:${roleKey}`,
          from: `seat:${roleKey}`,
          to: agent.id,
          kind: 'seat-agent',
          active: agent.status === 'running',
          label: `${role.name} → ${agent.agentName}`,
        })
      } else {
        edges.push({
          id: `stage-seat:${roleKey}`,
          from: stageId,
          to: `seat:${roleKey}`,
          kind: 'stage-seat',
          active: false,
          label: `${pad2(stageIndex + 1)} ${stage.name} → ${role.name}`,
        })
      }
      return {
        kind: 'seat',
        id: `seat:${roleKey}`,
        roleKey,
        seatId,
        roleName: role.name,
        stageIndex,
        stageName: stage.name,
        model: role.model,
        effort: role.effort,
        accessKind: access.kind,
        accessText: access.text,
        status: agent === null ? 'planned' : agent.status,
        statusText: agent === null ? '未归位' : agent.statusText,
        bound,
        agent,
        ariaLabel: seatAriaLabel(role, seatId, access.text, agent),
      }
    })
    const column: GraphStageColumn = {
      id: stageId,
      index: stageIndex,
      number: pad2(stageIndex + 1),
      name: stage.name,
      parallel: stage.roles.length,
      hasWrite: stageHasWrite(stage),
      seats,
      boundCount,
      unfilledCount: seats.length - boundCount,
      runningCount,
      ariaLabel: `${pad2(stageIndex + 1)} ${stage.name}：并行宽 ${stage.roles.length}，${boundCount}/${seats.length} 已归位${runningCount > 0 ? `，${runningCount} 运行中` : ''}`,
    }
    // Highlight the lead→stage bus when any member in the stage is running.
    const leadEdgeIndex = edges.findIndex((edge) => edge.id === `lead-stage:${stageIndex}`)
    if (leadEdgeIndex >= 0 && runningCount > 0) {
      edges[leadEdgeIndex] = { ...edges[leadEdgeIndex], active: true, label: `主理人 → ${pad2(stageIndex + 1)} ${stage.name}（有运行中成员）` }
    }
    return column
  })

  // Mobile roots (unassigned direct members + orphan fallbacks) and their nested trees.
  const mobileRootCards = derived.mobileRoots.map((member) => buildAgentCard(member))
  const mobileCards = flattenCards(mobileRootCards)
  const mobileRunning = mobileCards.filter((card) => card.status === 'running').length
  if (mobileRootCards.length > 0) {
    edges.push({
      id: 'lead-mobile',
      from: 'lead',
      to: 'mobile',
      kind: 'lead-mobile',
      active: mobileRunning > 0,
      label: `主理人 → 机动 / 未归位（${mobileCards.length} 人）`,
    })
    for (const root of mobileRootCards) {
      edges.push({
        id: `mobile-agent:${root.agentId}`,
        from: 'mobile',
        to: root.id,
        kind: 'mobile-agent',
        active: root.status === 'running',
        label: `机动 / 未归位 → ${root.agentName}`,
      })
    }
  }
  // Parent → child lineage edges (nested mobile members and assigned children of agents).
  for (const member of derived.ordered) {
    if (member.parentKind !== 'agent' || member.parentAgentId === null) continue
    const parent = derived.assigned.find((item) => item.agentId === member.parentAgentId)
      ?? derived.mobile.find((item) => item.agentId === member.parentAgentId)
    const childName = member.node.agentName
    if (parent === undefined) continue
    edges.push({
      id: `parent-child:${parent.agentId}->${member.agentId}`,
      from: `agent:${parent.agentId}`,
      to: `agent:${member.agentId}`,
      kind: 'parent-child',
      active: member.status === 'running',
      label: `${parent.node.agentName} → ${childName}${member.assigned ? `（已归位席位 ${member.seatId ?? '—'}）` : ''}`,
    })
  }

  // Display order for flattened agents: seats in role order (with nested children), then mobile forest.
  const agents: GraphAgentCard[] = []
  for (const stage of stages) {
    for (const seat of stage.seats) {
      if (seat.agent === null) continue
      agents.push(seat.agent, ...flattenCards(seat.agent.children))
    }
  }
  for (const root of mobileRootCards) agents.push(root, ...flattenCards(root.children))

  // Deduplicate flattened list defensively (an assigned child of an agent is not nested,
  // so it should already appear exactly once; a malformed cycle must not duplicate rows).
  const uniqueAgents: GraphAgentCard[] = []
  const seenAgentIds = new Set<string>()
  for (const card of agents) {
    if (seenAgentIds.has(card.agentId)) continue
    seenAgentIds.add(card.agentId)
    uniqueAgents.push(card)
  }

  // Stats: counts and token totals over every unique member.
  const assigned = derived.assigned.length
  const mobile = derived.mobile.length
  const totalAgents = assigned + mobile
  let running = 0
  let idle = 0
  let unknown = 0
  let knownTokens = 0
  let unknownTokens = 0
  let totalTokens = 0
  let inherited = 0
  for (const member of derived.ordered) {
    if (member.status === 'running') running += 1
    else if (member.status === 'idle') idle += 1
    else unknown += 1
    if (member.node.inherited === true) inherited += 1
    const tokens = numberOrNull(member.node.tokens)
    if (tokens === null) unknownTokens += 1
    else {
      knownTokens += 1
      totalTokens += tokens
    }
  }
  const planned = stages.reduce((sum, stage) => sum + stage.seats.length, 0)
  const filledSeats = derived.assigned.length
  const stats: GraphStats = {
    totalAgents,
    assigned,
    mobile,
    running,
    idle,
    unknown,
    inherited,
    planned,
    filledSeats,
    unfilledSeats: Math.max(0, planned - filledSeats),
    knownTokens,
    unknownTokens,
    totalTokens: knownTokens > 0 ? totalTokens : null,
    truncated: derived.truncated,
    hiddenByLimit: derived.hiddenByLimit,
    orphanCount: derived.orphanCount,
    duplicateCount: derived.duplicateCount,
    unknownSeatCount: derived.unknownSeatCount,
  }
  const runningText = `${stats.running}${stats.unknown > 0 ? `（${stats.unknown} 未知）` : ''}`
  const lead: GraphLead = {
    id: 'lead',
    label: '主理人',
    status: 'unknown',
    note: execution === 'unavailable'
      ? '仅计划 · 执行数据不可用'
      : execution === 'empty'
        ? (derived.ambiguous ? '可读范围内无成员 · 仅计划' : '当前无子代理 · 仅计划')
        : `编队 ${stats.totalAgents} 人 · 运行中 ${runningText}${derived.truncated ? '（仅已显示）' : ''}`,
    total: execution === 'unavailable' ? null : stats.totalAgents,
    running: execution === 'unavailable' ? null : stats.running,
  }
  const mobileGroup: GraphMobileGroup = {
    id: 'mobile',
    roots: mobileRootCards,
    count: stats.mobile,
    rootCount: mobileRootCards.length,
    orphanCount: derived.orphanCount,
    duplicateCount: derived.duplicateCount,
    unknownSeatCount: derived.unknownSeatCount,
    runningCount: mobileRunning,
    ariaLabel: stats.mobile === 0
      ? '机动 / 未归位：无成员'
      : `机动 / 未归位：${stats.mobile} 人（直属/回退根 ${mobileRootCards.length} 人，嵌套 ${stats.mobile - mobileRootCards.length} 人；${mobileRunning} 运行中${derived.orphanCount > 0 ? `；${derived.orphanCount} 个父级成环/自指已回退根` : ''}）`,
  }

  for (const note of [
    derived.orphanCount > 0 ? `有 ${derived.orphanCount} 个成员父级成环或自指，已回退到主理人下并归入「机动 / 未归位」。` : null,
    derived.duplicateCount > 0 ? `有 ${derived.duplicateCount} 个成员指向已占用席位，已归入「机动 / 未归位」。` : null,
    derived.unknownSeatCount > 0 ? `有 ${derived.unknownSeatCount} 个成员指向当前编队之外的席位，已归入「机动 / 未归位」。` : null,
  ]) {
    if (note !== null) notes.push(note)
  }

  const layoutText = layout === 'wide' ? '宽布局' : '窄布局'
  let summary: string
  if (execution === 'unavailable') {
    summary = `执行数据不可用，仅计划层；未归位 ${stats.unfilledSeats}`
  } else if (execution === 'empty') {
    summary = derived.ambiguous
      ? `可读范围内无成员（不能据此判断为 0）；未归位 ${stats.unfilledSeats}`
      : `当前无子代理；未归位 ${stats.unfilledSeats}`
  } else {
    const tokenText = stats.totalTokens === null
      ? 'Token —'
      : `Token 已知合计 ${formatCompactTokens(stats.totalTokens)}${stats.inherited > 0 ? '（含继承，可能重复）' : ''}${stats.unknownTokens > 0 ? `（${stats.unknownTokens} 个未知）` : ''}`
    summary = `已入图成员：已归位 ${stats.assigned}，未归位 ${stats.unfilledSeats}，机动 ${stats.mobile}；运行中 ${stats.running}${stats.unknown > 0 ? `，状态未知 ${stats.unknown}` : ''}；${tokenText}`
  }
  const noteText = notes.length === 0 ? '' : `${notes.join(' ')}`
  return {
    available: true,
    layout,
    width: normalisedWidth,
    execution,
    ambiguous: derived.ambiguous,
    hasAgentData: execution !== 'unavailable',
    catalogUnavailable: derived.catalogUnavailable,
    partial: derived.partial,
    truncated: derived.truncated,
    hiddenByLimit: derived.hiddenByLimit,
    atLimit: derived.atLimit,
    lead,
    stages,
    mobile: mobileGroup,
    edges,
    agents: uniqueAgents,
    stats,
    notes,
    ariaLabel: `编队图（${layoutText}）：主理人 → ${stages.length} 阶段 / ${stats.planned} 席位；${summary}。成员详情见后附可读列表。${noteText}`,
  }
}

// ---------------------------------------------------------------------------
// Fleet timeline
// ---------------------------------------------------------------------------

export type FleetTimelineKind = 'running' | 'ended' | 'start' | 'unknown'

export interface FleetTimelineRow {
  readonly agentId: string
  readonly agentName: string
  readonly seatId: string | null
  readonly roleName: string | null
  readonly assigned: boolean
  readonly status: AgentStatus
  readonly statusText: string
  readonly kind: FleetTimelineKind
  /** `drawn` when the row has a track; otherwise why it is not drawn (never fabricated). */
  readonly trackState: 'drawn' | 'missing-created' | 'missing-observed'
  readonly createdAt: number | null
  readonly endAt: number | null
  readonly activeSince: number | null
  readonly startPercent: number | null
  readonly endPercent: number | null
  readonly activeSincePercent: number | null
  readonly tokens: number | null
  readonly tokensText: string
  readonly tokenPercent: number | null
  readonly turns: number | null
  readonly steps: number | null
  readonly countsText: string
  readonly inherited: boolean | null
  readonly inheritedText: string | null
  readonly text: string
  readonly ariaLabel: string
}

export interface FleetTimelineModel {
  readonly available: boolean
  readonly execution: GraphExecution
  /** True when at least one row has a recorded `createdAt` to place on the shared axis. */
  readonly canDraw: boolean
  readonly observedAtMs: number | null
  readonly axisStart: number | null
  readonly axisEnd: number | null
  readonly axisSpanMs: number | null
  readonly rows: readonly FleetTimelineRow[]
  readonly missingCreated: readonly string[]
  readonly notes: readonly string[]
  readonly caption: string
  readonly ariaLabel: string
}

export const FLEET_TIMELINE_CAPTION = '舰队时间线：起点 = 目录创建时间；运行中延伸到观测时间；已结束/状态未知取最近回合结束或 timelineEnd；无终点仅画起点；共享轴终点为最晚记录时间（存在运行中/无终点成员时到观测时间）；观察时间缺失时不绘制轨道、不使用当前时间补造，不代表阶段进度或完成度。Token 列为子代理会话累计（四桶合计，含缓存读；fork 含继承历史；不含主理人；非计费）。'

const EMPTY_FLEET_TIMELINE: FleetTimelineModel = {
  available: false,
  execution: 'unavailable',
  canDraw: false,
  observedAtMs: null,
  axisStart: null,
  axisEnd: null,
  axisSpanMs: null,
  rows: [],
  missingCreated: [],
  notes: ['未选择编队方向：无舰队时间线。'],
  caption: FLEET_TIMELINE_CAPTION,
  ariaLabel: '舰队时间线：不可用（非蜂群或未选方向）',
}

function percentBetween(axisStart: number, axisEnd: number, value: number): number {
  const span = axisEnd - axisStart
  if (!(span > 0)) return 0
  return Math.max(0, Math.min(100, ((value - axisStart) / span) * 100))
}

/**
 * Per-agent fleet timeline. Every row uses only recorded timestamps; missing or
 * unknown timestamps never invent an interval or an endpoint.
 */
export function buildFleetTimeline(snapshot: FormationSnapshot): FleetTimelineModel {
  if (snapshot.swarm !== true || snapshot.direction === null || snapshot.direction === undefined) return EMPTY_FLEET_TIMELINE
  const derived = deriveFormation(snapshot)
  const execution = derived.execution
  if (execution === 'unavailable') {
    const note = snapshot.runtimeCatalog === 'unavailable'
      ? '子代理目录不可用：舰队时间线不可用（不显示 0）。'
      : '旧 Host 或缺少 agentNodes：舰队时间线不可用。'
    return {
      ...EMPTY_FLEET_TIMELINE,
      available: true,
      execution,
      notes: [note],
      ariaLabel: `舰队时间线：不可用（${snapshot.runtimeCatalog === 'unavailable' ? '子代理目录不可用' : '旧 Host 或缺少 agentNodes'}）`,
    }
  }
  if (execution === 'empty') {
    const note = derived.ambiguous
      ? '可读范围内暂无可识别成员（目录部分可读或存在无法识别的行）；无法判断没有子代理，时间线不可用。'
      : '尚无子代理成员：暂无时间线数据。'
    return {
      ...EMPTY_FLEET_TIMELINE,
      available: true,
      execution,
      notes: [note],
      ariaLabel: derived.ambiguous ? '舰队时间线：可读范围内无成员，无法判断是否为空' : '舰队时间线：当前无成员',
    }
  }

  const observedAtMs = timestampOf(snapshot.runtimeObservedAt)
  const raw: Array<{
    member: DerivedAgent
    createdAt: number | null
    endAt: number | null
    activeSince: number | null
    kind: FleetTimelineKind
    endSource: 'observation' | 'last-turn-end' | 'timeline-end' | null
  }> = []
  const missingCreated: string[] = []
  for (const member of derived.ordered) {
    const node = member.node
    const createdAt = timestampOf(node.createdAt)
    const activeSince = timestampOf(node.activeSince)
    const timelineEnd = timestampOf(node.timelineEnd)
    const lastTurnEndedAt = timestampOf(node.lastTurnEndedAt)
    if (createdAt === null) {
      missingCreated.push(node.agentName)
      raw.push({ member, createdAt: null, endAt: null, activeSince, kind: 'unknown', endSource: null })
      continue
    }
    if (node.running === true) {
      // Running extends ONLY to the observation time. `timelineEnd` is never used as a
      // running end: it may be the previous turn's end when a new turn is open, and
      // using it would falsely terminate a running member at an earlier point.
      if (observedAtMs === null) {
        raw.push({ member, createdAt, endAt: null, activeSince, kind: 'start', endSource: null })
      } else {
        raw.push({ member, createdAt, endAt: Math.max(createdAt, observedAtMs), activeSince, kind: 'running', endSource: 'observation' })
      }
      continue
    }
    // Closed/unknown members: prefer lastTurnEndedAt, then timelineEnd.
    const endCandidate = lastTurnEndedAt ?? timelineEnd
    const endSource = lastTurnEndedAt !== null ? 'last-turn-end' : timelineEnd !== null ? 'timeline-end' : null
    if (endCandidate === null) {
      raw.push({ member, createdAt, endAt: null, activeSince, kind: 'start', endSource: null })
    } else {
      raw.push({
        member,
        createdAt,
        endAt: Math.max(createdAt, endCandidate),
        activeSince,
        kind: 'ended',
        endSource,
      })
    }
  }

  const notes: string[] = []
  const displayCount = derived.nodes.length
  const subagentCount = typeof snapshot.subagentCount === 'number' && Number.isFinite(snapshot.subagentCount)
    ? snapshot.subagentCount
    : null
  if (snapshot.runtimeCatalog === 'partial') {
    notes.push('目录部分可读（部分分支不可读），时间线可能不完整，计数可能偏小。')
  }
  if (subagentCount !== null && subagentCount > displayCount) {
    notes.push(`最多显示 ${MAX_AGENT_NODES} 个，另有 ${subagentCount - displayCount} 个未入图（当前时间线 ${displayCount} 行；含超出上限或目录中无法识别的行）。`)
  }
  const inheritedKnown = derived.nodes.filter((node) => node.inherited === true && numberOrNull(node.tokens) !== null).length
  if (inheritedKnown > 0) {
    notes.push('Token 读数含继承历史：fork 成员 token 含父历史，父+子同时计入时 Token 条可能重复，仅作相对占比参考。')
  }
  if (observedAtMs === null) {
    notes.push('观察时间缺失：时间线不绘制（不使用当前时间代替）。')
  }
  if (missingCreated.length > 0) {
    notes.push(`部分成员缺少创建时间，未绘制轨道：${missingCreated.join('、')}。`)
  }
  const missingObserved = observedAtMs === null
  const canDraw = !missingObserved && raw.some((item) => item.createdAt !== null)
  if (!canDraw) {
    return {
      available: true,
      execution,
      canDraw: false,
      observedAtMs,
      axisStart: null,
      axisEnd: null,
      axisSpanMs: null,
      rows: raw.map((item) => buildTimelineRow(item, null, null, null, false)),
      missingCreated,
      notes,
      caption: FLEET_TIMELINE_CAPTION,
      ariaLabel: missingObserved
        ? `舰队时间线：${raw.length} 个成员，观察时间缺失，未绘制轨道`
        : `舰队时间线：${raw.length} 个成员，均缺少创建时间，未绘制轨道`,
    }
  }

  // Shared axis: min createdAt → latest recorded point. The observation time is only
  // pulled into the axis by rows without their own end (running/start-only), so a
  // fleet where every member has ended does not drift on each poll.
  let axisStart = Number.POSITIVE_INFINITY
  let axisEnd = Number.NEGATIVE_INFINITY
  for (const item of raw) {
    if (item.createdAt === null) continue
    axisStart = Math.min(axisStart, item.createdAt)
    axisEnd = Math.max(axisEnd, item.createdAt, item.endAt ?? observedAtMs ?? item.createdAt)
  }
  if (!Number.isFinite(axisStart)) axisStart = 0
  if (!Number.isFinite(axisEnd)) axisEnd = axisStart
  const axisSpanMs = axisEnd - axisStart

  // Token bars are relative to the largest known token count among rows.
  let maxTokens: number | null = null
  for (const item of raw) {
    const tokens = numberOrNull(item.member.node.tokens)
    if (tokens === null) continue
    maxTokens = maxTokens === null ? tokens : Math.max(maxTokens, tokens)
  }
  const rows = raw.map((item) => buildTimelineRow(item, axisStart, axisEnd, maxTokens, true))
  const runningCount = rows.filter((row) => row.status === 'running').length
  const endedCount = rows.filter((row) => row.kind === 'ended' || row.kind === 'running').length
  const startOnlyCount = rows.filter((row) => row.kind === 'start').length
  const unknownCount = rows.filter((row) => row.kind === 'unknown').length
  const startClock = formatClock(axisStart)
  const endClock = formatClock(axisEnd)
  const axisText = axisSpanMs > 0 ? `${startClock} → ${endClock}` : `${startClock}（仅一个时间点）`
  return {
    available: true,
    execution,
    canDraw: true,
    observedAtMs,
    axisStart,
    axisEnd,
    axisSpanMs,
    rows,
    missingCreated,
    notes,
    caption: FLEET_TIMELINE_CAPTION,
    ariaLabel: `舰队时间线：${rows.length} 个成员；运行中 ${runningCount}，有终点 ${endedCount}，仅起点 ${startOnlyCount}，缺创建时间 ${unknownCount}；共享轴 ${axisText}；共享轴终点为最晚记录时间（存在运行中/无终点成员时为观测时间）；Token 列为子代理会话累计（四桶合计，含缓存读；fork 含继承历史；不含主理人；非计费）`,
  }
}

function buildTimelineRow(
  item: {
    member: DerivedAgent
    createdAt: number | null
    endAt: number | null
    activeSince: number | null
    kind: FleetTimelineKind
    endSource: 'observation' | 'last-turn-end' | 'timeline-end' | null
  },
  axisStart: number | null,
  axisEnd: number | null,
  maxTokens: number | null,
  canDraw: boolean,
): FleetTimelineRow {
  const { member } = item
  const node = member.node
  const status = agentStatusOf(node)
  const statusText = statusTextOf(status)
  const tokens = numberOrNull(node.tokens)
  const tokensText = formatCompactTokens(tokens)
  const turns = numberOrNull(node.turns)
  const steps = numberOrNull(node.steps)
  const countsText = `${turns === null ? '—' : turns} 回合 · ${steps === null ? '—' : steps} 步`
  const inherited = typeof node.inherited === 'boolean' ? node.inherited : null
  const inheritedText = inherited === true ? '继承上下文' : null
  const trackState: FleetTimelineRow['trackState'] = !canDraw
    ? (item.createdAt !== null ? 'missing-observed' : 'missing-created')
    : item.createdAt === null
      ? 'missing-created'
      : 'drawn'
  const startPercent = trackState === 'drawn' && axisStart !== null && axisEnd !== null && item.createdAt !== null
    ? percentBetween(axisStart, axisEnd, item.createdAt)
    : null
  const endPercent = trackState === 'drawn' && axisStart !== null && axisEnd !== null && item.endAt !== null
    ? percentBetween(axisStart, axisEnd, item.endAt)
    : null
  const activeSincePercent = trackState === 'drawn' && axisStart !== null && axisEnd !== null && item.activeSince !== null
    ? percentBetween(axisStart, axisEnd, item.activeSince)
    : null
  const tokenPercent = tokens === null
    ? null
    : maxTokens !== null && maxTokens > 0
      ? Math.max(0, Math.min(100, (tokens / maxTokens) * 100))
      : 0

  let text: string
  if (trackState === 'missing-created') {
    text = '缺少创建时间，未绘制轨道（仅显示状态与用量）'
  } else if (trackState === 'missing-observed') {
    const base = item.createdAt === null ? '起点 —' : `起点 ${formatClock(item.createdAt)}`
    if (node.running === true) text = `${base}（运行中，观察时间缺失，未绘制轨道）`
    else if (item.kind === 'ended' && item.endAt !== null) {
      text = `${base} → ${item.endSource === 'last-turn-end' ? '最近回合结束' : '时间线终点'} ${formatClock(item.endAt)}（观察时间缺失，未绘制轨道）`
    } else text = `${base}（观察时间缺失，无终点，未绘制轨道）`
  } else if (item.kind === 'running' && item.endAt !== null) {
    text = `起点 ${formatClock(item.createdAt ?? 0)} → 观察 ${formatClock(item.endAt)}（运行中，延伸至观察时间）`
  } else if (item.kind === 'ended' && item.endAt !== null) {
    const endLabel = item.endSource === 'last-turn-end' ? '最近回合结束' : '时间线终点'
    text = `起点 ${formatClock(item.createdAt ?? 0)} → ${formatClock(item.endAt)}（${endLabel}）`
  } else if (item.kind === 'start' && item.createdAt !== null) {
    text = `起点 ${formatClock(item.createdAt)}（无终点，仅画起点）`
  } else {
    text = '缺少创建时间，未绘制轨道（仅显示状态与用量）'
  }
  if (status === 'running' && item.activeSince !== null && item.createdAt !== null && item.activeSince >= item.createdAt) {
    text += `；本轮开始 ${formatClock(item.activeSince)}`
  }
  const tail = trackState !== 'drawn'
    ? '未绘制轨道'
    : item.kind === 'running'
      ? '运行中不等于完成'
      : item.kind === 'ended'
        ? '时间线终点不代表完成'
        : item.kind === 'start'
          ? '仅画起点'
          : '未绘制轨道'
  const placement = member.assigned
    ? `席位 ${member.seatId}（${member.roleName ?? '角色'}）`
    : member.orphan
      ? '机动（父级回退）'
      : member.parentKind === 'agent'
        ? '机动（嵌套）'
        : '机动（直属）'
  const tokenLabel = inherited === true ? `Token（含继承） ${tokensText}` : `Token ${tokensText}`
  return {
    agentId: member.agentId,
    agentName: node.agentName,
    seatId: member.assigned ? member.seatId : null,
    roleName: member.assigned ? member.roleName : null,
    assigned: member.assigned,
    status,
    statusText,
    kind: item.kind,
    trackState,
    createdAt: item.createdAt,
    endAt: item.endAt,
    activeSince: item.activeSince,
    startPercent,
    endPercent,
    activeSincePercent,
    tokens,
    tokensText,
    tokenPercent,
    turns,
    steps,
    countsText,
    inherited,
    inheritedText,
    text,
    ariaLabel: `时间线 · ${node.agentName}（${placement}）：${statusText}；${text}；${tail}；${tokenLabel}；${countsText}`,
  }
}

// ---------------------------------------------------------------------------
// Token share
// ---------------------------------------------------------------------------

export interface TokenShareMember {
  readonly agentId: string
  readonly agentName: string
  readonly tokens: number
  readonly tokensText: string
  readonly percent: number
  readonly assigned: boolean
  readonly running: boolean
  readonly seatId: string | null
  /** Fork-inherited member: tokens include the parent history, so totals may double-count. */
  readonly inherited: boolean
  readonly inheritedEventCount: number | null
}

export interface TokenShareCounts {
  readonly total: number
  readonly assigned: number
  readonly mobile: number
  readonly running: number
  readonly idle: number
  readonly unknownStatus: number
  readonly knownTokens: number
  readonly unknownTokens: number
}

export interface TokenShareModel {
  readonly total: number | null
  readonly totalText: string
  readonly counts: TokenShareCounts
  readonly assignedTokens: number
  readonly mobileTokens: number
  readonly runningTokens: number
  readonly assignedPercent: number
  readonly mobilePercent: number
  readonly inheritedCount: number
  readonly inheritedKnown: number
  readonly inheritedTokens: number
  readonly members: readonly TokenShareMember[]
  readonly unknownTokens: number
  readonly empty: boolean
  readonly notes: readonly string[]
  readonly ariaLabel: string
}

function sharePercent(value: number, total: number | null): number {
  if (total === null || total <= 0) return 0
  return Math.round((value / total) * 1000) / 10
}

/**
 * Token composition for a list of member nodes.
 *
 * `plannedSeatIds` scopes "归位" to the current direction's planned seats; the
 * first member claiming a seat is assigned, later duplicates count as mobile.
 * Unknown token values are counted but never added to the total (and never 0).
 *
 * Fork members (`inherited === true`) include the parent history in their token
 * count; the model flags them and the notes/aria state that parent + child in the
 * same graph may double-count, so the total is a "known total (with inheritance)"
 * for member-share context, never a cost figure. Real zeros are preserved; an
 * all-unknown listing yields `total: null` (never normalised to 100%).
 */
export function tokenShare(
  nodes: readonly AgentNode[],
  plannedSeatIds?: ReadonlySet<string>,
): TokenShareModel {
  const seen = new Set<string>()
  const claimed = new Set<string>()
  let assigned = 0
  let mobile = 0
  let running = 0
  let idle = 0
  let unknownStatus = 0
  let knownTokens = 0
  let unknownTokens = 0
  let assignedTokens = 0
  let mobileTokens = 0
  let runningTokens = 0
  let totalTokens = 0
  let inheritedCount = 0
  let inheritedKnown = 0
  let inheritedTokens = 0
  const members: TokenShareMember[] = []
  for (const node of nodes) {
    if (node === null || node === undefined || !isNonEmptyString(node.agentId) || seen.has(node.agentId)) continue
    seen.add(node.agentId)
    const rawSeatId = isNonEmptyString(node.seatId) ? node.seatId : null
    const seatValid = rawSeatId !== null && (plannedSeatIds === undefined || plannedSeatIds.has(rawSeatId))
    const isAssigned = seatValid && rawSeatId !== null && !claimed.has(rawSeatId)
    if (isAssigned && rawSeatId !== null) claimed.add(rawSeatId)
    const isRunning = node.running === true
    if (isAssigned) assigned += 1
    else mobile += 1
    if (node.running === true) running += 1
    else if (node.running === false) idle += 1
    else unknownStatus += 1
    const inherited = node.inherited === true
    if (inherited) inheritedCount += 1
    const tokens = numberOrNull(node.tokens)
    if (tokens === null) {
      unknownTokens += 1
      continue
    }
    knownTokens += 1
    totalTokens += tokens
    if (inherited) {
      inheritedKnown += 1
      inheritedTokens += tokens
    }
    if (isAssigned) assignedTokens += tokens
    else mobileTokens += tokens
    if (isRunning) runningTokens += tokens
    members.push({
      agentId: node.agentId,
      agentName: node.agentName,
      tokens,
      tokensText: formatCompactTokens(tokens),
      percent: 0,
      assigned: isAssigned,
      running: isRunning,
      seatId: isAssigned ? rawSeatId : null,
      inherited,
      inheritedEventCount: numberOrNull(node.inheritedEventCount),
    })
  }
  const total = knownTokens > 0 ? totalTokens : null
  const counts: TokenShareCounts = {
    total: assigned + mobile,
    assigned,
    mobile,
    running,
    idle,
    unknownStatus,
    knownTokens,
    unknownTokens,
  }
  const sorted = [...members].sort((a, b) => b.tokens - a.tokens || a.agentName.localeCompare(b.agentName) || a.agentId.localeCompare(b.agentId))
  const withPercent = sorted.map((member) => ({
    ...member,
    percent: sharePercent(member.tokens, total),
  }))
  const assignedPercent = sharePercent(assignedTokens, total)
  const mobilePercent = sharePercent(mobileTokens, total)
  const totalText = total === null ? '—' : formatCompactTokens(total)
  const notes: string[] = []
  if (counts.total === 0) notes.push('尚无成员：暂无 Token 数据。')
  else if (total === null) notes.push(`成员均未报告 Token（显示 —，不显示 0；覆盖 0/${counts.total}）。`)
  else {
    notes.push(`Token 有读数 ${knownTokens}/${counts.total} 个成员；${unknownTokens} 个未知（不计入合计，不按 0 计）。`)
  }
  if (inheritedCount > 0 && total !== null) {
    notes.push(`含继承历史：${inheritedCount} 个 fork 成员 token 含父历史；父+子同时计入时已知合计可能重复，仅作成员占比参考，不是成本结论。`)
  }
  if (counts.total > 0) notes.push(TOKEN_SCOPE_NOTE)
  let ariaLabel: string
  if (counts.total === 0) {
    ariaLabel = 'Token 构成：尚无成员，无 Token 数据'
  } else if (total === null) {
    ariaLabel = `Token 构成：—（覆盖 0/${counts.total}；${counts.total} 个成员均未报告 Token，不显示 0）`
  } else {
    const inher = inheritedCount > 0 ? `（含继承历史，${inheritedCount} 个 fork 成员可能重复）` : ''
    ariaLabel = `Token 构成：已知合计 ${totalText}${inher}；覆盖 ${knownTokens}/${counts.total} 个成员；已归位 ${formatCompactTokens(assignedTokens)}（${assignedPercent}%），机动 ${formatCompactTokens(mobileTokens)}（${mobilePercent}%）；运行中 ${counts.running} 人 ${formatCompactTokens(runningTokens)}；${unknownTokens} 个成员 Token 未知（不计入合计，不按 0 计）；Token 为子代理会话累计（四桶合计，含缓存读；fork 含继承历史；不含主理人；非计费）`
  }
  return {
    total,
    totalText,
    counts,
    assignedTokens,
    mobileTokens,
    runningTokens,
    assignedPercent,
    mobilePercent,
    inheritedCount,
    inheritedKnown,
    inheritedTokens,
    members: withPercent,
    unknownTokens,
    empty: counts.total === 0,
    notes,
    ariaLabel,
  }
}
