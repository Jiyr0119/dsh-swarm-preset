/**
 * The Swarm Formation surfaces: the full right-sidebar view and the compact
 * session-card summary (v0.10 Quiet Precision).
 *
 * Sidebar information architecture (one subject per block; details fold):
 *   HeroBand → error line (top) → 编队总览 (FormationNetwork only) → 会话成本 →
 *   交付回执 → `运行明细` details (TokenShareBar + FleetTimeline) → 计划与约束
 *   (summary + 4 constraint cards + budget note) → plan details → execution details
 *   (old aggregate) → 主理人指引 → boundary line + 数据来源与口径.
 *
 * The compact card (`aside`) carries the baseline, brand + solid accent CTA, meta
 * (direction, build id, mode, observation time / read-only), the 20px formation title,
 * the two live facts, the four-stage rail, the cost and receipt mini rows, the
 * receipt-aligned "还差" row and the self-report footer. It never relies on CSS to
 * hide semantics: every state is expressed as text.
 *
 * Scope:
 * - The sidebar renders the *plan* layer (mode, direction, stages, plan vs. budget
 *   ruler, seat matrix, constraint gates, write scopes and delivery) as text plus
 *   charts (SVG stage flow, R/W and model composition bars, budget ruler, gate rail,
 *   verification meter).
 * - The sidebar also renders a light, read-only *execution* layer: aggregate counts,
 *   Host capacity, a seat-binding dot matrix, per-seat execution cards and a dispatch
 *   timeline. Only seats explicitly bound to a planned seat (matched by seatId and
 *   agentId) are ever named; unmatched or unbound agent names are never listed. Live
 *   membership and run-state control stay in the platform's own 子智能体 section.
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
} from '../shared'
import type { FormationOutcome } from './remote'
import { MONO_STYLE, TYPE } from './typography'
import { CARD_SURFACE, RADIUS, SHEET_SURFACE, SW, SwarmStyle } from './formation/theme'
import {
  accessCounts,
  accessOf,
  budgetExplanation,
  budgetRulerModel,
  budgetText,
  effortLevel,
  pad2,
  parallelWidth,
  plannedSeats,
  seatIdOf,
  slotsOf,
  verificationShort,
  verificationText,
  type AccessKind,
} from './planModel'
import {
  AccessMixChart,
  BudgetRulerChart,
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
  SeatDotsRow,
  SeatRuntimeCards,
} from './ExecutionCharts'
import {
  FleetTimeline,
  FormationNetwork,
  MiniFormationGraph,
  TokenShareBar,
} from './FormationGraph'
import {
  buildFormationGraph,
  emptyCountsAmbiguous,
  executionStateOf,
  plannedSeatIdsOf,
} from './formationGraphModel'
import { HeroBand } from './formation/HeroBand'
import { CostMiniRow, SessionCostPanel } from './formation/CostConsole'
import { ReceiptCard, ReceiptMiniRow } from './formation/ReceiptCard'
import { RECEIPT_SELF_REPORT_BADGE, receiptModelOf, type ReceiptModel } from './formation/receiptModel'
import { costModelOf } from './formation/costModel'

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
const EYEBROW_TEXT = '蜂群编队 / 编队与执行'

const SWITCH_HINT = '切换方向：/swarm direction <id>（只影响后续模型步骤；不会取消或重启已有子代理）。'
const SOURCE_FOOTNOTE = '计划层：directions.json · modes.json · 会话 journal（只读快照）；执行态：官方子代理目录与已归位席公开会话投影（只读聚合）。'
const EXEC_SOURCE_FOOTNOTE = '已归位席执行图表：同一官方公开会话投影（只读）；tokens/回合/步骤为会话累计值，缺失字段显示 —，不伪造 0。'
const GRAPH_SOURCE_FOOTNOTE = '编队图 / 舰队时间线 / Token 构成：官方子智能体目录（agentNodes）+ 会话投影（只读）；图上统计仅基于已入图成员，截断时注明「另有 N 个未入图」；Token 为子代理会话累计（四桶合计，含缓存读；fork 含继承历史，父子可能重复；不含主理人；非计费），仅作成员占比参考，不是成本结论。'
const HONEST_BOUNDARY = '编队总览展示全部后代节点（已归位 / 未归位 / 嵌套 / 机动）；只读聚合、无 Stop/控制，不伪造成员、进度或完成度；实时成员与控制仍看官方「子智能体」分栏。数据只读公开目录与会话投影，不读私有日志、不依赖 dsh-context。'
const LEGACY_HOST_NOTE = '旧 Host 降级：没有成本 / 回执 / 编队图字段时，相关区块不渲染或显示 —，不显示 0；执行明细仍按旧字段展示并默认折叠。'
const PANEL_BOUNDARY = '无 Stop/控制 · 不伪造成员、进度或完成度 · 实时成员与活动看官方「子智能体」分栏'

/** Format a timestamp for meta/footer lines; invalid values are dropped. */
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

