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
 * from the public session services/projections (see `seat-runtime.ts`); no
 * private logs are read.
 */
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import {
  SWARM_NAMESPACE,
  findDirection,
  findMode,
  isSwarmPreset,
  type DirectionSpec,
  type FormationSnapshot,
  type ModeSpec,
  type RuntimeCapacity,
  type RuntimeCatalog,
  type RuntimeFields,
  type SeatAssignment,
  type SeatBinding,
} from '../shared'
import type { FormationStore } from './store'
import { collectSeatRuntime } from './seat-runtime'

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
  readonly depth?: number
  readonly parentId?: string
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
  return {
    ...typeof raw.id === 'string' && raw.id !== '' ? { id: raw.id } : {},
    ...typeof raw.name === 'string' ? { name: raw.name } : {},
    ...isFiniteNonNegative(raw.depth) ? { depth: raw.depth } : {},
    ...typeof raw.parentId === 'string' ? { parentId: raw.parentId } : {},
  }
}

/**
 * Aggregate execution state from DSH's official public services only:
 * `subagents.listDescendants` / `subagents.capacityOf` and `agents.get`.
 *
 * Every read is duck-typed and individually guarded: a missing or failing service
 * degrades to `unavailable`/`null` and never throws into `formation()`. The result
 * contains aggregates and seat assignments only; unmatched child names never leave
 * this function.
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
  // (which only means the agent is resident in memory).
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

  // 5. Per-seat execution runtime (tokens/steps/turns/model/timeline) for those
  // same assigned seats only. No assignments (no bindings or an unavailable
  // catalog) → [] without touching any projection service.
  let seatRuntime: Awaited<ReturnType<typeof collectSeatRuntime>>
  try {
    seatRuntime = await collectSeatRuntime(hostCtx, sessionId, seatAssignments, observedAtMs, signal)
  } catch {
    seatRuntime = []
  }

  return {
    subagentCount,
    subagentRunning,
    runtimeCapacity,
    seatAssignments,
    seatRuntime,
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
    }
    return JSON.stringify(snapshot)
  }
}
