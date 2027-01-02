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
import { TYPE } from './typography'
import { COLORS } from './tokens'
import {
  SWARM_CONTRIBUTION,
  callFormation,
  type FormationOutcome,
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
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" aria-hidden="true">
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
  /** Mount bookkeeping for the Local Remote contribution. */
  let remoteService: RemoteLike | null = null
  let remoteMounted = false
  let mountInFlight: Promise<void> | null = null
  let disposedAll = false
  let releaseRemote: (() => Promise<void>) | null = null
  let warnedMountFailure = false

  /**
   * Mount the Host-for-Client contribution, retrying after a failed attempt.
   *
   * `$mount` is not idempotent, so a successful mount is tracked separately from the
   * namespace face: the face appears when the associated service mounts, while a failed
   * `$mount` leaves both null and must be retried. The panel's poll and Retry button
   * both reach this, which is what makes Retry effective after a mount failure.
   */
  const ensureRemoteMounted = (): void => {
    if (disposedAll || remoteMounted || mountInFlight !== null || remoteService === null) return
    const remote = remoteService
    mountInFlight = remote.$mount(SWARM_CONTRIBUTION).then((dispose) => {
      mountInFlight = null
      if (disposedAll) {
        void dispose()
        return
      }
      remoteMounted = true
      warnedMountFailure = false
      releaseRemote = dispose
    }).catch((error: unknown) => {
      mountInFlight = null
      if (!warnedMountFailure) {
        warnedMountFailure = true
        console.warn(`[${NS}] remote mount failed; the panels retry on the next poll:`, String((error as Error)?.message ?? error))
      }
    })
  }

  /** Read one conversation's snapshot; retries the contribution mount when needed. */
  const readFormation = async (sessionId: string): Promise<FormationOutcome> => {
    ensureRemoteMounted()
    const pending = mountInFlight
    if (pending !== null) await pending
    return callFormation(face, sessionId)
  }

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
      remoteService = remote
      disposedAll = false
      ensureRemoteMounted()
      scoped.effect(() => () => {
        disposedAll = true
        remoteService = null
        remoteMounted = false
        const dispose = releaseRemote
        releaseRemote = null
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
          formation: (sessionId: string) => readFormation(sessionId),
        }),
      }, ((props: FormationPanelProps) => (
        <SafeBoundary fallback={(
          <p role="alert" lang="zh-CN" style={{ margin: 0, padding: '12px 14px', ...TYPE.body, color: COLORS.red }}>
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
        formation: (sessionId: string) => readFormation(sessionId),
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
