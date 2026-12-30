/**
 * The Swarm Formation surfaces: a full right-sidebar view and a compact summary in the
 * floating Session panel.
 *
 * Scope:
 * - The sidebar renders the *plan* layer (mode, direction, stages, KPI strip, plan vs.
 *   budget ruler, seat matrix, constraint gates, write scopes and delivery) as text
 *   plus charts (SVG stage flow, R/W and model composition bars, budget ruler,
 *   constraint overview / gate rail / verification meter).
 * - The sidebar also renders a light, read-only *execution* layer: aggregate counts,
 *   Host capacity, a seat-binding dot matrix, per-seat execution cards and a dispatch
 *   timeline, plus the compact summary's mini execution row. Only seats explicitly
 *   bound to a planned seat (matched by seatId and agentId) are ever named; unmatched
 *   or unbound agent names are never listed. Live membership and run-state control
 *   stay in the platform's own 子智能体 section / dsh-context.
 * - Missing or stale data is shown as — with a reason; nothing is fabricated, no 0 is
 *   shown for an unavailable catalog, and no progress/completion is derived.
 * - Non-swarm conversations are reported as such in the sidebar and render nothing in
 *   the floating summary.
 *
 * The component is stateless about the Host: all reads go through the injected
 * `formation()` callback (the Remote mount lives in `client/index.tsx`), and polling is
 * suspended while the document is hidden.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/panel
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type {
  DirectionSpec,
  FormationSnapshot,
  ModeSpec,
  RoleSpec,
  SeatAssignment,
} from '../shared'
import type { FormationOutcome } from './remote'
import { COLORS, MONO } from './tokens'
import {
  accessCounts,
  accessOf,
  budgetExplanation,
  budgetHint,
  budgetRulerModel,
  budgetText,
  clamp01,
  effortLevel,
  pad2,
  parallelWidth,
  plannedSeats,
  seatIdOf,
  slotsOf,
  stageAccessSummary,
  stageHasWrite,
  verificationShort,
  verificationText,
  type AccessKind,
} from './planModel'
import {
  AccessMixChart,
  BudgetRulerChart,
  ConstraintOverview,
  GateRail,
  ModelMixChart,
  StageFlow,
  VerificationMeter,
} from './PlanCharts'
import {
  boundAssignmentsBySeat,
  capacityModel,
  hasProjectionGap,
  resolveSeatExecutions,
  runtimeOf,
  type RuntimeView,
} from './executionModel'
import {
  CapacityRow,
  DispatchTimeline,
  MiniExecRow,
  SeatDotsRow,
  SeatRuntimeCards,
} from './ExecutionCharts'

// Re-exported for chart tests and consumers that import everything from the panel module.
export { StageFlow } from './PlanCharts'
export { stageFlowLayout, wrapSvgText } from './planModel'
export { formatClock, formatTokens, timelineModel } from './executionModel'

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

function sourceTextOf(source: FormationSnapshot['source']): string | null {
  return source === 'user' ? '用户选择' : source === 'tool' ? '主理人选择' : null
}

function accessChipStyle(kind: AccessKind, extra?: CSSProperties): CSSProperties {
  const tone: CSSProperties = kind === 'write'
    ? {
        background: `color-mix(in srgb, ${COLORS.accent} 10%, transparent)`,
        border: `1px solid ${COLORS.accent}`,
        color: COLORS.text,
      }
    : kind === 'read'
      ? {
          background: COLORS.raised,
          border: `1px dashed ${COLORS.lineStrong}`,
          color: COLORS.muted,
        }
      : {
          background: COLORS.surface,
          border: `1px dotted ${COLORS.lineStrong}`,
          color: COLORS.muted,
        }
  return {
    display: 'inline-block',
    maxWidth: '100%',
    padding: '1px 5px',
    borderRadius: 5,
    fontFamily: MONO,
    fontSize: 11.5,
    fontWeight: 650,
    lineHeight: 1.5,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
    boxSizing: 'border-box',
    ...tone,
    ...extra,
  }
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
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 5, minWidth: 0, flexWrap: 'wrap' }}>
      <h3 style={{ margin: 0, fontSize: 12, fontWeight: 650, color: COLORS.text, letterSpacing: '.01em', lineHeight: 1.4 }}>{children}</h3>
      {aside === undefined ? null : <span style={{ marginLeft: 'auto', fontSize: 11, color: COLORS.faint, lineHeight: 1.45 }}>{aside}</span>}
    </div>
  )
}

interface KpiItem {
  readonly label: string
  readonly value: string
  readonly note: string
}

function KpiStrip({
  label,
  items,
  style,
}: {
  label: string
  items: readonly KpiItem[]
  style?: CSSProperties
}): ReactNode {
  return (
    <div
      role="list"
      aria-label={label}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))',
        gap: 6,
        minWidth: 0,
        ...style,
      }}
    >
      {items.map((item) => (
        <div
          key={item.label}
          role="listitem"
          aria-label={`${item.label}：${item.value}；${item.note}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            minWidth: 0,
            padding: '7px 6px 7px',
            border: `1px solid ${COLORS.line}`,
            borderRadius: 9,
            background: COLORS.surface,
          }}
        >
          <span style={{ fontSize: 11.5, lineHeight: 1.4, color: COLORS.muted }}>{item.label}</span>
          <strong style={{
            fontSize: 19,
            lineHeight: 1.15,
            fontWeight: 700,
            color: COLORS.text,
            fontVariantNumeric: 'tabular-nums',
            wordBreak: 'break-word',
          }}>{item.value}</strong>
          <span style={{ fontSize: 11, lineHeight: 1.35, color: COLORS.faint, wordBreak: 'break-word' }}>{item.note}</span>
        </div>
      ))}
    </div>
  )
}

function BulletList({ items }: { items: readonly string[] }): ReactNode {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      {items.map((item) => (
        <li key={item} style={{ display: 'flex', gap: 6, fontSize: 12, lineHeight: 1.5, minWidth: 0 }}>
          <span aria-hidden="true" style={{ color: COLORS.faint, flexShrink: 0 }}>·</span>
          <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{item}</span>
        </li>
      ))}
    </ul>
  )
}

/** Numbered delivery list (`01`, `02`, ...) keeping each output text intact. */
function NumberedOutputList({ items }: { items: readonly string[] }): ReactNode {
  return (
    <ol
      aria-label="交付物清单"
      style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}
    >
      {items.map((item, index) => (
        <li key={item} style={{ display: 'flex', gap: 6, fontSize: 12, lineHeight: 1.5, minWidth: 0 }}>
          <span style={{
            flexShrink: 0,
            fontFamily: MONO,
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 1.7,
            color: COLORS.accent,
          }}>{pad2(index + 1)}</span>
          <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{item}</span>
        </li>
      ))}
    </ol>
  )
}

