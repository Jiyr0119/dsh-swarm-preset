/**
 * The Swarm Formation surfaces: a full right-sidebar view and a compact summary in the
 * floating Session panel.
 *
 * Deliberate limits:
 * - The panel renders the *planned* formation (mode, direction, stages, role slots,
 *   gates, write scopes and seat configuration). It never lists live subagent names or
 *   status; the platform's own 子智能体 section owns that.
 * - Missing or stale data is shown as an error/retry state; nothing is fabricated.
 * - Non-swarm conversations are reported as such in the sidebar and render nothing in
 *   the floating summary.
 *
 * The component is stateless about the Host: all reads go through the injected
 * `formation()` callback (the Remote mount lives in `client/index.tsx`), and polling is
 * suspended while the document is hidden.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/panel
 */
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { DirectionSpec, FormationSnapshot, ModeSpec, RoleSpec, StageSpec } from '../shared'
import type { FormationOutcome } from './remote'

/** DSH semantic theme tokens (fallbacks cover a shell without the host theme). */
const COLORS = {
  text: 'var(--dsw-alias-label-primary, #1f2328)',
  muted: 'var(--dsw-alias-label-secondary, #57606a)',
  faint: 'var(--dsw-alias-label-tertiary, #8c959f)',
  line: 'var(--dsw-alias-border-l1, rgba(127,127,127,.18))',
  lineStrong: 'var(--dsw-alias-border-l2, rgba(127,127,127,.28))',
  surface: 'var(--dsw-alias-card-fill, #f6f8fa)',
  surfaceHover: 'var(--dsw-alias-card-fill-hover, #eef1f5)',
  raised: 'var(--dsw-alias-bg-layer-3, #ffffff)',
  accent: 'var(--dsw-alias-button-info-fill, #4176e6)',
  onAccent: 'var(--dsw-alias-label-on-color, #ffffff)',
  green: 'var(--dsw-alias-state-success-primary, #2da44e)',
  amber: 'var(--dsw-alias-state-warn-primary, #bf8700)',
  red: 'var(--dsw-alias-state-error-primary, #cf222e)',
} as const

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

export interface FormationPanelProps {
  /** Conversation this surface is bound to (session scope supplies it). */
  readonly sessionId?: string
  /** Host read injected by the slot registration; never throws. */
  readonly formation: (sessionId: string) => Promise<FormationOutcome>
  /** `sidebar` fills the right sidebar tab; `aside` is the compact Session-panel summary. */
  readonly variant?: 'sidebar' | 'aside'
  /** Open the full formation view in the right sidebar. */
  readonly openSidebar?: () => void
  /** Session-panel presentation supplied to the section owner. */
  readonly presentation?: 'docked' | 'overlay'
  /** Close the Session panel overlay after another surface opens (no effect while docked). */
  readonly dismissOverlay?: () => void
}

type Phase = 'idle' | 'loading' | 'ready' | 'error'

interface ViewState {
  readonly phase: Phase
  readonly sessionId: string
  readonly snapshot?: FormationSnapshot
  readonly error?: string
}

const POLL_MS = 2500

/** Format a timestamp for the small footer line; invalid values are dropped. */
function when(iso: string | undefined): string | null {
  if (typeof iso !== 'string' || iso === '') return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  try {
    return date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return iso
  }
}

function slotsOf(direction: DirectionSpec): number {
  return direction.stages.reduce((count, stage) => count + stage.roles.length, 0)
}

function budgetText(mode: ModeSpec | null, kind: 'default' | 'complex' | 'max'): string {
  const budget = mode?.budget
  if (budget === undefined) return '—'
  if (kind === 'max') return budget.max === undefined ? '—' : String(budget.max)
  const values = kind === 'default' ? budget.default : budget.complex
  return Array.isArray(values) ? values.join('–') : '—'
}

function verificationText(mode: ModeSpec | null): string | null {
  const value = mode?.verification
  if (value === undefined || value === '') return null
  if (value === 'required') return '强制独立验收 + 反方'
  if (value === 'recommended') return '建议独立验收'
  if (value === 'optional') return '验收可选'
  return value
}

