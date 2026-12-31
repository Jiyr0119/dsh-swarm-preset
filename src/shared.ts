/**
 * Shared shapes for the Swarm Formation plugin (Host + Client).
 *
 * One DSH session has one locked Agent preset (the "mode") and one runtime
 * "direction" (the formation playbook). The UI shows only aggregate runtime
 * state plus children already assigned to a seat; the full member list and live
 * controls remain the platform's own 子智能体 section.
 */
export const PACKAGE_NAME = '@jiyr0119/dsh-swarm-preset'
export const SWARM_NAMESPACE = 'jiyr0119SwarmFormation'
export const SWARM_TAB_ID = 'dsh-swarm-formation'
export const SWARM_TAB_KIND = 'dsh-swarm-formation'
export const SWARM_SECTION_ID = 'swarm-formation'
export const SWARM_COMMAND = 'swarm'
export const SWARM_TOOL_NAME = 'swarm_form'
export const SWARM_SEAT_TOOL_NAME = 'swarm_seat'
export const SWARM_RECEIPT_TOOL_NAME = 'swarm_receipt'
export const SWARM_PRESETS = ['swarm', 'swarm-pro'] as const
export const SEAT_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/
export const MAX_SEAT_ASSIGNMENTS = 64
export const MAX_SEAT_RUNTIME = 16
export const MAX_AGENT_NODES = 32
export const MAX_RECEIPT_SUMMARY = 2000
export const MAX_RECEIPT_ACCEPTANCE = 12
export const MAX_RECEIPT_CRITERION = 300
export const MAX_RECEIPT_EVIDENCE = 1000
export const MAX_RECEIPT_VERIFICATION = 1000
export const MAX_RECEIPT_GAPS = 12
export const MAX_RECEIPT_GAP = 300

export type SwarmPreset = typeof SWARM_PRESETS[number]
export type RuntimeCatalog = 'ok' | 'partial' | 'unavailable'

export interface RoleSpec {
  /** Stable seat id from directions.json (optional for backward compatibility with stored snapshots). */
  readonly id?: string
  readonly name: string
  readonly model: string
  readonly effort: string
  readonly write: string
}

/** One explicitly bound or name-convention seat for the current direction. */
export interface SeatAssignment {
  readonly seatId: string
  readonly agentId: string
  readonly agentName: string
  readonly source: 'name' | 'tool'
  readonly boundAt: string
}

/**
 * Execution state of one seat that is already assigned to the current direction.
 *
 * Every field is nullable: an unavailable service, a missing projection or a
 * failed read only blanks that field, never the whole seat. `running` is the
 * live agent status, never the catalog's resident-memory `activity`; `tokens`
 * and `steps`/`turns` include a fork-inherited parent history (the same scope
 * as the platform's own projections), while `createdAt` and the timeline use
 * the seat's own identity/turn facts.
 */
export interface SeatRuntime {
  readonly seatId: string
  readonly agentId: string
  readonly agentName: string
  /** True only when `agents.get(id).status === 'running'`; idle → false; unknown → null. */
  readonly running: boolean | null
  /** Whether the seat is resident/present (live Session, `record.live`, or live Agent); unknown → null. */
  readonly live: boolean | null
  /** Sum of the four tokenUsage buckets (cached tokens included; includes inherited history on forks). */
  readonly tokens: number | null
  readonly steps: number | null
  readonly turns: number | null
  /** timing.settledMs plus the open turn's elapsed time while running. */
  readonly durationMs: number | null
  /** Header creation time in epoch ms; falls back to the root subagent catalog entry. */
  readonly createdAt: number | null
  readonly lastTurnEndedAt: number | null
  readonly lastTurnCompleted: boolean | null
  /** Start of the currently open turn (`subagentTiming.active.since`, epoch ms); null when no turn is open. */
  readonly activeSince: number | null
  /** `modelSelection.next ?? lastUsed` model id. */
  readonly model: string | null
  readonly provider: string | null
  readonly effort: string | null
  /** `header.isSeeded`; falls back to the observation's inherited prefix; unknown → null. */
  readonly inherited: boolean | null
  readonly inheritedEventCount: number | null
  /** Last closed-turn end, or the observation time while a turn is running. Never derived from active.through. */
  readonly timelineEnd: number | null
}