function ConstraintCard({ title, meta, aside, card, children }: {
  title: string
  meta?: string
  aside?: string
  card?: string
  children: ReactNode
}): ReactNode {
  return (
    <div data-card={card} style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 5,
      minWidth: 0,
      padding: '8px 9px 9px',
      border: `1px solid ${COLORS.line}`,
      borderRadius: 9,
      background: COLORS.surface,
      boxSizing: 'border-box',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 12, fontWeight: 650, color: COLORS.text, lineHeight: 1.4 }}>{title}</h3>
          {aside === undefined ? null : (
            <span style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 600, lineHeight: 1.45, color: COLORS.muted, whiteSpace: 'nowrap' }}>{aside}</span>
          )}
        </div>
        {meta === undefined ? null : (
          <span style={{ fontSize: 11, lineHeight: 1.45, color: COLORS.faint, wordBreak: 'break-word' }}>{meta}</span>
        )}
      </div>
      {children}
    </div>
  )
}

function BudgetNote({ direction, mode, preset }: {
  direction: DirectionSpec
  mode: ModeSpec | null
  preset: string | null
}): ReactNode {
  const lines = budgetExplanation(direction, mode, preset)
  return (
    <div
      aria-label="预算口径说明"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        padding: '7px 9px',
        border: `1px solid ${COLORS.line}`,
        borderRadius: 9,
        background: COLORS.surface,
        minWidth: 0,
      }}
    >
      {lines.map((line, index) => (
        <p
          key={line}
          style={{
            margin: 0,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: index === 0 ? COLORS.muted : COLORS.text,
            borderLeft: index === 0 ? undefined : `2px solid ${COLORS.accent}`,
            paddingLeft: index === 0 ? undefined : 6,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}
        >
          {line}
        </p>
      ))}
    </div>
  )
}