function Badge({ children, tone = 'outline' }: { children: ReactNode; tone?: 'outline' | 'accent' }): ReactNode {
  const style: CSSProperties = tone === 'accent'
    ? {
        background: `color-mix(in srgb, ${COLORS.accent} 13%, transparent)`,
        color: COLORS.text,
        border: `1px solid ${COLORS.accent}`,
      }
    : { background: COLORS.surface, color: COLORS.text, border: `1px solid ${COLORS.line}` }
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '1px 7px',
      borderRadius: 999,
      fontSize: 11,
      lineHeight: 1.6,
      whiteSpace: 'nowrap',
      ...style,
    }}>
      {children}
    </span>
  )
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }): ReactNode {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 4 }}>
      <span style={{ fontSize: 11, fontWeight: 650, color: COLORS.faint, letterSpacing: '.02em' }}>{children}</span>
      {aside === undefined ? null : <span style={{ marginLeft: 'auto', fontSize: 10.5, color: COLORS.faint }}>{aside}</span>}
    </div>
  )
}

function ChipList({ items, tone = 'default' }: { items: readonly string[]; tone?: 'default' | 'gate' }): ReactNode {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {items.map((item) => (
        <span
          key={item}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '2px 6px',
            borderRadius: 6,
            border: `1px solid ${COLORS.line}`,
            background: COLORS.surface,
            fontSize: 11,
            lineHeight: 1.55,
            color: COLORS.text,
          }}
        >
          {tone === 'gate'
            ? <span aria-hidden="true" style={{ width: 5, height: 5, borderRadius: 999, background: COLORS.amber, flexShrink: 0 }} />
            : null}
          {item}
        </span>
      ))}
    </div>
  )
}

function BulletList({ items }: { items: readonly string[] }): ReactNode {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
      {items.map((item) => (
        <li key={item} style={{ display: 'flex', gap: 6, fontSize: 12, lineHeight: 1.5 }}>
          <span aria-hidden="true" style={{ color: COLORS.faint, flexShrink: 0 }}>·</span>
          <span style={{ wordBreak: 'break-word' }}>{item}</span>
        </li>
      ))}
    </ul>
  )
}

function Metric({ label, value, note }: { label: string; value: string; note: string }): ReactNode {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 1,
      padding: '6px 8px',
      border: `1px solid ${COLORS.line}`,
      borderRadius: 8,
      background: COLORS.surface,
      minWidth: 0,
    }}>
      <span style={{ fontSize: 10, color: COLORS.faint }}>{label}</span>
      <strong style={{ fontSize: 15, lineHeight: 1.35, fontWeight: 650 }}>{value}</strong>
      <span style={{ fontSize: 9.5, color: COLORS.faint, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note}</span>
    </div>
  )
}

function StageColumn({ stage }: { stage: StageSpec }): ReactNode {
  return (
    <div style={{
      flex: '1 0 98px',
      minWidth: 98,
      display: 'flex',
      flexDirection: 'column',
      gap: 4,
      padding: 7,
      border: `1px solid ${COLORS.line}`,
      borderRadius: 8,
      background: COLORS.surface,
    }}>
      <span style={{ fontSize: 10, color: COLORS.faint, fontWeight: 600 }}>{stage.name}</span>
      {stage.roles.map((role) => (
        <div
          key={role.name}
          style={{
            padding: '4px 6px',
            borderRadius: 6,
            border: `1px solid ${COLORS.line}`,
            background: COLORS.raised,
            fontSize: 11.5,
            lineHeight: 1.35,
            wordBreak: 'break-word',
          }}
        >
          {role.name}
        </div>
      ))}
    </div>
  )
}

function StageGraph({ direction }: { direction: DirectionSpec }): ReactNode {
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'stretch', overflowX: 'auto', paddingBottom: 2 }}>
      {direction.stages.map((stage, index) => (
        <Fragment key={stage.name}>
          {index === 0 ? null : (
            <span aria-hidden="true" style={{ alignSelf: 'center', color: COLORS.faint, fontSize: 12, flexShrink: 0 }}>→</span>
          )}
          <StageColumn stage={stage} />
        </Fragment>
      ))}
    </div>
  )
}