/**
 * Execution state of one descendant subagent in the Formation overview network.
 *
 * Unlike {@link SeatRuntime}, a node is not limited to seats of the current
 * direction: every real descendant (direct or nested, assigned or not) is
 * listed in catalog order, up to {@link MAX_AGENT_NODES}. `seatId`/`seatSource`
 * are set only when the node is one of the current direction's assigned seats.
 * Runtime fields follow the same projection scope and null-on-unknown rules as
 * `SeatRuntime`; `tokens`/`steps`/`turns` include fork-inherited history.
 * A catalog `mode: 'external'` node has no local Session/Agent, so its
 * `running`/`live` stay `null` (unknown) rather than being reported as idle/ended.
 */
export interface AgentNode {
  readonly agentId: string
  readonly agentName: string
  /**
   * Direct parent agent id: the root session id for direct children, the parent
   * agent id for nested ones, or null when unknown. The root session is not
   * itself a node, and a parent may be missing from a truncated node list, so a
   * non-null parentId absent from `agentNodes` is an edge to the root (the UI
   * must attach it there and never create a cycle).
   */
  readonly parentId: string | null
  /** Integer >= 0; catalog depth (missing depth falls back to 1). */
  readonly depth: number
  /** Assigned seat id of the current direction, or null when unassigned. */
  readonly seatId: string | null
  /** How the seat was assigned; always null together with `seatId`. */
  readonly seatSource: 'name' | 'tool' | null
  /** True only when `agents.get(id).status === 'running'`; idle → false; unknown (or external) → null. */
  readonly running: boolean | null
  /** Whether the node is resident/present (live Session, `record.live`, or live Agent); unknown (or external) → null. */
  readonly live: boolean | null
  /** Sum of the four tokenUsage buckets (cached tokens included; includes inherited history on forks). */
  readonly tokens: number | null
  readonly steps: number | null
  readonly turns: number | null
  /** timing.settledMs plus the open turn's elapsed time while running. */
  readonly durationMs: number | null
  /** Header creation time in epoch ms; falls back to the root subagent catalog entry. */
  readonly createdAt: number | null
  readonly lastTurnEndedAt: number | null
  readonly lastTurnCompleted: boolean | null
  /** Start of the currently open turn (`subagentTiming.active.since`, epoch ms); null when no turn is open. */
  readonly activeSince: number | null
  /** `modelSelection.next ?? lastUsed` model id. */
  readonly model: string | null
  readonly provider: string | null
  readonly effort: string | null
  /** `header.isSeeded`; falls back to the observation's inherited prefix; unknown → null. */
  readonly inherited: boolean | null
  readonly inheritedEventCount: number | null
  /** Last closed-turn end, or the observation time while a turn is running. Never derived from active.through. */
  readonly timelineEnd: number | null
}

/** The platform's subagent slot capacity for the current conversation. */
export interface RuntimeCapacity {
  readonly running: number
  readonly limit: number
}

/** One persisted seat binding (host-private; only the assignment subset reaches the client). */
export interface SeatBinding {
  readonly seatId: string
  readonly agentName: string
  readonly boundAt: string
}

export interface StageSpec {
  readonly name: string
  readonly roles: readonly RoleSpec[]
}

export interface DirectionSpec {
  readonly id: string
  readonly name: string
  readonly short: string
  readonly description: string
  readonly formation: string
  readonly stages: readonly StageSpec[]
  readonly gates: readonly string[]
  readonly writePolicy: string
  readonly writeScopes: readonly string[]
  readonly modelPolicy: string
  readonly outputs: readonly string[]
  readonly leadGuidance: string
}

export interface ModeSpec {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly order: number
  readonly verification?: string
  readonly budget?: {
    readonly direct?: number
    readonly default?: readonly number[]
    readonly complex?: readonly number[]
    readonly max?: number
  }
}