const ASCII_ONLY = /^[\x20-\x7E]+$/

function accessChipStyle(kind: AccessKind, extra?: CSSProperties): CSSProperties {
  const tone: CSSProperties = kind === 'write'
    ? {
        background: SW.accentSoft,
        border: `1px solid color-mix(in srgb, ${SW.accent} 45%, transparent)`,
        color: SW.ink,
      }
    : kind === 'read'
      ? {
          background: SW.card,
          border: `1px dashed ${SW.edgeStrong}`,
          color: SW.muted,
        }
      : {
          background: SW.sheet,
          border: `1px dotted ${SW.edgeStrong}`,
          color: SW.muted,
        }
  return {
    display: 'inline-block',
    maxWidth: '100%',
    padding: '1px 5px',
    borderRadius: RADIUS.tag,
    ...TYPE.label,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
    boxSizing: 'border-box',
    ...tone,
    ...extra,
  }
}

/** Access labels are mono only when the whole label is ASCII (e.g. `W backend/**`). */
function accessChipTextStyle(text: string, extra?: CSSProperties): CSSProperties {
  return ASCII_ONLY.test(text) ? { ...MONO_STYLE, ...extra } : { ...extra }
}

function Badge({ children, tone = 'outline' }: { children: ReactNode; tone?: 'outline' | 'accent' }): ReactNode {
  const style: CSSProperties = tone === 'accent'
    ? {
        background: SW.accentSoft,
        color: SW.accentInk,
        border: `1px solid color-mix(in srgb, ${SW.accent} 45%, transparent)`,
      }
    : { background: SW.card, color: SW.ink, border: `1px solid ${SW.line}` }
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      maxWidth: '100%',
      padding: '1px 6px',
      borderRadius: RADIUS.tag,
      ...TYPE.label,
      whiteSpace: 'normal',
      wordBreak: 'break-word',
      overflowWrap: 'anywhere',
      ...style,
    }}>
      {children}
    </span>
  )
}

function SectionTitle({ children, aside, level = 2 }: {
  children: ReactNode
  aside?: ReactNode
  level?: 2 | 3
}): ReactNode {
  const Heading = level === 2 ? 'h2' : 'h3'
  const type = level === 2 ? TYPE.section : TYPE.card
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px 8px', marginBottom: 6, minWidth: 0, flexWrap: 'wrap' }}>
      <Heading style={{ margin: 0, ...type, color: SW.ink, wordBreak: 'break-word' }}>{children}</Heading>
      {aside === undefined ? null : (
        <span style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.faint, minWidth: 0, wordBreak: 'break-word' }}>{aside}</span>
      )}
    </div>
  )
}

interface KpiItem {
  readonly label: string
  readonly value: string
  readonly note: string
}

/**
 * Small metric grid used only inside the folded execution aggregate. The plan KPI
 * strip that used to sit between the receipt and the constraints is retired.
 */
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
            padding: '7px 8px',
            borderRadius: RADIUS.card,
            ...CARD_SURFACE,
            background: SW.sheet,
          }}
        >
          <span style={{ ...TYPE.metaTight, color: SW.muted }}>{item.label}</span>
          <strong style={{
            ...TYPE.kpiSmall,
            ...MONO_STYLE,
            color: SW.ink,
            wordBreak: 'break-word',
          }}>{item.value}</strong>
          <span style={{ ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{item.note}</span>
        </div>
      ))}
    </div>
  )
}

