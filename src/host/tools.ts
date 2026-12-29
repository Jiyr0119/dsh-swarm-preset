/** The `swarm_form` tool: choose a direction for the current conversation. */
import { isSwarmPreset, type DirectionSpec, type ModeSpec } from '../shared'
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

function sessionOf(exec: unknown): string {
  const agent = (exec as { agent?: { id?: unknown } } | undefined)?.agent
  if (typeof agent?.id === 'string' && agent.id !== '') return agent.id
  throw new Error('swarm_form needs a calling conversation')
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
    name: 'swarm_form',
    description:
      'Choose or change the current conversation\'s swarm formation direction (research/build/review/ops/strategy/independent). '
      + 'Call it at the start of a substantive task when no direction is set; the selected direction injects the formation playbook into the next system prompt. '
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
      const stored = await store.write(sessionId, direction.id, 'tool', note === '' ? undefined : note)
      return JSON.stringify({
        ok: true,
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
        effect: 'Applies to subsequent model steps in this conversation. Existing subagents are not cancelled or restarted.',
      }, null, 2)
    },
  }
}
