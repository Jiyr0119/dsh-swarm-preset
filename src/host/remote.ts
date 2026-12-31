/**
 * The Host half of the Swarm Formation channel.
 *
 * One unary method, `formation(sessionId)`, authorized by the gateway against
 * the session id. It returns a JSON snapshot for the right sidebar and the
 * session-panel summary. The Host is the only side that knows the current
 * preset and the per-session direction. For swarm-mode sessions it also
 * aggregates execution state from DSH's official public services
 * (`subagents.listDescendants` / `capacityOf`, `agents.get`) and maps direct
 * children that are already attached to a seat, plus per-seat execution runtime
 * from the public session services/projections (see `seat-runtime.ts`). Every
 * real descendant (assigned or not, nested included) is also emitted as an
 * `AgentNode` in catalog order (at most `MAX_AGENT_NODES`; assigned seats and
 * running agents keep their ancestor chains first) for the client's formation
 * overview; seat runtime and agent-node runtime come from the same single
 * collector pass. With a direction selected it also reads the root session's
 * `tokenUsage` projection (live only, never the root log) for the lead token
 * and cache-read totals, and sums the selected nodes' cache reads; the latest
 * `swarm_receipt` delivery receipt is included on the snapshot. No private
 * logs are read.
 */
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import {
  MAX_AGENT_NODES,
  SWARM_NAMESPACE,
  findDirection,
  findMode,
  isSwarmPreset,
  type AgentNode,
  type DeliveryReceipt,
  type DirectionSpec,
  type FormationSnapshot,
  type ModeSpec,
  type RuntimeCapacity,
  type RuntimeCatalog,
  type RuntimeFields,
  type SeatAssignment,
  type SeatBinding,
  type SeatRuntime,
} from '../shared'
import type { FormationStore } from './store'
import {
  EMPTY_AGENT_RUNTIME_STATE,
  collectAgentRuntime,
  readRootTokenUsage,
  type AgentRuntimeEntry,
} from './seat-runtime'

interface SessionsLike {
  get?(sessionId: string): { readonly header?: { readonly agentPreset?: unknown } } | undefined
}

interface AgentPresetsLike {
  presetForSession?(session: unknown): string | null
}

/** Structural view of the Host context used by the runtime aggregator. */
export interface RuntimeHostLike {
  get(name: string): unknown
}

interface SubagentsLike {
  listDescendants?(rootSessionId: string, signal?: AbortSignal): unknown
  capacityOf?(agent: unknown): unknown
}

interface AgentsLike {
  get?(id: string): unknown
}

interface ChildRow {
  readonly id?: string
  readonly name?: string
  readonly label?: string
  readonly path?: string
  readonly mode?: string
  readonly depth?: number
  readonly parentId?: string
}

/** Identity/tree fields of one descendant node, before seat and runtime mapping. */
interface AgentNodeBase {
  readonly agentId: string
  readonly agentName: string
  readonly parentId: string | null
  readonly depth: number
  /** Catalog `mode: 'external'`: no local Session/Agent, so running/live stay unknown. */
  readonly external: boolean
}