export interface DirectionSummary {
  readonly id: string
  readonly name: string
  readonly short: string
}

/** Verdict of one acceptance item in a delivery receipt (self-reported, never auto-verified). */
export type ReceiptStatus = 'covered' | 'partial' | 'uncovered'

/** One acceptance criterion with the evidence the lead cites for it. */
export interface ReceiptItem {
  readonly criterion: string
  readonly evidence: string
  readonly status: ReceiptStatus
}

/**
 * Lead-written delivery receipt for the current direction: a self-report plus
 * evidence, never an automatic verdict. `swarm_receipt` overwrites the previous
 * receipt; the latest one is exposed on the snapshot and kept beside the journal
 * in `<stem>.receipt.json`.
 */
export interface DeliveryReceipt {
  readonly summary: string
  readonly acceptance: readonly ReceiptItem[]
  readonly verification: string | null
  readonly gaps: readonly string[]
  readonly createdAt: string
  readonly direction: string | null
}

export interface FormationSnapshot {
  /** Whether the current session uses one of the swarm presets. */
  readonly swarm: boolean
  /** Current Agent preset id, when the Host can read it. */
  readonly preset: string | null
  /** Current mode metadata. */
  readonly mode: ModeSpec | null
  /** Current direction playbook, or null when the session has not chosen one. */
  readonly direction: DirectionSpec | null
  readonly updatedAt?: string
  readonly source?: 'user' | 'tool'
  readonly note?: string
  readonly directions: readonly DirectionSummary[]
  /** Only present when the Host can read the preset list (for error messages). */
  readonly availableModes?: readonly string[]
  /** Optional aggregate count from the platform's subagent catalog; never names. */
  readonly subagentCount?: number | null
  /** Children whose live agent status is `running`; null when the agents service is unavailable. */
  readonly subagentRunning?: number | null
  /** Platform slot capacity; null when the capacity service or the root live agent is unavailable. May still be present when only the catalog is unreadable (the UI shows — while the catalog is unavailable). */
  readonly runtimeCapacity?: RuntimeCapacity | null
  /** Only children already mapped to a seat of the current direction; never unmatched names. */
  readonly seatAssignments?: readonly SeatAssignment[]
  /** Per-seat execution state for the same assigned seats only; never unmatched agent names. */
  readonly seatRuntime?: readonly SeatRuntime[]
  /**
   * All real descendant subagents (assigned or not, nested included) in catalog
   * order, at most {@link MAX_AGENT_NODES}: assigned seats and running agents
   * keep their ancestor chains first, the rest fill in catalog order.
   * `subagentCount > agentNodes.length` means the list was capped; absent when
   * the subagent catalog is unavailable or on legacy snapshots.
   */
  readonly agentNodes?: readonly AgentNode[]
  /** Whether the subagent catalog was fully readable, partially readable, or unavailable. */
  readonly runtimeCatalog?: RuntimeCatalog | null
  /** Time of this runtime observation (ISO 8601). */
  readonly runtimeObservedAt?: string | null
  /**
   * Root session (lead) token total: the four tokenUsage buckets summed, cache
   * reads included. Only present when a direction is selected; null when the
   * root tokenUsage cannot be read. Fork histories may overlap child totals and
   * this is not billing.
   */
  readonly leadTokens?: number | null
  /** Root session tokenUsage.cacheReadTokens; same scope/presence as leadTokens. */
  readonly leadCacheReadTokens?: number | null
  /**
   * Sum of tokenUsage.cacheReadTokens across the selected agent nodes; null when
   * any selected node's cache read is unknown or no direction is selected. Only
   * present when a direction is selected. Forks may count inherited history
   * twice; this is not billing.
   */
  readonly childrenCacheReadTokens?: number | null
  /**
   * Latest `swarm_receipt` delivery receipt, or null when none was written.
   * Absent on legacy snapshots and older Hosts; the parser still validates it
   * strictly when present.
   */
  readonly receipt?: DeliveryReceipt | null
}

