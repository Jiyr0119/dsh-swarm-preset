/**
 * Visual formation charts: the full network, the fleet timeline, the token
 * composition bar and the compact floating-panel mini rail.
 *
 * Quiet Precision (v0.10): every chart is drawn on the host surface as a neutral
 * ledger — ink text, 1px lines, accent for structure/data, green **only** for
 * running. There are no gradients, glows, shadows, keyframes or perpetual
 * animations; running is a static green dot + 2px green left bar + text.
 *
 * All four components are pure functions of a `FormationSnapshot` (plus an optional
 * measured width) and share the pure models in `formationGraphModel.ts`:
 * - `FormationNetwork` — neutral overview sheet: lead row → stage columns → seat
 *   cards (planned or real agent, nested descendants under their parent,
 *   `机动 / 未归位` 2-column list). The visual sheet is `role="img"` with a complete
 *   `aria-label`; every seat/member is also in a visually-hidden readable list
 *   outside the image, and the fold control lives outside `role="img"`.
 * - `TokenShareBar` — accent/neutral stacked bars (已归位 / 机动) with counts and
 *   unknown-token accounting. Only the bar is `role="img"`; the member legend is a
 *   real list outside it so screen readers can read member names and tokens.
 * - `FleetTimeline` — shared time axis and one real-text row per member (start/end
 *   markers, neutral track, static green running dot). Folded rows stay in a hidden
 *   readable list (only the hidden rows), so nothing is announced twice.
 * - `MiniFormationGraph` — compact 4-stage assign rail for the floating session
 *   card (stage number/name, bound x/y, state shape + text). Brand, title, facts,
 *   cost and receipt belong to `ReadyAside`.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/FormationGraph
 */
import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import type { AgentNode, FormationSnapshot } from '../shared'
import { MONO_STYLE, TYPE, type TypeRole } from './typography'
import { RADIUS, SW } from './formation/theme'
import { useContainerWidth } from './useContainerWidth'
import {
  FLEET_TIMELINE_CAPTION,
  FORMATION_GRAPH_FALLBACK_WIDTH,
  TOKEN_SCOPE_NOTE,
  buildFleetTimeline,
  buildFormationGraph,
  chooseFormationLayout,
  formatCompactTokens,
  tokenShare,
  type AgentStatus,
  type FleetTimelineModel,
  type FleetTimelineRow,
  type FormationGraphModel,
  type GraphAgentCard,
  type GraphSeatCard,
  type GraphStageColumn,
  type TokenShareMember,
  type TokenShareModel,
} from './formationGraphModel'

/** Mobile / unassigned root cards shown before the fold control appears. */
export const MOBILE_FOLD_LIMIT = 6
/** Fleet timeline rows shown before the fold control appears. */
export const TIMELINE_FOLD_LIMIT = 8

/** Mono + tabular numerals for ASCII numbers/ids/times, spread with a TYPE role. */
function mono(role: TypeRole, color: string = SW.ink): CSSProperties {
  return { ...TYPE[role], ...MONO_STYLE, color }
}

const foldButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  minHeight: 32,
  padding: '4px 11px',
  borderRadius: RADIUS.card,
  border: `1px solid ${SW.lineStrong}`,
  background: SW.card,
  color: SW.ink,
  ...TYPE.buttonSmall,
  cursor: 'pointer',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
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

/** Neutral label/chip base (Sans — Chinese text is never forced into mono). */
const chipBase: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 3,
  maxWidth: '100%',
  padding: '1px 6px',
  borderRadius: RADIUS.tag,
  border: `1px solid ${SW.line}`,
  background: SW.card,
  color: SW.muted,
  ...TYPE.labelMedium,
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'normal',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
  boxSizing: 'border-box',
}

/** W/R access chip: accent outline for write, dashed for read-only, dotted for other. */
function accessChipStyle(kind: 'write' | 'read' | 'other'): CSSProperties {
  if (kind === 'write') {
    return {
      ...chipBase,
      border: `1px solid ${SW.accent}`,
      background: SW.accentSoft,
      color: SW.ink,
      ...TYPE.label,
    }
  }
  if (kind === 'read') {
    return {
      ...chipBase,
      border: `1px dashed ${SW.lineStrong}`,
      background: SW.card,
      color: SW.muted,
    }
  }
  return {
    ...chipBase,
    border: `1px dotted ${SW.lineStrong}`,
    background: SW.sheet,
    color: SW.muted,
  }
}

/**
 * State shapes (never colour alone):
 * running = solid green dot; idle = hollow ring; unknown = dashed ring;
 * planned/unassigned = dashed square. Green means running only.
 */
function StatusDot({ status, size = 7 }: { status: AgentStatus; size?: number }): ReactNode {
  const base: CSSProperties = {
    display: 'inline-flex',
    flexShrink: 0,
    width: size,
    height: size,
    boxSizing: 'border-box',
  }
  if (status === 'running') {
    return <span data-state-shape="solid" aria-hidden="true" style={{ ...base, borderRadius: '50%', background: SW.green }} />
  }
  if (status === 'idle') {
    return <span data-state-shape="ring" aria-hidden="true" style={{ ...base, borderRadius: '50%', background: 'transparent', border: `1.5px solid ${SW.muted}` }} />
  }
  if (status === 'unknown') {
    return <span data-state-shape="dashed-ring" aria-hidden="true" style={{ ...base, borderRadius: '50%', background: 'transparent', border: `1.5px dashed ${SW.muted}` }} />
  }
  return <span data-state-shape="planned-ring" aria-hidden="true" style={{ ...base, borderRadius: 2, background: 'transparent', border: `1.3px dashed ${SW.muted}` }} />
}

function statusColor(status: AgentStatus): string {
  return status === 'running' ? SW.greenInk : SW.muted
}

function SwarmHubIcon({ size = 16 }: { size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="10" cy="10" r="2.6" fill="currentColor" stroke="none" />
      <circle cx="3.4" cy="5.2" r="1.5" />
      <circle cx="16.6" cy="5.2" r="1.5" />
      <circle cx="3.4" cy="14.8" r="1.5" />
      <circle cx="16.6" cy="14.8" r="1.5" />
      <path d="M5 6.3 7.8 8.4M15 6.3 12.2 8.4M5 13.7 7.8 11.6M15 13.7 12.2 11.6" />
    </svg>
  )
}

// ---------------------------------------------------------------------------
// Small shared visual atoms
// ---------------------------------------------------------------------------

function InheritedBadge({ agent }: { agent: GraphAgentCard }): ReactNode {
  if (agent.inheritedText === null) return null
  return (
    <span
      data-badge="inherited"
      title="继承上下文：token/回合/步数含继承历史"
      aria-label="继承上下文：token/回合/步数含继承历史"
      style={{ ...chipBase, border: `1px solid ${SW.line}`, background: SW.sheet, color: SW.muted }}
    >
      ↳ {agent.inheritedText}
    </span>
  )
}

function SourceBadge({ text }: { text: string | null }): ReactNode {
  if (text === null) return null
  return <span data-badge="source" style={chipBase}>{text}</span>
}

function AgentTags({ agent }: { agent: GraphAgentCard }): ReactNode {
  const tagStyle: CSSProperties = { ...chipBase, border: `1px dashed ${SW.muted}`, background: SW.sheet, color: SW.muted }
  return (
    <>
      {agent.inherited === true ? <InheritedBadge agent={agent} /> : null}
      {agent.orphan ? <span data-badge="orphan" style={tagStyle}>父级成环</span> : null}
      {agent.unassignedReason === 'duplicate-seat' ? <span data-badge="duplicate-seat" style={tagStyle}>席位已占</span> : null}
      {agent.unassignedReason === 'unknown-seat' ? <span data-badge="unknown-seat" style={tagStyle}>未知席位</span> : null}
    </>
  )
}

