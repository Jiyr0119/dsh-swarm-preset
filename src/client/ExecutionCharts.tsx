/**
 * Execution-layer charts: Host capacity row, seat-binding dot matrix, per-seat
 * execution cards, the dispatch timeline and the compact summary's mini execution row.
 *
 * All inputs come from the read-only runtime aggregate; only seats matched by both
 * `seatId` and `agentId` are rendered. Missing projection fields show `—` (never 0),
 * states are limited to 运行中 / 未运行 / 状态未知, and the timeline never fabricates an
 * end from the current clock. Every visual has a text equivalent / aria-label and no
 * text is smaller than 11px.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/ExecutionCharts
 */
import type { CSSProperties, ReactNode } from 'react'
import type { DirectionSpec, SeatAssignment, SeatRuntime } from '../shared'
import { COLORS, MIN_FONT_SIZE, MONO } from './tokens'
import { sourceLabel } from './planModel'
import {
  actualModelText,
  capacityModel,
  formatClock,
  miniExecModel,
  recentActivityOf,
  seatCountsText,
  seatDotsModel,
  seatStateOf,
  timelineModel,
  tokenBarModel,
  tokenMax,
  type RuntimeView,
  type SeatExecution,
  type TimelineRow,
} from './executionModel'

const FONT = MIN_FONT_SIZE

// ---------------------------------------------------------------------------
// Capacity row
// ---------------------------------------------------------------------------