/** Fields aggregated from the official runtime services for a swarm-mode session. */
export interface RuntimeFields {
  readonly subagentCount: number | null
  readonly subagentRunning?: number | null
  readonly runtimeCapacity?: RuntimeCapacity | null
  readonly seatAssignments?: readonly SeatAssignment[]
  readonly seatRuntime?: readonly SeatRuntime[]
  readonly agentNodes?: readonly AgentNode[]
  readonly runtimeCatalog?: RuntimeCatalog | null
  readonly runtimeObservedAt?: string | null
  readonly leadTokens?: number | null
  readonly leadCacheReadTokens?: number | null
  readonly childrenCacheReadTokens?: number | null
}

export function isSwarmPreset(preset: string | null | undefined): preset is SwarmPreset {
  return typeof preset === 'string' && (SWARM_PRESETS as readonly string[]).includes(preset)
}

export function isValidSeatId(value: unknown): value is string {
  return typeof value === 'string' && SEAT_ID_PATTERN.test(value)
}

export function findDirection(directions: readonly DirectionSpec[], id: string | null | undefined): DirectionSpec | null {
  if (typeof id !== 'string') return null
  return directions.find((direction) => direction.id === id) ?? null
}

export function findMode(modes: readonly ModeSpec[], id: string | null | undefined): ModeSpec | null {
  if (typeof id !== 'string') return null
  return modes.find((mode) => mode.id === id) ?? null
}

/** Build the concise system-prompt section for one direction and mode. */
export function directionPrompt(direction: DirectionSpec, mode: ModeSpec | null): string {
  const lines: string[] = [
    `当前蜂群编队：${direction.name}（${direction.id}）${mode === null ? '' : ` · 模式 ${mode.name}`}`,
    `阵型：${direction.formation}`,
    direction.description,
    `交付物：${direction.outputs.join('；')}`,
    `计划闸门（提示词约束，不阻断、不自动验收）：${direction.gates.join('；')}`,
    `写域：${direction.writeScopes.join('；')}`,
    `模型策略：${direction.modelPolicy}`,
    '席位（建议由主理人写入 subagent 简报/参数；不是运行时强制）：',
  ]
  for (const stage of direction.stages) {
    lines.push(`- ${stage.name}：${stage.roles.map((role) => {
      const seat = typeof role.id === 'string' && role.id !== '' ? `席位 ${role.id}，` : ''
      return `${role.name}（${seat}${role.model}/${role.effort}/${role.write}）`
    }).join('、')}`)
  }
  lines.push('席位归位：直属子代理归位时，在 subagent/subagent_fork 的 name 参数用席位 id（如 build-impl-a，小写字母/数字/连字符），或返回 name 后调用 swarm_seat(seat, agent)。这是命名/登记约定，不是平台强制；不会按描述猜测归位。')
  lines.push(`主理人指引：${direction.leadGuidance}`)
  lines.push('编队总览只读展示全部后代（≤32，含未归位/嵌套），不显示阶段进度、不提供停止/控制；实时成员与控制看官方「子智能体」分栏。席位 model/effort 建议用于 spawn；fork 在标准 preset 下未启用路由字段。方向切换只影响后续步骤，不会自动取消或重启已有子代理。')
  return lines.join('\n')
}

/** Parse a stored journal object defensively. */
export function parseStoredFormation(value: unknown): { direction: string; updatedAt: string; source: 'user' | 'tool'; note?: string } | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.direction !== 'string' || raw.direction === '') return null
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString()
  const source = raw.source === 'tool' ? 'tool' : 'user'
  return {
    direction: raw.direction,
    updatedAt,
    source,
    ...typeof raw.note === 'string' && raw.note.trim() !== '' ? { note: raw.note.trim() } : {},
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function parseMode(value: unknown): ModeSpec | null | undefined {
  if (value === null) return null
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.description !== 'string') return undefined
  if (typeof raw.order !== 'number') return undefined
  if (raw.verification !== undefined && typeof raw.verification !== 'string') return undefined
  if (raw.budget !== undefined) {
    const budget = asRecord(raw.budget)
    if (budget === null) return undefined
    for (const key of ['direct', 'max'] as const) {
      if (budget[key] !== undefined && typeof budget[key] !== 'number') return undefined
    }
    for (const key of ['default', 'complex'] as const) {
      const ranges = budget[key]
      if (ranges !== undefined && (!Array.isArray(ranges) || !ranges.every((item) => typeof item === 'number'))) return undefined
    }
  }
  return raw as unknown as ModeSpec
}