export interface CollectRuntimeOptions {
  /** Store used to read persisted `swarm_seat` bindings; omit for name-convention only. */
  readonly store?: Pick<FormationStore, 'readSeats'>
  /** False for non-swarm sessions: runtime services are never touched. Defaults to true. */
  readonly swarm?: boolean
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function asChildRow(row: unknown): ChildRow | null {
  const raw = asRecord(row)
  if (raw === null) return null
  const mode = typeof raw.mode === 'string' ? raw.mode : raw.kind === 'external' ? 'external' : undefined
  return {
    ...typeof raw.id === 'string' && raw.id !== '' ? { id: raw.id } : {},
    ...typeof raw.name === 'string' ? { name: raw.name } : {},
    ...typeof raw.label === 'string' ? { label: raw.label } : {},
    ...typeof raw.path === 'string' ? { path: raw.path } : {},
    ...mode === undefined ? {} : { mode },
    ...isFiniteNonNegative(raw.depth) ? { depth: raw.depth } : {},
    ...typeof raw.parentId === 'string' ? { parentId: raw.parentId } : {},
  }
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function nonBlankString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

/**
 * Display placeholder for a catalog row with no name/label/path. Raw agent or
 * session ids must never reach display labels (network, timeline, aria).
 */
const UNNAMED_AGENT_NAME = '未命名成员'

/**
 * Build descendant node identities from the catalog rows, in catalog order:
 * - rows without a non-empty `id` cannot be identified and are skipped (they still
 *   count towards `subagentCount`);
 * - a missing/blank `name` falls back to `label`, then `path`, then the fixed
 *   placeholder `未命名成员` — never the raw agent/session id;
 * - `depth` must be a non-negative integer, otherwise it falls back to 1;
 * - `parentId` is the row's parent when non-empty, else the root session id for
 *   depth-1 nodes, else null;
 * - duplicate ids keep their first row;
 * - `mode: 'external'` rows are flagged so their local running/live stay unknown;
 * - all identifiable descendants are returned in catalog order; selection for
 *   the MAX_AGENT_NODES cap happens in `selectAgentNodeBases`.
 */
function buildAgentNodeBases(children: readonly ChildRow[], sessionId: string): AgentNodeBase[] {
  const nodes: AgentNodeBase[] = []
  const seen = new Set<string>()
  const rootId = nonBlankString(sessionId) ?? null
  for (const child of children) {
    const agentId = child.id
    if (typeof agentId !== 'string' || agentId.trim() === '' || seen.has(agentId)) continue
    seen.add(agentId)
    const depth = isNonNegativeInteger(child.depth) ? child.depth : 1
    const parentId = nonBlankString(child.parentId) ?? (depth === 1 ? rootId : null)
    const agentName = nonBlankString(child.name)
      ?? nonBlankString(child.label)
      ?? nonBlankString(child.path)
      ?? UNNAMED_AGENT_NAME
    nodes.push({ agentId, agentName, parentId, depth, external: child.mode === 'external' })
  }
  return nodes
}

/**
 * Select at most `max` node bases from the full catalog list, deterministically:
 * 1. assigned seats of the current direction, plus their ancestor chains;
 * 2. descendants whose live agent is running, plus their ancestor chains;
 * 3. the remaining nodes in catalog order, each together with any missing
 *    ancestors when they fit within the cap.
 *
 * Ancestors are always preferred over the node itself, so the selected set never
 * introduces an orphan edge (an ancestor chain longer than the cap for a seat is
 * the only exception: the seat itself is kept so seat cards and the network
 * agree; a corrupt or truncated parent link is left for the client to attach to
 * the root). Output remains in catalog order; the total is capped at `max`.
 */
function selectAgentNodeBases(
  all: readonly AgentNodeBase[],
  seatAgentIds: ReadonlySet<string>,
  runningAgentIds: ReadonlySet<string>,
  max: number,
): AgentNodeBase[] {
  if (all.length <= max) return [...all]
  const byId = new Map(all.map((base) => [base.agentId, base]))
  const selected = new Set<string>()
  const addWithAncestors = (agentId: string, keepSelf: boolean): void => {
    const chain: string[] = []
    const seen = new Set<string>()
    let current: string | null = agentId
    while (current !== null && !selected.has(current) && !seen.has(current)) {
      const base = byId.get(current)
      if (base === undefined) break
      seen.add(current)
      chain.push(current)
      current = base.parentId
    }
    const room = max - selected.size
    if (chain.length <= room) {
      for (const id of chain) selected.add(id)
      return
    }
    if (!keepSelf) return
    // A seat is too important to drop: keep it, then as many ancestors as fit
    // (nearest first). The remaining edge is an orphan the client attaches to root.
    selected.add(agentId)
    for (let index = 1; index < chain.length && selected.size < max; index++) {
      selected.add(chain[index]!)
    }
  }
  for (const base of all) {
    if (seatAgentIds.has(base.agentId)) addWithAncestors(base.agentId, true)
  }
  for (const base of all) {
    if (runningAgentIds.has(base.agentId)) addWithAncestors(base.agentId, false)
  }
  for (const base of all) {
    if (selected.has(base.agentId)) continue
    addWithAncestors(base.agentId, false)
  }
  return all.filter((base) => selected.has(base.agentId))
}

/** Combine node identity, current-direction seat mapping and collected runtime. */
function buildAgentNodes(
  bases: readonly AgentNodeBase[],
  seatByAgentId: ReadonlyMap<string, SeatAssignment>,
  runtimeByAgentId: ReadonlyMap<string, AgentRuntimeEntry>,
): AgentNode[] {
  return bases.map((base) => {
    const seat = seatByAgentId.get(base.agentId)
    const state = runtimeByAgentId.get(base.agentId) ?? EMPTY_AGENT_RUNTIME_STATE
    return {
      agentId: base.agentId,
      agentName: base.agentName,
      parentId: base.parentId,
      depth: base.depth,
      seatId: seat === undefined ? null : seat.seatId,
      seatSource: seat === undefined ? null : seat.source,
      running: state.running,
      live: state.live,
      tokens: state.tokens,
      steps: state.steps,
      turns: state.turns,
      durationMs: state.durationMs,
      createdAt: state.createdAt,
      lastTurnEndedAt: state.lastTurnEndedAt,
      lastTurnCompleted: state.lastTurnCompleted,
      activeSince: state.activeSince,
      model: state.model,
      provider: state.provider,
      effort: state.effort,
      inherited: state.inherited,
      inheritedEventCount: state.inheritedEventCount,
      timelineEnd: state.timelineEnd,
    }
  })
}

/**
 * Sum the cache-read tokens of the selected agent nodes. Null when there is no
 * direction or no catalog (`nodeBases` undefined), when any selected node's
 * cache read is unknown, or when the catalog is unreadable-but-nonempty with no
 * identifiable node (never a fabricated 0). An ok catalog with no descendants
 * truthfully totals 0.
 */
function childrenCacheReadTokensOf(
  nodeBases: readonly AgentNodeBase[] | undefined,
  runtimeByAgentId: ReadonlyMap<string, AgentRuntimeEntry>,
  subagentCount: number | null,
): number | null {
  if (nodeBases === undefined) return null
  if (nodeBases.length === 0) return subagentCount === 0 ? 0 : null
  let total = 0
  for (const base of nodeBases) {
    const entry = runtimeByAgentId.get(base.agentId)
    if (entry === undefined || entry.cacheReadTokens === null) return null
    total += entry.cacheReadTokens
  }
  return Number.isSafeInteger(total) && total >= 0 ? total : null
}

/**
 * Aggregate execution state from DSH's official public services only:
 * `subagents.listDescendants` / `subagents.capacityOf` and `agents.get`.
 *
 * Every read is duck-typed and individually guarded: a missing or failing service
 * degrades to `unavailable`/`null` and never throws into `formation()`. The result
 * contains the runtime aggregates, the current direction's seat assignments and
 * seat runtime, plus every real descendant as `agentNodes` (catalog order, at
 * most MAX_AGENT_NODES; assigned or not, nested included). Unmatched child names
 * appear only in `agentNodes`, never in `seatAssignments`/`seatRuntime`. When the
 * catalog is unavailable or no direction is selected, `agentNodes` is omitted
 * and no node projection services are read.
 */
export async function collectRuntime(
  hostCtx: RuntimeHostLike | undefined,
  sessionId: string,
  direction: DirectionSpec | null,
  signal?: AbortSignal,
  options: CollectRuntimeOptions = {},
): Promise<RuntimeFields> {
  if (options.swarm === false) {
    // Non-swarm sessions keep the legacy shape and never call runtime services.
    return { subagentCount: null }
  }
  // One observation timestamp is shared by runtimeObservedAt and the seat
  // runtime duration/timeline calculations (so they cannot disagree mid-read).
  const observedAtMs = Date.now()
  const observedAt = new Date(observedAtMs).toISOString()
  const serviceOf = <T>(name: string): T | undefined => {
    try {
      const value = hostCtx?.get(name)
      return value !== null && (typeof value === 'object' || typeof value === 'function') ? value as T : undefined
    } catch {
      return undefined
    }
  }

  const subagents = serviceOf<SubagentsLike>('subagents')
  const agents = serviceOf<AgentsLike>('agents')

  // 1. Official subagent catalog: kind:'diagnostic' rows are counted separately;
  // every other row (kind:'child' or the old shape without kind) is a child,
  // including deeper descendants.
  let rows: unknown[] | null = null
  if (subagents !== undefined && typeof subagents.listDescendants === 'function') {
    try {
      const listed = await Promise.resolve(subagents.listDescendants.call(subagents, sessionId, signal))
      if (Array.isArray(listed)) rows = listed
    } catch {
      rows = null
    }
  }
  const children: ChildRow[] = []
  let diagnostics = 0
  if (rows !== null) {
    for (const row of rows) {
      const raw = asRecord(row)
      if (raw === null) continue
      if (raw.kind === 'diagnostic') {
        diagnostics++
        continue
      }
      const child = asChildRow(raw)
      if (child !== null) children.push(child)
    }
  }
  const subagentCount = rows === null ? null : children.length
  const runtimeCatalog: RuntimeCatalog = rows === null ? 'unavailable' : diagnostics > 0 ? 'partial' : 'ok'

  // 2. "Running a turn" is the live agent status, never the catalog activity field
  // (which only means the agent is resident in memory). The same read also
  // identifies running descendants for the node-selection priority below.
  const runningAgentIds = new Set<string>()
  let subagentRunning: number | null = null
  if (rows !== null && agents !== undefined && typeof agents.get === 'function') {
    let running = 0
    let unknown = false
    for (const child of children) {
      if (child.id === undefined) continue
      try {
        const live = agents.get.call(agents, child.id)
        if (live === null || live === undefined) continue
        if (typeof live !== 'object') {
          unknown = true
          continue
        }
        const status = (live as { status?: unknown }).status
        if (status === 'running') {
          running++
          if (typeof child.id === 'string' && child.id !== '') runningAgentIds.add(child.id)
        } else if (status !== 'idle') {
          unknown = true
        }
      } catch {
        // An unreadable live-agent status means the running count is unknown,
        // not zero; the UI shows — instead of a fabricated 0.
        unknown = true
      }
    }
    subagentRunning = unknown ? null : running
  }

  // 3. Slot capacity for this conversation's root agent.
  let runtimeCapacity: RuntimeCapacity | null = null
  if (agents !== undefined && typeof agents.get === 'function' && subagents !== undefined && typeof subagents.capacityOf === 'function') {
    try {
      const rootAgent = agents.get.call(agents, sessionId)
      if (rootAgent !== null && rootAgent !== undefined) {
        const rawCapacity = asRecord(await Promise.resolve(subagents.capacityOf.call(subagents, rootAgent)))
        if (rawCapacity !== null && isFiniteNonNegative(rawCapacity.running) && isFiniteNonNegative(rawCapacity.limit)) {
          runtimeCapacity = { running: rawCapacity.running, limit: rawCapacity.limit }
        }
      }
    } catch {
      runtimeCapacity = null
    }
  }

  // 4. Seat assignments: only children already mapped to a seat of the current
  // direction. Explicit `swarm_seat` bindings win over the name convention.
  const seatAssignments: SeatAssignment[] = []
  if (direction !== null && rows !== null) {
    const roleOrder: string[] = []
    const roleSeats = new Set<string>()
    for (const stage of direction.stages) {
      for (const role of stage.roles) {
        if (typeof role.id === 'string' && role.id !== '' && !roleSeats.has(role.id)) {
          roleSeats.add(role.id)
          roleOrder.push(role.id)
        }
      }
    }
    const directChildren = children.filter((child) =>
      child.id !== undefined
      && typeof child.name === 'string'
      && child.name !== ''
      && (child.depth === 1 || child.parentId === sessionId))
    let bindings: SeatBinding[] = []
    if (options.store !== undefined) {
      try {
        bindings = await options.store.readSeats(sessionId)
      } catch {
        bindings = []
      }
    }
    const bySeat = new Map<string, SeatAssignment>()
    const claimedAgents = new Set<string>()
    for (const binding of bindings) {
      if (!roleSeats.has(binding.seatId) || bySeat.has(binding.seatId)) continue
      const child = directChildren.find((item) => item.name === binding.agentName)
      if (child === undefined || child.id === undefined || claimedAgents.has(child.id)) continue
      bySeat.set(binding.seatId, {
        seatId: binding.seatId,
        agentId: child.id,
        agentName: binding.agentName,
        source: 'tool',
        boundAt: binding.boundAt,
      })
      claimedAgents.add(child.id)
    }
    for (const child of directChildren) {
      const seatId = child.name
      if (seatId === undefined || !roleSeats.has(seatId) || bySeat.has(seatId)) continue
      if (child.id === undefined || claimedAgents.has(child.id)) continue
      bySeat.set(seatId, {
        seatId,
        agentId: child.id,
        agentName: seatId,
        source: 'name',
        boundAt: observedAt,
      })
      claimedAgents.add(child.id)
    }
    for (const seatId of roleOrder) {
      const assignment = bySeat.get(seatId)
      if (assignment !== undefined) seatAssignments.push(assignment)
    }
  }

  // 5. Select at most MAX_AGENT_NODES nodes (assigned seats and running agents
  // first, with their ancestor chains; the rest in catalog order) and run one
  // runtime collection pass for those nodes plus any seat outside the selection.
  // Seat runtime is derived from the same entries, so both views agree.
  // No direction selected → no agentNodes and no node runtime reads (legacy
  // aggregates/capacity behavior); an unavailable catalog (rows === null) or a
  // catalog with no identifiable descendants never touches any projection service.
  const allNodeBases = rows === null || direction === null
    ? undefined
    : buildAgentNodeBases(children, sessionId)
  const nodeBases = allNodeBases === undefined
    ? undefined
    : selectAgentNodeBases(
        allNodeBases,
        new Set(seatAssignments.map((seat) => seat.agentId)),
        runningAgentIds,
        MAX_AGENT_NODES,
      )
  const runtimeIds: string[] = []
  const runtimeSeen = new Set<string>()
  for (const base of nodeBases ?? []) {
    runtimeSeen.add(base.agentId)
    runtimeIds.push(base.agentId)
  }
  for (const seat of seatAssignments) {
    if (runtimeSeen.has(seat.agentId)) continue
    runtimeSeen.add(seat.agentId)
    runtimeIds.push(seat.agentId)
  }
  let runtimeEntries: AgentRuntimeEntry[] = []
  if (runtimeIds.length > 0) {
    try {
      // Only assigned seats may deep-read cold sessions (observeSession). The
      // rest of the descendants use headers + the zero-I/O projection cache, so
      // 32 cold nodes never open 32 full session logs on every poll.
      const nonLocalIds = new Set(
        (allNodeBases ?? []).filter((base) => base.external).map((base) => base.agentId),
      )
      const deepReadAgentIds = seatAssignments
        .map((seat) => seat.agentId)
        .filter((agentId) => !nonLocalIds.has(agentId))
      runtimeEntries = await collectAgentRuntime(hostCtx, sessionId, runtimeIds, observedAtMs, signal, {
        deepReadAgentIds,
        nonLocalAgentIds: [...nonLocalIds],
      })
    } catch {
      runtimeEntries = []
    }
  }
  const runtimeByAgentId = new Map(runtimeEntries.map((entry) => [entry.agentId, entry]))
  const seatRuntime: SeatRuntime[] = seatAssignments.map((seat) => {
    const state = runtimeByAgentId.get(seat.agentId) ?? EMPTY_AGENT_RUNTIME_STATE
    return {
      seatId: seat.seatId,
      agentId: seat.agentId,
      agentName: seat.agentName,
      running: state.running,
      live: state.live,
      tokens: state.tokens,
      steps: state.steps,
      turns: state.turns,
      durationMs: state.durationMs,
      createdAt: state.createdAt,
      lastTurnEndedAt: state.lastTurnEndedAt,
      lastTurnCompleted: state.lastTurnCompleted,
      activeSince: state.activeSince,
      model: state.model,
      provider: state.provider,
      effort: state.effort,
      inherited: state.inherited,
      inheritedEventCount: state.inheritedEventCount,
      timelineEnd: state.timelineEnd,
    }
  })
  const agentNodes = nodeBases === undefined
    ? undefined
    : buildAgentNodes(
        nodeBases,
        new Map(seatAssignments.map((seat) => [seat.agentId, seat])),
        runtimeByAgentId,
      )
  // 6. Lead and children cost fields: only with a direction selected (the same
  // presence rule as agentNodes). The root tokenUsage is read from the live
  // session projection only; a missing service/root keeps the two lead fields
  // null without touching the private log. `childrenCacheReadTokens` sums the
  // selected nodes' cache reads and stays null when any of them is unknown.
  const leadUsage = direction === null
    ? { tokens: null, cacheReadTokens: null }
    : await readRootTokenUsage(hostCtx, sessionId, signal)
  const costFields = direction === null
    ? {}
    : {
        leadTokens: leadUsage.tokens,
        leadCacheReadTokens: leadUsage.cacheReadTokens,
        childrenCacheReadTokens: childrenCacheReadTokensOf(nodeBases, runtimeByAgentId, subagentCount),
      }

  return {
    subagentCount,
    subagentRunning,
    runtimeCapacity,
    seatAssignments,
    seatRuntime,
    ...agentNodes === undefined ? {} : { agentNodes },
    ...costFields,
    runtimeCatalog,
    runtimeObservedAt: observedAt,
  }
}

/** Host-side snapshot builder and Remote service. */
export class SwarmFormationService extends TypertRemoteService {
  private readonly host: Context
  private readonly store: FormationStore
  private readonly modes: readonly ModeSpec[]
  private readonly directions: readonly DirectionSpec[]

  constructor(ctx: Context, store: FormationStore, modes: readonly ModeSpec[], directions: readonly DirectionSpec[]) {
    super(ctx, SWARM_NAMESPACE)
    this.host = ctx
    this.store = store
    this.modes = modes
    this.directions = directions
  }

  private presetOf(sessionId: string): string | null {
    let session: unknown
    try {
      const sessions = this.host.get('sessions') as SessionsLike | undefined
      session = sessions?.get?.(sessionId)
    } catch {
      session = undefined
    }
    try {
      if (session !== undefined) {
        const registry = this.host.get('agentPresets') as AgentPresetsLike | undefined
        const fromRegistry = registry?.presetForSession?.(session)
        if (typeof fromRegistry === 'string') return fromRegistry
        const header = (session as { header?: { agentPreset?: unknown } }).header
        if (typeof header?.agentPreset === 'string') return header.agentPreset
      }
    } catch {
      /* fall through */
    }
    return null
  }

  /** Read one conversation's mode/formation snapshot. */
  @Remote
  async formation(sessionId: string, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted()
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      throw new Error('sessionId is required')
    }
    let preset: string | null = null
    try {
      preset = this.presetOf(sessionId)
    } catch {
      preset = null
    }
    const swarm = isSwarmPreset(preset)
    const mode = swarm ? findMode(this.modes, preset) : null
    const state = await this.store.read(sessionId)
    const direction = findDirection(this.directions, state?.direction)
    let receipt: DeliveryReceipt | null = null
    try {
      receipt = await this.store.readReceipt(sessionId)
    } catch {
      receipt = null
    }
    let runtime: RuntimeFields
    try {
      runtime = await collectRuntime(this.host, sessionId, direction, signal, { store: this.store, swarm })
    } catch {
      // collectRuntime is already guarded per service; this is a last-resort fallback.
      runtime = swarm
        ? {
            subagentCount: null,
            subagentRunning: null,
            runtimeCapacity: null,
            seatAssignments: [],
            seatRuntime: [],
            ...direction === null ? {} : { leadTokens: null, leadCacheReadTokens: null, childrenCacheReadTokens: null },
            runtimeCatalog: 'unavailable',
            runtimeObservedAt: new Date().toISOString(),
          }
        : { subagentCount: null }
    }
    const snapshot: FormationSnapshot = {
      swarm,
      preset,
      mode,
      direction,
      ...state === null ? {} : { updatedAt: state.updatedAt, source: state.source },
      ...state?.note === undefined ? {} : { note: state.note },
      directions: this.directions.map((item) => ({ id: item.id, name: item.name, short: item.short })),
      availableModes: this.modes.map((item) => item.id),
      ...runtime,
      receipt,
    }
    return JSON.stringify(snapshot)
  }
}