function SeatTable({ direction }: { direction: DirectionSpec }): ReactNode {
  const rows: Array<{ stage: string; role: RoleSpec }> = direction.stages.flatMap((stage) =>
    stage.roles.map((role) => ({ stage: stage.name, role })))
  const cell = (align: 'left' | 'right' = 'left'): CSSProperties => ({
    padding: '4px 6px 4px 0',
    borderTop: `1px solid ${COLORS.line}`,
    textAlign: align,
    verticalAlign: 'top',
    wordBreak: 'break-word',
  })
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, lineHeight: 1.45 }}>
      <thead>
        <tr style={{ color: COLORS.faint }}>
          <th scope="col" style={{ ...cell(), fontWeight: 550 }}>岗位</th>
          <th scope="col" style={{ ...cell(), fontWeight: 550 }}>模型</th>
          <th scope="col" style={{ ...cell(), fontWeight: 550 }}>强度</th>
          <th scope="col" style={{ ...cell(), fontWeight: 550 }}>写域</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ stage, role }) => (
          <tr key={`${stage}/${role.name}`}>
            <td style={{ ...cell(), color: COLORS.text }}>
              {role.name}
              <span style={{ display: 'block', fontSize: 9.5, color: COLORS.faint }}>{stage}</span>
            </td>
            <td style={{ ...cell(), color: COLORS.muted }}>{role.model}</td>
            <td style={{ ...cell(), color: COLORS.muted, fontFamily: MONO, fontSize: 10.5 }}>{role.effort}</td>
            <td style={{ ...cell(), color: COLORS.muted }}>{role.write}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DirectionHeader({ mode, preset, direction, updatedAt, source }: {
  mode: ModeSpec | null
  preset: string | null
  direction: DirectionSpec | null
  updatedAt?: string
  source?: string
}): ReactNode {
  const stamp = when(updatedAt)
  const sourceText = source === 'user' ? '用户选择' : source === 'tool' ? '主理人选择' : null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <Badge tone="accent">{mode?.name ?? preset ?? '未知模式'}</Badge>
        {direction == null ? null : <Badge>{direction.name}</Badge>}
        {stamp === null ? null : (
          <span style={{ marginLeft: 'auto', fontSize: 10.5, color: COLORS.faint, whiteSpace: 'nowrap' }}>
            {sourceText === null ? '' : `${sourceText} · `}{stamp}
          </span>
        )}
      </div>
      {direction == null ? null : (
        <>
          <div style={{ fontSize: 13, fontWeight: 650, lineHeight: 1.4 }}>{direction.formation}</div>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: COLORS.muted }}>{direction.description}</p>
        </>
      )}
    </div>
  )
}

function ErrorLine({ error, onRetry }: { error: string; onRetry?: () => void }): ReactNode {
  return (
    <div role="alert" style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '6px 8px',
      borderRadius: 8,
      border: `1px solid color-mix(in srgb, ${COLORS.red} 35%, ${COLORS.line})`,
      background: 'color-mix(in srgb, var(--dsw-alias-state-error-primary, #cf222e) 7%, transparent)',
      color: COLORS.red,
      fontSize: 11.5,
      lineHeight: 1.5,
    }}>
      <span style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>{error}</span>
      {onRetry === undefined ? null : (
        <button type="button" onClick={onRetry} style={ghostButton}>重试</button>
      )}
    </div>
  )
}

