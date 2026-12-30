/**
 * The `swarm_form` tool (choose a direction) and the `swarm_seat` tool
 * (explicitly bind a started direct subagent to a seat of the current direction).
 */
import {
  SWARM_SEAT_TOOL_NAME,
  SWARM_TOOL_NAME,
  findDirection,
  isSwarmPreset,
  isValidSeatId,
  type DirectionSpec,
  type ModeSpec,
  type SeatBinding,
} from '../shared'
import type { FormationStore } from './store'

const textOutput = {
  schema: { type: 'string' as const },
  render: (_args: unknown, value: unknown) => [
    { type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) },
  ],
}

/** One tool definition, typed loosely because the platform injects the typed API. */
export interface SwarmTool {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: typeof textOutput
  readonly host: 'independent'
  execute(args: unknown, exec: unknown): Promise<string>
}

function sessionOf(exec: unknown, toolName: string = SWARM_TOOL_NAME): string {
  const agent = (exec as { agent?: { id?: unknown } } | undefined)?.agent
  if (typeof agent?.id === 'string' && agent.id !== '') return agent.id
  throw new Error(`${toolName} needs a calling conversation`)
}

/** Optional caller checks so the global tool does nothing outside a swarm root. */
export interface SwarmToolOptions {
  /** Current preset for the calling agent's session; the Host passes the projection. */
  readonly presetOf?: (session: unknown) => string | null
}

interface AgentWithSession {
  readonly id?: unknown
  readonly session?: {
    readonly header?: { readonly origin?: unknown; readonly agentPreset?: unknown }
  }
}

/** Build the tool; directions and modes are immutable package data. */
export function createSwarmFormTool(
  store: FormationStore,
  directions: readonly DirectionSpec[],
  _modes: readonly ModeSpec[],
  options: SwarmToolOptions = {},
): SwarmTool {
  const ids = directions.map((direction) => direction.id)
  return {
    name: SWARM_TOOL_NAME,
    description:
      'Choose or confirm the current conversation\'s swarm formation direction (research/build/review/ops/strategy/independent). '
      + 'Call it at the start of a substantive task when no direction is set; the selected direction injects the formation playbook into the next system prompt. '
      + 'A direction the user set with /swarm direction is authoritative: swarm_form may only confirm the same direction (keeping the user source) and cannot override a different user-selected direction; ask the user to switch with /swarm direction. '
      + 'The result contains role slots, model/effort/write suggestions and gates. A direction is a plan, not a list of subagents.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['direction'],
      properties: {
        direction: {
          type: 'string',
          enum: ids,
          description: 'Formation direction id. research=多来源取证; build=工程交付; review=审查审计; ops=排障应急; strategy=方案决策; independent=独立作答/盲评.',
        },
        note: {
          type: 'string',
          description: 'Optional short note about why this direction was chosen.',
        },
      },
    },
    output: textOutput,
    host: 'independent',
    async execute(args, exec): Promise<string> {
      const agent = (exec as { agent?: AgentWithSession } | undefined)?.agent
      const session = agent?.session
      if (session === undefined) {
        throw new Error('swarm_form needs a calling conversation with a session')
      }
      const origin = session.header?.origin
      if (origin === 'subagent' || origin === 'side') {
        throw new Error('swarm_form is only available to the main agent of a swarm-mode conversation; subagents follow the lead brief')
      }
      const preset = options.presetOf?.(session)
        ?? (typeof session.header?.agentPreset === 'string' ? session.header.agentPreset : null)
      if (!isSwarmPreset(preset)) {
        throw new Error(`swarm_form is only available in swarm mode conversations (current preset: ${preset ?? 'unknown'})`)
      }
      const input = (args ?? {}) as Record<string, unknown>
      const id = typeof input.direction === 'string' ? input.direction.trim() : ''
      const direction = directions.find((item) => item.id === id)
      if (direction === undefined) {
        throw new Error(`unknown direction "${id}"; use one of: ${ids.join(', ')}`)
      }
      const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : ''
      const sessionId = sessionOf(exec)
      // User priority is enforced atomically by the store: the read, the
      // check and the write share one per-session queue task, so a concurrent
      // `/swarm direction` cannot be overwritten between the check and the
      // write. The tool may confirm the same user direction (keeping
      // `source: 'user'`) but never override a different one.
      const outcome = await store.writeFromTool(sessionId, direction.id, note === '' ? undefined : note)
      if (!outcome.ok) {
        throw new Error(
          `the current direction "${outcome.previousDirection}" was set by the user via /swarm direction; swarm_form cannot override it. `
          + `Ask the user to switch with /swarm direction ${direction.id} (or another direction id).`,
        )
      }
      const { state: stored, source, keptUser } = outcome
      return JSON.stringify({
        ok: true,
        source,
        direction: {
          id: direction.id,
          name: direction.name,
          description: direction.description,
          formation: direction.formation,
          stages: direction.stages,
          gates: direction.gates,
          writePolicy: direction.writePolicy,
          writeScopes: direction.writeScopes,
          modelPolicy: direction.modelPolicy,
          outputs: direction.outputs,
          leadGuidance: direction.leadGuidance,
        },
        updatedAt: stored.updatedAt,
        note: stored.note ?? null,
        effect: keptUser
          ? 'Confirms the direction already set by the user (source stays user). Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.'
          : 'Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.',
      }, null, 2)
    },
  }
}

