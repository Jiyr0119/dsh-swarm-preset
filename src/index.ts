/**
 * Swarm Formation — Host half.
 *
 * One DSH session has one locked Agent preset (the mode) and one runtime-switchable
 * direction (the formation playbook). This module owns:
 * - the per-session direction journal (plugin-owned JSON, not the DSH session log);
 * - the read-only `formation(sessionId)` Remote used by the sidebar and summary;
 * - the `swarm_form` / `swarm_seat` / `swarm_receipt` tools and `/swarm` command
 *   that write the journal, explicit seat bindings and delivery receipts (only
 *   for the root of a swarm-mode session);
 * - two dynamic `systemPrompt.section` registrations (see `host/prompt.ts`) that render
 *   only for the root agent of a swarm-mode conversation.
 *
 * `apply()` never throws: a refused registration must not take the Host's boot down.
 *
 * @module @jiyr0119/dsh-swarm-preset
 */
import type { Context } from '@deepseek-ai/cordis'
import { AgentToolRegistry } from '@deepseek-ai/dsh-tools/pipeline'
import {
  SWARM_RECEIPT_TOOL_NAME,
  SWARM_SEAT_TOOL_NAME,
  SWARM_TOOL_NAME,
  type DirectionSpec,
  type ModeSpec,
} from './shared'
import { FormationStore } from './host/store'
import { loadDirections, loadModes } from './host/data'
import { SwarmFormationService } from './host/remote'
import { createSwarmFormTool, createSwarmReceiptTool, createSwarmSeatTool } from './host/tools'
import { createSwarmCommand } from './host/command'
import { createSwarmPromptSections, isSwarmRootSession, presetOfSession } from './host/prompt'

interface SessionsLike {
  get?(sessionId: string): unknown
}
interface AgentsLike {
  list?(): readonly unknown[]
  get?(sessionId: string): unknown
}
type EventListener = (...args: unknown[]) => void
interface EventContextLike {
  on?(event: string, listener: EventListener, options?: unknown): (() => void) | void
}
interface ScopeLike {
  readonly tools?: { register(tool: unknown): () => void }
  readonly agents?: AgentsLike
  readonly commands?: { register(definition: unknown): () => void }
  readonly systemPrompt?: { section(definition: unknown): (() => void) | void }
}
type EffectCtx = { effect?(fn: () => (() => void) | void): unknown }