function StrengthBar({ effort }: { effort: string }): ReactNode {
  const level = effortLevel(effort)
  const label = `强度条：${effort}（${level}/3）`
  return (
    <span
      role="img"
      aria-label={label}
      title={`思考强度 ${effort}（${level}/3）`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 2, marginTop: 3 }}
    >
      {[1, 2, 3].map((step) => (
        <span
          key={step}
          aria-hidden="true"
          style={{
            width: 5,
            height: 7,
            borderRadius: 2,
            background: step <= level ? COLORS.accent : COLORS.line,
          }}
        />
      ))}
    </span>
  )
}

function SeatTable({ direction }: { direction: DirectionSpec }): ReactNode {
  const rows: Array<{ stage: string; role: RoleSpec }> = direction.stages.flatMap((stage) =>
    stage.roles.map((role) => ({ stage: stage.name, role })))
  const cell = (align: 'left' | 'right' = 'left'): CSSProperties => ({
    padding: '5px 6px 5px 0',
    borderTop: `1px solid ${COLORS.line}`,
    textAlign: align,
    verticalAlign: 'top',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
  })
  return (
    <table
      aria-label="席位配置（建议）"
      style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', fontSize: 12, lineHeight: 1.45 }}
    >
      <colgroup>
        <col style={{ width: '31%' }} />
        <col style={{ width: '17%' }} />
        <col style={{ width: '20%' }} />
        <col style={{ width: '32%' }} />
      </colgroup>
      <thead>
        <tr style={{ color: COLORS.muted }}>
          <th scope="col" style={{ ...cell(), fontWeight: 600 }}>岗位</th>
          <th scope="col" style={{ ...cell(), fontWeight: 600 }}>模型</th>
          <th scope="col" style={{ ...cell(), fontWeight: 600 }}>强度</th>
          <th scope="col" style={{ ...cell(), fontWeight: 600 }}>写域</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ stage, role }) => {
          const access = accessOf(role.write)
          return (
            <tr key={`${stage}/${role.name}`}>
              <th scope="row" style={{ ...cell(), color: COLORS.text, fontWeight: 600 }}>
                {role.name}
                <span style={{ display: 'block', fontSize: 11, fontWeight: 400, color: COLORS.faint, marginTop: 1 }}>{stage}</span>
              </th>
              <td style={{ ...cell(), color: COLORS.muted }}>
                {role.model}
                {seatIdOf(role) === undefined ? null : (
                  <span style={{ display: 'block', fontFamily: MONO, fontSize: 11, color: COLORS.muted, marginTop: 1, wordBreak: 'break-all' }}>
                    {seatIdOf(role)}
                  </span>
                )}
              </td>
              <td style={{ ...cell(), color: COLORS.muted }}>
                <span style={{ fontFamily: MONO, fontSize: 11.5 }}>{role.effort}</span>
                <StrengthBar effort={role.effort} />
              </td>
              <td data-access={access.kind} style={{ ...cell(), color: COLORS.muted }}>
                <span style={accessChipStyle(access.kind)}>{access.text}</span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function RuntimeSection({ runtime, direction }: {
  runtime: RuntimeView
  direction: DirectionSpec
}): ReactNode {
  if (!runtime.present) return null
  const unavailable = runtime.catalog === 'unavailable'
  const partial = runtime.catalog === 'partial'
  const seatTotal = plannedSeats(direction).length
  const bound = boundAssignmentsBySeat(direction, runtime.assignments)
  // An unavailable catalog must never read as "0 subagents": show —, not a number.
  const dispatched = unavailable ? '—' : (runtime.dispatched === null ? '—' : String(runtime.dispatched))
  const running = unavailable ? '—' : (runtime.running === null ? '—' : String(runtime.running))
  const capacityText = unavailable ? '—' : capacityModel(runtime).text
  const boundText = unavailable || seatTotal === 0 ? '—' : `${bound.size}/${seatTotal}`
  const observed = when(runtime.observedAt ?? undefined)
  const hasSeatRuntime = runtime.seatRuntime !== null && !unavailable
  const executions = hasSeatRuntime
    ? resolveSeatExecutions(direction, runtime.assignments, runtime.seatRuntime)
    : []
  const showEmpty = hasSeatRuntime && executions.length === 0
  const showCards = executions.length > 0
  const projectionGap = showCards && executions.some((execution) => hasProjectionGap(execution.runtime))
  return (
    <section
      aria-label="执行态（只读聚合）"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
        padding: '8px 9px 9px',
        border: `1px solid ${COLORS.line}`,
        borderRadius: 9,
        background: COLORS.surface,
        boxSizing: 'border-box',
      }}
    >
      <SectionTitle aside="官方目录 + 会话投影（只读）">执行态（只读聚合）</SectionTitle>
      {unavailable ? (
        <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          子代理目录不可用，仅显示计划编队（不显示 0）。
        </p>
      ) : null}
      {partial ? (
        <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          目录部分可读（部分分支不可读），计数可能偏小。
        </p>
      ) : null}
      <KpiStrip
        label="执行态指标"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(74px, 1fr))' }}
        items={[
          { label: '已派', value: dispatched, note: '含下级/已结束' },
          { label: '运行中', value: running, note: '当前运行中的子代理' },
          { label: '占用/上限', value: capacityText, note: 'Host 并发容量' },
          { label: '已归位', value: boundText, note: `已绑定模板席 / ${seatTotal} 个模板席（额外派员不入表）` },
        ]}
      />
      <CapacityRow view={runtime} />
      <SeatDotsRow direction={direction} assignments={runtime.assignments} unavailable={unavailable} />
      {showEmpty ? (
        <p data-note="no-bound" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          {bound.size > 0
            ? '已归位席暂无匹配的执行数据（显示 —）；不列未归位名单。'
            : '尚无已归位席位；不列未归位名单。'}
        </p>
      ) : null}
      {showCards ? <SeatRuntimeCards executions={executions} /> : null}
      {showCards ? (
        <DispatchTimeline
          direction={direction}
          assignments={runtime.assignments}
          seatRuntime={runtime.seatRuntime}
          observedAt={runtime.observedAt}
        />
      ) : null}
      {projectionGap ? (
        <p data-note="projection-missing" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          会话投影缺失的字段显示 —，不代表 0
        </p>
      ) : null}
      {observed === null ? null : (
        <div style={{ fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted }}>观察时间：{observed}</div>
      )}
      <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.55, color: COLORS.faint, wordBreak: 'break-word' }}>
        已归位代理显示在席位旁；不列未归位名单与运行状态控制；完整实时成员与活动看官方「子智能体」分栏或 dsh-context 编队。
      </p>
    </section>
  )
}