/** Structural Host context used to read the official `subagents` service. */
export interface SwarmSeatRuntimeContext {
  get(name: string): unknown
}

/** Optional caller checks and runtime access for `swarm_seat`. */
export interface SwarmSeatToolOptions extends SwarmToolOptions {
  /**
   * Host context used to read the platform's `subagents` service. The tool validates
   * the agent name against `listDescendants` before persisting a binding; without the
   * context (or service) it refuses rather than recording an unverified binding.
   */
  readonly hostCtx?: SwarmSeatRuntimeContext
}

interface SubagentsLike {
  listDescendants?(rootSessionId: string, signal?: AbortSignal): unknown
}

function seatIdsOf(direction: DirectionSpec): string[] {
  const ids: string[] = []
  for (const stage of direction.stages) {
    for (const role of stage.roles) {
      if (typeof role.id === 'string' && role.id !== '' && !ids.includes(role.id)) ids.push(role.id)
    }
  }
  return ids
}

/** Whether a catalog row is a direct child of `sessionId` (deeper descendants do not count). */
function isDirectChildRow(row: unknown, sessionId: string): row is { name?: unknown; depth?: unknown; parentId?: unknown; kind?: unknown } {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return false
  const raw = row as Record<string, unknown>
  if (raw.kind === 'diagnostic') return false
  return raw.depth === 1 || raw.parentId === sessionId
}