function parseRole(value: unknown): RoleSpec | undefined {
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (typeof raw.name !== 'string' || typeof raw.model !== 'string' || typeof raw.effort !== 'string' || typeof raw.write !== 'string') {
    return undefined
  }
  if (raw.id !== undefined && (typeof raw.id !== 'string' || raw.id.trim() === '')) return undefined
  return raw as unknown as RoleSpec
}

function parseStage(value: unknown): StageSpec | undefined {
  const raw = asRecord(value)
  if (raw === null || typeof raw.name !== 'string' || !Array.isArray(raw.roles)) return undefined
  const roles = raw.roles.map(parseRole)
  if (roles.some((role) => role === undefined)) return undefined
  return { name: raw.name, roles: roles as RoleSpec[] }
}

function parseDirection(value: unknown): DirectionSpec | null | undefined {
  if (value === null) return null
  const raw = asRecord(value)
  if (raw === null) return undefined
  for (const key of ['id', 'name', 'short', 'description', 'formation', 'writePolicy', 'modelPolicy', 'leadGuidance'] as const) {
    if (typeof raw[key] !== 'string') return undefined
  }
  for (const key of ['gates', 'writeScopes', 'outputs'] as const) {
    if (!isStringArray(raw[key])) return undefined
  }
  if (!Array.isArray(raw.stages)) return undefined
  const stages = raw.stages.map(parseStage)
  if (stages.some((stage) => stage === undefined)) return undefined
  return { ...raw, stages: stages as StageSpec[] } as unknown as DirectionSpec
}

function parseDirectionSummaries(value: unknown): DirectionSummary[] | undefined {
  if (!Array.isArray(value)) return undefined
  const summaries: DirectionSummary[] = []
  for (const item of value) {
    const raw = asRecord(item)
    if (raw === null) return undefined
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string' || typeof raw.short !== 'string') return undefined
    summaries.push({ id: raw.id, name: raw.name, short: raw.short })
  }
  return summaries
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function parseRuntimeCapacity(value: unknown): RuntimeCapacity | null | undefined {
  if (value === null) return null
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (!isFiniteNonNegative(raw.running) || !isFiniteNonNegative(raw.limit)) return undefined
  return { running: raw.running, limit: raw.limit }
}

function parseSeatAssignment(value: unknown): SeatAssignment | undefined {
  const raw = asRecord(value)
  if (raw === null) return undefined
  if (typeof raw.seatId !== 'string' || raw.seatId.trim() === '') return undefined
  if (typeof raw.agentId !== 'string' || raw.agentId.trim() === '') return undefined
  if (typeof raw.agentName !== 'string' || raw.agentName.trim() === '') return undefined
  if (raw.source !== 'name' && raw.source !== 'tool') return undefined
  if (typeof raw.boundAt !== 'string' || raw.boundAt.trim() === '') return undefined
  return {
    seatId: raw.seatId,
    agentId: raw.agentId,
    agentName: raw.agentName,
    source: raw.source,
    boundAt: raw.boundAt,
  }
}

function parseSeatAssignments(value: unknown): SeatAssignment[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_SEAT_ASSIGNMENTS) return undefined
  const assignments: SeatAssignment[] = []
  for (const item of value) {
    const parsed = parseSeatAssignment(item)
    if (parsed === undefined) return undefined
    assignments.push(parsed)
  }
  return assignments
}

const INVALID = Symbol('invalid')
type ParsedField<Value> = Value | typeof INVALID

function hasOwn(raw: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(raw, key)
}

function parseBooleanOrNullField(value: unknown): ParsedField<boolean | null> {
  if (value === null || typeof value === 'boolean') return value
  return INVALID
}