function BulletList({ items }: { items: readonly string[] }): ReactNode {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      {items.map((item) => (
        <li key={item} style={{ display: 'flex', gap: 6, ...TYPE.body, minWidth: 0 }}>
          <span aria-hidden="true" style={{ color: SW.faint, flexShrink: 0 }}>·</span>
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
        <li key={item} style={{ display: 'flex', gap: 6, ...TYPE.body, minWidth: 0 }}>
          <span style={{
            flexShrink: 0,
            ...TYPE.label,
            ...MONO_STYLE,
            color: SW.accentInk,
            lineHeight: 'inherit',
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
      gap: 6,
      minWidth: 0,
      padding: '9px 10px 10px',
      ...CARD_SURFACE,
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px 6px', flexWrap: 'wrap', minWidth: 0 }}>
          <h3 style={{ margin: 0, ...TYPE.card, color: SW.ink }}>{title}</h3>
          {aside === undefined ? null : (
            <span style={{ marginLeft: 'auto', ...TYPE.label, color: SW.muted, whiteSpace: 'nowrap' }}>{aside}</span>
          )}
        </div>
        {meta === undefined ? null : (
          <span style={{ ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{meta}</span>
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
      data-chart="budget-note"
      aria-label="预算口径说明"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '8px 10px',
        ...SHEET_SURFACE,
      }}
    >
      {lines.map((line, index) => (
        <p
          key={line}
          style={{
            margin: 0,
            ...TYPE.body,
            color: index === 0 ? SW.muted : SW.ink,
            borderLeft: index === 0 ? undefined : `2px solid ${SW.accent}`,
            paddingLeft: index === 0 ? undefined : 8,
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
            background: step <= level ? SW.accent : SW.line,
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
    padding: '6px 6px 6px 0',
    borderTop: `1px solid ${SW.line}`,
    textAlign: align,
    verticalAlign: 'top',
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
  })
  return (
    <table
      aria-label="席位配置（建议）"
      style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', ...TYPE.metaTight, color: SW.ink }}
    >
      <colgroup>
        <col style={{ width: '31%' }} />
        <col style={{ width: '17%' }} />
        <col style={{ width: '20%' }} />
        <col style={{ width: '32%' }} />
      </colgroup>
      <thead>
        <tr style={{ color: SW.muted }}>
          <th scope="col" style={{ ...cell(), ...TYPE.label, color: SW.muted }}>岗位</th>
          <th scope="col" style={{ ...cell(), ...TYPE.label, color: SW.muted }}>模型</th>
          <th scope="col" style={{ ...cell(), ...TYPE.label, color: SW.muted }}>强度</th>
          <th scope="col" style={{ ...cell(), ...TYPE.label, color: SW.muted }}>写域</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ stage, role }) => {
          const access = accessOf(role.write)
          return (
            <tr key={`${stage}/${role.name}`}>
              <th scope="row" style={{ ...cell(), color: SW.ink, fontWeight: TYPE.name.fontWeight }}>
                {role.name}
                <span style={{ display: 'block', ...TYPE.metaTight, fontWeight: 400, color: SW.faint, marginTop: 1 }}>{stage}</span>
              </th>
              <td style={{ ...cell(), color: SW.muted }}>
                {role.model}
                {seatIdOf(role) === undefined ? null : (
                  <span style={{ display: 'block', ...TYPE.metaTight, ...MONO_STYLE, color: SW.muted, marginTop: 1, wordBreak: 'break-all' }}>
                    {seatIdOf(role)}
                  </span>
                )}
              </td>
              <td style={{ ...cell(), color: SW.muted }}>
                <span style={{ ...TYPE.metaTight, ...MONO_STYLE }}>{role.effort}</span>
                <StrengthBar effort={role.effort} />
              </td>
              <td data-access={access.kind} style={{ ...cell(), color: SW.muted }}>
                <span style={{ ...accessChipStyle(access.kind), ...accessChipTextStyle(access.text) }}>{access.text}</span>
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
  const noteStyle: CSSProperties = { margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }
  return (
    <section
      aria-label="执行态（只读聚合）"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        minWidth: 0,
        padding: '9px 10px 10px',
        ...CARD_SURFACE,
      }}
    >
      <SectionTitle level={3} aside="官方目录 + 会话投影（只读）">执行态（只读聚合）</SectionTitle>
      {unavailable ? (
        <p style={noteStyle}>子代理目录不可用，仅显示计划编队（不显示 0）。</p>
      ) : null}
      {partial ? (
        <p style={noteStyle}>目录部分可读（部分分支不可读），计数可能偏小。</p>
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
        <p data-note="no-bound" style={noteStyle}>
          {bound.size > 0
            ? '已归位席暂无匹配的执行数据（显示 —）；本区不列未归位成员（见上方「编队总览」）。'
            : '尚无已归位席位；本区不列未归位成员（见上方「编队总览」）。'}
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
        <p data-note="projection-missing" style={noteStyle}>会话投影缺失的字段显示 —，不代表 0</p>
      ) : null}
      {observed === null ? null : (
        <div style={{ ...TYPE.body, color: SW.muted }}>观察时间：{observed}</div>
      )}
      <p style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        本区仅列已归位席的公开投影；未归位/机动成员（含名称）见上方「编队总览」（只读、无 Stop/控制）；完整实时成员与活动看官方「子智能体」分栏。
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
    <span style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.faint, whiteSpace: 'nowrap' }}>{text}</span>
  )
}

function ErrorLine({ error, onRetry }: { error: string; onRetry?: () => void }): ReactNode {
  return (
    <div role="alert" data-error-line="true" style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      padding: '7px 9px',
      borderRadius: RADIUS.card,
      border: `1px solid color-mix(in srgb, ${SW.red} 35%, ${SW.line})`,
      background: SW.redSoft,
      color: SW.redInk,
      ...TYPE.body,
      minWidth: 0,
      boxSizing: 'border-box',
    }}>
      <span style={{ flex: 1, minWidth: 0, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{error}</span>
      {onRetry === undefined ? null : (
        <button type="button" onClick={onRetry} style={ghostButton}>重试</button>
      )}
    </div>
  )
}

const ghostButton: CSSProperties = {
  flexShrink: 0,
  minHeight: 28,
  padding: '3px 10px',
  borderRadius: RADIUS.card,
  border: `1px solid ${SW.lineStrong}`,
  background: SW.card,
  color: SW.ink,
  ...TYPE.button,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

const openButton: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 5,
  minHeight: 34,
  padding: '0 12px',
  borderRadius: RADIUS.card,
  border: '1px solid transparent',
  background: SW.accent,
  color: SW.onAccent,
  ...TYPE.button,
  cursor: 'pointer',
  fontFamily: 'inherit',
  flexShrink: 0,
}

function OpenButton({ onOpen }: { onOpen?: () => void }): ReactNode {
  if (onOpen === undefined) return null
  return (
    <button type="button" data-aside-open="true" onClick={onOpen} style={openButton}>
      打开编队
      <span aria-hidden="true" style={{ ...TYPE.metaTight, ...MONO_STYLE, fontWeight: 500 }}>→</span>
    </button>
  )
}

const eyebrowStyle: CSSProperties = {
  ...TYPE.labelMedium,
  color: SW.muted,
}

const summaryStyle: CSSProperties = {
  display: 'list-item',
  cursor: 'pointer',
  ...TYPE.nameTight,
  color: SW.ink,
  minHeight: 24,
  padding: '2px 0',
  boxSizing: 'border-box',
}

const summaryHeadingStyle: CSSProperties = {
  display: 'inline',
  margin: 0,
  ...TYPE.nameTight,
  color: SW.ink,
}

const detailsStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  minWidth: 0,
}

const footNote: CSSProperties = {
  margin: 0,
  ...TYPE.meta,
  color: SW.muted,
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
}

const codeStyle: CSSProperties = {
  ...TYPE.field,
  ...MONO_STYLE,
  padding: '1px 4px',
  borderRadius: RADIUS.tag,
  border: `1px solid ${SW.line}`,
  background: SW.sheet,
  color: SW.ink,
  whiteSpace: 'nowrap',
}

const srOnly: CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
}

/** The shared 3-node swarm mark (same geometry as the tab icon and the hero mark). */
function SwarmMark({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.35} strokeLinecap="round" aria-hidden="true" style={{ display: 'block', flexShrink: 0, color: SW.ink }}>
      <circle cx="4" cy="8" r="1.7" />
      <circle cx="12" cy="4" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <path d="M5.7 7.2 10.3 4.8M5.7 8.8 10.3 11.2" />
    </svg>
  )
}

/** 56px accent segment on a 1px neutral baseline — the compact card's only mark. */
function BaselineRule(): ReactNode {
  return (
    <div aria-hidden="true" data-aside-rule="true" style={{ display: 'flex', alignItems: 'flex-end', height: 2, minWidth: 0, flexShrink: 0 }}>
      <span style={{ display: 'block', width: 56, height: 2, borderRadius: 1, background: SW.accent, flexShrink: 0 }} />
      <span style={{ display: 'block', flex: '1 1 auto', height: 1, background: SW.line }} />
    </div>
  )
}

interface AsideNext {
  readonly tone: 'amber' | 'ink' | 'muted'
  readonly pending: boolean
  readonly text: string
}

/**
 * The compact card's "还差" line: same receipt model and same rule as the hero —
 * gaps first, then every acceptance item that is not fully covered. Only an
 * all-covered receipt with no gaps may claim full coverage.
 */
function asideNextOf(receipt: ReceiptModel): AsideNext {
  if (receipt.state === 'present') {
    const pendingItems = receipt.items
      .filter((item) => item.status !== 'covered')
      .map((item) => `${item.status === 'partial' ? '部分覆盖' : '未覆盖'} AC-${item.index} ${item.criterion}`)
    const remaining = [...receipt.gaps, ...pendingItems]
    if (remaining.length > 0) {
      // Compact equivalent of the hero's "还差" list: same receipt model and same rule
      // (gaps + every non-covered item), expressed as a count + breakdown so the row
      // stays one line at 300–360px. Item names stay in the hero and the receipt card.
      const parts: string[] = []
      if (receipt.gaps.length > 0) parts.push(`${receipt.gaps.length} 项未验证`)
      if (pendingItems.length > 0) parts.push(`${pendingItems.length} 项验收未完全覆盖`)
      return {
        tone: 'amber',
        pending: true,
        text: `${remaining.length} 项（${parts.join(' · ')}）`,
      }
    }
    if (receipt.overall === 'covered') {
      return { tone: 'ink', pending: false, text: '回执已覆盖全部验收项；独立验证与未验证项仍以回执为准。' }
    }
    return { tone: 'muted', pending: false, text: '回执未列出验收项；覆盖进度不显示 0/0。' }
  }
  if (receipt.state === 'empty') {
    return { tone: 'amber', pending: false, text: '尚未写交付回执（主理人可在收尾调用 swarm_receipt）' }
  }
  return { tone: 'muted', pending: false, text: '旧 Host 未提供成本与回执（显示 —，不伪造 0）' }
}

function ReadySidebar({ snapshot, onRetry, hasRefreshError }: {
  snapshot: FormationSnapshot
  onRetry: () => void
  hasRefreshError: boolean
}): ReactNode {
  const mode = snapshot.mode
  const direction = snapshot.direction
  const preset = snapshot.preset
  const directions = Array.isArray(snapshot.directions) ? snapshot.directions : []
  const errorLine = hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null
  if (!snapshot.swarm) {
    return (
      <div data-sidebar-state="non-swarm" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        {errorLine}
        <div style={eyebrowStyle}>{EYEBROW_TEXT}</div>
        <div>
          <h2 style={{ margin: '0 0 4px', ...TYPE.section, color: SW.ink }}>当前会话不是蜂群模式</h2>
          <p style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {typeof preset === 'string' && preset !== ''
              ? `当前模式是「${mode?.name ?? preset}」。`
              : 'Host 没有读出当前会话的模式。'}
            只有以 swarm / swarm-pro 创建的会话才应用蜂群编队；本面板不展示非蜂群会话的编队。
          </p>
        </div>
      </div>
    )
  }
  if (direction == null) {
    return (
      <div data-sidebar-state="no-direction" style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        {errorLine}
        <header style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <div style={eyebrowStyle}>{EYEBROW_TEXT}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', minWidth: 0 }}>
            <Badge tone="accent">{mode?.name ?? preset ?? '未知模式'}</Badge>
            <HeaderMeta source={snapshot.source} updatedAt={snapshot.updatedAt} />
          </div>
        </header>
        <div>
          <h2 style={{ margin: '0 0 4px', ...TYPE.section, color: SW.ink }}>尚未选择方向</h2>
          <p style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            主理人可调用 <code style={codeStyle}>swarm_form</code>，或使用命令选择编队。
          </p>
        </div>
        {directions.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, minWidth: 0 }}>
            {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
          </div>
        ) : null}
        <div style={{ paddingTop: 8, borderTop: `1px solid ${SW.line}`, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <p style={footNote}>{SWITCH_HINT}</p>
          <details data-source-notes="true" style={detailsStyle}>
            <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>数据来源与口径</h3></summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, minWidth: 0 }}>
              <p style={footNote}>{SOURCE_FOOTNOTE}</p>
              <p style={footNote}>{HONEST_BOUNDARY}</p>
            </div>
          </details>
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
  const plannedIds = plannedSeatIdsOf(direction)
  const graphExecution = executionStateOf(snapshot)
  const graphAmbiguous = emptyCountsAmbiguous(snapshot)
  const budgetDefault = budgetText(mode, 'default')
  const budgetComplex = budgetText(mode, 'complex')
  const budgetMax = budgetText(mode, 'max')
  const access = accessCounts(direction)
  const writeCountText = `W${access.write} · R${access.read}${access.other > 0 ? ` · 其他${access.other}` : ''}`
  const strongValue: CSSProperties = { ...TYPE.bodyTight, fontWeight: 600, color: SW.ink }

  return (
    <div data-sidebar-ready="true" style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
      <HeroBand snapshot={snapshot} />

      {/* Refresh/stale errors stay at the top, right under the masthead. */}
      {errorLine}

      <section
        aria-label="编队总览"
        data-chart="formation-overview"
        style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}
      >
        <SectionTitle aside="官方子代理目录 + 会话投影">编队总览</SectionTitle>
        {/* Subsection heading for the network (visually hidden): keeps the outline
            h1 → h2 → h3 → h4 valid with the network's own “机动 / 未归位” heading. */}
        <h3 data-overview-heading="true" style={{ ...srOnly, ...TYPE.nameTight }}>编队网络</h3>
        <FormationNetwork snapshot={snapshot} />
        {snapshot.agentNodes === undefined ? (
          <p data-note="overview-fallback" style={footNote}>
            以上仅显示计划层；不显示 0 或猜测的成员/时间线/Token。
          </p>
        ) : null}
      </section>

      {/* SessionCostPanel and ReceiptCard own their section landmarks and titles. */}
      <SessionCostPanel snapshot={snapshot} />
      <ReceiptCard snapshot={snapshot} />

      <details data-run-details="true" data-running-details="true" style={detailsStyle}>
        <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>运行明细：Token 构成 / 舰队时间线</h3></summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8, minWidth: 0 }}>
          <TokenShareBar
            nodes={snapshot.agentNodes}
            plannedSeatIds={plannedIds}
            execution={graphExecution}
            ambiguous={graphAmbiguous}
          />
          <FleetTimeline snapshot={snapshot} />
        </div>
      </details>

      <section
        aria-label="计划与约束"
        data-chart="plan-constraints"
        style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}
      >
        <SectionTitle>计划与约束</SectionTitle>
        {/* The retired plan KPI strip is folded into this one-line summary; nothing new is added. */}
        <div
          data-plan-summary="true"
          role="group"
          aria-label="计划摘要"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            gap: '3px 12px',
            minWidth: 0,
            ...TYPE.bodyTight,
            color: SW.muted,
          }}
        >
          <span data-plan-summary-item="slots">
            模板岗位 <strong style={strongValue}>{slots}</strong>（{stages} 阶段 · 并行宽 {parallel}）
          </span>
          <span data-plan-summary-item="budget">
            派员预算 <strong style={strongValue}>{budgetDefault}</strong>（复杂 {budgetComplex}）
          </span>
          <span data-plan-summary-item="max">
            提示词上限 <strong style={strongValue}>{budgetMax}</strong>（提示词建议，非硬并发）
          </span>
          <span data-plan-summary-item="verify">
            验收 <strong style={strongValue}>{shortVerification ?? '—'}</strong>（模式要求）
          </span>
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
          gap: 8,
          minWidth: 0,
        }} data-chart="constraint-grid">
          <ConstraintCard card="gates" title="计划闸门" meta="要求（提示词约束，不阻断、不自动验收）" aside={`${direction.gates.length} 项`}>
            <GateRail direction={direction} />
          </ConstraintCard>
          <ConstraintCard card="verification" title="模式要求" meta="提示词/流程要求，不是平台门禁">
            <p style={{ margin: 0, ...TYPE.body, color: SW.ink, wordBreak: 'break-word' }}>
              模式验收：{verification ?? '未声明'}
            </p>
            <VerificationMeter mode={mode} />
            {mode?.description === undefined || mode.description === '' ? null : (
              <p style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                {mode.description}
              </p>
            )}
            <p style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              模式不可在会话内热切换（模式在会话创建时锁定）；方向可随时切换。
            </p>
          </ConstraintCard>
          <ConstraintCard card="write" title="写域边界" meta={`总则：${direction.writePolicy}`} aside={writeCountText}>
            <BulletList items={direction.writeScopes} />
          </ConstraintCard>
          <ConstraintCard card="outputs" title="交付物" aside={`${direction.outputs.length} 项`}>
            <NumberedOutputList items={direction.outputs} />
          </ConstraintCard>
        </div>
        <BudgetNote direction={direction} mode={mode} preset={preset} />
      </section>

      <details data-plan-details="true" style={detailsStyle}>
        <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>计划层详情：阵型 / 席位 / 预算</h3></summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8, minWidth: 0 }}>
          {ruler === null ? null : (
            <section aria-label="计划 vs 预算">
              <SectionTitle level={3}>计划 vs 预算</SectionTitle>
              <BudgetRulerChart direction={direction} mode={mode} preset={preset} />
            </section>
          )}

          <section aria-label="阵型">
            <SectionTitle level={3}>阵型</SectionTitle>
            <StageFlow direction={direction} assignments={runtime.assignments} />
            <div
              aria-label="写域图例"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 5,
                marginTop: 6,
                ...TYPE.metaTight,
                color: SW.muted,
                minWidth: 0,
              }}
            >
              <span style={{ ...accessChipStyle('write'), ...accessChipTextStyle('W 写域') }}>W 写域</span>
              <span aria-hidden="true">/</span>
              <span style={{ ...accessChipStyle('read') }}>R 只读</span>
              <span>（实线可写 · 虚线只读；其他写域按原文；连线为阶段间扇出/汇流/直连，不表示进度）</span>
            </div>
          </section>

          <section aria-label="席位">
            <SectionTitle level={3} aside="建议配置">席位</SectionTitle>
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
            <p style={{ margin: '6px 0 0', ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              <strong style={{ fontWeight: TYPE.name.fontWeight, color: SW.ink }}>模型策略</strong>：{direction.modelPolicy}
            </p>
          </section>
        </div>
      </details>

      {runtime.present ? (
        <details data-execution-details="true" style={detailsStyle}>
          <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>已归位席位执行明细（旧聚合）</h3></summary>
          <div style={{ paddingTop: 8, minWidth: 0 }}>
            <RuntimeSection runtime={runtime} direction={direction} />
          </div>
        </details>
      ) : null}

      <div style={{
        paddingTop: 10,
        borderTop: `1px solid ${SW.line}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
      }}>
        <details data-lead-guidance="true" style={detailsStyle}>
          <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>主理人指引</h3></summary>
          <p style={{ margin: '6px 0 0', ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {direction.leadGuidance}
          </p>
        </details>
        <details data-source-notes="true" style={detailsStyle}>
          <summary style={summaryStyle}><h3 style={summaryHeadingStyle}>数据来源与口径</h3></summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, paddingTop: 6, minWidth: 0 }}>
            <p style={footNote}>{SWITCH_HINT}</p>
            <p style={footNote}>{SOURCE_FOOTNOTE}</p>
            <p style={footNote}>{HONEST_BOUNDARY}</p>
            <p style={footNote}>{GRAPH_SOURCE_FOOTNOTE}</p>
            <p style={footNote}>{EXEC_SOURCE_FOOTNOTE}</p>
            <p style={footNote}>{LEGACY_HOST_NOTE}</p>
          </div>
        </details>
        <p data-panel-boundary="true" style={{ margin: 0, ...TYPE.meta, color: SW.faint, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {PANEL_BOUNDARY}
        </p>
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
  const preset = snapshot.preset
  const directions = Array.isArray(snapshot.directions) ? snapshot.directions : []
  const modeName = mode?.name ?? preset ?? '未知模式'
  const observed = when(snapshot.runtimeObservedAt ?? undefined)
  const selection = [sourceTextOf(snapshot.source), when(snapshot.updatedAt)]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ')
  const errorLine = hasRefreshError ? <ErrorLine error="刷新失败，显示上次读取。" onRetry={onRetry} /> : null
  const receipt = receiptModelOf(snapshot)
  const showCost = costModelOf(snapshot).available
  const showReceipt = receipt.state !== 'legacy'
  const showRows = showCost || showReceipt
  const next = asideNextOf(receipt)

  let runningKnown = false
  let runningCount = 0
  let unknownCount = 0
  let boundText = '—'
  if (direction !== null) {
    const graph = buildFormationGraph(snapshot, 360)
    runningKnown = graph.execution === 'live' || (graph.execution === 'empty' && !graph.ambiguous)
    runningCount = runningKnown ? graph.stats.running : 0
    unknownCount = runningKnown ? graph.stats.unknown : 0
    boundText = runningKnown ? `${graph.stats.assigned}/${graph.stats.planned}` : '—'
  }
  const runningTone = !runningKnown ? 'unknown' : runningCount > 0 ? 'running' : 'zero'
  const runningText = runningKnown ? String(runningCount) : '—'
  const runningDot: CSSProperties = runningTone === 'running'
    ? { background: SW.green, border: 'none' }
    : runningTone === 'zero'
      ? { background: 'transparent', border: `1.5px solid ${SW.muted}` }
      : { background: 'transparent', border: `1.5px dashed ${SW.muted}` }
  const runningColor = runningTone === 'running' ? SW.greenInk : SW.muted
  const metaRowStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: '2px 7px',
    marginTop: 5,
    minWidth: 0,
    ...TYPE.metaTight,
    color: SW.muted,
  }
  const metaObservedStyle: CSSProperties = {
    marginLeft: 'auto',
    ...TYPE.metaTight,
    color: SW.faint,
    whiteSpace: 'nowrap',
  }
  const asideTitleStyle: CSSProperties = {
    margin: '5px 0 0',
    ...TYPE.display,
    color: SW.ink,
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
  }

  return (
    <div data-aside-card="true" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {errorLine === null ? null : <div style={{ marginBottom: 8 }}>{errorLine}</div>}
      <BaselineRule />
      <div
        data-aside-top="true"
        style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px 8px', marginTop: 11, minWidth: 0 }}
      >
        <span data-aside-brand="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, ...TYPE.section, color: SW.ink }}>
          <SwarmMark />
          <span>蜂群编队</span>
        </span>
        <span style={{ marginLeft: 'auto', flexShrink: 0 }}>
          <OpenButton onOpen={openSidebar} />
        </span>
      </div>
      <div
        data-aside-meta="true"
        title={selection === '' ? undefined : selection}
        style={metaRowStyle}
      >
        {direction === null ? null : (
          <>
            <span data-aside-direction="true" style={{ ...TYPE.nameTight, color: SW.ink }}>{direction.name}</span>
            <span data-aside-build="true" style={{ ...TYPE.metaTight, ...MONO_STYLE, fontWeight: 500, color: SW.muted }}>
              {direction.id}
            </span>
          </>
        )}
        <span data-aside-mode="true" style={{ ...TYPE.metaTight, color: SW.muted }}>
          {direction === null ? modeName : `· ${modeName}`}
        </span>
        <span
          data-aside-observed="true"
          data-aside-observed-state={observed === null ? 'readonly' : 'true'}
          style={metaObservedStyle}
        >
          {observed === null ? '只读' : `观察 ${observed}`}
        </span>
      </div>

      {direction === null ? (
        <>
          <div data-aside-title="true" style={asideTitleStyle}>尚未选择方向。</div>
          <p style={{ margin: '6px 0 0', ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            输入下方命令选择方向，或让主理人调用 <code style={codeStyle}>swarm_form</code>。
          </p>
          {directions.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8, minWidth: 0 }}>
              {directions.map((item) => <Badge key={item.id}>{item.short} · {item.id}</Badge>)}
            </div>
          ) : null}
          <p data-aside-next="true" style={{ margin: '8px 0 0', ...TYPE.meta, color: SW.muted, minWidth: 0, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            切换方向：/swarm direction &lt;id&gt;
          </p>
          <div data-aside-foot="true" style={asideFootStyle}>
            <span data-aside-readonly="true" style={{ ...TYPE.meta, color: SW.faint }}>只读快照</span>
          </div>
        </>
      ) : (
        <>
          <div data-aside-title="true" style={asideTitleStyle}>{direction.formation}</div>
          <div
            data-aside-facts="true"
            role="group"
            aria-label="编队事实"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '3px 12px',
              marginTop: 5,
              minWidth: 0,
              ...TYPE.bodyTight,
              color: SW.muted,
            }}
          >
            <span
              data-aside-fact="running"
              data-running-tone={runningTone}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: runningColor, fontWeight: TYPE.bodyStrong.fontWeight }}
            >
              <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', ...runningDot }} />
              <span style={{ ...TYPE.bodyTight, ...MONO_STYLE, fontWeight: TYPE.name.fontWeight, color: runningColor }}>{runningText}</span>
              <span>运行中</span>
              {unknownCount > 0 ? <span style={{ ...TYPE.metaTight, color: SW.muted }}>（{unknownCount} 未知）</span> : null}
            </span>
            <span data-aside-fact="bound" style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4 }}>
              <span>已归位</span>
              <strong style={{ ...TYPE.bodyTight, ...MONO_STYLE, fontWeight: TYPE.name.fontWeight, color: SW.ink }}>{boundText}</strong>
            </span>
          </div>

          <div data-aside-rail="true" style={{ marginTop: 7, minWidth: 0 }}>
            <MiniFormationGraph snapshot={snapshot} />
          </div>

          {showRows ? (
            <div
              data-aside-cost="true"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                marginTop: 7,
                paddingTop: 7,
                borderTop: `1px solid ${SW.line}`,
                minWidth: 0,
              }}
            >
              {showCost ? <CostMiniRow snapshot={snapshot} /> : null}
              {showReceipt ? <ReceiptMiniRow snapshot={snapshot} /> : null}
            </div>
          ) : null}

          <div
            data-aside-next="true"
            data-aside-next-tone={next.tone}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
              marginTop: 6,
              minWidth: 0,
              ...TYPE.meta,
              color: next.tone === 'ink' ? SW.ink : SW.muted,
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
            }}
          >
            <span
              data-aside-next-label="true"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                flexShrink: 0,
                ...TYPE.label,
                color: next.pending ? SW.amberInk : SW.muted,
                lineHeight: 'inherit',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 1.5,
                  background: next.tone === 'amber' ? SW.amber : next.tone === 'ink' ? SW.ink : SW.muted,
                  flexShrink: 0,
                }}
              />
              还差
            </span>
            <span data-aside-next-text="true" style={{ minWidth: 0 }}>{next.text}</span>
          </div>

          <div data-aside-foot="true" style={asideFootStyle}>
            {receipt.state === 'legacy' ? null : (
              <span data-aside-self-report="true" style={{ ...TYPE.meta, color: SW.muted }}>{RECEIPT_SELF_REPORT_BADGE}</span>
            )}
            <span data-aside-readonly="true" style={{ ...TYPE.meta, color: SW.faint }}>只读快照</span>
          </div>
        </>
      )}
    </div>
  )
}

const asideFootStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  alignItems: 'baseline',
  gap: '2px 10px',
  marginTop: 6,
  paddingTop: 6,
  borderTop: `1px solid ${SW.line}`,
  minWidth: 0,
}

function LoadingLine(): ReactNode {
  return <div role="status" style={{ ...TYPE.body, color: SW.muted }}>正在读取蜂群编队…</div>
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
    // In-flight merge: while a read is pending, the 2.5s tick is skipped instead of
    // issuing a concurrent read. Reset in `finally` so a failed read still retries on
    // the next tick; a new session/retry effect starts with a fresh closure.
    let inFlight = false
    const load = async (initial: boolean): Promise<void> => {
      if (inFlight) return
      inFlight = true
      const mine = ++sequence
      if (initial) {
        setState((previous) => previous.sessionId === id && previous.snapshot !== undefined
          ? { ...previous, phase: 'ready', error: undefined }
          : { phase: 'loading', sessionId: id })
      }
      try {
        const outcome = await formationRef.current(id)
        if (cancelled || mine !== sequence) return
        if (outcome.ok) {
          setState({ phase: 'ready', sessionId: id, snapshot: outcome.snapshot })
          return
        }
        setState((previous) => previous.sessionId === id && previous.snapshot !== undefined
          ? { phase: 'ready', sessionId: id, snapshot: previous.snapshot, error: outcome.error }
          : { phase: 'error', sessionId: id, error: outcome.error })
      } finally {
        inFlight = false
      }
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
    ? {
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        color: SW.ink,
        ...TYPE.metaTight,
      }
    : {
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: '12px 14px 18px',
        color: SW.ink,
        ...TYPE.body,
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
    <div data-swarm-v09-root="true" data-variant={variant} lang="zh-CN" style={wrapper}>
      <SwarmStyle />
      {view.phase === 'idle' ? (
        <p style={{ margin: 0, ...TYPE.body, color: SW.muted }}>未选择会话。</p>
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