export default {
  apply(ctx: Context): void {
    let modes: ModeSpec[]
    let directions: DirectionSpec[]
    try {
      modes = loadModes()
      directions = loadDirections()
    } catch (error) {
      console.error('[swarm-formation] could not load modes/directions; the plugin is disabled:', error)
      return
    }
    const store = new FormationStore()

    const presetOfId = (sessionId: string): string | null => {
      try {
        const session = (ctx.get('sessions') as SessionsLike | undefined)?.get?.(sessionId)
        return presetOfSession(ctx, session)
      } catch {
        return null
      }
    }
    const originOfId = (sessionId: string): string | undefined => {
      try {
        const session = (ctx.get('sessions') as SessionsLike | undefined)?.get?.(sessionId) as
          | { readonly header?: { readonly origin?: unknown } }
          | undefined
        return typeof session?.header?.origin === 'string' ? session.header.origin : undefined
      } catch {
        return undefined
      }
    }

    // ------------------------------------------------------------------ Remote
    try {
      new SwarmFormationService(ctx, store, modes, directions)
    } catch (error) {
      console.error('[swarm-formation] Remote service unavailable; the panel will show a retry line:', error)
    }

    // ------------------------------------------------------------------ tools
    // `swarm_form`, `swarm_seat` and `swarm_receipt` are scoped per agent: only
    // the root of a swarm-mode session sees them. The host-wide AgentToolRegistry is the platform's
    // supported per-agent tool set; we still re-check the caller in each tool body as
    // a second line of defense. `agents` is a required injection on purpose: without
    // the agent registry a host-wide registration would leak the tools into every
    // conversation, so they stay off instead of falling back to a global registration.
    try {
      ctx.inject(['tools', 'agents'], (scope) => {
        const services = scope as unknown as ScopeLike
        const tools = services.tools
        const agents = services.agents
        if (tools === undefined || agents?.list === undefined || agents?.get === undefined) return
        const formTool = createSwarmFormTool(store, directions, modes, {
          presetOf: (session) => presetOfSession(ctx, session),
        })
        const seatTool = createSwarmSeatTool(store, directions, {
          presetOf: (session) => presetOfSession(ctx, session),
          hostCtx: ctx,
        })
        const receiptTool = createSwarmReceiptTool(store, {
          presetOf: (session) => presetOfSession(ctx, session),
        })
        const disposers: Array<() => void> = []

        try {
          const registry = new AgentToolRegistry()
          const disposeForm = registry.register(formTool)
          if (typeof disposeForm === 'function') disposers.push(disposeForm)
          const disposeSeat = registry.register(seatTool)
          if (typeof disposeSeat === 'function') disposers.push(disposeSeat)
          const disposeReceipt = registry.register(receiptTool)
          if (typeof disposeReceipt === 'function') disposers.push(disposeReceipt)
          const include = (tools as unknown as { include?(value: unknown): (() => void) | void }).include
          if (typeof include === 'function') {
            const disposeInclude = include.call(tools, registry)
            if (typeof disposeInclude === 'function') disposers.push(disposeInclude)
          }

          const sync = (agent: unknown): void => {
            if (agent === undefined || agent === null) return
            try {
              const session = (agent as { session?: unknown }).session
              registry.set(
                agent as never,
                isSwarmRootSession(ctx, session)
                  ? [SWARM_TOOL_NAME, SWARM_SEAT_TOOL_NAME, SWARM_RECEIPT_TOOL_NAME]
                  : [],
              )
            } catch (error) {
              console.warn('[swarm-formation] could not scope swarm_form/swarm_seat/swarm_receipt for an agent:', error)
            }
          }
          const syncAll = (): void => {
            let list: readonly unknown[] = []
            try {
              list = agents.list?.() ?? []
            } catch (error) {
              console.warn('[swarm-formation] could not list agents for tool scoping:', error)
            }
            for (const agent of list) sync(agent)
          }
          syncAll()

          const on = (ctx as unknown as EventContextLike).on
          if (typeof on === 'function') {
            try {
              const observe = (event: string, listener: EventListener, options?: unknown): void => {
                const dispose = on.call(ctx, event, listener, options)
                if (typeof dispose === 'function') disposers.push(dispose)
              }
              observe('agent/created', (payload) => {
                sync((payload as { agent?: unknown } | undefined)?.agent)
              })
              observe('agent/disposed', () => syncAll())
              observe('subagent/start', (payload) => {
                const id = (payload as { id?: unknown } | undefined)?.id
                if (typeof id === 'string') sync(agents.get?.(id))
              })
              observe('session/event', (_session, event) => {
                if ((event as { type?: unknown } | undefined)?.type === 'agent-preset/selected') syncAll()
              }, { global: true })
            } catch (error) {
              console.warn('[swarm-formation] could not observe agent lifecycle; swarm_form/swarm_seat/swarm_receipt may be missing on new agents:', error)
            }
          }
        } catch (error) {
          console.error('[swarm-formation] could not scope swarm_form/swarm_seat/swarm_receipt; the tools are off:', error)
        }

        ;(ctx as unknown as EffectCtx).effect?.(() => () => {
          for (const dispose of disposers) {
            try {
              dispose()
            } catch {
              /* already disposed */
            }
          }
        })
      })
    } catch (error) {
      console.error(`[swarm-formation] tools service unavailable; ${SWARM_TOOL_NAME}/${SWARM_SEAT_TOOL_NAME}/${SWARM_RECEIPT_TOOL_NAME} are off:`, error)
    }

    // ------------------------------------------------------------------ /swarm
    try {
      ctx.inject(['commands'], (scope) => {
        const commands = (scope as unknown as ScopeLike).commands
        if (commands === undefined) return
        const dispose = commands.register(createSwarmCommand(store, directions, modes, {
          presetOf: presetOfId,
          originOf: originOfId,
        }))
        ;(ctx as unknown as EffectCtx).effect?.(() => () => {
          try {
            dispose()
          } catch {
            /* already disposed */
          }
        })
      })
    } catch (error) {
      console.error('[swarm-formation] commands service unavailable; /swarm is off:', error)
    }

    // ------------------------------------------------------------------ system prompt
    try {
      ctx.inject(['systemPrompt'], (scope) => {
        const systemPrompt = (scope as unknown as ScopeLike).systemPrompt
        if (systemPrompt?.section === undefined) return

        const disposers: Array<() => void> = []
        try {
          for (const section of createSwarmPromptSections({
            presetOf: (session) => presetOfSession(ctx, session),
            store,
            modes,
            directions,
          })) {
            try {
              const dispose = systemPrompt.section(section)
              if (typeof dispose === 'function') disposers.push(dispose)
            } catch (error) {
              console.error(`[swarm-formation] could not register system prompt section "${section.name}":`, error)
            }
          }
        } catch (error) {
          console.error('[swarm-formation] could not build the system prompt sections:', error)
        }

        ;(ctx as unknown as EffectCtx).effect?.(() => () => {
          for (const dispose of disposers) {
            try {
              dispose()
            } catch {
              /* already gone */
            }
          }
        })
      })
    } catch (error) {
      console.error('[swarm-formation] systemPrompt service unavailable; formation prompts are off:', error)
    }
  },
}
