/**
 * The Host half of the Swarm Formation channel.
 *
 * One unary method, `formation(sessionId)`, authorized by the gateway against
 * the session id. It returns a JSON snapshot for the right sidebar and the
 * session-panel summary. The Host is the only side that knows the current
 * preset and the per-session direction.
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
} from '../shared'
import type { FormationStore } from './store'

interface SessionsLike {
  get?(sessionId: string): { readonly header?: { readonly agentPreset?: unknown } } | undefined
}

interface AgentPresetsLike {
  presetForSession?(session: unknown): string | null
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
    const snapshot: FormationSnapshot = {
      swarm,
      preset,
      mode,
      direction,
      ...state === null ? {} : { updatedAt: state.updatedAt, source: state.source },
      ...state?.note === undefined ? {} : { note: state.note },
      directions: this.directions.map((item) => ({ id: item.id, name: item.name, short: item.short })),
      availableModes: this.modes.map((item) => item.id),
      subagentCount: null,
    }
    return JSON.stringify(snapshot)
  }
}