/** Host concurrency capacity: running/limit bar + `2/8` + running indicator. */
export function CapacityRow({ view }: { view: RuntimeView }): ReactNode {
  const model = capacityModel(view)
  return (
    <div
      data-chart="capacity-row"
      data-unavailable={model.unavailable ? 'true' : 'false'}
      role="group"
      aria-label={model.ariaLabel}
      style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}
    >
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 8px',
        minWidth: 0,
        fontSize: 11.5,
        lineHeight: 1.5,
        color: COLORS.muted,
      }}>
        <span style={{ fontWeight: 600, color: COLORS.text }}>Host 并发容量</span>
        {' '}
        {model.showBar ? (
          <span
            aria-hidden="true"
            data-capacity-bar="true"
            style={{
              position: 'relative',
              flex: '1 1 70px',
              minWidth: 48,
              maxWidth: 180,
              height: 8,
              borderRadius: 999,
              background: COLORS.raised,
              border: `1px solid ${COLORS.line}`,
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}
          >
            <span style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${model.percent}%`,
              borderRadius: 999,
              background: COLORS.accent,
            }} />
          </span>
        ) : null}
        {' '}
        <strong data-capacity-value="true" style={{
          fontFamily: MONO,
          fontSize: 12,
          fontWeight: 700,
          color: COLORS.text,
          fontVariantNumeric: 'tabular-nums',
        }}>{model.text}</strong>
        {' '}
        <span data-running-indicator="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: model.dot === 'green' ? COLORS.text : COLORS.muted }}>
          <span
            aria-hidden="true"
            data-running-dot={model.dot}
            style={{
              width: 8,
              height: 8,
              borderRadius: 999,
              flexShrink: 0,
              background: model.dot === 'green' ? COLORS.green : COLORS.lineStrong,
            }}
          />
          <span>{model.runningText}</span>
        </span>
      </div>
      {model.note === null ? null : (
        <p data-note="agents-unavailable" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          {model.note}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Seat-binding dot matrix
// ---------------------------------------------------------------------------

/** Planned seats in order: solid accent = bound, hollow = unbound. Unavailable → `—`. */
export function SeatDotsRow({ direction, assignments, unavailable }: {
  readonly direction: DirectionSpec
  readonly assignments: readonly SeatAssignment[]
  readonly unavailable: boolean
}): ReactNode {
  const model = seatDotsModel(direction, assignments, unavailable)
  return (
    <div data-chart="seat-dots" style={{
      display: 'flex',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: '4px 8px',
      minWidth: 0,
      fontSize: 11.5,
      lineHeight: 1.5,
      color: COLORS.muted,
    }}>
      <span style={{ fontWeight: 600, color: COLORS.text }}>归位</span>
      {' '}
      {model.dots.length === 0 ? (
        <span role="img" aria-label={model.ariaLabel} title={model.ariaLabel} style={{ color: COLORS.muted }}>—</span>
      ) : (
        <span
          role="img"
          aria-label={model.ariaLabel}
          title={model.ariaLabel}
          style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, minWidth: 0 }}
        >
          {model.dots.map((dot) => (
            <span
              key={dot.seatId}
              aria-hidden="true"
              data-seat-dot={dot.seatId}
              data-bound={dot.bound ? 'true' : 'false'}
              style={{
                width: 10,
                height: 10,
                borderRadius: 999,
                flexShrink: 0,
                boxSizing: 'border-box',
                background: dot.bound ? COLORS.accent : COLORS.raised,
                border: dot.bound ? `1px solid ${COLORS.accent}` : `1.5px solid ${COLORS.lineStrong}`,
              }}
            />
          ))}
        </span>
      )}
      {' '}
      <strong data-seat-dots-value="true" style={{
        fontFamily: MONO,
        fontSize: 12,
        fontWeight: 700,
        color: COLORS.text,
        fontVariantNumeric: 'tabular-nums',
      }}>{model.text}</strong>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Seat execution cards
// ---------------------------------------------------------------------------

function SeatCard({ execution, maxTokens }: {
  readonly execution: SeatExecution
  readonly maxTokens: number | null
}): ReactNode {
  const { role, assignment, runtime, seatId } = execution
  const state = seatStateOf(runtime)
  const tokens = tokenBarModel(runtime, maxTokens, seatId)
  const activity = recentActivityOf(runtime)
  const counts = seatCountsText(runtime)
  const model = actualModelText(runtime)
  const agentName = assignment.agentName === '' ? runtime.agentName : assignment.agentName
  const stateColor = state.key === 'running' ? COLORS.textGreen : COLORS.muted
  const dotStyle: CSSProperties = state.shape === 'solid'
    ? { background: COLORS.green, border: `1px solid ${COLORS.green}` }
    : state.shape === 'ring'
      ? { background: COLORS.raised, border: `2px solid ${COLORS.lineStrong}` }
      : { background: COLORS.raised, border: `1.5px dashed ${COLORS.muted}` }
  const cardLabel = `${role.name} 执行卡：${state.label}，${agentName === '' ? '已归位' : `已归位 · ${agentName}`}，${counts}，${activity.text}，当前/下一模型 ${model}`
  return (
    <div
      data-chart="seat-card"
      data-seat={seatId}
      data-state={state.key}
      role="group"
      aria-label={cardLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        minWidth: 0,
        padding: '8px 9px',
        border: `1px solid ${COLORS.line}`,
        borderRadius: 9,
        background: COLORS.raised,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: '4px 6px', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <span aria-hidden="true" data-state-shape={state.shape} style={{ width: 10, height: 10, borderRadius: 999, flexShrink: 0, boxSizing: 'border-box', ...dotStyle }} />
          <span style={{ fontSize: 11.5, fontWeight: 650, lineHeight: 1.45, color: stateColor }}>{state.label}</span>
        </span>
        {' '}
        <span style={{ fontSize: 12.5, fontWeight: 650, lineHeight: 1.4, color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{role.name}</span>
        {' '}
        <span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: FONT, lineHeight: 1.6, color: COLORS.muted, wordBreak: 'break-all' }}>{seatId}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 6px', minWidth: 0, fontSize: 11.5, lineHeight: 1.45 }}>
        <span style={{ color: COLORS.textAccent, fontWeight: 650, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {agentName === '' ? '已归位' : `已归位 · ${agentName}`}
        </span>
        {' '}
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '0 5px',
          borderRadius: 5,
          border: `1px solid ${COLORS.line}`,
          background: COLORS.surface,
          fontSize: FONT,
          color: COLORS.muted,
          whiteSpace: 'nowrap',
        }}>{sourceLabel(assignment.source)}</span>
        {runtime.inherited === true ? (
          <>
            {' '}
            <span
            data-badge="inherited"
            aria-label="继承上下文：token、回合与步数含继承历史"
            title="继承上下文：token、回合与步数含继承历史"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0 5px',
              borderRadius: 5,
              border: `1px solid ${COLORS.line}`,
              background: COLORS.surface,
              fontSize: FONT,
              color: COLORS.muted,
              whiteSpace: 'nowrap',
            }}
            >继承上下文</span>
          </>
        ) : null}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 8px', minWidth: 0 }}>
        <span style={{ fontSize: FONT, lineHeight: 1.5, color: COLORS.muted, flexShrink: 0 }}>Token{runtime.inherited === true ? '（含继承）' : ''}</span>
        {' '}
        <span
          role="img"
          aria-label={tokens.ariaLabel}
          title={tokens.ariaLabel}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flex: '1 1 100px', minWidth: 0 }}
        >
          {tokens.exact === null ? null : (
            <span
              aria-hidden="true"
              data-token-bar="true"
              style={{
                position: 'relative',
                flex: '1 1 60px',
                minWidth: 40,
                maxWidth: 180,
                height: 7,
                borderRadius: 999,
                background: COLORS.surface,
                border: `1px solid ${COLORS.line}`,
                overflow: 'hidden',
                boxSizing: 'border-box',
              }}
            >
              <span style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: `${tokens.percent}%`,
                borderRadius: 999,
                background: COLORS.accent,
              }} />
            </span>
          )}
          <strong data-token-value="true" style={{
            fontFamily: MONO,
            fontSize: 11.5,
            fontWeight: 700,
            color: tokens.exact === null ? COLORS.muted : COLORS.text,
            fontVariantNumeric: 'tabular-nums',
            flexShrink: 0,
          }}>{tokens.text}</strong>
        </span>
        {' '}
        <span style={{ fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted }} data-counts="true">{counts}{runtime.inherited === true ? '（含继承）' : ''}</span>
        {' '}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '3px 10px', minWidth: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted }}>
        <span data-activity={activity.kind} data-activity-at={activity.at ?? ''}>{activity.text}</span>
        {' '}
        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, minWidth: 0 }}>
          <span style={{ flexShrink: 0 }}>当前/下一模型</span>
          {' '}
          <span style={{
            color: model === '—' ? COLORS.muted : COLORS.text,
            fontFamily: MONO,
            fontSize: FONT,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}>{model}</span>
        </span>
      </div>
    </div>
  )
}

/** Per-seat execution cards for matched seats, in current-direction role order. */
export function SeatRuntimeCards({ executions }: { executions: readonly SeatExecution[] }): ReactNode {
  if (executions.length === 0) return null
  const maxTokens = tokenMax(executions)
  return (
    <div data-chart="seat-cards" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: 12, fontWeight: 650, lineHeight: 1.4, color: COLORS.text }}>席位执行</h4>
        <span style={{ fontSize: FONT, lineHeight: 1.5, color: COLORS.muted }}>仅已归位席位 · 只读</span>
      </div>
      {executions.map((execution) => (
        <SeatCard key={execution.seatId} execution={execution} maxTokens={maxTokens} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Dispatch timeline
// ---------------------------------------------------------------------------

function TimelineRowView({ row }: { row: TimelineRow }): ReactNode {
  const barBackground = row.kind === 'running'
    ? `color-mix(in srgb, ${COLORS.green} 55%, ${COLORS.raised})`
    : `color-mix(in srgb, ${COLORS.accent} 55%, ${COLORS.raised})`
  return (
    <div
      data-chart="timeline-row"
      data-seat={row.seatId}
      data-kind={row.kind}
      role="img"
      aria-label={row.ariaLabel}
      title={row.ariaLabel}
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(64px, 96px) minmax(0, 1fr)',
        columnGap: 8,
        rowGap: 2,
        alignItems: 'center',
        minWidth: 0,
        fontSize: 11.5,
        lineHeight: 1.45,
      }}
    >
      <span style={{
        gridRow: '1 / span 2',
        minWidth: 0,
        color: COLORS.text,
        fontWeight: 600,
        wordBreak: 'break-word',
        overflowWrap: 'anywhere',
      }}>{row.roleName}</span>
      <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', height: 18, minWidth: 0, padding: '0 5px', boxSizing: 'border-box', overflow: 'hidden' }}>
        <span style={{ position: 'relative', flex: '1 1 0%', height: 18, minWidth: 0 }}>
          <span style={{ position: 'absolute', left: 0, right: 0, top: 8, height: 2, borderRadius: 2, background: COLORS.line }} />
          {row.kind === 'start' ? null : (
            <span
              data-timeline-bar="true"
              style={{
                position: 'absolute',
                left: `${row.startPercent}%`,
                width: `${Math.max(row.endPercent - row.startPercent, 0)}%`,
                top: 7,
                height: 4,
                borderRadius: 2,
                background: barBackground,
              }}
            />
          )}
          <span
            data-timeline-start="true"
            style={{
              position: 'absolute',
              left: `calc(${row.startPercent}% - 4px)`,
              top: 4,
              width: 8,
              height: 8,
              borderRadius: 999,
              boxSizing: 'border-box',
              background: COLORS.raised,
              border: `1.5px solid ${COLORS.accent}`,
            }}
          />
          {row.kind === 'running' ? (
            <span
              data-timeline-end="running"
              style={{
                position: 'absolute',
                left: `calc(${row.endPercent}% - 5px)`,
                top: 3,
                width: 10,
                height: 10,
                borderRadius: 999,
                boxSizing: 'border-box',
                background: COLORS.green,
                border: `2px solid ${COLORS.raised}`,
              }}
            />
          ) : null}
          {row.kind === 'ended' ? (
            <span
              data-timeline-end="ended"
              style={{
                position: 'absolute',
                left: `calc(${row.endPercent}% - 4px)`,
                top: 4,
                width: 8,
                height: 8,
                borderRadius: 2,
                boxSizing: 'border-box',
                background: COLORS.lineStrong,
                border: `1px solid ${COLORS.text}`,
                transform: 'rotate(45deg)',
              }}
            />
          ) : null}
        </span>
      </span>
      <span style={{ gridColumn: 2, minWidth: 0, fontSize: FONT, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {row.text}
      </span>
    </div>
  )
}

/**
 * Per-seat timeline. Only rendered when the seat projection exists and at least one
 * seat is matched; missing observed/created times show a note instead of bars.
 */
export function DispatchTimeline({ direction, assignments, seatRuntime, observedAt }: {
  readonly direction: DirectionSpec
  readonly assignments: readonly SeatAssignment[]
  readonly seatRuntime: readonly SeatRuntime[] | null
  readonly observedAt: string | null
}): ReactNode {
  const model = timelineModel(direction, assignments, seatRuntime, observedAt)
  return (
    <div data-chart="dispatch-timeline" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: 12, fontWeight: 650, lineHeight: 1.4, color: COLORS.text }}>派员时间线</h4>
        <span style={{ fontSize: FONT, lineHeight: 1.5, color: COLORS.muted }}>起点 → 终点（只读）</span>
      </div>
      {model.rows.map((row) => <TimelineRowView key={row.seatId} row={row} />)}
      {model.notes.map((note) => (
        <p key={note} data-note="timeline" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          {note}
        </p>
      ))}
      <p data-caption="timeline" style={{ margin: 0, fontSize: FONT, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {model.caption}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Compact summary mini execution row
// ---------------------------------------------------------------------------

/**
 * One compact row in the aside: 并发 bar + `2/8` + running dot, 归位 dots + `2/5`,
 * optional `· 部分`. Hidden for unavailable catalogs; never lists names, tokens,
 * steps or a timeline.
 */
export function MiniExecRow({ view, direction }: {
  readonly view: RuntimeView
  readonly direction: DirectionSpec
}): ReactNode {
  const model = miniExecModel(view, direction)
  if (!model.visible) return null
  return (
    <div
      data-chart="exec-mini"
      role="group"
      aria-label={model.ariaLabel}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 10px',
        minWidth: 0,
        fontSize: FONT,
        lineHeight: 1.55,
        color: COLORS.muted,
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        <span>并发</span>
        {' '}
        {model.capacityBar ? (
          <span
            aria-hidden="true"
            data-mini-capacity-bar="true"
            style={{
              position: 'relative',
              width: 44,
              height: 6,
              flexShrink: 0,
              borderRadius: 999,
              background: COLORS.surface,
              border: `1px solid ${COLORS.line}`,
              overflow: 'hidden',
              boxSizing: 'border-box',
            }}
          >
            <span style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${model.capacityPercent}%`,
              background: COLORS.accent,
            }} />
          </span>
        ) : null}
        {' '}
        <strong data-mini-capacity="true" style={{
          fontFamily: MONO,
          fontSize: 11.5,
          fontWeight: 700,
          color: COLORS.text,
          fontVariantNumeric: 'tabular-nums',
        }}>{model.capacityText}</strong>
        {' '}
        <span
          aria-hidden="true"
          data-mini-running-dot={model.runningDot}
          title={model.runningCount === null ? '运行中未知' : `运行中 ${model.runningCount}`}
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            flexShrink: 0,
            background: model.runningDot === 'green' ? COLORS.green : COLORS.lineStrong,
          }}
        />
        {model.runningCount === null ? null : (
          <>
            {' '}
            <span data-mini-running-text="true" style={{ fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted }}>运行中 {model.runningCount}</span>
          </>
        )}
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
        <span>归位</span>
        {' '}
        {model.dots.length > 0 ? (
          <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {model.dots.map((dot) => (
              <span
                key={dot.seatId}
                data-mini-seat-dot={dot.seatId}
                data-bound={dot.bound ? 'true' : 'false'}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 999,
                  boxSizing: 'border-box',
                  background: dot.bound ? COLORS.accent : COLORS.raised,
                  border: dot.bound ? `1px solid ${COLORS.accent}` : `1px solid ${COLORS.lineStrong}`,
                }}
              />
            ))}
          </span>
        ) : null}
        {' '}
        <strong data-mini-dots="true" style={{
          fontFamily: MONO,
          fontSize: 11.5,
          fontWeight: 700,
          color: COLORS.text,
          fontVariantNumeric: 'tabular-nums',
        }}>{model.dotsText}</strong>
      </span>
      {model.partial ? <span data-mini-partial="true">· 部分</span> : null}
    </div>
  )
}

/** Re-exported so tests can format expected clock labels with the same locale rules. */
export { formatClock }