const ghostButton: CSSProperties = {
  flexShrink: 0,
  padding: '2px 8px',
  borderRadius: 6,
  border: `1px solid ${COLORS.lineStrong}`,
  background: COLORS.raised,
  color: COLORS.text,
  fontSize: 11,
  lineHeight: 1.6,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const openButton: CSSProperties = {
  padding: '3px 9px',
  borderRadius: 6,
  border: `1px solid ${COLORS.accent}`,
  background: COLORS.raised,
  color: COLORS.text,
  fontSize: 11,
  lineHeight: 1.6,
  cursor: 'pointer',
  fontFamily: 'inherit',
  fontWeight: 600,
}

function OpenButton({ onOpen }: { onOpen?: () => void }): ReactNode {
  if (onOpen === undefined) return null
  return (
    <button type="button" onClick={onOpen} style={openButton}>打开编队</button>
  )
}

function ReadySidebar({ snapshot, onRetry, hasRefreshError }: {
  snapshot: FormationSnapshot
  onRetry: () => void
  hasRefreshError: boolean
}): ReactNode {
  const mode = snapshot.mode
  const direction = snapshot.direction
  const preset = snapshot.preset
  const verification = verificationText(mode)
  const directions = Array.isArray(snapshot.directions) ? snapshot.directions : []
  if (!snapshot.swarm) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 650 }}>当前会话不是蜂群模式</div>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: COLORS.muted }}>
          {typeof preset === 'string' && preset !== ''
            ? `当前模式是「${mode?.name ?? preset}」。`
            : 'Host 没有读出当前会话的模式。'}
          只有以 swarm-lite / swarm / swarm-pro 创建的会话才应用蜂群编队；本面板不展示非蜂群会话的编队。
        </p>
        {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
      </div>
    )
  }
  if (direction == null) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <DirectionHeader mode={mode} preset={preset} direction={null} updatedAt={snapshot.updatedAt} source={snapshot.source} />
        <div>
          <p style={{ margin: '0 0 3px', fontSize: 12.5, fontWeight: 650 }}>尚未选择方向</p>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: COLORS.muted }}>
            主理人可调用 <code style={codeStyle}>swarm_form</code>，或输入 <code style={codeStyle}>/swarm direction &lt;id&gt;</code> 选择编队。
          </p>
        </div>
        {directions.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
          </div>
        ) : null}
        {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <DirectionHeader mode={mode} preset={preset} direction={direction} updatedAt={snapshot.updatedAt} source={snapshot.source} />
      {snapshot.note === undefined || snapshot.note === '' ? null : (
        <div style={{ fontSize: 11.5, color: COLORS.muted }}>备注：{snapshot.note}</div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        <Metric label="计划槽位" value={String(slotsOf(direction))} note="计划岗位" />
        <Metric label="模式预算" value={budgetText(mode, 'default')} note={`复杂 ${budgetText(mode, 'complex')}`} />
        <Metric label="上限" value={budgetText(mode, 'max')} note="提示词预算" />
      </div>
      {verification === null ? null : (
        <div style={{ fontSize: 11.5, color: COLORS.muted }}>模式验收：{verification}</div>
      )}

      <section>
        <SectionTitle>阵型</SectionTitle>
        <StageGraph direction={direction} />
      </section>

      <section>
        <SectionTitle>必须闸门</SectionTitle>
        <ChipList items={direction.gates} tone="gate" />
      </section>

      <section>
        <SectionTitle>交付物</SectionTitle>
        <BulletList items={direction.outputs} />
      </section>

      <section>
        <SectionTitle aside={direction.writePolicy}>写域</SectionTitle>
        <BulletList items={direction.writeScopes} />
      </section>

      <section>
        <SectionTitle>模型策略</SectionTitle>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: COLORS.muted }}>{direction.modelPolicy}</p>
      </section>

      <section>
        <SectionTitle aside="建议配置">席位</SectionTitle>
        <SeatTable direction={direction} />
      </section>

      {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
      <div style={{ paddingTop: 8, borderTop: `1px solid ${COLORS.line}`, fontSize: 10.5, lineHeight: 1.55, color: COLORS.faint }}>
        计划层视图：不列出子代理名字与运行状态，实时成员请看官方「子智能体」分栏。
        方向只影响后续模型步骤；切换方向不会取消或重启已有子代理。
      </div>
    </div>
  )
}

function ReadyAside({ snapshot, onRetry, openSidebar, hasRefreshError }: {
  snapshot: FormationSnapshot
  onRetry: () => void
  openSidebar?: () => void
  hasRefreshError: boolean
}): ReactNode {
  const direction = snapshot.direction
  const mode = snapshot.mode
  const verification = verificationText(mode)
  const directions = Array.isArray(snapshot.directions) ? snapshot.directions : []
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, lineHeight: 1.5, color: COLORS.text }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        <Badge tone="accent">{mode?.name ?? snapshot.preset ?? '未知模式'}</Badge>
        {direction == null ? null : <Badge>{direction.name}</Badge>}
        <span style={{ marginLeft: 'auto' }}><OpenButton onOpen={openSidebar} /></span>
      </div>
      {direction == null ? (
        <>
          <p style={{ margin: 0 }}>尚未选择方向。</p>
          <p style={{ margin: 0, fontSize: 11.5, color: COLORS.muted }}>
            用 <code style={codeStyle}>/swarm direction &lt;id&gt;</code> 选择，或让主理人调用 <code style={codeStyle}>swarm_form</code>。
          </p>
          {directions.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div style={{ fontWeight: 650 }}>{direction.formation}</div>
          <div style={{ fontSize: 11.5, color: COLORS.muted }}>
            计划槽位 {slotsOf(direction)} · 模式预算 {budgetText(mode, 'default')} · 上限 {budgetText(mode, 'max')}
          </div>
          <div style={{ fontSize: 11.5, color: COLORS.muted }}>
            关键闸门：{direction.gates.join('、')}
          </div>
        </>
      )}
      {verification === null ? null : (
        <div style={{ fontSize: 11.5, color: COLORS.muted }}>验收：{verification}</div>
      )}
      {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
    </div>
  )
}

