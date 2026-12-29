/**
 * Swarm Formation — browser half.
 *
 * 1. mount the handwritten Host-for-Client Remote contribution for the
 *    `jiyr0119SwarmFormation` namespace;
 * 2. register a native right-sidebar tab (`蜂群编队`) whose keyed body slot renders the
 *    full formation view;
 * 3. register a list entry in the floating Session panel
 *    (`conversation.session.panel.section`, id `swarm-formation`, order 1100) that
 *    renders the compact summary and opens the sidebar view.
 *
 * Every registration is isolated: one refused surface must not take the others or the
 * web boot with it. Slot writes go through `registerSlot()`, which owns the explicit
 * priority, duplicate-apply guard and the catch that keeps a delayed declaration failure
 * from becoming a boot-fatal microtask.
 *
 * @module @jiyr0119/dsh-swarm-preset/client
 */
import { Component, type ReactNode } from 'react'
import {
  SWARM_NAMESPACE,
  SWARM_SECTION_ID,
  SWARM_TAB_ID,
  SWARM_TAB_KIND,
} from '../shared'
import { FormationPanel, type FormationPanelProps } from './FormationPanel'
import { registerSlot, type SlotsLike } from './register-slot'
import {
  SWARM_CONTRIBUTION,
  callFormation,
  type RemoteLike,
  type SwarmFormationFace,
} from './remote'

/** Locale/diagnostic namespace: unique per plugin, never a built-in id. */
const NS = 'dsh-swarm-formation'

/** Self-owned cells: this plugin is the only registrant for these keys/ids. */
const PRIORITY = 0

class SafeBoundary extends Component<{ fallback: ReactNode; children?: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidCatch(error: unknown): void {
    console.error(`[${NS}] render error caught:`, error)
  }
  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

interface SidebarRightLike {
  openTab?(kind: string, options?: unknown): void
}

interface SidebarRightTabsLike {
  entries?(): readonly { readonly id?: string }[]
  register(definition: unknown): () => void
}

interface CtxLike {
  get(name: string): unknown
  effect(fn: () => (() => void) | void): unknown
  inject(deps: string[], callback: (scope: unknown) => unknown): unknown
}

/** Services this plugin needs before `apply()` runs. */
export const inject = ['slots']

function SwarmGlyph({ size = 14 }: { size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" aria-hidden="true">
      <circle cx="4" cy="8" r="1.7" />
      <circle cx="12" cy="4" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <path d="M5.7 7.2 10.3 4.8M5.7 8.8 10.3 11.2" />
    </svg>
  )
}

/**
 * Mount the Remote contribution, the sidebar tab and the Session-panel summary.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: CtxLike): void {
  const slots = ctx.get('slots') as SlotsLike | undefined
  if (slots === undefined) {
    console.warn(`[${NS}] slots service unavailable; the formation panels will not mount`)
    return
  }

  /** The mounted `remote:jiyr0119SwarmFormation` service face; read at call time. */
  let face: SwarmFormationFace | null = null
  /** The right-sidebar navigation face, once mounted. */
  let nav: SidebarRightLike | null = null

  /** Open the full formation view in the right sidebar. */
  const openFormation = (): void => {
    const target = nav
    const openTab = target?.openTab
    if (target === null || typeof openTab !== 'function') return
    try {
      openTab.call(target, SWARM_TAB_KIND)
    } catch (error) {
      console.warn(`[${NS}] could not open the formation tab:`, error)
    }
  }

  // ---------- Remote contribution ----------
  try {
    ctx.inject(['remote'], (scope) => {
      const scoped = scope as unknown as { remote?: RemoteLike; effect(fn: () => () => void): void }
      const remote = scoped.remote
      if (remote === undefined || typeof remote.$mount !== 'function') return
      let disposed = false
      let release: (() => Promise<void>) | null = null
      void remote.$mount(SWARM_CONTRIBUTION).then((dispose) => {
        if (disposed) {
          void dispose()
          return
        }
        release = dispose
      }).catch((error: unknown) => {
        console.warn(`[${NS}] remote mount failed; the panels will show a retry line:`, String((error as Error)?.message ?? error))
      })
      scoped.effect(() => () => {
        disposed = true
        const dispose = release
        release = null
        if (dispose !== null) void dispose()
      })
    })
  } catch (error) {
    console.warn(`[${NS}] Remote surface unavailable; the panels show retry lines:`, error)
  }