function HeaderMeta({ source, updatedAt }: { source?: FormationSnapshot['source']; updatedAt?: string }): ReactNode {
  const stamp = when(updatedAt)
  const sourceText = sourceTextOf(source)
  const text = [sourceText, stamp].filter((part): part is string => part !== null && part !== '').join(' · ')
  if (text === '') return null
  return (
    <span style={{ marginLeft: 'auto', fontSize: 11, lineHeight: 1.5, color: COLORS.faint, whiteSpace: 'nowrap' }}>{text}</span>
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
      fontSize: 12,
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
  fontSize: 11.5,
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
  fontSize: 11.5,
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

const eyebrowStyle: CSSProperties = {
  fontSize: 11.5,
  fontWeight: 700,
  letterSpacing: '.1em',
  lineHeight: 1.4,
  color: COLORS.accent,
}

const footNote: CSSProperties = {
  margin: 0,
  fontSize: 11.5,
  lineHeight: 1.55,
  color: COLORS.faint,
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
}

const SWITCH_HINT = '切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。'
const SOURCE_FOOTNOTE = '计划层：directions.json · modes.json · 会话 journal（只读快照）；执行态：官方子代理目录与已归位席公开会话投影（只读聚合）。'
const EXEC_SOURCE_FOOTNOTE = '已归位席执行图表：官方公开会话投影（只读）；tokens/回合/步骤为会话累计值，缺失字段显示 —，不伪造 0。'
const HONEST_BOUNDARY = '未归位名单不显示；执行态仅展示计数与已归位席的只读聚合/投影，不伪造成员、进度或完成度。'

function ReadySidebar({ snapshot, onRetry, hasRefreshError }: {
  snapshot: FormationSnapshot
  onRetry: () => void
  hasRefreshError: boolean
}): ReactNode {
  const mode = snapshot.mode
  const direction = snapshot.direction
  const preset = snapshot.preset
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <div style={eyebrowStyle}>蜂群编队 / 计划层</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
            <Badge tone="accent">{mode?.name ?? preset ?? '未知模式'}</Badge>
            <HeaderMeta source={snapshot.source} updatedAt={snapshot.updatedAt} />
          </div>
        </header>
        <div>
          <p style={{ margin: '0 0 3px', fontSize: 12.5, fontWeight: 650 }}>尚未选择方向</p>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: COLORS.muted }}>
            主理人可调用 <code style={codeStyle}>swarm_form</code>，或使用命令选择编队。
          </p>
        </div>
        {directions.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minWidth: 0 }}>
            {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
          </div>
        ) : null}
        {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
        <div style={{ paddingTop: 8, borderTop: `1px solid ${COLORS.line}`, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <p style={footNote}>{SWITCH_HINT}</p>
          <p style={footNote}>{SOURCE_FOOTNOTE}</p>
        </div>
      </div>
    )
  }
  const slots = slotsOf(direction)
  const stages = direction.stages.length
  const parallel = parallelWidth(direction)
  const verification = verificationText(mode)
  const shortVerification = verificationShort(mode)
  const runtime = runtimeOf(snapshot)
  const ruler = budgetRulerModel(direction, mode, preset)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
        <div style={eyebrowStyle}>蜂群编队 / 计划层</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
          <Badge tone="accent">{mode?.name ?? preset ?? '未知模式'}</Badge>
          <Badge>{direction.name}</Badge>
          <HeaderMeta source={snapshot.source} updatedAt={snapshot.updatedAt} />
        </div>
        <div style={{ fontSize: 13.5, fontWeight: 650, lineHeight: 1.4, wordBreak: 'break-word' }}>{direction.formation}</div>
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: COLORS.muted, wordBreak: 'break-word' }}>{direction.description}</p>
        {snapshot.note === undefined || snapshot.note === '' ? null : (
          <div style={{ fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>备注：{snapshot.note}</div>
        )}
      </header>

      <section aria-label="计划 KPI">
        <KpiStrip
          label="计划 KPI"
          items={[
            { label: '模板岗位', value: String(slots), note: `${stages} 阶段 · 并行宽 ${parallel}` },
            { label: '派员预算', value: budgetText(mode, 'default'), note: `复杂 ${budgetText(mode, 'complex')}` },
            { label: '提示词上限', value: budgetText(mode, 'max'), note: '提示词建议，非硬并发' },
            { label: '验收', value: shortVerification ?? '—', note: '模式要求' },
          ]}
        />
      </section>

      {ruler === null ? null : (
        <section aria-label="计划 vs 预算">
          <SectionTitle>计划 vs 预算</SectionTitle>
          <BudgetRulerChart direction={direction} mode={mode} preset={preset} />
        </section>
      )}

      <BudgetNote direction={direction} mode={mode} preset={preset} />

      <section aria-label="阵型">
        <SectionTitle>阵型</SectionTitle>
        <StageFlow direction={direction} assignments={runtime.assignments} />
        <div
          aria-label="写域图例"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 5,
            marginTop: 6,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: COLORS.muted,
            minWidth: 0,
          }}
        >
          <span style={accessChipStyle('write')}>W 写域</span>
          <span aria-hidden="true">/</span>
          <span style={accessChipStyle('read')}>R 只读</span>
          <span>（实线可写 · 虚线只读；其他写域按原文；连线为阶段间扇出/汇流/直连，不表示进度）</span>
        </div>
      </section>

      <section aria-label="席位">
        <SectionTitle aside="建议配置">席位</SectionTitle>
        <div
          data-chart="seat-mix-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(152px, 1fr))',
            gap: 8,
            marginBottom: 6,
            minWidth: 0,
          }}
        >
          <AccessMixChart direction={direction} />
          <ModelMixChart direction={direction} />
        </div>
        <SeatTable direction={direction} />
        <p style={{ margin: '6px 0 0', fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          <strong style={{ fontWeight: 650, color: COLORS.text }}>模型策略</strong>：{direction.modelPolicy}
        </p>
      </section>

      <RuntimeSection runtime={runtime} direction={direction} />

      <section aria-label="约束与交付">
        <div style={{ marginBottom: 8, minWidth: 0 }}>
          <ConstraintOverview direction={direction} mode={mode} />
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 8,
          minWidth: 0,
        }}>
          <ConstraintCard card="gates" title="计划闸门" meta="要求（提示词约束，不阻断、不自动验收）" aside={`${direction.gates.length} 项`}>
            <GateRail direction={direction} />
          </ConstraintCard>
          <ConstraintCard card="verification" title="模式要求" meta="提示词/流程要求，不是平台门禁">
            <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: COLORS.text, wordBreak: 'break-word' }}>
              模式验收：{verification ?? '未声明'}
            </p>
            <VerificationMeter mode={mode} />
            {mode?.description === undefined || mode.description === '' ? null : (
              <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
                {mode.description}
              </p>
            )}
            <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
              模式不可在会话内热切换（模式在会话创建时锁定）；方向可随时切换。
            </p>
          </ConstraintCard>
          <ConstraintCard card="write" title="写域边界" meta={`总则：${direction.writePolicy}`}>
            <BulletList items={direction.writeScopes} />
          </ConstraintCard>
          <ConstraintCard card="outputs" title="交付物">
            <NumberedOutputList items={direction.outputs} />
          </ConstraintCard>
        </div>
      </section>

      <div style={{ paddingTop: 8, borderTop: `1px solid ${COLORS.line}`, display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
        <details>
          <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, color: COLORS.text, lineHeight: 1.5 }}>主理人指引</summary>
          <p style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.55, color: COLORS.muted, wordBreak: 'break-word' }}>
            {direction.leadGuidance}
          </p>
        </details>
        <p style={footNote}>{SWITCH_HINT}</p>
        <p style={footNote}>{HONEST_BOUNDARY}</p>
        <p style={footNote}>{SOURCE_FOOTNOTE}</p>
        <p style={footNote}>{EXEC_SOURCE_FOOTNOTE}</p>
      </div>

      {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
    </div>
  )
}

