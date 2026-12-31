/**
 * Execution runtime for subagents (the data source for the Client's seat cards,
 * dispatch timeline and the agent-network / fleet timeline overview).
 *
 * `collectAgentRuntime` is the generic collector for any set of descendant
 * agent ids (assigned or not, nested included); `collectSeatRuntime` derives
 * the per-seat view from the same collector (deduped by seat id, in assignment
 * order) and keeps its historical signature. The collector uses DSH's public
 * services and projections only:
 *
 * - `sessions.get(id)` for a live Session (own header / inherited prefix);
 * - `agents.get(id)` for live residency and the real `running` turn state
 *   (the catalog's `activity` field only means resident memory);
 * - `sessionQuery.filterSessions([{kind:'id', values}])` for cold headers in one
 *   batch, and `sessionQuery.observeSession(id, {projectionMode:'none'})` as a
 *   guarded deep-read fallback;
 * - `sessionProjections.getProjections(session, keys)` for live sessions and
 *   `getProjectionsFromCache(header, keys, {acceptLowerFormatVersion:true})`
 *   for cold ones, with the same explicit key list every time;
 * - the root session's `subagentCatalog` projection as the `createdAt` fallback.
 * - the root session's `tokenUsage` projection (only with a direction selected,
 *   live `getProjections` only; see `readRootTokenUsage`) for the lead totals.
 *
 * Every read is individually guarded: a missing service, a failed call or a
 * cancelled signal only turns the affected fields into `null`; this function
 * never throws into the formation snapshot builder.
 */
import type { SeatAssignment, SeatRuntime } from '../shared'

/** Structural view of the Host context used by the seat runtime collector. */
export interface SeatRuntimeHostLike {
  get(name: string): unknown
}

/** Runtime state shared by seat runtimes and agent-network nodes. Every field is nullable. */
export interface AgentRuntimeState {
  readonly running: boolean | null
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
  readonly model: string | null
  readonly provider: string | null
  readonly effort: string | null
  readonly inherited: boolean | null
  readonly inheritedEventCount: number | null
  readonly timelineEnd: number | null
}

/** One collected descendant agent runtime, keyed by agent id. */
export interface AgentRuntimeEntry extends AgentRuntimeState {
  readonly agentId: string
  /**
   * `tokenUsage.cacheReadTokens` of this node, for the snapshot's
   * `childrenCacheReadTokens` total only. Internal: it is intentionally not a
   * public `AgentNode` field.
   */
  readonly cacheReadTokens: number | null
}

/** Root session token totals: the four buckets summed, plus cache reads separately. */
export interface RootTokenUsage {
  /** Sum of the four tokenUsage buckets (cached tokens included). */
  readonly tokens: number | null
  /** tokenUsage.cacheReadTokens alone. */
  readonly cacheReadTokens: number | null
}

/** Options for {@link collectAgentRuntime}. */
export interface CollectAgentRuntimeOptions {
  /**
   * Agent ids allowed to use the guarded `observeSession` deep-read fallback.
   * Omitted → every requested id may deep-read (the historical seat semantics).
   * The formation overview passes only the assigned seats, so cold unassigned
   * nodes are read from headers and the projection cache only and never open a
   * full session log on every poll.
   */
  readonly deepReadAgentIds?: readonly string[]
  /**
   * Agent ids with no local Session/Agent (catalog `mode: 'external'`): absence
   * from the local services is not evidence of idle/ended, so `running` and
   * `live` stay `null` (unknown) instead of being reported as `false`.
   */
  readonly nonLocalAgentIds?: readonly string[]
}

/** All-unknown runtime state: used for an aborted read, a missing service or an unexpected failure. */
export const EMPTY_AGENT_RUNTIME_STATE: AgentRuntimeState = Object.freeze({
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
})

/** Projection keys read for each seat. `sessionStats` is not a summary key, so the list is always explicit. */
export const SEAT_PROJECTION_KEYS = [
  'tokenUsage',
  'sessionStats',
  'subagentTiming',
  'modelSelection',
] as const

/** Projection key read once from the root session for the `createdAt` fallback. */
export const ROOT_CATALOG_PROJECTION_KEYS = ['subagentCatalog'] as const

