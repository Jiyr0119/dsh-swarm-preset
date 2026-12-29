import { describe, expect, it, vi } from 'vitest'
import { apply } from '../../src/client/index'
import {
  PACKAGE_NAME,
  SWARM_NAMESPACE,
  SWARM_SECTION_ID,
  SWARM_TAB_ID,
  SWARM_TAB_KIND,
} from '../../src/shared'

interface SlotOptions {
  readonly name: string
  readonly key?: string
  readonly id?: string
  readonly order?: number
  readonly label?: string | (() => string)
  readonly priority?: number
  readonly inject?: () => Record<string, unknown>
}

interface SlotRegistration {
  readonly options: SlotOptions
  readonly component: unknown
}

function createClientContext() {
  const slotRegistrations: SlotRegistration[] = []
  const tabDefinitions: Array<Record<string, unknown>> = []
  const mountCalls: unknown[] = []
  const openTab = vi.fn()
  const face = {
    formation: vi.fn(async (sessionId: string) => ({
      ok: true as const,
      value: JSON.stringify({
        swarm: true,
        preset: 'swarm',
        mode: null,
        direction: null,
        directions: [],
        availableModes: ['swarm-lite', 'swarm', 'swarm-pro'],
        subagentCount: null,
      }),
      sessionId,
    })),
  }
  const remote = {
    $mount: vi.fn(async (contribution: unknown) => {
      mountCalls.push(contribution)
      return async () => {}
    }),
    [SWARM_NAMESPACE]: face,
  }
  const slots = {
    spec: (name: string) => ({ kind: name === 'conversation.session.panel.section' ? 'list' : 'keyed' }),
    entries: () => [],
    inject: (_name: string, callback: () => (() => void) | void) => callback(),
    register: (options: SlotOptions, component: unknown) => {
      slotRegistrations.push({ options, component })
      return () => {}
    },
  }
  const cleanups: Array<() => void> = []
  const effect = (fn: () => (() => void) | void): void => {
    const dispose = fn()
    if (typeof dispose === 'function') cleanups.push(dispose)
  }
  const sidebarRight = { openTab }
  const sidebarRightTabs = {
    entries: () => [],
    register: (definition: Record<string, unknown>) => {
      tabDefinitions.push(definition)
      return () => {}
    },
  }
  const services: Record<string, unknown> = {
    slots,
    remote,
    [`remote:${SWARM_NAMESPACE}`]: true,
    sidebarRight,
    sidebarRightTabs,
  }
  const ctx = {
    get: (name: string) => services[name],
    effect,
    inject: (deps: string[], callback: (scope: unknown) => unknown) => {
      if (!deps.every((dep) => dep in services)) return () => {}
      callback({ ...services, effect })
      return () => {}
    },
  }
  return { ctx, slotRegistrations, tabDefinitions, mountCalls, openTab, face, cleanups }
}

describe('Client apply wiring', () => {
  it('mounts the Remote, registers the sidebar tab and the summary section, and opens the tab', async () => {
    const { ctx, slotRegistrations, tabDefinitions, mountCalls, openTab, face, cleanups } = createClientContext()
    apply(ctx as never)
    await Promise.resolve()
    await Promise.resolve()

    expect(mountCalls).toHaveLength(1)
    expect(mountCalls[0]).toMatchObject({ package: PACKAGE_NAME })

    expect(tabDefinitions).toHaveLength(1)
    expect(tabDefinitions[0]).toMatchObject({
      id: SWARM_TAB_ID,
      kind: SWARM_TAB_KIND,
      keepMounted: true,
    })
    const guide = tabDefinitions[0]?.guide as Array<Record<string, unknown>>
    expect(guide[0]).toMatchObject({ id: SWARM_TAB_ID })

    const body = slotRegistrations.find((entry) => entry.options.name === 'sidebar.right.pane.tab')
    expect(body?.options.key).toBe(SWARM_TAB_ID)
    expect(body?.options.priority).toBe(0)
    const bodyInject = body?.options.inject?.()
    expect(typeof bodyInject?.formation).toBe('function')
    const outcome = await (bodyInject?.formation as (sessionId: string) => Promise<unknown>)('session-1')
    expect(face.formation).toHaveBeenCalledWith('session-1')
    expect(outcome).toMatchObject({ ok: true })

    const title = slotRegistrations.find((entry) => entry.options.name === 'sidebar.right.pane.tab.title')
    expect(title?.options.key).toBe(SWARM_TAB_ID)

    const section = slotRegistrations.find((entry) => entry.options.name === 'conversation.session.panel.section')
    expect(section?.options.id).toBe(SWARM_SECTION_ID)
    expect(section?.options.order).toBe(1100)
    expect(typeof section?.options.label).toBe('function')
    expect((section?.options.label as () => string)()).toBe('蜂群编队')
    const sectionInject = section?.options.inject?.()
    expect(typeof sectionInject?.formation).toBe('function')
    expect(typeof sectionInject?.openSidebar).toBe('function')
    ;(sectionInject?.openSidebar as () => void)()
    expect(openTab).toHaveBeenCalledWith(SWARM_TAB_KIND)

    for (const dispose of cleanups) dispose()
  })
})