function parseNonNegativeIntOrNullField(value: unknown): ParsedField<number | null> {
  if (value === null) return null
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value
  return INVALID
}

function parseStringOrNullField(value: unknown): ParsedField<string | null> {
  if (value === null || typeof value === 'string') return value
  return INVALID
}

function parseSeatRuntime(value: unknown): SeatRuntime | undefined {
  const raw = asRecord(value)
  if (raw === null) return undefined
  for (const key of ['seatId', 'agentId', 'agentName'] as const) {
    if (!hasOwn(raw, key) || typeof raw[key] !== 'string' || raw[key].trim() === '') return undefined
  }
  const parsed: Record<string, unknown> = {
    seatId: raw.seatId,
    agentId: raw.agentId,
    agentName: raw.agentName,
  }
  for (const key of ['running', 'live', 'inherited', 'lastTurnCompleted'] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseBooleanOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  for (const key of [
    'tokens',
    'steps',
    'turns',
    'durationMs',
    'createdAt',
    'lastTurnEndedAt',
    'activeSince',
    'inheritedEventCount',
    'timelineEnd',
  ] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseNonNegativeIntOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  for (const key of ['model', 'provider', 'effort'] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseStringOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  return parsed as unknown as SeatRuntime
}

function parseSeatRuntimeList(value: unknown): SeatRuntime[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_SEAT_RUNTIME) return undefined
  const runtimes: SeatRuntime[] = []
  for (const item of value) {
    const parsed = parseSeatRuntime(item)
    if (parsed === undefined) return undefined
    runtimes.push(parsed)
  }
  return runtimes
}

function parseNonEmptyStringField(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  return value
}

function parseAgentNode(value: unknown): AgentNode | undefined {
  const raw = asRecord(value)
  if (raw === null) return undefined
  for (const key of ['agentId', 'agentName'] as const) {
    if (!hasOwn(raw, key)) return undefined
  }
  const agentId = parseNonEmptyStringField(raw.agentId)
  const agentName = parseNonEmptyStringField(raw.agentName)
  if (agentId === undefined || agentName === undefined) return undefined

  if (!hasOwn(raw, 'parentId')) return undefined
  let parentId: string | null
  if (raw.parentId === null) parentId = null
  else {
    const parsed = parseNonEmptyStringField(raw.parentId)
    if (parsed === undefined) return undefined
    parentId = parsed
  }

  if (!hasOwn(raw, 'depth')) return undefined
  const depth = parseNonNegativeIntOrNullField(raw.depth)
  if (depth === INVALID || depth === null) return undefined

  if (!hasOwn(raw, 'seatId') || !hasOwn(raw, 'seatSource')) return undefined
  let seatId: string | null
  if (raw.seatId === null) seatId = null
  else if (isValidSeatId(raw.seatId)) seatId = raw.seatId
  else return undefined
  let seatSource: 'name' | 'tool' | null
  if (raw.seatSource === null || raw.seatSource === 'name' || raw.seatSource === 'tool') seatSource = raw.seatSource
  else return undefined
  // seatId and seatSource are either both set or both null.
  if ((seatId === null) !== (seatSource === null)) return undefined

  const parsed: Record<string, unknown> = {
    agentId,
    agentName,
    parentId,
    depth,
    seatId,
    seatSource,
  }
  for (const key of ['running', 'live', 'inherited', 'lastTurnCompleted'] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseBooleanOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  for (const key of [
    'tokens',
    'steps',
    'turns',
    'durationMs',
    'createdAt',
    'lastTurnEndedAt',
    'activeSince',
    'inheritedEventCount',
    'timelineEnd',
  ] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseNonNegativeIntOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  for (const key of ['model', 'provider', 'effort'] as const) {
    if (!hasOwn(raw, key)) return undefined
    const field = parseStringOrNullField(raw[key])
    if (field === INVALID) return undefined
    parsed[key] = field
  }
  return parsed as unknown as AgentNode
}

function parseAgentNodeList(value: unknown): AgentNode[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_AGENT_NODES) return undefined
  const nodes: AgentNode[] = []
  for (const item of value) {
    const parsed = parseAgentNode(item)
    if (parsed === undefined) return undefined
    nodes.push(parsed)
  }
  return nodes
}

function parseRuntimeCatalog(value: unknown): RuntimeCatalog | null | undefined {
  if (value === null) return null
  if (value === 'ok' || value === 'partial' || value === 'unavailable') return value
  return undefined
}

/** Parse one bounded, non-empty (after trim) string; returns the trimmed value. */
function parseBoundedText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > max) return undefined
  return trimmed
}

/**
 * Parse a delivery receipt defensively. All six fields must be present; text is
 * trimmed and bounded, `acceptance` has 1–12 items with non-empty criterion and
 * evidence, `gaps` has 0–12 non-empty items, `verification` is string|null and
 * `direction` is string|null. Any violation rejects the whole receipt.
 */
export function parseDeliveryReceipt(value: unknown): DeliveryReceipt | null {
  const raw = asRecord(value)
  if (raw === null) return null
  for (const key of ['summary', 'acceptance', 'verification', 'gaps', 'createdAt', 'direction'] as const) {
    if (!hasOwn(raw, key)) return null
  }
  const summary = parseBoundedText(raw.summary, MAX_RECEIPT_SUMMARY)
  if (summary === undefined) return null
  if (!Array.isArray(raw.acceptance) || raw.acceptance.length < 1 || raw.acceptance.length > MAX_RECEIPT_ACCEPTANCE) {
    return null
  }
  const acceptance: ReceiptItem[] = []
  for (const item of raw.acceptance) {
    const entry = asRecord(item)
    if (entry === null) return null
    for (const key of ['criterion', 'evidence', 'status'] as const) {
      if (!hasOwn(entry, key)) return null
    }
    const criterion = parseBoundedText(entry.criterion, MAX_RECEIPT_CRITERION)
    const evidence = parseBoundedText(entry.evidence, MAX_RECEIPT_EVIDENCE)
    if (criterion === undefined || evidence === undefined) return null
    if (entry.status !== 'covered' && entry.status !== 'partial' && entry.status !== 'uncovered') return null
    acceptance.push({ criterion, evidence, status: entry.status })
  }
  let verification: string | null
  if (raw.verification === null) {
    verification = null
  } else if (typeof raw.verification === 'string') {
    const trimmed = raw.verification.trim()
    if (trimmed.length > MAX_RECEIPT_VERIFICATION) return null
    verification = trimmed === '' ? null : trimmed
  } else {
    return null
  }
  if (!Array.isArray(raw.gaps) || raw.gaps.length > MAX_RECEIPT_GAPS) return null
  const gaps: string[] = []
  for (const gap of raw.gaps) {
    const parsed = parseBoundedText(gap, MAX_RECEIPT_GAP)
    if (parsed === undefined) return null
    gaps.push(parsed)
  }
  if (typeof raw.createdAt !== 'string' || raw.createdAt.trim() === '') return null
  let direction: string | null
  if (raw.direction === null) direction = null
  else if (typeof raw.direction === 'string') direction = raw.direction
  else return null
  return {
    summary,
    acceptance,
    verification,
    gaps,
    createdAt: raw.createdAt.trim(),
    direction,
  }
}

/** Parse a Host snapshot and validate its shape before it reaches the renderer. */
export function parseFormationSnapshot(text: string): FormationSnapshot | null {
  try {
    const value = asRecord(JSON.parse(text))
    if (value === null || typeof value.swarm !== 'boolean') return null
    if (value.preset !== null && typeof value.preset !== 'string') return null
    const mode = parseMode(value.mode)
    if (mode === undefined) return null
    const direction = parseDirection(value.direction)
    if (direction === undefined) return null
    const directions = parseDirectionSummaries(value.directions)
    if (directions === undefined) return null
    if (value.updatedAt !== undefined && typeof value.updatedAt !== 'string') return null
    if (value.source !== undefined && value.source !== 'user' && value.source !== 'tool') return null
    if (value.note !== undefined && typeof value.note !== 'string') return null
    if (value.availableModes !== undefined && !isStringArray(value.availableModes)) return null
    if (value.subagentCount !== undefined && value.subagentCount !== null && !isFiniteNonNegative(value.subagentCount)) return null
    if (value.subagentRunning !== undefined && value.subagentRunning !== null && !isFiniteNonNegative(value.subagentRunning)) return null
    const runtimeCapacity = value.runtimeCapacity === undefined ? undefined : parseRuntimeCapacity(value.runtimeCapacity)
    if (value.runtimeCapacity !== undefined && runtimeCapacity === undefined) return null
    const seatAssignments = value.seatAssignments === undefined ? undefined : parseSeatAssignments(value.seatAssignments)
    if (value.seatAssignments !== undefined && seatAssignments === undefined) return null
    const seatRuntime = value.seatRuntime === undefined ? undefined : parseSeatRuntimeList(value.seatRuntime)
    if (value.seatRuntime !== undefined && seatRuntime === undefined) return null
    const agentNodes = value.agentNodes === undefined ? undefined : parseAgentNodeList(value.agentNodes)
    if (value.agentNodes !== undefined && agentNodes === undefined) return null
    const runtimeCatalog = value.runtimeCatalog === undefined ? undefined : parseRuntimeCatalog(value.runtimeCatalog)
    if (value.runtimeCatalog !== undefined && runtimeCatalog === undefined) return null
    if (value.runtimeObservedAt !== undefined && value.runtimeObservedAt !== null && typeof value.runtimeObservedAt !== 'string') return null
    let leadTokens: number | null | undefined
    let leadCacheReadTokens: number | null | undefined
    let childrenCacheReadTokens: number | null | undefined
    if (value.leadTokens !== undefined) {
      const parsed = parseNonNegativeIntOrNullField(value.leadTokens)
      if (parsed === INVALID) return null
      leadTokens = parsed
    }
    if (value.leadCacheReadTokens !== undefined) {
      const parsed = parseNonNegativeIntOrNullField(value.leadCacheReadTokens)
      if (parsed === INVALID) return null
      leadCacheReadTokens = parsed
    }
    if (value.childrenCacheReadTokens !== undefined) {
      const parsed = parseNonNegativeIntOrNullField(value.childrenCacheReadTokens)
      if (parsed === INVALID) return null
      childrenCacheReadTokens = parsed
    }
    let receipt: DeliveryReceipt | null | undefined
    if (value.receipt === undefined) {
      receipt = undefined
    } else if (value.receipt === null) {
      receipt = null
    } else {
      const parsedReceipt = parseDeliveryReceipt(value.receipt)
      if (parsedReceipt === null) return null
      receipt = parsedReceipt
    }
    return {
      swarm: value.swarm,
      preset: value.preset,
      mode,
      direction,
      directions,
      ...value.updatedAt === undefined ? {} : { updatedAt: value.updatedAt },
      ...value.source === undefined ? {} : { source: value.source },
      ...value.note === undefined ? {} : { note: value.note },
      ...value.availableModes === undefined ? {} : { availableModes: value.availableModes },
      ...value.subagentCount === undefined ? {} : { subagentCount: value.subagentCount },
      ...value.subagentRunning === undefined ? {} : { subagentRunning: value.subagentRunning },
      ...runtimeCapacity === undefined ? {} : { runtimeCapacity },
      ...seatAssignments === undefined ? {} : { seatAssignments },
      ...seatRuntime === undefined ? {} : { seatRuntime },
      ...agentNodes === undefined ? {} : { agentNodes },
      ...runtimeCatalog === undefined ? {} : { runtimeCatalog },
      ...value.runtimeObservedAt === undefined ? {} : { runtimeObservedAt: value.runtimeObservedAt },
      ...leadTokens === undefined ? {} : { leadTokens },
      ...leadCacheReadTokens === undefined ? {} : { leadCacheReadTokens },
      ...childrenCacheReadTokens === undefined ? {} : { childrenCacheReadTokens },
      ...receipt === undefined ? {} : { receipt },
    }
  } catch {
    return null
  }
}