/** Projection key read once from the root session for the lead token totals. */
export const ROOT_TOKEN_USAGE_PROJECTION_KEYS = ['tokenUsage'] as const

type UnknownMethod = (...args: unknown[]) => unknown

interface SessionsLike {
  get?(id: string): unknown
}

interface AgentsLike {
  get?(id: string): unknown
}

interface SessionQueryLike {
  filterSessions?(filters: unknown, signal?: AbortSignal): unknown
  observeSession?(id: string, options?: { signal?: AbortSignal; projectionMode?: 'all' | 'none' }): unknown
}

interface SessionProjectionsLike {
  getProjections?(subject: unknown, keys?: readonly string[]): unknown
  getProjectionsFromCache?(
    header: unknown,
    keys?: readonly string[],
    options?: { acceptLowerFormatVersion?: boolean },
  ): unknown
}

interface ColdRecord {
  readonly header: Record<string, unknown> | null
  readonly live: boolean | null
}

interface LookupOutcome {
  readonly available: boolean
  readonly ok: boolean
  readonly value: Record<string, unknown> | null
}

interface ProjectionRead {
  readonly values: Record<string, unknown> | null
  readonly observationHeader: Record<string, unknown> | null
  readonly observationInheritedEventCount: number | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

/** Read one property of an external object without letting a throwing getter escape. */
function safeGet(target: Record<string, unknown> | null | undefined, key: string): unknown {
  if (target === null || target === undefined) return undefined
  try {
    return target[key]
  } catch {
    return undefined
  }
}

function asFiniteNonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/** Normalize an epoch-ms / computed duration value to the parser's non-negative integer contract. */
function asRoundedNonNegative(value: unknown): number | null {
  const number = asFiniteNonNegative(value)
  return number === null ? null : Math.round(number)
}

function asStrictNonNegativeInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

function isAborted(signal: AbortSignal | undefined): boolean {
  try {
    return signal?.aborted === true
  } catch {
    return false
  }
}

function serviceOf<T>(hostCtx: SeatRuntimeHostLike | undefined, name: string): T | undefined {
  try {
    const value = hostCtx?.get(name)
    return value !== null && (typeof value === 'object' || typeof value === 'function') ? value as T : undefined
  } catch {
    return undefined
  }
}

/** Bind one optional method; callers wrap the call itself in try/catch. */
function methodOf(service: unknown, name: string): UnknownMethod | undefined {
  if (service === null || (typeof service !== 'object' && typeof service !== 'function')) return undefined
  let fn: unknown
  try {
    fn = (service as Record<string, unknown>)[name]
  } catch {
    return undefined
  }
  if (typeof fn !== 'function') return undefined
  return (...args: unknown[]): unknown => (fn as UnknownMethod).apply(service, args)
}

function lookupById(get: UnknownMethod | undefined, id: string): LookupOutcome {
  if (get === undefined) return { available: false, ok: false, value: null }
  if (typeof id !== 'string' || id === '') return { available: true, ok: false, value: null }
  try {
    const raw = get(id)
    if (raw === undefined || raw === null) return { available: true, ok: true, value: null }
    const record = asRecord(raw)
    if (record === null) return { available: true, ok: false, value: null }
    return { available: true, ok: true, value: record }
  } catch {
    return { available: true, ok: false, value: null }
  }
}

/** Keep only the first assignment per seat, preserving the caller's order. */
function dedupeSeats(seatAssignments: readonly SeatAssignment[]): SeatAssignment[] {
  const seen = new Set<string>()
  const seats: SeatAssignment[] = []
  for (const assignment of seatAssignments) {
    if (seen.has(assignment.seatId)) continue
    seen.add(assignment.seatId)
    seats.push(assignment)
  }
  return seats
}

/** Extract the projection `values` map from a ProjectionSnapshot (or a direct test double). */
function valuesOfSnapshot(snapshot: unknown): Record<string, unknown> | null {
  const raw = asRecord(snapshot)
  if (raw === null) return null
  const values = asRecord(safeGet(raw, 'values'))
  if (values !== null) return values
  const hasDirectKey = SEAT_PROJECTION_KEYS.some((key) => key in raw) || 'subagentCatalog' in raw
  return hasDirectKey ? raw : {}
}

function mergeProjectionValues(
  base: Record<string, unknown> | null,
  extra: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (extra === null) return base
  if (base === null) return { ...extra }
  const merged: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) merged[key] = value
  }
  return merged
}