function AgentMeta({ agent }: { agent: GraphAgentCard }): ReactNode {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
      <div data-metrics="true" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '1px 6px', minWidth: 0, ...TYPE.metaTight, color: SW.muted }}>
        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, whiteSpace: 'nowrap' }}>
          <strong data-token-value="true" style={mono('kpiSmall', agent.tokens === null ? SW.muted : SW.ink)}>{agent.tokensText}</strong>
          <span>Token</span>
        </span>
        <span aria-hidden="true">·</span>
        <span data-counts="true">{agent.countsText}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '1px 6px', minWidth: 0, ...TYPE.metaTight, color: SW.muted }}>
        <span style={{ flexShrink: 0 }}>模型</span>
        <span
          data-agent-model="true"
          style={{ ...TYPE.metaTight, ...MONO_STYLE, color: agent.modelText === '—' ? SW.muted : SW.faint, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}
        >{agent.modelText}</span>
      </div>
    </div>
  )
}

/** Inner body of one real member (used inside a seat, as a mobile root and as a nested child). */
function AgentCore({ agent, mode, showName = true }: {
  agent: GraphAgentCard
  mode: 'seat' | 'mobile' | 'nested'
  showName?: boolean
}): ReactNode {
  return (
    <div
      data-chart={mode === 'seat' ? 'graph-seat-agent' : 'graph-agent'}
      data-agent={agent.agentId}
      data-parent-edge={mode === 'seat' && agent.parentId !== null ? `parent-child:${agent.parentId}->${agent.agentId}` : undefined}
      data-status={agent.status}
      data-assigned={agent.assigned ? 'true' : 'false'}
      style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 5px', minWidth: 0 }}>
        {mode === 'nested' ? (
          <span data-state-inline="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, ...TYPE.label, color: statusColor(agent.status) }}>
            <StatusDot status={agent.status} size={6} />
            {agent.statusText}
          </span>
        ) : null}
        {showName ? (
          <span
            data-agent-name="true"
            style={{ ...TYPE.name, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}
          >{agent.agentName}</span>
        ) : null}
        <SourceBadge text={agent.sourceText} />
        <AgentTags agent={agent} />
      </div>
      {mode === 'nested' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word' }}>↳ 来自 {agent.parentName}</span>
      ) : null}
      {mode === 'seat' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word' }}>↳ 父级 {agent.parentName}</span>
      ) : null}
      <AgentMeta agent={agent} />
      {agent.children.length > 0 ? <NestedAgentTree children={agent.children} parentId={agent.agentId} /> : null}
    </div>
  )
}