function LoadingLine(): ReactNode {
  return <div role="status" style={{ fontSize: 12, color: COLORS.faint }}>正在读取蜂群编队…</div>
}

const codeStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: '0.92em',
  padding: '1px 4px',
  borderRadius: 4,
  border: `1px solid ${COLORS.line}`,
  background: COLORS.surface,
  whiteSpace: 'nowrap',
}

/**
 * Render either the sidebar view or the compact Session-panel summary.
 * @param props - slot-provided session id and Host read plus the surface variant.
 * @returns the panel, or null in the aside when the conversation is not a swarm session.
 */
export function FormationPanel(props: FormationPanelProps): ReactNode {
  const { sessionId, variant = 'sidebar', openSidebar, presentation, dismissOverlay } = props
  const formationRef = useRef(props.formation)
  formationRef.current = props.formation

  const [state, setState] = useState<ViewState>({ phase: 'idle', sessionId: '' })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = typeof sessionId === 'string' ? sessionId.trim() : ''
    if (id === '') {
      setState({ phase: 'idle', sessionId: '' })
      return
    }
    let cancelled = false
    let sequence = 0
    const load = async (initial: boolean): Promise<void> => {
      const mine = ++sequence
      if (initial) {
        setState((previous) => previous.sessionId === id && previous.snapshot !== undefined
          ? { ...previous, phase: 'ready', error: undefined }
          : { phase: 'loading', sessionId: id })
      }
      const outcome = await formationRef.current(id)
      if (cancelled || mine !== sequence) return
      if (outcome.ok) {
        setState({ phase: 'ready', sessionId: id, snapshot: outcome.snapshot })
        return
      }
      setState((previous) => previous.sessionId === id && previous.snapshot !== undefined
        ? { phase: 'ready', sessionId: id, snapshot: previous.snapshot, error: outcome.error }
        : { phase: 'error', sessionId: id, error: outcome.error })
    }
    void load(true)
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void load(false)
    }, POLL_MS)
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void load(false)
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      clearInterval(timer)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [sessionId, tick])

  const id = typeof sessionId === 'string' ? sessionId.trim() : ''
  const view: ViewState = state.sessionId === id ? state : { phase: id === '' ? 'idle' : 'loading', sessionId: id }
  const retry = (): void => { setTick((value) => value + 1) }
  const openFull = (): void => {
    if (openSidebar === undefined) return
    openSidebar()
    if (presentation === 'overlay') dismissOverlay?.()
  }
  const wrapper: CSSProperties = variant === 'aside'
    ? { display: 'flex', flexDirection: 'column', gap: 4 }
    : { display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 14px 18px', color: COLORS.text, fontSize: 12.5, lineHeight: 1.5, minWidth: 0 }

  if (variant === 'aside') {
    // The summary has no loading/empty-state footprint: stay out of the panel until
    // there is something to say, and never show for a non-swarm conversation.
    if (view.phase === 'idle' || view.phase === 'loading') return null
    if (view.phase === 'ready' && view.snapshot !== undefined && !view.snapshot.swarm) return null
  }

  return (
    <div style={wrapper}>
      {view.phase === 'idle' ? (
        <p style={{ margin: 0, fontSize: 12, color: COLORS.faint }}>未选择会话。</p>
      ) : null}
      {view.phase === 'loading' ? <LoadingLine /> : null}
      {view.phase === 'error' ? (
        <ErrorLine error={`读取编队失败：${view.error ?? '未知错误'}`} onRetry={retry} />
      ) : null}
      {view.phase === 'ready' && view.snapshot !== undefined ? (
        variant === 'aside'
          ? (
            <ReadyAside
              snapshot={view.snapshot}
              onRetry={retry}
              openSidebar={openSidebar === undefined ? undefined : openFull}
              hasRefreshError={view.error !== undefined}
            />
          )
          : (
            <ReadySidebar
              snapshot={view.snapshot}
              onRetry={retry}
              hasRefreshError={view.error !== undefined}
            />
          )
      ) : null}
    </div>
  )
}