/** Build the explicit seat-binding tool. Directions are immutable package data. */
export function createSwarmSeatTool(
  store: FormationStore,
  directions: readonly DirectionSpec[],
  options: SwarmSeatToolOptions = {},
): SwarmTool {
  return {
    name: SWARM_SEAT_TOOL_NAME,
    description:
      'Explicitly bind one seat of the current swarm direction to a started direct subagent '
      + '(call it after subagent / subagent_fork returns the agent name). '
      + 'The seat id is the role.id from the direction playbook returned by swarm_form. '
      + 'This is a naming/registration convention for the formation panel, not a platform enforcement: '
      + 'it records the binding for this session only, never stops or changes the subagent, '
      + 'and never guesses bindings from a subagent description.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['seat', 'agent'],
      properties: {
        seat: {
          type: 'string',
          description: '当前方向的席位 id（见方向 playbook / swarm_form 返回的 role.id）',
        },
        agent: {
          type: 'string',
          description: '子代理 name（subagent / subagent_fork 返回）',
        },
      },
    },
    output: textOutput,
    host: 'independent',
    async execute(args, exec): Promise<string> {
      const agentRef = (exec as { agent?: AgentWithSession } | undefined)?.agent
      const session = agentRef?.session
      if (session === undefined) {
        throw new Error('swarm_seat needs a calling conversation with a session')
      }
      const origin = session.header?.origin
      if (origin === 'subagent' || origin === 'side') {
        throw new Error('swarm_seat is only available to the main agent of a swarm-mode conversation; subagents follow the lead brief')
      }
      const preset = options.presetOf?.(session)
        ?? (typeof session.header?.agentPreset === 'string' ? session.header.agentPreset : null)
      if (!isSwarmPreset(preset)) {
        throw new Error(`swarm_seat is only available in swarm mode conversations (current preset: ${preset ?? 'unknown'})`)
      }
      const sessionId = sessionOf(exec, SWARM_SEAT_TOOL_NAME)
      const state = await store.read(sessionId)
      if (state === null) {
        throw new Error('no swarm direction is selected for this conversation; call swarm_form(direction) or /swarm direction <id> before binding seats')
      }
      const direction = findDirection(directions, state.direction)
      if (direction === null) {
        throw new Error(`current direction "${state.direction}" is not recognized; choose one with swarm_form(direction) or /swarm direction <id>`)
      }

      const input = (args ?? {}) as Record<string, unknown>
      const seats = seatIdsOf(direction)
      const seat = typeof input.seat === 'string' ? input.seat.trim() : ''
      if (seat === '') {
        throw new Error(`seat is required; valid seats for ${direction.id}: ${seats.join(', ')}`)
      }
      if (!seats.includes(seat)) {
        throw new Error(`unknown seat "${seat}" for direction ${direction.id}; valid seats: ${seats.join(', ')}`)
      }
      const agentName = typeof input.agent === 'string' ? input.agent.trim() : ''
      if (agentName === '') {
        throw new Error('agent is required: pass the name returned by subagent / subagent_fork')
      }
      if (agentName === 'lead') {
        throw new Error('agent name "lead" is reserved for the main agent; bind a subagent name instead')
      }
      if (!isValidSeatId(agentName)) {
        throw new Error(`agent name "${agentName}" must match ^[a-z][a-z0-9-]{0,31}$; pass the exact name returned by subagent / subagent_fork`)
      }

      // Validate against the official subagent catalog: the agent must be a started
      // direct child of this conversation. No catalog means no unverified binding.
      let subagents: SubagentsLike | undefined
      try {
        const service = options.hostCtx?.get('subagents')
        if (service !== null && (typeof service === 'object' || typeof service === 'function')) {
          subagents = service as SubagentsLike
        }
      } catch {
        subagents = undefined
      }
      if (subagents === undefined || typeof subagents.listDescendants !== 'function') {
        throw new Error('cannot verify subagents right now: the platform subagent catalog is unavailable; start the subagent with subagent / subagent_fork and retry')
      }
      let rows: unknown
      try {
        const signal = (exec as { signal?: AbortSignal } | undefined)?.signal
        rows = await Promise.resolve(subagents.listDescendants.call(subagents, sessionId, signal))
      } catch {
        throw new Error('cannot verify subagents right now: the platform subagent catalog failed; retry after the subagent starts')
      }
      if (!Array.isArray(rows)) {
        throw new Error('cannot verify subagents right now: the platform subagent catalog returned no list; retry after the subagent starts')
      }
      const found = rows.some((row) => isDirectChildRow(row, sessionId) && row.name === agentName)
      if (!found) {
        throw new Error(`no started direct subagent named "${agentName}" was found in this conversation; pass the exact name returned by subagent / subagent_fork (wait until it has started, then retry)`)
      }

      const boundAt = new Date().toISOString()
      const binding: SeatBinding = { seatId: seat, agentName, boundAt }
      // One binding per seat and per agent: drop the old entries with the same seat or
      // the same agent name, then append the new binding. The store serializes the
      // read-modify-write per session so concurrent calls do not lose bindings.
      await store.bindSeat(sessionId, direction.id, binding)
      return JSON.stringify({
        ok: true,
        seatId: seat,
        agentName,
        boundAt,
        source: 'tool',
        effect: '本会话内生效；面板会把该子代理显示在席位旁；实时状态仍看官方子智能体分栏。',
      }, null, 2)
    },
  }
}