/** Nested unassigned descendants under one parent agent, each with a lineage edge. */
function NestedAgentTree({ children, parentId }: { children: readonly GraphAgentCard[]; parentId: string }): ReactNode {
  return (
    <div data-chart="graph-nested" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      {children.map((child) => (
        <div
          key={child.agentId}
          data-node={child.id}
          data-edge={`parent-child:${parentId}->${child.agentId}`}
          data-edge-kind="parent-child"
          style={{
            marginLeft: 2,
            paddingLeft: 7,
            borderLeft: child.status === 'running' ? `2px solid ${SW.green}` : `1px dashed ${SW.edge}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            minWidth: 0,
          }}
        >
          <AgentCore agent={child} mode="nested" />
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Lead, stages and seats (full network)
// ---------------------------------------------------------------------------

function LeadRow({ model }: { model: FormationGraphModel }): ReactNode {
  const { lead } = model
  const counts = model.ambiguous ? '成员计数 —' : `已入图 ${model.stats.totalAgents} · 机动 ${model.stats.mobile}`
  return (
    <div
      data-node="lead"
      style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '3px 7px', maxWidth: '100%', minWidth: 0 }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: SW.ink, flexShrink: 0 }}>
        <SwarmHubIcon size={16} />
      </span>
      <span style={{ ...TYPE.name, color: SW.ink, flexShrink: 0 }}>{lead.label}</span>
      <span data-lead-note="true" style={{ ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{lead.note}</span>
      {model.hasAgentData ? (
        <span data-lead-counts="true" style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.muted, whiteSpace: 'nowrap', flexShrink: 0 }}>
          {counts}
        </span>
      ) : null}
    </div>
  )
}

/** Aggregate stage state: running wins, then unknown, then idle, else planned. */
type StageState = 'running' | 'idle' | 'unknown' | 'planned'

function stageStateOf(stage: GraphStageColumn): StageState {
  if (stage.runningCount > 0) return 'running'
  if (stage.seats.length === 0) return 'planned'
  if (stage.seats.some((seat) => seat.status === 'unknown')) return 'unknown'
  if (stage.seats.some((seat) => seat.status === 'idle')) return 'idle'
  return 'planned'
}

function stageStatusText(stage: GraphStageColumn, state: StageState): string {
  if (state === 'running') return stage.runningCount > 1 ? `${stage.runningCount} 运行中` : '运行中'
  if (state === 'unknown') return '状态未知'
  if (state === 'idle') return '未运行'
  return stage.seats.length === 0 ? '无席位' : '未归位'
}

function StageHeaderView({ stage }: { stage: GraphStageColumn }): ReactNode {
  const progress = stage.seats.length === 0 ? 0 : Math.round((stage.boundCount / stage.seats.length) * 100)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '1px 6px', minWidth: 0 }}>
        <span data-stage-number="true" style={{ ...TYPE.field, ...MONO_STYLE, color: SW.accentInk, flexShrink: 0 }}>{stage.number}</span>
        <span data-stage-name="true" style={{ ...TYPE.card, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{stage.name}</span>
        <span data-stage-bound={stage.boundCount} style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.muted, whiteSpace: 'nowrap', flexShrink: 0 }}>
          {stage.seats.length === 0 ? '无席位' : `归位 ${stage.boundCount}/${stage.seats.length}`}
        </span>
      </div>
      {stage.seats.length === 0 ? null : (
        <span aria-hidden="true" data-stage-progress="true" style={{ display: 'block', height: 2, width: '100%', borderRadius: 2, background: SW.track, overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: `${progress}%`, borderRadius: 2, background: SW.accent }} />
        </span>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1px 6px', ...TYPE.metaTight, color: SW.muted, minWidth: 0 }}>
        <span data-stage-stage="true">并行宽 {stage.parallel}</span>
        {stage.runningCount > 0 ? (
          <span data-stage-running="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, ...TYPE.label, color: SW.greenInk }}>
            <StatusDot status="running" size={6} />
            {stage.runningCount} 运行中
          </span>
        ) : null}
        {stage.seats.length > 0 && stage.unfilledCount > 0 ? <span data-stage-unfilled="true">{stage.unfilledCount} 席未归位</span> : null}
      </div>
    </div>
  )
}

function SeatCardView({ seat }: { seat: GraphSeatCard }): ReactNode {
  const bound = seat.bound && seat.agent !== null
  const running = bound && seat.status === 'running'
  const planned = !bound
  const cardStyle: CSSProperties = {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 0,
    padding: '7px 8px 7px 9px',
    borderRadius: RADIUS.card,
    boxSizing: 'border-box',
    border: planned ? `1px dashed ${SW.lineStrong}` : `1px solid ${SW.line}`,
    backgroundColor: planned ? 'transparent' : SW.card,
  }
  return (
    <div
      data-chart="graph-seat"
      data-node={seat.id}
      data-edge={`stage-seat:${seat.roleKey}`}
      data-edge-kind="stage-seat"
      data-seat={seat.seatId ?? seat.roleKey}
      data-status={seat.status}
      data-bound={bound ? 'true' : 'false'}
      data-access={seat.accessKind}
      data-running={running ? 'true' : 'false'}
      className="sw-hover-card"
      style={cardStyle}
    >
      {running ? (
        <span
          aria-hidden="true"
          data-running-bar="true"
          style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 2, borderRadius: 2, background: SW.green }}
        />
      ) : null}
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px 5px', flexWrap: 'wrap', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <StatusDot status={seat.status} />
          <span style={{ ...TYPE.label, color: statusColor(seat.status) }}>{seat.statusText}</span>
        </span>
        <span style={{ marginLeft: 'auto', minWidth: 0, display: 'inline-flex' }}>
          <span data-access-chip={seat.accessKind} style={accessChipStyle(seat.accessKind)}>{seat.accessText}</span>
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '1px 5px', minWidth: 0 }}>
        <span style={{ ...TYPE.name, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{seat.roleName}</span>
        <span style={{ ...TYPE.metaTight, ...MONO_STYLE, color: SW.muted, wordBreak: 'break-all', minWidth: 0 }}>{seat.seatId ?? '无 id'}</span>
      </div>
      {bound && seat.agent !== null ? (
        <div data-edge={`seat-agent:${seat.roleKey}`} data-edge-kind="seat-agent" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <AgentCore agent={seat.agent} mode="seat" />
        </div>
      ) : (
        <div data-chart="graph-seat-planned" style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span style={{ ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word' }}>
            计划模型 <span style={mono('metaTight')}>{seat.model}</span> · 强度 <span style={mono('metaTight')}>{seat.effort}</span>
          </span>
          <span style={{ ...TYPE.metaTight, color: SW.muted }}>尚未绑定真实 agent；归位后显示在此</span>
        </div>
      )}
    </div>
  )
}

function StageColumnView({ stage }: { stage: GraphStageColumn }): ReactNode {
  return (
    <div
      data-chart="graph-stage"
      data-node={stage.id}
      data-stage={stage.number}
      data-lane={stage.number}
      style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}
    >
      <StageHeaderView stage={stage} />
      {stage.seats.length === 0 ? (
        <span style={{ ...TYPE.meta, color: SW.muted }}>本阶段无计划席位</span>
      ) : (
        <div data-stage-seats="true" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, minWidth: 0 }}>
          {stage.seats.map((seat) => <SeatCardView key={seat.id} seat={seat} />)}
        </div>
      )}
    </div>
  )
}

function MobileAgentView({ agent }: { agent: GraphAgentCard }): ReactNode {
  const running = agent.status === 'running'
  return (
    <div
      data-node={agent.id}
      data-edge={`mobile-agent:${agent.agentId}`}
      data-edge-kind="mobile-agent"
      data-running={running ? 'true' : 'false'}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        minWidth: 0,
        paddingLeft: running ? 7 : 0,
      }}
    >
      {running ? (
        <span
          aria-hidden="true"
          data-running-bar="true"
          style={{ position: 'absolute', left: 0, top: 2, bottom: 2, width: 2, borderRadius: 2, background: SW.green }}
        />
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 6px', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <StatusDot status={agent.status} size={7} />
          <span style={{ ...TYPE.label, color: statusColor(agent.status) }}>{agent.statusText}</span>
        </span>
        <span style={{ ...TYPE.name, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{agent.agentName}</span>
        <span style={{ ...TYPE.metaTight, color: SW.muted, flexShrink: 0 }}>机动 · 直属</span>
      </div>
      <AgentCore agent={agent} mode="mobile" showName={false} />
    </div>
  )
}

function MobileGroupView({ model, roots, collapsedCount, rootsId, foldControl }: {
  model: FormationGraphModel
  /** Roots to render (all, or the first N when folded). */
  roots: readonly GraphAgentCard[]
  /** Root cards hidden by the fold control (0 when fully expanded). */
  collapsedCount: number
  rootsId: string
  /** Fold/expand control for the mobile roots (rendered inside the details, outside role=img). */
  foldControl?: ReactNode
}): ReactNode {
  const { mobile } = model
  const empty = mobile.count === 0
  return (
    <section
      data-chart="graph-mobile"
      data-node="mobile"
      data-edge="lead-mobile"
      data-edge-kind="lead-mobile"
      data-empty={empty ? 'true' : 'false'}
      data-folded-roots={collapsedCount}
      aria-label={mobile.ariaLabel}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
        minWidth: 0,
        paddingTop: 8,
        boxSizing: 'border-box',
      }}
    >
      {empty ? (
        <p data-note="mobile-empty" style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {model.execution === 'empty' && model.ambiguous
            ? '可读范围内暂无可识别成员；无法据此判断没有机动成员（不显示 0）。'
            : '无机动成员：所有成员均已归位，或尚未派出额外成员。'}
        </p>
      ) : (
        <>
          {mobile.rootCount === 0 ? (
            <p data-note="mobile-nested-only" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              无直属机动成员；嵌套后代显示在对应父 agent 卡内。
            </p>
          ) : null}
          <div
            id={rootsId}
            data-mobile-roots="true"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px 20px', minWidth: 0 }}
          >
            {roots.map((agent) => <MobileAgentView key={agent.agentId} agent={agent} />)}
          </div>
          {collapsedCount > 0 ? (
            <p data-note="mobile-folded" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              已折叠 {collapsedCount} 个机动根成员（含其嵌套子成员）；用下方按钮展开，完整成员始终在可读列表中。
            </p>
          ) : null}
          {mobile.orphanCount > 0 || mobile.duplicateCount > 0 || mobile.unknownSeatCount > 0 ? (
            <p data-note="mobile-caveats" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {[
                mobile.orphanCount > 0 ? `${mobile.orphanCount} 个父级成环/自指（已回退到主理人下）` : null,
                mobile.duplicateCount > 0 ? `${mobile.duplicateCount} 个席位已占` : null,
                mobile.unknownSeatCount > 0 ? `${mobile.unknownSeatCount} 个席位不在当前编队` : null,
              ].filter((part): part is string => part !== null).join(' · ')}
            </p>
          ) : null}
          {foldControl}
        </>
      )}
    </section>
  )
}

/** Static neutral connector bus from the lead to every stage column (wide layout). */
function LeadStageBus({ stages }: { stages: readonly GraphStageColumn[] }): ReactNode {
  if (stages.length === 0) return null
  const count = stages.length
  const y = 5
  const bottom = 22
  return (
    <svg
      aria-hidden="true"
      data-graph-bus="true"
      viewBox={`0 0 100 ${bottom}`}
      preserveAspectRatio="none"
      style={{ display: 'block', width: '100%', height: bottom, overflow: 'visible' }}
    >
      {stages.map((stage, index) => {
        const x = ((index + 0.5) / count) * 100
        const active = stage.runningCount > 0
        const path = count === 1 ? `M 50 0 V ${bottom}` : `M 50 0 V ${y} H ${x} V ${bottom}`
        return (
          <g key={stage.id}>
            <path
              data-edge={`lead-stage:${stage.index}`}
              data-edge-kind="lead-stage"
              data-active={active ? 'true' : 'false'}
              d={path}
              fill="none"
              stroke={active ? SW.accent : SW.edge}
              strokeWidth={active ? 1.5 : 1}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <rect
              x={Math.max(0, Math.min(99.2, x - 0.4))}
              y={bottom - 3}
              width={0.8}
              height={3}
              fill={active ? SW.accent : SW.edgeStrong}
            />
          </g>
        )
      })}
    </svg>
  )
}

function ReadableMemberList({ model }: { model: FormationGraphModel }): ReactNode {
  const members: Array<{ key: string; text: string }> = [{ key: 'lead', text: `主理人：${model.lead.note}` }]
  for (const stage of model.stages) {
    members.push({ key: `stage-${stage.index}`, text: `阶段 ${stage.number} ${stage.name}：并行宽 ${stage.parallel}，已归位 ${stage.boundCount}/${stage.seats.length}` })
    for (const seat of stage.seats) {
      members.push({ key: seat.id, text: seat.ariaLabel })
      // Nested descendants under a seated agent are part of the readable member list too.
      const visitNested = (cards: readonly GraphAgentCard[]): void => {
        for (const card of cards) {
          members.push({ key: `nested-${card.agentId}`, text: `机动 / 未归位（嵌套）：${card.ariaLabel}` })
          visitNested(card.children)
        }
      }
      if (seat.agent !== null) visitNested(seat.agent.children)
    }
  }
  if (model.hasAgentData) {
    const mobileAgents: GraphAgentCard[] = []
    const visit = (cards: readonly GraphAgentCard[]): void => {
      for (const card of cards) {
        mobileAgents.push(card)
        visit(card.children)
      }
    }
    visit(model.mobile.roots)
    if (mobileAgents.length === 0) {
      members.push({
        key: 'mobile-empty',
        text: model.execution === 'empty' && model.ambiguous
          ? '机动 / 未归位：可读范围内暂无可识别成员'
          : '机动 / 未归位：无成员',
      })
    }
    for (const agent of mobileAgents) members.push({ key: `mobile-${agent.agentId}`, text: `机动 / 未归位：${agent.ariaLabel}` })
  }
  return (
    <ul aria-label="编队成员可读列表" data-graph-readable-list="true" style={{ ...srOnly, listStyle: 'none', margin: 0, padding: 0 }}>
      {members.map((member) => <li key={member.key}>{member.text}</li>)}
    </ul>
  )
}

/**
 * One compact visible summary note (keeps the ledger short). The full caveat list
 * (including the complete Token scope) stays in the role=img aria-label and in the
 * panel's 「数据来源与口径」/成本脚注; collision details stay in the mobile details.
 */
function visibleGraphNoteOf(model: FormationGraphModel): string | null {
  if (!model.hasAgentData) {
    const first = model.notes[0] ?? ''
    if (first.startsWith('旧 Host 或缺少 agentNodes')) return '缺少 agentNodes：编队图/执行数据不可用，仅显示计划层。'
    return first === '' ? null : first
  }
  if (model.execution === 'empty') {
    return model.ambiguous
      ? '可读范围内暂无可识别成员：不据此判断为 0（仅显示计划席位）。'
      : '当前没有子代理成员；计划席位均未归位。'
  }
  const parts: string[] = []
  if (model.truncated && model.hiddenByLimit !== null) {
    parts.push(`最多显示 32 个，另有 ${model.hiddenByLimit} 个未入图；计数仅基于已入图 ${model.stats.totalAgents} 个成员`)
  } else if (model.atLimit) {
    parts.push('最多显示 32 个；可能另有成员未入图')
  }
  if (model.partial) parts.push('目录部分可读，成员图可能不完整')
  const missing = model.notes.map((note) => /^含 (\d+) 个已归位席未显示/.exec(note)).find((match) => match !== null)
  if (missing !== undefined && missing !== null) parts.push(`含 ${missing[1]} 个已归位席未显示在成员列表中（不伪造节点）`)
  if (model.stats.inherited > 0) parts.push('Token 已知合计含继承历史（可能重复）')
  if (model.notes.includes(TOKEN_SCOPE_NOTE)) parts.push('Token 口径见「会话成本」与「数据来源与口径」')
  return parts.length === 0 ? null : `${parts.join('；')}。`
}

export interface FormationNetworkProps {
  readonly snapshot: FormationSnapshot
  /** Explicit container width; when omitted the component measures its wrapper. */
  readonly width?: number
}

/**
 * The full formation network: lead → stage columns → seats/members + mobile group.
 * Renders a plan-only graph (with a clear note) when execution data is unavailable.
 */
export function FormationNetwork({ snapshot, width }: FormationNetworkProps): ReactNode {
  const measured = useContainerWidth(FORMATION_GRAPH_FALLBACK_WIDTH)
  const effectiveWidth = width ?? measured.width
  const model = buildFormationGraph(snapshot, effectiveWidth)
  const [mobileExpanded, setMobileExpanded] = useState(false)
  const mobileRootsId = useId()
  if (!model.available) {
    return (
      <div ref={measured.ref} data-chart="formation-network" data-available="false" style={{ minWidth: 0 }}>
        <p style={{ margin: 0, ...TYPE.body, color: SW.muted }}>尚未选择编队方向：无编队图。</p>
      </div>
    )
  }
  const wide = model.layout === 'wide'
  const foldableRoots = model.hasAgentData && model.mobile.roots.length > MOBILE_FOLD_LIMIT
  const folded = foldableRoots && !mobileExpanded
  const visibleRoots = folded ? model.mobile.roots.slice(0, MOBILE_FOLD_LIMIT) : model.mobile.roots
  const hiddenRoots = model.mobile.roots.length - visibleRoots.length
  const dense = model.stats.running > 16
  const ariaLabel = folded
    ? `${model.ariaLabel}；当前折叠：机动根成员显示前 ${MOBILE_FOLD_LIMIT}/${model.mobile.roots.length} 个（另 ${hiddenRoots} 个已折叠，可用图外按钮展开，完整成员见可读列表）`
    : model.ariaLabel
  const graphNote = visibleGraphNoteOf(model)
  const mobileSummary = model.ambiguous
    ? '成员计数 —'
    : `${model.mobile.count} 人${model.mobile.runningCount > 0 ? ` · ${model.mobile.runningCount} 运行中` : ''}`
  const foldControl = foldableRoots ? (
    <div data-graph-fold="mobile" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 9px', minWidth: 0 }}>
      <button
        type="button"
        className="sw-fold-btn"
        data-fold-button="mobile"
        aria-expanded={mobileExpanded}
        aria-controls={mobileRootsId}
        onClick={() => setMobileExpanded((value) => !value)}
        style={foldButtonStyle}
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true" style={{ transform: mobileExpanded ? 'rotate(180deg)' : undefined, flexShrink: 0 }}>
          <path d="M2.5 4.5 6 8l3.5-3.5" />
        </svg>
        {mobileExpanded ? `收起机动成员（保留前 ${MOBILE_FOLD_LIMIT} 个）` : `展开其余 ${hiddenRoots} 个机动成员`}
      </button>
      <span data-graph-fold-status="mobile" style={{ ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        当前显示 {visibleRoots.length}/{model.mobile.roots.length} 个机动根成员（共 {model.mobile.count} 人）；完整成员始终在可读列表中。
      </span>
    </div>
  ) : null
  return (
    <div
      ref={measured.ref}
      data-chart="formation-network"
      data-swarm-v09="network"
      data-layout={model.layout}
      data-execution={model.execution}
      data-has-agent-data={model.hasAgentData ? 'true' : 'false'}
      data-node-count={model.stages.length}
      data-edge-count={model.edges.length}
      data-mobile-folded={folded ? 'true' : 'false'}
      data-mobile-root-count={model.mobile.roots.length}
      data-mobile-shown-roots={visibleRoots.length}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, width: '100%', boxSizing: 'border-box' }}
    >
      {/* Legend + key sit outside role=img so they are real, readable text (and the W/R
          key is stated once; the sheet itself carries only the ledger). */}
      <div
        data-graph-legend="true"
        data-graph-foot="true"
        aria-label="编队图例"
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 10px', minWidth: 0, ...TYPE.metaTight, color: SW.muted }}
      >
        {model.hasAgentData ? (
          <>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StatusDot status="running" size={7} />
              运行中
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StatusDot status="idle" size={7} />
              未运行
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StatusDot status="unknown" size={7} />
              状态未知
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <StatusDot status="planned" size={7} />
              未归位
            </span>
          </>
        ) : null}
        <span>W 写域 · R 只读 · ↳ 继承 / 嵌套 · 虚线 = 计划席位</span>
        <span style={{ marginLeft: 'auto', color: SW.faint }}>连线 = 归属 · 只读</span>
      </div>
      <div
        role="img"
        aria-label={ariaLabel}
        data-graph-visual="true"
        data-swarm-dense={dense ? 'true' : 'false'}
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          minWidth: 0,
          padding: '10px 12px 10px',
          borderRadius: RADIUS.sheet,
          border: `1px solid ${SW.line}`,
          background: SW.sheet,
          boxSizing: 'border-box',
        }}
      >
        {wide ? (
          <>
            <LeadRow model={model} />
            <LeadStageBus stages={model.stages} />
            {model.stages.length > 0 ? (
              <div
                data-graph-columns="true"
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${model.stages.length}, minmax(0, 1fr))`,
                  gap: 10,
                  alignItems: 'start',
                  minWidth: 0,
                }}
              >
                {model.stages.map((stage) => <StageColumnView key={stage.id} stage={stage} />)}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <LeadRow model={model} />
            <div
              data-graph-rail="true"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                minWidth: 0,
                marginLeft: 2,
                paddingLeft: 12,
                borderLeft: `1px solid ${SW.edge}`,
                boxSizing: 'border-box',
              }}
            >
              {model.stages.map((stage) => (
                <div key={stage.id} data-edge={`lead-stage:${stage.index}`} data-edge-kind="lead-stage" style={{ minWidth: 0 }}>
                  <StageColumnView stage={stage} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {/* 机动 / 未归位 is a default-closed disclosure OUTSIDE role=img: the sheet stays the
          image; the summary is a real control; members stay in the DOM, in the aria label
          and in the always-available readable list. */}
      {model.hasAgentData ? (
        <details data-mobile-details="true" style={{ minWidth: 0 }}>
          <summary
            data-mobile-summary="true"
            style={{ cursor: 'pointer', minHeight: 32, padding: '6px 2px 2px', boxSizing: 'border-box', ...TYPE.nameTight, color: SW.ink }}
          >
            机动 / 未归位：{mobileSummary}
            <span style={{ marginLeft: 8, ...TYPE.metaTight, color: SW.muted }}>直属未归位 + 嵌套后代（展开）</span>
          </summary>
          <MobileGroupView
            model={model}
            roots={visibleRoots}
            collapsedCount={folded ? hiddenRoots : 0}
            rootsId={mobileRootsId}
            foldControl={foldControl}
          />
        </details>
      ) : null}
      <ReadableMemberList model={model} />
      {graphNote === null ? null : (
        <p
          data-note={model.execution === 'empty' ? 'graph-empty' : 'graph'}
          style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
        >
          {graphNote}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Fleet timeline
// ---------------------------------------------------------------------------

function formatSharePercent(percent: number): string {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`
}

/** Per-row caveat (kept in the model aria-label; repeated as sr-only text for visible rows). */
function timelineTailOf(row: FleetTimelineRow): string {
  if (row.trackState !== 'drawn') return '未绘制轨道'
  if (row.kind === 'running') return '运行中不等于完成'
  if (row.kind === 'ended') return '时间线终点不代表完成'
  if (row.kind === 'start') return '仅画起点'
  return '未绘制轨道'
}

function TimelineRowView({ row }: { row: FleetTimelineRow }): ReactNode {
  const hasTrack = row.trackState === 'drawn' && row.startPercent !== null
  const running = row.kind === 'running'
  const barStyleName: 'running' | 'ended-idle' | 'ended-unknown' | 'none' = running
    ? 'running'
    : row.kind === 'ended'
      ? (row.status === 'unknown' ? 'ended-unknown' : 'ended-idle')
      : 'none'
  const barBackground = barStyleName === 'running'
    ? SW.accent
    : barStyleName === 'ended-unknown'
      ? 'transparent'
      : SW.edgeStrong
  return (
    <li
      data-chart="fleet-row"
      data-agent={row.agentId}
      data-kind={row.kind}
      data-track-state={row.trackState}
      data-status={row.status}
      data-assigned={row.assigned ? 'true' : 'false'}
      data-seat={row.seatId ?? ''}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        padding: '7px 8px 7px 9px',
        borderRadius: RADIUS.card,
        border: `1px solid ${SW.line}`,
        background: SW.card,
        boxSizing: 'border-box',
      }}
    >
      {running ? (
        <span
          aria-hidden="true"
          data-running-bar="true"
          style={{ position: 'absolute', left: 0, top: 7, bottom: 7, width: 2, borderRadius: 2, background: SW.green }}
        />
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 6px', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <StatusDot status={row.status} size={7} />
          <span style={{ ...TYPE.label, color: statusColor(row.status) }}>{row.statusText}</span>
        </span>
        <span style={{ ...TYPE.name, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{row.agentName}</span>
        <span
          data-row-placement="true"
          style={{ ...chipBase, border: `1px ${row.assigned ? 'solid' : 'dashed'} ${SW.lineStrong}`, color: SW.muted, flexShrink: 0 }}
        >
          {row.assigned && row.roleName !== null ? `${row.roleName}${row.seatId === null ? '' : ` · ${row.seatId}`}` : '机动 / 未归位'}
        </span>
        {row.inherited === true ? (
          <span
            data-badge="inherited"
            aria-label="继承上下文：token/回合/步数含继承历史"
            style={{ ...chipBase, border: `1px solid ${SW.line}`, background: SW.sheet, color: SW.muted, flexShrink: 0 }}
          >↳ {row.inheritedText ?? '继承上下文'}</span>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, flexShrink: 0 }}>
          <span style={{ ...TYPE.metaTight, color: SW.muted }}>Token</span>
          <strong data-token-value="true" style={mono('kpiSmall', row.tokens === null ? SW.muted : SW.ink)}>{row.tokensText}</strong>
          {row.tokenPercent === null ? null : (
            <span
              aria-hidden="true"
              data-token-mini-bar="true"
              style={{ position: 'relative', display: 'inline-block', width: 34, height: 4, borderRadius: 2, background: SW.track, overflow: 'hidden', boxSizing: 'border-box' }}
            >
              <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${row.tokenPercent}%`, background: SW.accent }} />
            </span>
          )}
        </span>
      </div>
      {hasTrack && row.startPercent !== null ? (
        <div aria-hidden="true" data-track="true" style={{ position: 'relative', height: 20, minWidth: 0, padding: '0 5px', boxSizing: 'border-box' }}>
          <span style={{ position: 'absolute', left: 5, right: 5, top: 9, height: 2, borderRadius: 2, background: SW.track }} />
          <span style={{ position: 'absolute', left: 5, right: 5, top: 0, bottom: 0 }}>
            {row.kind !== 'start' && row.endPercent !== null ? (
              <span
                data-timeline-bar="true"
                data-bar-style={barStyleName}
                style={{
                  position: 'absolute',
                  left: `${Math.min(row.startPercent, row.endPercent)}%`,
                  width: `${Math.max(Math.abs(row.endPercent - row.startPercent), 0.8)}%`,
                  top: 7,
                  height: 6,
                  borderRadius: 3,
                  background: barBackground,
                  border: barStyleName === 'ended-unknown' ? `1px dashed ${SW.muted}` : undefined,
                  boxSizing: 'border-box',
                }}
              />
            ) : null}
            <span
              data-timeline-start="true"
              style={{
                position: 'absolute',
                left: `calc(${row.startPercent}% - 4px)`,
                top: 5,
                width: 8,
                height: 8,
                borderRadius: '50%',
                boxSizing: 'border-box',
                background: SW.card,
                border: `1.5px solid ${SW.accent}`,
              }}
            />
            {row.kind === 'running' && row.endPercent !== null ? (
              <span
                data-timeline-end="running"
                style={{
                  position: 'absolute',
                  left: `calc(${row.endPercent}% - 5px)`,
                  top: 4,
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  boxSizing: 'border-box',
                  background: SW.green,
                  border: `2px solid ${SW.card}`,
                }}
              />
            ) : null}
            {row.kind === 'ended' && row.endPercent !== null ? (
              <span
                data-timeline-end="ended"
                data-end-status={row.status}
                style={{
                  position: 'absolute',
                  left: `calc(${row.endPercent}% - 4px)`,
                  top: 5,
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  boxSizing: 'border-box',
                  background: row.status === 'unknown' ? SW.card : SW.accent,
                  border: `1px solid ${row.status === 'unknown' ? SW.muted : SW.accent}`,
                  transform: 'rotate(45deg)',
                }}
              />
            ) : null}
            {row.kind === 'running' && row.activeSincePercent !== null ? (
              <span
                data-timeline-active-since="true"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: `calc(${row.activeSincePercent}% - 1px)`,
                  top: 4,
                  width: 2,
                  height: 12,
                  borderRadius: 2,
                  background: SW.ink,
                  opacity: 0.55,
                }}
              />
            ) : null}
          </span>
        </div>
      ) : (
        <div data-track="none" style={{ display: 'flex', alignItems: 'center', gap: 5, minHeight: 20, ...TYPE.metaTight, color: SW.muted, minWidth: 0 }}>
          <span aria-hidden="true" style={{ ...TYPE.metaTight, ...MONO_STYLE, color: SW.muted, flexShrink: 0 }}>—</span>
          <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>
            {row.trackState === 'missing-observed' ? '观察时间缺失：未绘制轨道（不使用当前时间代替）' : '缺少创建时间：未绘制轨道'}
          </span>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 8px', minWidth: 0, ...TYPE.metaTight, color: SW.muted }}>
        <span data-row-text="true" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{row.text}</span>
        <span data-counts="true" style={{ flexShrink: 0 }}>{row.countsText}</span>
        <span data-row-tail="true" style={srOnly}>{timelineTailOf(row)}</span>
      </div>
    </li>
  )
}

export interface FleetTimelineProps {
  readonly snapshot: FormationSnapshot
  /** Explicit container width; when omitted the component measures its wrapper. */
  readonly width?: number
}

/**
 * Fleet timeline: shared axis (min createdAt → observed time) with one real-text row
 * per member. Running rows extend to the observed time; no row invents an end.
 * Folded rows remain in a hidden readable list so each row is announced once.
 */
export function FleetTimeline({ snapshot, width }: FleetTimelineProps): ReactNode {
  const measured = useContainerWidth(FORMATION_GRAPH_FALLBACK_WIDTH)
  const effectiveWidth = width ?? measured.width
  const wide = chooseFormationLayout(effectiveWidth) === 'wide'
  const model: FleetTimelineModel = buildFleetTimeline(snapshot)
  const [timelineExpanded, setTimelineExpanded] = useState(false)
  const rowsId = useId()
  const hasRows = model.rows.length > 0
  const foldable = model.rows.length > TIMELINE_FOLD_LIMIT
  const folded = foldable && !timelineExpanded
  const visibleRows = folded ? model.rows.slice(0, TIMELINE_FOLD_LIMIT) : model.rows
  const hiddenRows = model.rows.slice(visibleRows.length)
  const hiddenCount = model.rows.length - visibleRows.length
  const axisStartText = model.axisStart === null ? '—' : formatClockOf(model.axisStart)
  const axisEndText = model.axisEnd === null ? '—' : formatClockOf(model.axisEnd)
  const groupLabel = folded
    ? `${model.ariaLabel}；当前折叠：显示前 ${visibleRows.length}/${model.rows.length} 行（另 ${hiddenCount} 行在可读列表中，可用上方按钮展开）`
    : model.ariaLabel
  return (
    <div
      ref={measured.ref}
      data-chart="fleet-timeline"
      data-swarm-v09="timeline"
      data-can-draw={model.canDraw ? 'true' : 'false'}
      data-row-count={model.rows.length}
      data-shown-row-count={visibleRows.length}
      data-row-folded={folded ? 'true' : 'false'}
      data-execution={model.execution}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, width: '100%', boxSizing: 'border-box' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, ...TYPE.card, color: SW.ink }}>舰队时间线</h4>
        <span style={{ ...TYPE.metaTight, color: SW.muted }}>共享时间轴 · 只读</span>
        {hasRows ? (
          <span style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.muted, whiteSpace: 'nowrap' }}>
            {model.rows.length} 行{model.canDraw ? ` · ${axisStartText} → ${axisEndText}` : ''}{folded ? ` · 显示前 ${visibleRows.length} 行` : ''}
          </span>
        ) : null}
        {foldable ? (
          <button
            type="button"
            className="sw-fold-btn"
            data-fold-button="timeline"
            aria-expanded={timelineExpanded}
            aria-controls={rowsId}
            onClick={() => setTimelineExpanded((value) => !value)}
            style={foldButtonStyle}
          >
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.6} aria-hidden="true" style={{ transform: timelineExpanded ? 'rotate(180deg)' : undefined, flexShrink: 0 }}>
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
            {timelineExpanded ? `收起至前 ${TIMELINE_FOLD_LIMIT} 行` : `展开其余 ${hiddenCount} 行`}
          </button>
        ) : null}
      </div>
      {!hasRows ? (
        <p data-note="timeline-empty" style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {model.notes[0] ?? '暂无时间线数据。'}
        </p>
      ) : (
        <div role="group" aria-label={groupLabel} data-timeline-group="true" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          {model.canDraw && model.axisStart !== null && model.axisEnd !== null ? (
            <div aria-hidden="true" data-axis="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0, padding: '0 2px', ...TYPE.metaTight, color: SW.muted }}>
              <span data-axis-start="true" style={mono('metaTight', SW.muted)}>{axisStartText}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <span aria-hidden="true" style={{ width: 14, height: 2, borderRadius: 2, background: SW.edgeStrong }} />
                <span>起点 → 终点</span>
              </span>
              <span data-axis-end="true" style={mono('metaTight', SW.muted)}>{axisEndText}</span>
            </div>
          ) : null}
          <ul
            id={rowsId}
            data-timeline-rows="true"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'grid',
              gridTemplateColumns: wide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
              gap: 6,
              minWidth: 0,
            }}
          >
            {visibleRows.map((row) => <TimelineRowView key={row.agentId} row={row} />)}
          </ul>
          {folded && hiddenRows.length > 0 ? (
            <>
              <p data-note="timeline-fold" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                已折叠 {hiddenCount} 行（默认显示前 {TIMELINE_FOLD_LIMIT} 行）；未显示的行保留在可读列表中，用上方按钮展开。
              </p>
              <ul aria-label="舰队时间线可读列表" data-timeline-readable-list="true" style={{ ...srOnly, listStyle: 'none', margin: 0, padding: 0 }}>
                {hiddenRows.map((row) => <li key={row.agentId}>{row.ariaLabel}</li>)}
              </ul>
            </>
          ) : null}
          {model.notes.map((note) => (
            <p key={note} data-note="timeline" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {note}
            </p>
          ))}
          <p data-caption="timeline" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {FLEET_TIMELINE_CAPTION}
          </p>
        </div>
      )}
      {!hasRows && model.notes.length > 1 ? model.notes.slice(1).map((note) => (
        <p key={note} data-note="timeline" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{note}</p>
      )) : null}
    </div>
  )
}

