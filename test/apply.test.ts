import { describe, expect, it, vi } from 'vitest'
import swarmPlugin from '../src/index'

/**
 * The integration seam: `apply()` must put `swarm_form`, `swarm_seat` and
 * `swarm_receipt` into an AgentToolRegistry (never the global tools registry),
 * scope them to swarm roots, and resync when a blank session's preset changes.
 * The rest of the Host (journal, prompt text, command/tool bodies) is covered by
 * host.test.ts.
 */
describe('Host apply wiring', () => {
  it('scopes swarm_form/swarm_seat/swarm_receipt per agent, reacts to preset selection and registers the other surfaces', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      interface TestSession { readonly header: { readonly agentPreset?: string; readonly origin?: string } }
      interface TestAgent { readonly id: string; readonly session: TestSession }
      const swarmSession: TestSession = { header: { agentPreset: 'swarm' } }
      const plainSession: TestSession = { header: { agentPreset: 'standard' } }
      const switchedSession: TestSession = { header: { agentPreset: 'standard' } }
      const swarmAgent: TestAgent = { id: 'swarm-root', session: swarmSession }
      const plainAgent: TestAgent = { id: 'plain-root', session: plainSession }
      const switchedAgent: TestAgent = { id: 'switched-root', session: switchedSession }
      const agents = [swarmAgent, plainAgent, switchedAgent]
      const presets = new WeakMap<object, string>()
      presets.set(swarmSession, 'swarm')
      presets.set(plainSession, 'standard')
      presets.set(switchedSession, 'standard')

      const included: Array<{ getAll(agent: unknown): readonly { name: string }[] }> = []
      const sections: Array<{ name: string; order: number }> = []
      const commands: Array<{ name: string }> = []
      const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
      const disposers: Array<() => void> = []

      const tools = {
        register: vi.fn(() => () => {}),
        include: (registry: { getAll(agent: unknown): readonly { name: string }[] }) => {
          included.push(registry)
          return () => {}
        },
      }
      const services: Record<string, unknown> = {
        tools,
        agents: {
          list: () => agents,
          get: (id: string) => agents.find((agent) => agent.id === id),
        },
        commands: {
          register: (definition: { name: string }) => {
            commands.push(definition)
            return () => {}
          },
        },
        systemPrompt: {
          section: (definition: { name: string; order: number }) => {
            sections.push(definition)
            return () => {}
          },
        },
        sessions: {
          get: (id: string) => agents.find((agent) => agent.id === id)?.session,
        },
        agentPresets: {
          presetForSession: (session: unknown) => presets.get(session as object) ?? null,
        },
      }
      const ctx = {
        get: (name: string) => services[name],
        inject: (deps: string[], callback: (scope: unknown) => unknown) => {
          if (deps.every((dep) => dep in services)) {
            callback({ ...services, effect: (fn: () => (() => void) | void) => ctx.effect(fn) })
          }
          return () => {}
        },
        effect: (fn: () => (() => void) | void) => {
          const dispose = fn()
          if (typeof dispose === 'function') disposers.push(dispose)
          return () => {}
        },
        on: (event: string, listener: (...args: unknown[]) => void) => {
          const list = listeners.get(event) ?? []
          list.push(listener)
          listeners.set(event, list)
          return () => {}
        },
      }

      swarmPlugin.apply(ctx as never)

      expect(included).toHaveLength(1)
      const registry = included[0]
      const toolNames = (agent: unknown): string[] => registry.getAll(agent).map((tool) => tool.name).sort()
      expect(toolNames(swarmAgent)).toEqual(['swarm_form', 'swarm_receipt', 'swarm_seat'])
      expect(registry.getAll(plainAgent)).toEqual([])
      expect(tools.register).not.toHaveBeenCalled()
      expect(commands.map((command) => command.name)).toEqual(['swarm'])
      expect(sections.map((section) => ({ name: section.name, order: section.order }))).toEqual([
        { name: 'swarm-formation:usage', order: 15000 },
        { name: 'swarm-formation:direction', order: 15010 },
      ])

      // A blank standard session selects swarm before its first turn, and a new
      // agent is created afterwards: both must pick up the tool.
      presets.set(switchedSession, 'swarm')
      for (const listener of listeners.get('session/event') ?? []) listener(null, { type: 'agent-preset/selected' })
      expect(toolNames(switchedAgent)).toEqual(['swarm_form', 'swarm_receipt', 'swarm_seat'])

      const laterSession: TestSession = { header: { agentPreset: 'swarm' } }
      presets.set(laterSession, 'swarm')
      const laterAgent: TestAgent = { id: 'later-root', session: laterSession }
      agents.push(laterAgent)
      for (const listener of listeners.get('agent/created') ?? []) listener({ agent: laterAgent })
      expect(toolNames(laterAgent)).toEqual(['swarm_form', 'swarm_receipt', 'swarm_seat'])

      // And the global registry is never used: the standard agent stays without them.
      expect(registry.getAll(plainAgent)).toEqual([])
      // A subagent / side session never sees the root-only tools.
      const childSession: TestSession = { header: { origin: 'subagent', agentPreset: 'swarm' } }
      const childAgent: TestAgent = { id: 'child-root', session: childSession }
      presets.set(childSession, 'swarm')
      for (const listener of listeners.get('agent/created') ?? []) listener({ agent: childAgent })
      expect(registry.getAll(childAgent)).toEqual([])
      for (const dispose of disposers) dispose()
    } finally {
      errors.mockRestore()
    }
  })
})