/** Required per-seat projections absent or malformed → the cached read is not enough. */
function missingCoreProjections(values: Record<string, unknown> | null): boolean {
  if (values === null) return true
  for (const key of ['tokenUsage', 'sessionStats', 'subagentTiming'] as const) {
    if (asRecord(safeGet(values, key)) === null) return true
  }
  return false
}

/**
 * A closed turn is reported (`lastTurnCompleted` is a boolean) but its end time is
 * missing while the seat is not running → the cache view is inconsistent, so try
 * the live observation before presenting a dangling timeline.
 */
function needsTimingDeepRead(values: Record<string, unknown> | null, running: boolean | null): boolean {
  if (values === null) return false
  const timing = asRecord(safeGet(values, 'subagentTiming'))
  if (timing === null) return false
  const completed = safeGet(timing, 'lastTurnCompleted')
  const endedAt = asStrictNonNegativeInt(safeGet(timing, 'lastTurnEndedAt'))
  return typeof completed === 'boolean' && endedAt === null && running !== true
}

function disposeObservation(obs: unknown): void {
  try {
    const raw = obs as Record<PropertyKey, unknown>
    const symbolDispose = (Symbol as unknown as { dispose?: symbol }).dispose
    const symbolMethod = symbolDispose === undefined ? undefined : raw[symbolDispose]
    if (typeof symbolMethod === 'function') {
      symbolMethod.call(obs)
      return
    }
    const method = raw.dispose
    if (typeof method === 'function') method.call(obs)
  } catch {
    /* disposal must never fail the read */
  }
}

function emptyAgentRuntimeEntry(agentId: string): AgentRuntimeEntry {
  return { agentId, ...EMPTY_AGENT_RUNTIME_STATE, cacheReadTokens: null }
}