/** Segmented mini stage strip: widths follow the planned seat count of each stage. */
function StageStrip({ direction }: { direction: DirectionSpec }): ReactNode {
  const stages = direction.stages
  if (stages.length === 0) return null
  const label = `阵型阶段：${stages.map((stage, index) =>
    `${pad2(index + 1)} ${stage.name} ${stage.roles.length} 席（${stageAccessSummary(stage)}）`).join('；')}`
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      style={{ display: 'flex', alignItems: 'stretch', gap: 2, height: 24, minWidth: 0 }}
    >
      {stages.map((stage, index) => {
        const write = stageHasWrite(stage)
        return (
          <span
            key={stage.name}
            aria-hidden="true"
            data-access={write ? 'write' : 'read'}
            style={{
              flex: `${Math.max(stage.roles.length, 1)} 1 0%`,
              minWidth: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              overflow: 'hidden',
              padding: '0 3px',
              borderRadius: 5,
              border: write ? `1px solid ${COLORS.accent}` : `1px solid ${COLORS.lineStrong}`,
              background: write
                ? `repeating-linear-gradient(135deg, color-mix(in srgb, ${COLORS.accent} 26%, transparent) 0 4px, color-mix(in srgb, ${COLORS.accent} 9%, transparent) 4px 8px)`
                : COLORS.surface,
              color: COLORS.text,
              fontFamily: MONO,
              fontSize: 11,
              fontWeight: 650,
              lineHeight: 1.4,
              whiteSpace: 'nowrap',
              boxSizing: 'border-box',
            }}
          >
            <span>{`${pad2(index + 1)}×${stage.roles.length}`}</span>
            {write ? <span style={{ fontWeight: 700 }}>W</span> : null}
          </span>
        )
      })}
    </div>
  )
}