  try {
    // Two names on purpose: `remote` to read the parent, the namespaced associated
    // service so this callback runs only after the namespace service itself exists.
    ctx.inject(['remote', `remote:${SWARM_NAMESPACE}`], (scope) => {
      const scoped = scope as unknown as { remote?: RemoteLike; effect(fn: () => () => void): void }
      const mounted = scoped.remote?.[SWARM_NAMESPACE]
      if (mounted === undefined) return
      face = mounted
      scoped.effect(() => () => { face = null })
    })
  } catch (error) {
    console.warn(`[${NS}] Remote namespace unavailable; the panels show retry lines:`, error)
  }

  // ---------- right-sidebar tab ----------
  try {
    ctx.inject(['sidebarRight', 'sidebarRightTabs'], (scope) => {
      const services = scope as unknown as {
        sidebarRight?: SidebarRightLike
        sidebarRightTabs?: SidebarRightTabsLike
        effect(fn: () => (() => void) | void): unknown
      }
      const tabs = services.sidebarRightTabs
      nav = services.sidebarRight ?? null
      if (tabs === undefined) return

      // The tab type is its own registry cell: a second live copy would throw, so it
      // is preflighted and isolated from the two slot registrations below.
      let disposeType: () => void = () => {}
      const existing = typeof tabs.entries === 'function'
        ? tabs.entries().find((definition) => definition.id === SWARM_TAB_ID)
        : undefined
      if (existing !== undefined) {
        console.warn(`[${NS}] tab type "${SWARM_TAB_ID}" is already registered; skipping duplicate apply`)
      } else {
        try {
          disposeType = tabs.register({
            id: SWARM_TAB_ID,
            kind: SWARM_TAB_KIND,
            priority: 'extension',
            // Switching tabs keeps the panel mounted so its scroll position survives.
            keepMounted: true,
            title: () => '蜂群编队',
            guide: [{
              id: SWARM_TAB_ID,
              order: 21,
              title: () => '蜂群编队',
              description: () => '查看当前会话的蜂群方向、阵型、闸门、写域与席位配置',
              icon: SwarmGlyph,
            }],
          })
        } catch (error) {
          console.error(`[${NS}] tab type registration failed; the tab is unavailable:`, error)
        }
      }

      const disposeBody = registerSlot(scope as never, slots, {
        name: 'sidebar.right.pane.tab',
        key: SWARM_TAB_ID,
        priority: PRIORITY,
        inject: () => ({
          formation: (sessionId: string) => callFormation(face, sessionId),
        }),
      }, ((props: FormationPanelProps) => (
        <SafeBoundary fallback={(
          <p style={{ margin: 0, padding: '12px 14px', fontSize: 12.5, color: 'var(--dsw-alias-state-error-primary, #cf222e)' }}>
            蜂群编队面板渲染失败；刷新后重试。
          </p>
        )}>
          <FormationPanel {...props} variant="sidebar" />
        </SafeBoundary>
      )) as never)

      const disposeTitle = registerSlot(scope as never, slots, {
        name: 'sidebar.right.pane.tab.title',
        key: SWARM_TAB_ID,
        priority: PRIORITY,
      }, ((props: { useTabInfo?: () => { tab: { title: string } } }) => {
        const title = props.useTabInfo?.().tab.title ?? '蜂群编队'
        return (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <SwarmGlyph size={13} />
            <span>{title}</span>
          </span>
        )
      }) as never)

      return () => {
        disposeBody()
        disposeTitle()
        disposeType()
      }
    })
  } catch (error) {
    console.warn(`[${NS}] right sidebar unavailable; the formation tab is not mounted:`, error)
  }

  // ---------- floating Session panel summary ----------
  try {
    registerSlot(ctx, slots, {
      name: 'conversation.session.panel.section',
      id: SWARM_SECTION_ID,
      order: 1100,
      label: () => '蜂群编队',
      priority: PRIORITY,
      inject: () => ({
        formation: (sessionId: string) => callFormation(face, sessionId),
        openSidebar: openFormation,
      }),
    }, ((props: FormationPanelProps) => (
      <SafeBoundary fallback={null}>
        <FormationPanel {...props} variant="aside" />
      </SafeBoundary>
    )) as never)
  } catch (error) {
    console.warn(`[${NS}] session panel section unavailable; the floating summary is not mounted:`, error)
  }
}