/** Dedupe agent ids in input order; empty ids cannot be read and are dropped. */
function dedupeAgentIds(agentIds: readonly string[]): string[] {
  const seen = new Set<string>()
  const ids: string[] = []
  for (const id of agentIds) {
    if (typeof id !== 'string' || id === '' || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

/**
 * Projection values for one seat: live getProjections for a live Session, the
 * zero-I/O cache for a cold header, and a guarded observeSession deep read when
 * the cache is missing core keys (or a closed turn lacks its end time) and the
 * caller allows a deep read for this agent (`allowDeepRead`).
 */
async function readSeatProjections(
  agentId: string,
  header: Record<string, unknown> | null,
  liveSession: Record<string, unknown> | null,
  running: boolean | null,
  allowDeepRead: boolean,
  getProjections: UnknownMethod | undefined,
  getProjectionsFromCache: UnknownMethod | undefined,
  observeSession: UnknownMethod | undefined,
  signal: AbortSignal | undefined,
): Promise<ProjectionRead> {
  let values: Record<string, unknown> | null = null
  let observationHeader: Record<string, unknown> | null = null
  let observationInheritedEventCount: number | null = null
  if (isAborted(signal)) return { values, observationHeader, observationInheritedEventCount }

  if (liveSession !== null) {
    if (getProjections !== undefined) {
      try {
        values = valuesOfSnapshot(getProjections(liveSession, SEAT_PROJECTION_KEYS))
      } catch {
        values = null
      }
    }
    return { values, observationHeader, observationInheritedEventCount }
  }

  if (header !== null && getProjectionsFromCache !== undefined) {
    try {
      values = valuesOfSnapshot(
        getProjectionsFromCache(header, SEAT_PROJECTION_KEYS, { acceptLowerFormatVersion: true }),
      )
    } catch {
      values = null
    }
  }

  const needDeepRead = allowDeepRead && (
    header === null
    || values === null
    || missingCoreProjections(values)
    || needsTimingDeepRead(values, running)
  )
  if (!needDeepRead || observeSession === undefined || isAborted(signal)) {
    return { values, observationHeader, observationInheritedEventCount }
  }

  let obs: unknown = null
  try {
    obs = await observeSession(agentId, { signal, projectionMode: 'none' })
  } catch {
    obs = null
  }
  const obsRecord = asRecord(obs)
  if (obsRecord === null) return { values, observationHeader, observationInheritedEventCount }
  if (isAborted(signal)) {
    disposeObservation(obs)
    return { values, observationHeader, observationInheritedEventCount }
  }

  try {
    const rawHeader = asRecord(safeGet(obsRecord, 'header'))
    if (rawHeader !== null) observationHeader = rawHeader
    const count = asRoundedNonNegative(safeGet(obsRecord, 'inheritedEventCount'))
    if (count !== null) observationInheritedEventCount = count
    if (getProjections !== undefined) {
      try {
        const deep = valuesOfSnapshot(getProjections(safeGet(obsRecord, 'data'), SEAT_PROJECTION_KEYS))
        values = mergeProjectionValues(values, deep)
      } catch {
        /* keep the cached values */
      }
    }
  } finally {
    disposeObservation(obs)
  }
  return { values, observationHeader, observationInheritedEventCount }
}

/** Lazy, once-per-call root catalog reader for the `createdAt` fallback. */
function createCatalogReader(
  sessionsGet: UnknownMethod | undefined,
  getProjections: UnknownMethod | undefined,
  rootSessionId: string,
  signal: AbortSignal | undefined,
): (agentId: string) => number | null {
  let loaded = false
  let catalogByAgentId: Map<string, number> | null = null
  return (agentId: string): number | null => {
    if (!loaded) {
      loaded = true
      try {
        if (
          !isAborted(signal)
          && sessionsGet !== undefined
          && getProjections !== undefined
          && typeof rootSessionId === 'string'
          && rootSessionId !== ''
        ) {
          const root = asRecord(sessionsGet(rootSessionId))
          if (root !== null) {
            const values = valuesOfSnapshot(getProjections(root, ROOT_CATALOG_PROJECTION_KEYS))
            const entries = safeGet(values, 'subagentCatalog')
            if (Array.isArray(entries)) {
              const catalog = new Map<string, number>()
              for (const entry of entries) {
                const raw = asRecord(entry)
                if (raw === null) continue
                const id = safeGet(raw, 'id')
                const createdAt = asRoundedNonNegative(safeGet(raw, 'createdAt'))
                if (typeof id === 'string' && id !== '' && createdAt !== null && !catalog.has(id)) {
                  catalog.set(id, createdAt)
                }
              }
              catalogByAgentId = catalog
            }
          }
        }
      } catch {
        catalogByAgentId = null
      }
    }
    return catalogByAgentId?.get(agentId) ?? null
  }
}

/**
 * Token totals from a projection values map: `tokens` is the sum of the four
 * tokenUsage buckets (cached tokens included; rounded to an integer like the
 * public `tokens` contract), `cacheReadTokens` is `tokenUsage.cacheReadTokens`
 * alone. Missing or malformed values stay null (never a fabricated 0).
 */
export function tokenUsageTotals(values: Record<string, unknown> | null): RootTokenUsage {
  const usage = asRecord(safeGet(values, 'tokenUsage'))
  if (usage === null) return { tokens: null, cacheReadTokens: null }
  const parts = [
    safeGet(usage, 'uncachedInputTokens'),
    safeGet(usage, 'outputTokens'),
    safeGet(usage, 'cacheReadTokens'),
    safeGet(usage, 'cacheWriteTokens'),
  ]
  let tokens: number | null = null
  if (parts.every((part): part is number => typeof part === 'number' && Number.isFinite(part) && part >= 0)) {
    const sum = parts.reduce((total, part) => total + part, 0)
    if (Number.isFinite(sum) && sum >= 0) tokens = Math.round(sum)
  }
  const cacheRead = asFiniteNonNegative(safeGet(usage, 'cacheReadTokens'))
  return {
    tokens,
    cacheReadTokens: cacheRead === null ? null : Math.round(cacheRead),
  }
}

/**
 * Read the root session's tokenUsage totals from the official services:
 * `sessions.get(rootSessionId)` + `sessionProjections.getProjections(root, ['tokenUsage'])`.
 * Live projection read only — never the private session log and never a root
 * `observeSession` deep read. A missing service, unreadable root, cancelled
 * signal or malformed projection yields all-null totals; this never throws.
 */
export async function readRootTokenUsage(
  hostCtx: SeatRuntimeHostLike | undefined,
  rootSessionId: string,
  signal?: AbortSignal,
): Promise<RootTokenUsage> {
  const empty: RootTokenUsage = { tokens: null, cacheReadTokens: null }
  if (isAborted(signal) || typeof rootSessionId !== 'string' || rootSessionId === '') return empty
  const sessionsGet = methodOf(serviceOf<SessionsLike>(hostCtx, 'sessions'), 'get')
  const getProjections = methodOf(serviceOf<SessionProjectionsLike>(hostCtx, 'sessionProjections'), 'getProjections')
  if (sessionsGet === undefined || getProjections === undefined) return empty
  try {
    const root = asRecord(sessionsGet(rootSessionId))
    if (root === null) return empty
    const snapshot = await Promise.resolve(getProjections(root, ROOT_TOKEN_USAGE_PROJECTION_KEYS))
    return tokenUsageTotals(valuesOfSnapshot(snapshot))
  } catch {
    return empty
  }
}

function modelFields(values: Record<string, unknown> | null): {
  readonly model: string | null
  readonly provider: string | null
  readonly effort: string | null
} {
  const selection = asRecord(safeGet(values, 'modelSelection'))
  const next = asRecord(safeGet(selection, 'next'))
  const lastUsed = asRecord(safeGet(selection, 'lastUsed'))
  // A pending (next) selection is the route the next step will use; while it is
  // absent the last recorded selection is the current model. The whole selection
  // is chosen first, so an omitted reasoningEffort means default, not lastUsed's.
  const chosen = next ?? lastUsed
  const asStringOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null)
  return {
    model: asStringOrNull(safeGet(chosen, 'model')),
    provider: asStringOrNull(safeGet(chosen, 'provider')),
    effort: asStringOrNull(safeGet(chosen, 'reasoningEffort')),
  }
}

/** Extract cold headers from one batch of id-filtered session records. */
function coldRecordsFromRows(rows: unknown): Map<string, ColdRecord> {
  const records = new Map<string, ColdRecord>()
  if (!Array.isArray(rows)) return records
  for (const row of rows) {
    const raw = asRecord(row)
    if (raw === null) continue
    const header = asRecord(safeGet(raw, 'header'))
    const headerId = safeGet(header, 'id')
    const rowId = safeGet(raw, 'id')
    const id = typeof headerId === 'string' && headerId !== ''
      ? headerId
      : typeof rowId === 'string' && rowId !== ''
        ? rowId
        : null
    if (id === null || records.has(id)) continue
    const live = safeGet(raw, 'live')
    records.set(id, {
      header,
      live: typeof live === 'boolean' ? live : null,
    })
  }
  return records
}

/**
 * Collect execution runtime for any descendant agent ids (assigned or not,
 * nested included): one batched header read and one projection read per id.
 *
 * @param hostCtx - Host context exposing `get(name)` for the public services.
 * @param rootSessionId - conversation root, used to read the `subagentCatalog` projection.
 * @param agentIds - agent ids to read; deduped in input order, empty ids dropped.
 * @param observedAtMs - one observation timestamp (epoch ms) shared with `runtimeObservedAt`.
 * @param signal - cancellation for the batch header read and cold deep reads.
 * @param options - deep-read allow-list and non-local ids; omitted → all ids may
 *   deep-read and absence from local services means false (seat semantics).
 * @returns one entry per unique non-empty agent id, in input order (all fields nullable).
 */
export async function collectAgentRuntime(
  hostCtx: SeatRuntimeHostLike | undefined,
  rootSessionId: string,
  agentIds: readonly string[],
  observedAtMs: number,
  signal?: AbortSignal,
  options: CollectAgentRuntimeOptions = {},
): Promise<AgentRuntimeEntry[]> {
  const ids = dedupeAgentIds(agentIds)
  if (ids.length === 0) return []
  // A cancelled read touches no service; every requested agent still gets its
  // all-null entry so the client keeps a stable shape.
  if (isAborted(signal)) return ids.map(emptyAgentRuntimeEntry)
  const deepReadIds = options.deepReadAgentIds === undefined ? undefined : new Set(options.deepReadAgentIds)
  const nonLocalIds = new Set(options.nonLocalAgentIds ?? [])

  const sessionsGet = methodOf(serviceOf<SessionsLike>(hostCtx, 'sessions'), 'get')
  const agentsGet = methodOf(serviceOf<AgentsLike>(hostCtx, 'agents'), 'get')
  const filterSessions = methodOf(serviceOf<SessionQueryLike>(hostCtx, 'sessionQuery'), 'filterSessions')
  const observeSession = methodOf(serviceOf<SessionQueryLike>(hostCtx, 'sessionQuery'), 'observeSession')
  const getProjections = methodOf(serviceOf<SessionProjectionsLike>(hostCtx, 'sessionProjections'), 'getProjections')
  const getProjectionsFromCache = methodOf(serviceOf<SessionProjectionsLike>(hostCtx, 'sessionProjections'), 'getProjectionsFromCache')

  // 1. Live lookups for the requested agents only.
  const lookups = ids.map((agentId) => ({
    agentId,
    session: lookupById(sessionsGet, agentId),
    agent: lookupById(agentsGet, agentId),
  }))

  // 2. One batched header read for every agent without a live Session.
  const coldIds: string[] = []
  for (const lookup of lookups) {
    if (lookup.session.value !== null) continue
    coldIds.push(lookup.agentId)
  }
  let coldRecords = new Map<string, ColdRecord>()
  if (coldIds.length > 0 && filterSessions !== undefined && !isAborted(signal)) {
    try {
      const listed = await filterSessions([{ kind: 'id', values: coldIds }], signal)
      coldRecords = coldRecordsFromRows(listed)
    } catch {
      coldRecords = new Map()
    }
  }

  const catalogCreatedAt = createCatalogReader(sessionsGet, getProjections, rootSessionId, signal)
  const observedAtInt = asRoundedNonNegative(observedAtMs)

  // 3. One read per agent, in input order.
  const runtimes: AgentRuntimeEntry[] = []
  for (const lookup of lookups) {
    const { agentId } = lookup
    try {
      const liveSession = lookup.session.value
      const liveAgent = lookup.agent.value
      const coldRecord = coldRecords.get(agentId)
      const header = liveSession !== null
        ? asRecord(safeGet(liveSession, 'header'))
        : coldRecord?.header ?? null

      // Residency: a live Session, a live Agent or the record's live flag. Only
      // when both primary lookups succeeded may absence become `false`. A
      // non-local (external) agent keeps `null` because local absence says
      // nothing about whether it is running/ended.
      const nonLocal = nonLocalIds.has(agentId)
      let live: boolean | null
      if (liveSession !== null || liveAgent !== null || coldRecord?.live === true) {
        live = true
      } else if (
        !nonLocal
        && lookup.session.available && lookup.session.ok
        && lookup.agent.available && lookup.agent.ok
      ) {
        live = false
      } else {
        live = null
      }

      // Real turn state comes from the live Agent only; `activity` is ignored.
      let running: boolean | null
      if (liveAgent !== null) {
        const status = safeGet(liveAgent, 'status')
        running = status === 'running' ? true : status === 'idle' ? false : null
      } else if (!nonLocal && lookup.agent.available && lookup.agent.ok) {
        running = false
      } else {
        running = null
      }

      // Deep reads are limited to the configured allow-list (assigned seats);
      // unassigned nodes are read from headers + the projection cache only.
      const allowDeepRead = deepReadIds === undefined || deepReadIds.has(agentId)
      const projectionRead = await readSeatProjections(
        agentId,
        header,
        liveSession,
        running,
        allowDeepRead,
        getProjections,
        getProjectionsFromCache,
        observeSession,
        signal,
      )
      const values = projectionRead.values

      // Lineage. A header flag is authoritative; otherwise only a positive
      // observation count proves inheritance, and unknown stays null.
      const headerSeeded = typeof safeGet(header, 'isSeeded') === 'boolean'
        ? safeGet(header, 'isSeeded') as boolean
        : null
      const observationSeeded = typeof safeGet(projectionRead.observationHeader, 'isSeeded') === 'boolean'
        ? safeGet(projectionRead.observationHeader, 'isSeeded') as boolean
        : null
      const liveInheritedCount = liveSession !== null
        ? asRoundedNonNegative(safeGet(liveSession, 'inheritedEventCount'))
        : null
      const inheritedEventCount = projectionRead.observationInheritedEventCount ?? liveInheritedCount ?? null
      const inherited = headerSeeded
        ?? observationSeeded
        ?? (inheritedEventCount !== null && inheritedEventCount > 0 ? true : null)

      // Creation time: the own header first, then the root catalog entry.
      const headerCreatedAt = asRoundedNonNegative(safeGet(header, 'createdAt'))
        ?? asRoundedNonNegative(safeGet(projectionRead.observationHeader, 'createdAt'))
      const createdAt = headerCreatedAt ?? catalogCreatedAt(agentId)

      const usageTotals = tokenUsageTotals(values)
      const tokens = usageTotals.tokens
      const cacheReadTokens = usageTotals.cacheReadTokens
      const stats = asRecord(safeGet(values, 'sessionStats'))
      const steps = asStrictNonNegativeInt(safeGet(stats, 'steps'))
      const turns = asStrictNonNegativeInt(safeGet(stats, 'turns'))

      const timing = asRecord(safeGet(values, 'subagentTiming'))
      const settledMs = asFiniteNonNegative(safeGet(timing, 'settledMs'))
      const active = asRecord(safeGet(timing, 'active'))
      const activeSince = asFiniteNonNegative(safeGet(active, 'since'))
      const activeSinceInt = asRoundedNonNegative(safeGet(active, 'since'))
      let durationMs: number | null = null
      if (settledMs !== null) {
        let total = settledMs
        if (running === true && activeSince !== null) {
          const observed = asFiniteNonNegative(observedAtMs)
          if (observed !== null) total += Math.max(0, observed - activeSince)
        }
        if (Number.isFinite(total) && total >= 0) durationMs = Math.round(total)
      }
      const endedAtRaw = safeGet(timing, 'lastTurnEndedAt')
      const lastTurnEndedAt = asRoundedNonNegative(endedAtRaw)
      const completedRaw = safeGet(timing, 'lastTurnCompleted')
      const lastTurnCompleted = typeof completedRaw === 'boolean' ? completedRaw : null
      // Never invent a timeline end from the open turn's last folded event or
      // from "now" for a non-running seat.
      const timelineEnd = lastTurnEndedAt ?? (running === true ? observedAtInt : null)

      const { model, provider, effort } = modelFields(values)

      runtimes.push({
        agentId,
        cacheReadTokens,
        running,
        live,
        tokens,
        steps,
        turns,
        durationMs,
        createdAt,
        lastTurnEndedAt,
        lastTurnCompleted,
        activeSince: activeSinceInt,
        model,
        provider,
        effort,
        inherited,
        inheritedEventCount,
        timelineEnd,
      })
    } catch {
      // One agent's unexpected failure never fails the whole list.
      runtimes.push(emptyAgentRuntimeEntry(agentId))
    }
  }
  return runtimes
}

/**
 * Collect execution runtime for the already-assigned seats of the current
 * direction (deduped by `seatId` in assignment order). Derived from the same
 * generic collector as agent nodes, so both views always agree.
 *
 * @param hostCtx - Host context exposing `get(name)` for the public services.
 * @param rootSessionId - conversation root, used to read the `subagentCatalog` projection.
 * @param seatAssignments - assigned seats; deduped by `seatId` in input order.
 * @param observedAtMs - one observation timestamp (epoch ms) shared with `runtimeObservedAt`.
 * @param signal - cancellation for the batch header read and cold deep reads.
 * @returns one entry per assigned seat (all fields nullable), never unmatched names.
 */
export async function collectSeatRuntime(
  hostCtx: SeatRuntimeHostLike | undefined,
  rootSessionId: string,
  seatAssignments: readonly SeatAssignment[],
  observedAtMs: number,
  signal?: AbortSignal,
): Promise<SeatRuntime[]> {
  const seats = dedupeSeats(seatAssignments)
  if (seats.length === 0) return []
  // A cancelled read touches no service (the generic collector short-circuits);
  // every assigned seat still gets its all-null entry so the shape stays stable.
  const entries = await collectAgentRuntime(hostCtx, rootSessionId, seats.map((seat) => seat.agentId), observedAtMs, signal)
  const byAgentId = new Map(entries.map((entry) => [entry.agentId, entry]))
  return seats.map((seat) => {
    const state = byAgentId.get(seat.agentId) ?? EMPTY_AGENT_RUNTIME_STATE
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
}