/** Track 0..max with the default budget band and the planned-slot marker. */
function BudgetBar({ direction, mode }: { direction: DirectionSpec; mode: ModeSpec | null }): ReactNode {
  const max = mode?.budget?.max
  if (typeof max !== 'number' || !Number.isFinite(max) || max <= 0) return null
  const range = Array.isArray(mode?.budget?.default) ? mode.budget.default : undefined
  const low = typeof range?.[0] === 'number' ? range[0] : undefined
  const high = typeof range?.[1] === 'number' ? range[1] : undefined
  const slots = slotsOf(direction)
  const label = `预算条：计划 ${slots} 席，常规 ${budgetText(mode, 'default')}，复杂 ${budgetText(mode, 'complex')}，上限 ${max}`
  const bandStart = low === undefined ? null : clamp01(Math.min(low, high ?? low) / max)
  const bandEnd = low === undefined ? null : clamp01(Math.max(low, high ?? low) / max)
  const marker = clamp01(slots / max)
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      style={{ position: 'relative', display: 'flex', alignItems: 'center', height: 14, minWidth: 0 }}
    >
      <div aria-hidden="true" style={{
        position: 'absolute',
        left: 0,
        right: 0,
        height: 8,
        borderRadius: 999,
        background: COLORS.surface,
        border: `1px solid ${COLORS.line}`,
        boxSizing: 'border-box',
      }} />
      {bandStart === null || bandEnd === null ? null : (
        <div aria-hidden="true" style={{
          position: 'absolute',
          left: `${bandStart * 100}%`,
          width: `${Math.max(bandEnd - bandStart, 0.04) * 100}%`,
          height: 8,
          borderRadius: 999,
          background: `color-mix(in srgb, ${COLORS.accent} 26%, transparent)`,
          border: `1px solid color-mix(in srgb, ${COLORS.accent} 55%, transparent)`,
          boxSizing: 'border-box',
        }} />
      )}
      <div aria-hidden="true" style={{
        position: 'absolute',
        left: `calc(${marker * 100}% - 1px)`,
        top: 1,
        width: 2,
        height: 12,
        borderRadius: 2,
        background: COLORS.text,
        boxShadow: `0 0 0 1px ${COLORS.raised}`,
      }} />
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
  const preset = snapshot.preset
  const verification = verificationText(mode)
  const directions = Array.isArray(snapshot.directions) ? snapshot.directions : []
  const stamp = when(snapshot.updatedAt)
  const sourceText = sourceTextOf(snapshot.source)
  const meta = [sourceText, stamp].filter((part): part is string => part !== null && part !== '').join(' · ')
  const runtime = runtimeOf(snapshot)
  const asideFoot: CSSProperties = { margin: 0, fontSize: 11, lineHeight: 1.5, color: COLORS.faint, wordBreak: 'break-word' }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, lineHeight: 1.5, color: COLORS.text, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
        <Badge tone="accent">{mode?.name ?? preset ?? '未知模式'}</Badge>
        {direction == null ? null : <Badge>{direction.name}</Badge>}
        <span style={{ marginLeft: 'auto' }}><OpenButton onOpen={openSidebar} /></span>
      </div>
      {direction == null ? (
        <>
          <p style={{ margin: 0, fontSize: 12.5, fontWeight: 650 }}>尚未选择方向。</p>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: COLORS.muted, wordBreak: 'break-word' }}>
            输入下方命令选择方向，或让主理人调用 <code style={codeStyle}>swarm_form</code>。
          </p>
          {directions.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minWidth: 0 }}>
              {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
            </div>
          ) : null}
          {meta === '' ? null : <p style={asideFoot}>{meta}</p>}
          <p style={asideFoot}>切换方向：/swarm direction &lt;id&gt;</p>
          {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
        </>
      ) : (
        <>
          <div style={{ fontWeight: 650, fontSize: 12.5, lineHeight: 1.4, wordBreak: 'break-word' }}>{direction.formation}</div>
          <StageStrip direction={direction} />
          <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.5, color: COLORS.text, wordBreak: 'break-word' }}>
            {`计划 ${slotsOf(direction)} 席 · 只读 ${accessCounts(direction).read} · 写域 ${accessCounts(direction).write}`}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
            {`预算 ${budgetText(mode, 'default')} · 复杂 ${budgetText(mode, 'complex')} · 上限 ${budgetText(mode, 'max')}`}
          </div>
          <BudgetBar direction={direction} mode={mode} />
          {(() => {
            const hint = budgetHint(mode, preset, slotsOf(direction))
            return hint === null ? null : (
              <div style={{
                fontSize: 11.5,
                lineHeight: 1.5,
                color: COLORS.muted,
                borderLeft: `2px solid ${COLORS.accent}`,
                paddingLeft: 6,
                wordBreak: 'break-word',
              }}>{hint}</div>
            )
          })()}
          <MiniExecRow view={runtime} direction={direction} />
          <div style={{ fontSize: 12, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
            {`关键闸门：${direction.gates.join('、')}`}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
            {`验收：${verification ?? '—'}`}
          </div>
          {meta === '' ? null : <p style={asideFoot}>{meta}</p>}
          <p style={asideFoot}>切换方向：/swarm direction &lt;id&gt;</p>
          {hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null}
        </>
      )}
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
    ? { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }
    : {
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '12px 14px 18px',
        color: COLORS.text,
        fontSize: 12.5,
        lineHeight: 1.5,
        minWidth: 0,
        // The right-sidebar tab body (DSH `.tabBody`) is a fixed-height flex
        // column with `overflow: hidden`; the panel must own its vertical
        // scroll container or a long formation is clipped with no way to scroll.
        flex: '1 1 auto',
        height: '100%',
        minHeight: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        boxSizing: 'border-box',
      }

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