function formatClockOf(ms: number): string {
  try {
    const date = new Date(ms)
    if (Number.isNaN(date.getTime())) return '—'
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
  } catch {
    return '—'
  }
}

// ---------------------------------------------------------------------------
// Token share bar
// ---------------------------------------------------------------------------

export interface TokenShareBarProps {
  /** Member nodes; `undefined` means execution data is unavailable (old Host / catalog). */
  readonly nodes?: readonly AgentNode[]
  readonly plannedSeatIds?: ReadonlySet<string>
  readonly execution?: 'live' | 'empty' | 'unavailable'
  /** Empty listing that cannot be read as zero members (partial catalog / unreadable rows). */
  readonly ambiguous?: boolean
}

function tokenBarSegmentStyle(member: TokenShareMember): CSSProperties {
  return {
    position: 'relative',
    display: 'block',
    height: '100%',
    minWidth: 2,
    width: `${member.percent}%`,
    boxSizing: 'border-box',
    // Accent = assigned (darker for inherited), neutral edge = mobile. Inherited is
    // also stated in the legend; the fill never relies on colour alone.
    background: member.assigned ? (member.inherited ? SW.accentInk : SW.accent) : SW.edgeStrong,
    borderRight: `1px solid ${SW.sheet}`,
  }
}

function TokenShareHeader(): ReactNode {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
      <h4 style={{ margin: 0, ...TYPE.card, color: SW.ink }}>Token 构成</h4>
      <span style={{ ...TYPE.metaTight, color: SW.muted }}>已归位 / 机动 · 子代理口径（不含主理人）</span>
    </div>
  )
}

/**
 * Token composition bar: 已归位 vs 机动 token segments (running members get a static
 * green underline), count chips, a real member legend and explicit unknown accounting.
 * Only the bar is `role="img"`; the legend sits outside it so member names/tokens are read.
 */
export function TokenShareBar({ nodes, plannedSeatIds, execution, ambiguous = false }: TokenShareBarProps): ReactNode {
  const state = execution ?? (nodes === undefined ? 'unavailable' : nodes.length === 0 ? 'empty' : 'live')
  if (state === 'unavailable') {
    return (
      <div data-chart="token-share" data-execution="unavailable" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <TokenShareHeader />
        <p data-note="token-share" style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          旧 Host 或目录不可读：Token 构成不可用（不显示 0）。
        </p>
      </div>
    )
  }
  const nodesList = nodes ?? []
  if (state === 'empty') {
    const emptyModel = tokenShare([], plannedSeatIds)
    const note = ambiguous
      ? '可读范围内暂无可识别成员（目录部分可读或存在无法识别的行）；无法判断没有子代理，Token 构成不可用（不显示 0）。'
      : '尚无子代理成员：暂无 Token 数据。'
    return (
      <div data-chart="token-share" data-execution="empty" data-ambiguous={ambiguous ? 'true' : 'false'} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <TokenShareHeader />
        <div role="img" aria-label={ambiguous ? 'Token 构成：可读范围内暂无可识别成员，无法判断是否为空' : emptyModel.ariaLabel} data-token-share-visual="true">
          <p data-note="token-share" style={{ margin: 0, ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{note}</p>
        </div>
      </div>
    )
  }
  const model: TokenShareModel = tokenShare(nodesList, plannedSeatIds)
  const shownMembers = model.members.slice(0, 8)
  const hiddenMembers = model.members.length - shownMembers.length
  const totalKnown = model.total
  const inheritedSuffix = model.inheritedCount > 0 && totalKnown !== null ? '（含继承）' : ''
  return (
    <div data-chart="token-share" data-execution="live" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, ...TYPE.card, color: SW.ink }}>Token 构成</h4>
        <span style={{ ...TYPE.metaTight, color: SW.muted }}>
          已归位 / 机动 · 成员占比 · 非成本结论{model.inheritedCount > 0 ? ' · 含继承历史' : ''}
        </span>
        <span data-token-total="true" style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.muted, whiteSpace: 'nowrap' }}>
          已知合计 <strong style={mono('labelMedium', totalKnown === null ? SW.muted : SW.ink)}>{model.totalText}</strong>{inheritedSuffix}
        </span>
      </div>
      <div
        role="img"
        aria-label={model.ariaLabel}
        data-token-share-visual="true"
        data-token-share-bar="true"
        style={{
          display: 'flex',
          alignItems: 'stretch',
          width: '100%',
          height: 8,
          minWidth: 0,
          borderRadius: 2,
          background: SW.track,
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        {totalKnown === null || model.members.length === 0 ? (
          <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', ...TYPE.metaTight, color: SW.muted }}>—</span>
        ) : model.members.map((member) => (
          <span
            key={member.agentId}
            data-token-segment={member.agentId}
            data-assigned={member.assigned ? 'true' : 'false'}
            data-running={member.running ? 'true' : 'false'}
            data-inherited={member.inherited ? 'true' : 'false'}
            style={tokenBarSegmentStyle(member)}
          >
            {member.running ? (
              <span
                aria-hidden="true"
                data-running-underline="true"
                style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, background: SW.green }}
              />
            ) : null}
          </span>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 5px', minWidth: 0 }} data-token-chips="true">
        <span data-chip="token-assigned" style={{ ...chipBase, border: `1px solid ${SW.accent}`, color: SW.ink }}>
          已归位 {model.counts.assigned} 人 · {totalKnown === null ? '—' : `${formatCompactTokens(model.assignedTokens)}（${formatSharePercent(model.assignedPercent)}）`}
        </span>
        <span data-chip="token-mobile" style={{ ...chipBase, border: `1px dashed ${SW.lineStrong}`, color: SW.ink }}>
          机动 {model.counts.mobile} 人 · {totalKnown === null ? '—' : `${formatCompactTokens(model.mobileTokens)}（${formatSharePercent(model.mobilePercent)}）`}
        </span>
        <span data-chip="token-running" style={{ ...chipBase, color: SW.ink }}>
          <StatusDot status="running" size={6} />
          运行中 {model.counts.running} 人 · {totalKnown === null ? '—' : formatCompactTokens(model.runningTokens)}
        </span>
        <span data-chip="token-coverage" style={{ ...chipBase, border: `1px dashed ${SW.lineStrong}` }}>
          有读数 {model.counts.knownTokens}/{model.counts.total}
        </span>
        {model.inheritedCount > 0 ? (
          <span data-chip="token-inherited" style={{ ...chipBase, border: `1px solid ${SW.lineStrong}`, background: SW.sheet, color: SW.muted }}>
            含继承 {model.inheritedCount} 人（合计可能重复）
          </span>
        ) : null}
        {model.unknownTokens > 0 ? (
          <span data-chip="token-unknown" style={{ ...chipBase, border: `1px dashed ${SW.muted}` }}>
            Token 未知 {model.unknownTokens} 人（不计入合计，不按 0 计）
          </span>
        ) : null}
      </div>
      {shownMembers.length > 0 ? (
        <ul aria-label="Token 构成成员图例" data-token-legend="true" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '3px 10px', minWidth: 0 }}>
          {shownMembers.map((member) => (
            <li
              key={member.agentId}
              data-token-member={member.agentId}
              data-assigned={member.assigned ? 'true' : 'false'}
              data-running={member.running ? 'true' : 'false'}
              data-inherited={member.inherited ? 'true' : 'false'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, maxWidth: '100%', ...TYPE.metaTight, color: SW.muted }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  flexShrink: 0,
                  borderRadius: 2,
                  background: member.assigned ? (member.inherited ? SW.accentInk : SW.accent) : SW.edgeStrong,
                }}
              />
              <span style={{ ...TYPE.name, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{member.agentName}</span>
              {member.inherited ? (
                <span data-badge="inherited" style={{ ...chipBase, padding: '0 4px', background: SW.sheet, color: SW.muted, flexShrink: 0 }}>↳ 含继承</span>
              ) : null}
              {member.running ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, ...TYPE.label, color: SW.greenInk, flexShrink: 0 }}>
                  <StatusDot status="running" size={6} />
                  运行中
                </span>
              ) : null}
              <span style={{ ...TYPE.metaTight, ...MONO_STYLE, color: SW.muted, flexShrink: 0 }}>{member.tokensText} · {formatSharePercent(member.percent)}</span>
            </li>
          ))}
          {hiddenMembers > 0 ? (
            <li data-token-legend-more="true" style={{ ...TYPE.metaTight, color: SW.muted }}>+{hiddenMembers} 个较小成员（见上方分段）</li>
          ) : null}
        </ul>
      ) : null}
      {model.notes.map((note) => (
        <p key={note} data-note="token-share" style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{note}</p>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mini formation graph (floating session card): compact 4-stage rail only
// ---------------------------------------------------------------------------

function MiniReadableList({ model }: { model: FormationGraphModel }): ReactNode {
  const items: string[] = [`主理人：${model.lead.note}`]
  for (const stage of model.stages) {
    const state = stageStateOf(stage)
    items.push(`阶段 ${stage.number} ${stage.name}：归位 ${stage.boundCount}/${stage.seats.length}，${stageStatusText(stage, state)}`)
    for (const seat of stage.seats) {
      items.push(seat.ariaLabel)
      if (seat.agent === null) continue
      const visitNested = (cards: readonly GraphAgentCard[]): void => {
        for (const card of cards) {
          items.push(`嵌套：${card.ariaLabel}`)
          visitNested(card.children)
        }
      }
      visitNested(seat.agent.children)
    }
  }
  if (model.hasAgentData) {
    items.push(model.mobile.ariaLabel)
    const visitMobile = (cards: readonly GraphAgentCard[]): void => {
      for (const card of cards) {
        items.push(`机动 / 未归位：${card.ariaLabel}`)
        visitMobile(card.children)
      }
    }
    visitMobile(model.mobile.roots)
  }
  // Full Token scope lives in the mini role=img aria and CostMiniRow; keep the
  // readable list member/stage/caveat-only so 非计费 is not stated twice in the card.
  for (const note of model.notes) {
    if (note !== TOKEN_SCOPE_NOTE) items.push(note)
  }
  return (
    <ul aria-label="迷你编队可读列表" data-mini-readable-list="true" style={{ ...srOnly, listStyle: 'none', margin: 0, padding: 0 }}>
      {items.map((text, index) => <li key={`${index}-${text}`}>{text}</li>)}
    </ul>
  )
}

/**
 * Compact 4-stage assign rail for the floating session card: stage number + name,
 * bound x/y and the aggregate state shape + text (four states, never colour alone).
 * Brand, title, facts, cost, receipt and next-step live in `ReadyAside`.
 */
export function MiniFormationGraph({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = buildFormationGraph(snapshot, 360)
  if (!model.available) return null
  const execution = model.execution
  const unavailable = execution === 'unavailable'
  const ambiguous = model.ambiguous
  const hiddenNote = model.hiddenByLimit !== null && model.hiddenByLimit > 0 ? ` · 另有 ${model.hiddenByLimit} 个未入图` : ''
  const miniAria = `迷你编队图：主理人 → ${model.stages.length} 阶段 / ${model.stats.planned} 个席位；${
    unavailable
      ? '执行数据不可用（旧 Host 或目录不可读），仅显示计划席位；已派 —，运行中 —，归位 —，Token —'
      : ambiguous
        ? '可读范围内暂无可识别成员，无法判断是否为空；已派 —，运行中 —，归位 —，Token —'
      : execution === 'empty'
        ? '当前无子代理；已派 0，运行中 0，归位 0/' + model.stats.planned + '，Token —'
        : `已派 ${model.stats.totalAgents} 人${hiddenNote}，运行中 ${model.stats.running}${model.stats.unknown > 0 ? `（${model.stats.unknown} 未知）` : ''}，已归位 ${model.stats.assigned}/${model.stats.planned}，Token ${model.stats.totalTokens === null ? '—' : formatCompactTokens(model.stats.totalTokens)}${model.stats.inherited > 0 ? '（含继承历史，可能重复）' : ''}（子代理会话累计：四桶合计、含缓存读、fork 含继承、不含主理人、非计费）。成员：${model.agents.map((agent) => `${agent.agentName}（${agent.assigned ? (agent.roleName ?? '已归位') : '机动'}，${agent.statusText}）`).join('、')}`
  }`
  return (
    <div
      data-chart="mini-formation"
      data-swarm-v09="mini"
      data-execution={execution}
      data-ambiguous={ambiguous ? 'true' : 'false'}
      data-has-agent-data={model.hasAgentData ? 'true' : 'false'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
        marginTop: 2,
        paddingTop: 8,
        borderTop: `1px solid ${SW.line}`,
        boxSizing: 'border-box',
      }}
    >
      <div
        role="img"
        aria-label={miniAria}
        data-mini-network="true"
        data-mini-stages="true"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(model.stages.length, 1)}, minmax(0, 1fr))`,
          gap: 8,
          minWidth: 0,
        }}
      >
        {model.stages.map((stage) => {
          const state = stageStateOf(stage)
          const stateText = stageStatusText(stage, state)
          return (
            <div
              key={stage.id}
              data-mini-stage={stage.number}
              data-mini-lane={stage.number}
              style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 4px', minWidth: 0 }}>
                <span style={{ ...TYPE.field, ...MONO_STYLE, color: SW.accentInk, flexShrink: 0 }}>{stage.number}</span>
                <span style={{ ...TYPE.labelMedium, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{stage.name}</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: '0 5px', minWidth: 0 }}>
                <span data-mini-bound={stage.number} style={{ ...TYPE.field, ...MONO_STYLE, color: SW.ink, flexShrink: 0 }}>
                  {stage.boundCount}/{stage.seats.length}
                </span>
                <StatusDot status={state} size={7} />
                <span
                  data-mini-status={stage.number}
                  style={state === 'running' ? { ...TYPE.label, color: SW.greenInk } : { ...TYPE.metaTight, color: SW.muted }}
                >{stateText}</span>
              </span>
              <span data-mini-dots={stage.number} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, minHeight: 9, minWidth: 0 }}>
                {stage.seats.map((seat) => (
                  <span
                    key={seat.id}
                    data-mini-seat={seat.seatId ?? seat.roleKey}
                    data-status={seat.status}
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 11, height: 11, flexShrink: 0 }}
                  >
                    <StatusDot status={seat.status} size={7} />
                  </span>
                ))}
              </span>
            </div>
          )
        })}
      </div>
      <MiniReadableList model={model} />
    </div>
  )
}
