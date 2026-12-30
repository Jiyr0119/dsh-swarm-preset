/**
 * Visual formation charts: the full network, the fleet timeline, the token
 * composition bar and the compact floating-panel mini network.
 *
 * All four components are pure functions of a `FormationSnapshot` (plus an optional
 * measured width) and share the pure models in `formationGraphModel.ts`:
 * - `FormationNetwork` — lead → stage columns → seat cards (planned or real agent,
 *   nested descendants under their parent, `机动 / 未归位` group). Wide layout uses
 *   stage columns + an SVG bus; narrow uses a vertical rail. The visual block is
 *   `role="img"` with a complete `aria-label`, plus a visually-hidden readable list
 *   of every seat/member.
 * - `FleetTimeline` — shared time axis, one row per member, start/end markers, token
 *   bars and run state. Missing timestamps render `—`/start-only notes, never the
 *   current clock.
 * - `TokenShareBar` — stacked token segments (归位 / 机动) with counts, running
 *   tokens and unknown-token accounting; no fabricated 0.
 * - `MiniFormationGraph` — high-density dot matrix for the floating session card
 *   (lead → stage branches → seat/agent dots + KPI badges). Falls back to a
 *   plan-only dot matrix (KPI `—`) for old Hosts.
 *
 * Motion: only `transform`/`opacity` are animated and the pulse is disabled under
 * `prefers-reduced-motion: reduce`. Runs/writes are never encoded by colour alone:
 * every state also carries a shape and text.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/FormationGraph
 */
import type { CSSProperties, ReactNode } from 'react'
import type { AgentNode, FormationSnapshot } from '../shared'
import { COLORS, MONO } from './tokens'
import { useContainerWidth } from './useContainerWidth'
import {
  FLEET_TIMELINE_CAPTION,
  FORMATION_GRAPH_FALLBACK_WIDTH,
  TOKEN_SCOPE_NOTE,
  buildFleetTimeline,
  buildFormationGraph,
  chooseFormationLayout,
  executionStateOf,
  formatCompactTokens,
  plannedSeatIdsOf,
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

const FONT_META = 11
const FONT_BODY = 12
const FONT_TITLE = 12.5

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

const chipBase: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 3,
  maxWidth: '100%',
  padding: '1px 6px',
  borderRadius: 6,
  border: `1px solid ${COLORS.line}`,
  background: COLORS.surface,
  color: COLORS.muted,
  fontFamily: MONO,
  fontSize: FONT_META,
  lineHeight: 1.55,
  whiteSpace: 'normal',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
  boxSizing: 'border-box',
}

/** Safe count for access-kind chips (W/R wording is always present as text). */
function accessChipStyle(kind: 'write' | 'read' | 'other'): CSSProperties {
  if (kind === 'write') {
    return {
      ...chipBase,
      background: `color-mix(in srgb, ${COLORS.accent} 10%, transparent)`,
      border: `1px solid ${COLORS.accent}`,
      color: COLORS.text,
      fontWeight: 650,
    }
  }
  if (kind === 'read') {
    return {
      ...chipBase,
      background: COLORS.raised,
      border: `1px dashed ${COLORS.lineStrong}`,
      color: COLORS.muted,
    }
  }
  return {
    ...chipBase,
    background: COLORS.surface,
    border: `1px dotted ${COLORS.lineStrong}`,
    color: COLORS.muted,
  }
}

function StatusDot({ status, size = 8 }: { status: AgentStatus; size?: number }): ReactNode {
  if (status === 'running') {
    return (
      <span
        data-state-shape="solid"
        aria-hidden="true"
        style={{ position: 'relative', display: 'inline-flex', width: size, height: size, flexShrink: 0 }}
      >
        <span style={{ position: 'absolute', inset: 0, borderRadius: 999, background: COLORS.green }} />
        <span
          data-swarm-pulse="true"
          style={{
            position: 'absolute',
            inset: -3,
            borderRadius: 999,
            border: `1.5px solid ${COLORS.green}`,
            animation: 'swarmPulse 1.8s ease-out infinite',
          }}
        />
      </span>
    )
  }
  const style: CSSProperties = status === 'idle'
    ? { width: size, height: size, borderRadius: 999, boxSizing: 'border-box', background: COLORS.raised, border: `2px solid ${COLORS.lineStrong}` }
    : status === 'unknown'
      ? { width: size, height: size, borderRadius: 999, boxSizing: 'border-box', background: COLORS.raised, border: `1.5px dashed ${COLORS.muted}` }
      : { width: size, height: size, borderRadius: 999, boxSizing: 'border-box', background: 'transparent', border: `1.5px dashed ${COLORS.lineStrong}` }
  return <span data-state-shape={status === 'idle' ? 'ring' : status === 'unknown' ? 'dashed-ring' : 'planned-ring'} aria-hidden="true" style={{ display: 'inline-flex', flexShrink: 0, ...style }} />
}

function statusColor(status: AgentStatus): string {
  return status === 'running' ? COLORS.textGreen : COLORS.muted
}

/** Shared keyframes for the running pulse; transform/opacity only, reduced-motion aware. */
function GraphStyle(): ReactNode {
  return (
    <style data-swarm-graph-style="true">{`
      @keyframes swarmPulse {
        0% { transform: scale(.8); opacity: .7; }
        70% { transform: scale(2); opacity: 0; }
        100% { transform: scale(2); opacity: 0; }
      }
      [data-swarm-pulse="true"] { animation: swarmPulse 1.8s ease-out infinite; transform-origin: center; }
      @media (prefers-reduced-motion: reduce) {
        [data-swarm-pulse="true"] { animation: none !important; opacity: .35; }
      }
    `}</style>
  )
}

function SwarmHubIcon({ size = 18 }: { size?: number }): ReactNode {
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

function maxTokensOf(agents: readonly GraphAgentCard[]): number {
  let max = 0
  for (const agent of agents) {
    if (agent.tokens !== null && agent.tokens > max) max = agent.tokens
  }
  return max
}

// ---------------------------------------------------------------------------
// Small shared visual atoms
// ---------------------------------------------------------------------------

function TokenMiniBar({ tokens, maxTokens }: { tokens: number | null; maxTokens: number }): ReactNode {
  if (tokens === null) return null
  const percent = maxTokens > 0 ? Math.max(0, Math.min(100, (tokens / maxTokens) * 100)) : 0
  return (
    <span
      aria-hidden="true"
      data-token-bar="true"
      style={{
        position: 'relative',
        display: 'inline-block',
        flex: '1 1 34px',
        minWidth: 24,
        maxWidth: 96,
        height: 5,
        borderRadius: 999,
        background: COLORS.surface,
        border: `1px solid ${COLORS.line}`,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${percent}%`, borderRadius: 999, background: COLORS.accent }} />
    </span>
  )
}

function InheritedBadge({ agent }: { agent: GraphAgentCard }): ReactNode {
  if (agent.inheritedText === null) return null
  return (
    <span
      data-badge="inherited"
      title="继承上下文：token/回合/步数含继承历史"
      aria-label="继承上下文：token/回合/步数含继承历史"
      style={{
        ...chipBase,
        border: `1px solid color-mix(in srgb, ${COLORS.accent} 45%, ${COLORS.line})`,
        background: `color-mix(in srgb, ${COLORS.accent} 9%, ${COLORS.raised})`,
        color: COLORS.text,
        fontWeight: 600,
      }}
    >
      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true" style={{ flexShrink: 0 }}>
        <path d="M4.6 7.4 7.4 4.6M4.2 5.3 3 6.5a1.9 1.9 0 0 0 2.7 2.7l1.2-1.2M7.8 6.7 9 5.5A1.9 1.9 0 0 0 6.3 2.8L5.1 4" />
      </svg>
      {agent.inheritedText}
    </span>
  )
}

function SourceBadge({ text }: { text: string | null }): ReactNode {
  if (text === null) return null
  return <span data-badge="source" style={chipBase}>{text}</span>
}

function AgentTags({ agent }: { agent: GraphAgentCard }): ReactNode {
  return (
    <>
      {agent.inherited === true ? <InheritedBadge agent={agent} /> : null}
      {agent.orphan ? <span data-badge="orphan" style={{ ...chipBase, border: `1px dashed ${COLORS.muted}`, color: COLORS.muted }}>父级成环</span> : null}
      {agent.unassignedReason === 'duplicate-seat' ? <span data-badge="duplicate-seat" style={{ ...chipBase, border: `1px dashed ${COLORS.muted}`, color: COLORS.muted }}>席位已占</span> : null}
      {agent.unassignedReason === 'unknown-seat' ? <span data-badge="unknown-seat" style={{ ...chipBase, border: `1px dashed ${COLORS.muted}`, color: COLORS.muted }}>未知席位</span> : null}
    </>
  )
}

function AgentMeta({ agent, maxTokens }: { agent: GraphAgentCard; maxTokens: number }): ReactNode {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <span style={{ fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, flexShrink: 0 }}>Token</span>
        <strong
          data-token-value="true"
          style={{
            fontFamily: MONO,
            fontSize: 11.5,
            fontWeight: 700,
            lineHeight: 1.45,
            color: agent.tokens === null ? COLORS.muted : COLORS.text,
            fontVariantNumeric: 'tabular-nums',
            flexShrink: 0,
          }}
        >{agent.tokensText}</strong>
        <TokenMiniBar tokens={agent.tokens} maxTokens={maxTokens} />
        <span style={{ fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }} data-counts="true">{agent.countsText}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 6px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}>
        <span style={{ flexShrink: 0 }}>模型</span>
        <span
          data-agent-model="true"
          style={{
            fontFamily: MONO,
            fontSize: FONT_META,
            color: agent.modelText === '—' ? COLORS.muted : COLORS.text,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
            minWidth: 0,
          }}
        >{agent.modelText}</span>
      </div>
    </div>
  )
}

/** Inner body of one real member (used inside a seat, as a mobile root and as a nested child). */
function AgentCore({ agent, maxTokens, mode }: { agent: GraphAgentCard; maxTokens: number; mode: 'seat' | 'mobile' | 'nested' }): ReactNode {
  return (
    <div
      data-chart={mode === 'seat' ? 'graph-seat-agent' : 'graph-agent'}
      data-agent={agent.agentId}
      data-parent-edge={mode === 'seat' && agent.parentId !== null ? `parent-child:${agent.parentId}->${agent.agentId}` : undefined}
      data-status={agent.status}
      data-assigned={agent.assigned ? 'true' : 'false'}
      style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 5px', minWidth: 0 }}>
        <span
          aria-hidden="true"
          data-bound-dot={agent.assigned ? 'true' : 'false'}
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            flexShrink: 0,
            background: agent.assigned ? COLORS.accent : COLORS.raised,
            border: agent.assigned ? `1px solid ${COLORS.accent}` : `1.5px solid ${COLORS.lineStrong}`,
          }}
        />
        <span style={{ fontSize: FONT_BODY, fontWeight: 700, lineHeight: 1.4, color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{agent.agentName}</span>
        <SourceBadge text={agent.sourceText} />
        <AgentTags agent={agent} />
      </div>
      {mode === 'nested' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, wordBreak: 'break-word' }}>↳ 来自 {agent.parentName}</span>
      ) : null}
      {mode === 'seat' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, wordBreak: 'break-word' }}>↳ 父级 {agent.parentName}</span>
      ) : null}
      <AgentMeta agent={agent} maxTokens={maxTokens} />
      {agent.children.length > 0 ? <NestedAgentTree children={agent.children} parentId={agent.agentId} maxTokens={maxTokens} /> : null}
    </div>
  )
}

/** Nested mobile children under one parent agent, each with a border edge (parent → child). */
function NestedAgentTree({ children, parentId, maxTokens }: { children: readonly GraphAgentCard[]; parentId: string; maxTokens: number }): ReactNode {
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
            borderLeft: `1.5px solid ${child.status === 'running' ? COLORS.green : COLORS.lineStrong}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            minWidth: 0,
          }}
        >
          <AgentCore agent={child} maxTokens={maxTokens} mode="nested" />
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Lead, stages and seats (full network)
// ---------------------------------------------------------------------------

function LeadCard({ model }: { model: FormationGraphModel }): ReactNode {
  const { lead } = model
  return (
    <div
      data-node="lead"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 7,
        maxWidth: '100%',
        minWidth: 0,
        padding: '6px 11px',
        borderRadius: 10,
        border: `1px solid ${COLORS.lineStrong}`,
        background: COLORS.raised,
        boxSizing: 'border-box',
      }}
    >
      <span style={{ display: 'inline-flex', color: COLORS.accent, flexShrink: 0 }}><SwarmHubIcon /></span>
      <span style={{ fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.35, color: COLORS.text, flexShrink: 0 }}>{lead.label}</span>
      <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{lead.note}</span>
    </div>
  )
}

function StageHeaderView({ stage }: { stage: GraphStageColumn }): ReactNode {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 20,
            padding: '0 4px',
            borderRadius: 5,
            border: `1px solid ${stage.hasWrite ? COLORS.accent : COLORS.line}`,
            background: stage.hasWrite ? `color-mix(in srgb, ${COLORS.accent} 10%, transparent)` : COLORS.raised,
            color: stage.hasWrite ? COLORS.textAccent : COLORS.muted,
            fontFamily: MONO,
            fontSize: FONT_META,
            fontWeight: 700,
            lineHeight: 1.55,
            boxSizing: 'border-box',
            flexShrink: 0,
          }}
        >{stage.number}</span>
        <strong style={{ fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.35, color: COLORS.text, wordBreak: 'break-word', minWidth: 0 }}>{stage.name}</strong>
        <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, whiteSpace: 'nowrap', flexShrink: 0 }}>并行宽 {stage.parallel}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1px 6px', fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, minWidth: 0 }}>
        <span data-stage-stage="true">阶段 {stage.number}</span>
        {stage.seats.length === 0 ? <span>无席位</span> : (
          <span data-stage-bound={stage.boundCount}>
            {stage.boundCount > 0 ? `已归位 ${stage.boundCount}/${stage.seats.length}` : `计划 ${stage.seats.length} 席`}
          </span>
        )}
        {stage.runningCount > 0 ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: COLORS.textGreen, fontWeight: 600 }}>
            <StatusDot status="running" size={6} />
            {stage.runningCount} 运行中
          </span>
        ) : null}
      </div>
    </div>
  )
}

function SeatCardView({ seat, maxTokens }: { seat: GraphSeatCard; maxTokens: number }): ReactNode {
  const bound = seat.bound && seat.agent !== null
  const cardStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
    padding: '7px 8px',
    borderRadius: 9,
    boxSizing: 'border-box',
    borderTop: bound ? `1px solid ${COLORS.line}` : `1px dashed ${COLORS.lineStrong}`,
    borderRight: bound ? `1px solid ${COLORS.line}` : `1px dashed ${COLORS.lineStrong}`,
    borderBottom: bound ? `1px solid ${COLORS.line}` : `1px dashed ${COLORS.lineStrong}`,
    borderLeft: bound ? `3px solid ${COLORS.accent}` : `1px dashed ${COLORS.lineStrong}`,
    background: bound ? COLORS.raised : COLORS.surface,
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
      style={cardStyle}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <StatusDot status={seat.status} />
          <span style={{ fontSize: FONT_META, fontWeight: 650, lineHeight: 1.45, color: statusColor(seat.status) }}>{seat.statusText}</span>
        </span>
        <span style={{ marginLeft: 'auto', minWidth: 0, display: 'inline-flex' }}>
          <span data-access-chip={seat.accessKind} style={accessChipStyle(seat.accessKind)}>{seat.accessText}</span>
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '1px 5px', minWidth: 0 }}>
        <span style={{ fontSize: FONT_TITLE, fontWeight: 650, lineHeight: 1.4, color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{seat.roleName}</span>
        <span style={{ fontFamily: MONO, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-all', minWidth: 0 }}>{seat.seatId ?? '无 id'}</span>
      </div>
      {bound && seat.agent !== null ? (
        <div data-edge={`seat-agent:${seat.roleKey}`} data-edge-kind="seat-agent" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <AgentCore agent={seat.agent} maxTokens={maxTokens} mode="seat" />
        </div>
      ) : (
        <div data-chart="graph-seat-planned" style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, wordBreak: 'break-word' }}>
            计划模型 <span style={{ fontFamily: MONO, color: COLORS.text }}>{seat.model}</span> · 强度 <span style={{ fontFamily: MONO, color: COLORS.text }}>{seat.effort}</span>
          </span>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>尚未绑定真实 agent；归位后显示在此</span>
        </div>
      )}
    </div>
  )
}

function StageColumnView({ stage, maxTokens, wide }: { stage: GraphStageColumn; maxTokens: number; wide: boolean }): ReactNode {
  return (
    <div
      data-chart="graph-stage"
      data-node={stage.id}
      data-stage={stage.number}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
        padding: wide ? '7px 6px 8px' : '8px 8px 9px',
        borderRadius: 11,
        border: `1px solid ${COLORS.line}`,
        background: COLORS.surface,
        boxSizing: 'border-box',
      }}
    >
      <StageHeaderView stage={stage} />
      {stage.seats.length === 0 ? (
        <span style={{ fontSize: FONT_META, color: COLORS.muted, lineHeight: 1.45 }}>本阶段无计划席位</span>
      ) : (
        <div
          data-stage-seats="true"
          style={{
            display: 'grid',
            gridTemplateColumns: wide ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(148px, 1fr))',
            gap: 6,
            minWidth: 0,
          }}
        >
          {stage.seats.map((seat) => <SeatCardView key={seat.id} seat={seat} maxTokens={maxTokens} />)}
        </div>
      )}
    </div>
  )
}

function MobileAgentView({ agent, maxTokens }: { agent: GraphAgentCard; maxTokens: number }): ReactNode {
  return (
    <div
      data-node={agent.id}
      data-edge={`mobile-agent:${agent.agentId}`}
      data-edge-kind="mobile-agent"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        padding: '6px 7px',
        borderRadius: 8,
        border: `1px dashed ${COLORS.lineStrong}`,
        background: COLORS.raised,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 5px', minWidth: 0 }}>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>直属机动</span>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>·</span>
        <StatusDot status={agent.status} />
        <span style={{ fontSize: FONT_META, fontWeight: 650, color: statusColor(agent.status) }}>{agent.statusText}</span>
      </div>
      <AgentCore agent={agent} maxTokens={maxTokens} mode="mobile" />
    </div>
  )
}

function MobileGroupView({ model, maxTokens }: { model: FormationGraphModel; maxTokens: number }): ReactNode {
  const { mobile } = model
  const empty = mobile.count === 0
  return (
    <section
      data-chart="graph-mobile"
      data-node="mobile"
      data-edge="lead-mobile"
      data-edge-kind="lead-mobile"
      data-empty={empty ? 'true' : 'false'}
      aria-label={mobile.ariaLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
        marginTop: 10,
        padding: '8px 9px 9px',
        borderRadius: 11,
        border: `1px dashed ${COLORS.lineStrong}`,
        background: `color-mix(in srgb, ${COLORS.surface} 70%, transparent)`,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.4, color: COLORS.text }}>机动 / 未归位</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>直属未归位 + 嵌套后代</span>
        <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, whiteSpace: 'nowrap' }}>
          {mobile.count} 人{mobile.runningCount > 0 ? ` · ${mobile.runningCount} 运行中` : ''}
        </span>
      </div>
      {empty ? (
        <p data-note="mobile-empty" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          {model.execution === 'empty' && model.ambiguous
            ? '可读范围内暂无可识别成员；无法据此判断没有机动成员（不显示 0）。'
            : '无机动成员：所有成员均已归位，或尚未派出额外成员。'}
        </p>
      ) : (
        <>
          {mobile.rootCount === 0 ? (
            <p data-note="mobile-nested-only" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
              无直属机动成员；嵌套后代显示在对应父 agent 卡内。
            </p>
          ) : null}
          <div
            data-mobile-roots="true"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(158px, 1fr))',
              gap: 6,
              minWidth: 0,
            }}
          >
            {mobile.roots.map((agent) => <MobileAgentView key={agent.agentId} agent={agent} maxTokens={maxTokens} />)}
          </div>
          {mobile.orphanCount > 0 || mobile.duplicateCount > 0 || mobile.unknownSeatCount > 0 ? (
            <p data-note="mobile-caveats" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
              {[
                mobile.orphanCount > 0 ? `${mobile.orphanCount} 个父级成环/自指（已回退到主理人下）` : null,
                mobile.duplicateCount > 0 ? `${mobile.duplicateCount} 个席位已占` : null,
                mobile.unknownSeatCount > 0 ? `${mobile.unknownSeatCount} 个席位不在当前编队` : null,
              ].filter((part): part is string => part !== null).join(' · ')}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

/** The full-width connector bus from the lead to every stage column (wide layout). */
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
          <path
            key={stage.id}
            data-edge={`lead-stage:${stage.index}`}
            data-edge-kind="lead-stage"
            data-active={active ? 'true' : 'false'}
            d={path}
            fill="none"
            stroke={active ? COLORS.green : COLORS.lineStrong}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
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
    <ul aria-label="编队成员可读列表" data-graph-readable-list="true" style={{ ...srOnly, listStyle: 'none', margin: 0 }}>
      {members.map((member) => <li key={member.key}>{member.text}</li>)}
    </ul>
  )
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
  if (!model.available) {
    return (
      <div ref={measured.ref} data-chart="formation-network" data-available="false" style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: FONT_BODY, lineHeight: 1.5, color: COLORS.muted }}>尚未选择编队方向：无编队图。</p>
      </div>
    )
  }
  const maxTokens = maxTokensOf(model.agents)
  const wide = model.layout === 'wide'
  return (
    <div
      ref={measured.ref}
      data-chart="formation-network"
      data-layout={model.layout}
      data-execution={model.execution}
      data-has-agent-data={model.hasAgentData ? 'true' : 'false'}
      data-node-count={model.stages.length}
      data-edge-count={model.edges.length}
      style={{ display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0, width: '100%', boxSizing: 'border-box' }}
    >
      <GraphStyle />
      <div
        role="img"
        aria-label={model.ariaLabel}
        data-graph-visual="true"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          minWidth: 0,
          padding: wide ? '9px 9px 10px' : '9px 8px 10px',
          borderRadius: 12,
          border: `1px solid ${COLORS.line}`,
          background: `color-mix(in srgb, ${COLORS.surface} 55%, transparent)`,
          boxSizing: 'border-box',
        }}
      >
        {wide ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', minWidth: 0 }}><LeadCard model={model} /></div>
            <LeadStageBus stages={model.stages} />
            {model.stages.length > 0 ? (
              <div
                data-graph-columns="true"
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${model.stages.length}, minmax(0, 1fr))`,
                  gap: 8,
                  alignItems: 'start',
                  minWidth: 0,
                }}
              >
                {model.stages.map((stage) => <StageColumnView key={stage.id} stage={stage} maxTokens={maxTokens} wide />)}
              </div>
            ) : null}
          </>
        ) : (
          <>
            <LeadCard model={model} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, marginLeft: 13, paddingLeft: 10, borderLeft: `2px solid ${COLORS.line}`, boxSizing: 'border-box' }}>
              {model.stages.map((stage) => (
                <div key={stage.id} data-edge={`lead-stage:${stage.index}`} data-edge-kind="lead-stage" style={{ minWidth: 0 }}>
                  <StageColumnView stage={stage} maxTokens={maxTokens} wide={false} />
                </div>
              ))}
            </div>
          </>
        )}
        {model.hasAgentData ? <MobileGroupView model={model} maxTokens={maxTokens} /> : null}
      </div>
      <ReadableMemberList model={model} />
      {model.notes.map((note) => (
        <p key={note} data-note="graph" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {note}
        </p>
      ))}
      {model.hasAgentData && model.agents.length === 0 ? (
        <p data-note="graph-empty" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}>
          {model.ambiguous ? '可读范围内暂无可识别成员：不据此判断为 0（仅显示计划席位）。' : '当前无编队成员：仅计划席位。'}
        </p>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Fleet timeline
// ---------------------------------------------------------------------------

function formatSharePercent(percent: number): string {
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`
}

function TimelineRowView({ row }: { row: FleetTimelineRow }): ReactNode {
  const hasTrack = row.trackState === 'drawn' && row.startPercent !== null
  const barStyleName: 'running' | 'ended-idle' | 'ended-unknown' | 'none' = row.kind === 'running'
    ? 'running'
    : row.kind === 'ended'
      ? (row.status === 'unknown' ? 'ended-unknown' : 'ended-idle')
      : 'none'
  const barBackground = barStyleName === 'running'
    ? `linear-gradient(90deg, color-mix(in srgb, ${COLORS.green} 70%, ${COLORS.raised}), color-mix(in srgb, ${COLORS.green} 45%, ${COLORS.raised}))`
    : barStyleName === 'ended-unknown'
      ? `repeating-linear-gradient(135deg, color-mix(in srgb, ${COLORS.muted} 45%, transparent) 0 3px, transparent 3px 6px)`
      : `linear-gradient(90deg, color-mix(in srgb, ${COLORS.accent} 65%, ${COLORS.raised}), color-mix(in srgb, ${COLORS.accent} 35%, ${COLORS.raised}))`
  return (
    <div
      data-chart="fleet-row"
      data-agent={row.agentId}
      data-kind={row.kind}
      data-track-state={row.trackState}
      data-status={row.status}
      data-assigned={row.assigned ? 'true' : 'false'}
      data-seat={row.seatId ?? ''}
      role="img"
      aria-label={row.ariaLabel}
      title={row.ariaLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        padding: '6px 7px',
        borderRadius: 8,
        border: `1px solid ${COLORS.line}`,
        background: COLORS.raised,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 5px', minWidth: 0 }}>
        <StatusDot status={row.status} />
        <span style={{ fontSize: FONT_BODY, fontWeight: 700, lineHeight: 1.4, color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{row.agentName}</span>
        <span style={{ ...chipBase, border: `1px ${row.assigned ? 'solid' : 'dashed'} ${COLORS.lineStrong}`, color: COLORS.muted, flexShrink: 0 }}>
          {row.assigned && row.roleName !== null ? `${row.roleName}${row.seatId === null ? '' : ` · ${row.seatId}`}` : '机动 / 未归位'}
        </span>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: statusColor(row.status), fontWeight: 600, flexShrink: 0 }}>{row.statusText}</span>
        {row.inherited === true ? (
          <span
            data-badge="inherited"
            aria-label="继承上下文：token/回合/步数含继承历史"
            title="继承上下文：token/回合/步数含继承历史"
            style={{ ...chipBase, border: `1px solid color-mix(in srgb, ${COLORS.accent} 45%, ${COLORS.line})`, color: COLORS.text, fontWeight: 600, flexShrink: 0 }}
          >{row.inheritedText}</span>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, flexShrink: 0 }}>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>Token</span>
          <strong data-token-value="true" style={{ fontFamily: MONO, fontSize: 11.5, fontWeight: 700, lineHeight: 1.45, color: row.tokens === null ? COLORS.muted : COLORS.text, fontVariantNumeric: 'tabular-nums' }}>{row.tokensText}</strong>
          {row.tokenPercent === null ? null : (
            <span aria-hidden="true" style={{ position: 'relative', display: 'inline-block', width: 34, height: 5, borderRadius: 999, background: COLORS.surface, border: `1px solid ${COLORS.line}`, overflow: 'hidden', boxSizing: 'border-box' }}>
              <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${row.tokenPercent}%`, background: COLORS.accent }} />
            </span>
          )}
        </span>
      </div>
      {hasTrack && row.startPercent !== null ? (
        <div aria-hidden="true" data-track="true" style={{ position: 'relative', height: 20, minWidth: 0, padding: '0 5px', boxSizing: 'border-box' }}>
          <span style={{ position: 'absolute', left: 5, right: 5, top: 9, height: 2, borderRadius: 2, background: COLORS.line }} />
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
                  border: barStyleName === 'ended-unknown' ? `1px dashed ${COLORS.muted}` : undefined,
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
                borderRadius: 999,
                boxSizing: 'border-box',
                background: COLORS.raised,
                border: `1.5px solid ${COLORS.accent}`,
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
                  borderRadius: 999,
                  boxSizing: 'border-box',
                  background: COLORS.raised,
                  border: `2px solid ${COLORS.green}`,
                }}
              >
                <span
                  data-swarm-pulse="true"
                  style={{ position: 'absolute', inset: -3, borderRadius: 999, border: `1.5px solid ${COLORS.green}`, animation: 'swarmPulse 1.8s ease-out infinite' }}
                />
              </span>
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
                  background: row.status === 'unknown' ? COLORS.raised : COLORS.accent,
                  border: `1px solid ${row.status === 'unknown' ? COLORS.muted : COLORS.accent}`,
                  transform: 'rotate(45deg)',
                }}
              />
            ) : null}
            {row.kind === 'running' && row.activeSincePercent !== null ? (
              <span
                data-timeline-active-since="true"
                title="当前回合开始"
                style={{
                  position: 'absolute',
                  left: `calc(${row.activeSincePercent}% - 1px)`,
                  top: 4,
                  width: 2,
                  height: 12,
                  borderRadius: 2,
                  background: COLORS.text,
                  opacity: 0.55,
                }}
              />
            ) : null}
          </span>
        </div>
      ) : (
        <div data-track="none" style={{ display: 'flex', alignItems: 'center', gap: 5, minHeight: 20, fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, minWidth: 0 }}>
          <span aria-hidden="true" style={{ fontFamily: MONO, color: COLORS.muted, flexShrink: 0 }}>—</span>
          <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>
            {row.trackState === 'missing-observed' ? '观察时间缺失：未绘制轨道（不使用当前时间代替）' : '缺少创建时间：未绘制轨道'}
          </span>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 8px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>
        <span data-row-text="true" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{row.text}</span>
        <span data-counts="true" style={{ flexShrink: 0 }}>{row.countsText}</span>
      </div>
    </div>
  )
}

export interface FleetTimelineProps {
  readonly snapshot: FormationSnapshot
  /** Explicit container width; when omitted the component measures its wrapper. */
  readonly width?: number
}

/**
 * Fleet timeline: shared axis (min createdAt → observed time) with one row per member.
 * No row invents an end: running extends to the observation/recorded time; no end →
 * start dot only; missing observed time never uses the current clock.
 */
export function FleetTimeline({ snapshot, width }: FleetTimelineProps): ReactNode {
  const measured = useContainerWidth(FORMATION_GRAPH_FALLBACK_WIDTH)
  const effectiveWidth = width ?? measured.width
  const wide = chooseFormationLayout(effectiveWidth) === 'wide'
  const model: FleetTimelineModel = buildFleetTimeline(snapshot)
  const hasRows = model.rows.length > 0
  const axisStartText = model.axisStart === null ? '—' : formatClockOf(model.axisStart)
  const axisEndText = model.axisEnd === null ? '—' : formatClockOf(model.axisEnd)
  return (
    <div
      ref={measured.ref}
      data-chart="fleet-timeline"
      data-can-draw={model.canDraw ? 'true' : 'false'}
      data-row-count={model.rows.length}
      data-execution={model.execution}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, width: '100%', boxSizing: 'border-box' }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.4, color: COLORS.text }}>舰队时间线</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>共享时间轴 · 只读</span>
        {hasRows ? (
          <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, whiteSpace: 'nowrap' }}>
            {model.rows.length} 行{model.canDraw ? ` · ${axisStartText} → ${axisEndText}` : ''}
          </span>
        ) : null}
      </div>
      {!hasRows ? (
        <p data-note="timeline-empty" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
          {model.notes[0] ?? '暂无时间线数据。'}
        </p>
      ) : (
        <div role="group" aria-label={model.ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          {model.canDraw && model.axisStart !== null && model.axisEnd !== null ? (
            <div aria-hidden="true" data-axis="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0, padding: '0 2px', fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>
              <span data-axis-start="true" style={{ fontFamily: MONO }}>{axisStartText}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <span aria-hidden="true" style={{ width: 14, height: 2, borderRadius: 2, background: COLORS.accent }} />
                <span>起点 → 终点</span>
              </span>
              <span data-axis-end="true" style={{ fontFamily: MONO }}>{axisEndText}</span>
            </div>
          ) : null}
          <div
            data-timeline-rows="true"
            style={{
              display: 'grid',
              gridTemplateColumns: wide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
              gap: 5,
              minWidth: 0,
            }}
          >
            {model.rows.map((row) => <TimelineRowView key={row.agentId} row={row} />)}
          </div>
          {model.notes.map((note) => (
            <p key={note} data-note="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {note}
            </p>
          ))}
          <p data-caption="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {FLEET_TIMELINE_CAPTION}
          </p>
        </div>
      )}
      {!hasRows && model.notes.length > 1 ? model.notes.slice(1).map((note) => (
        <p key={note} data-note="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>{note}</p>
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
  const base: CSSProperties = {
    display: 'block',
    height: '100%',
    minWidth: 2,
    boxSizing: 'border-box',
  }
  const background = member.assigned
    ? (member.inherited
      ? `repeating-linear-gradient(135deg, ${COLORS.accent} 0 3px, color-mix(in srgb, ${COLORS.accent} 52%, ${COLORS.raised}) 3px 6px)`
      : COLORS.accent)
    : `repeating-linear-gradient(135deg, color-mix(in srgb, ${COLORS.accent} 58%, ${COLORS.raised}) 0 3px, color-mix(in srgb, ${COLORS.accent} 26%, ${COLORS.raised}) 3px 6px)`
  return {
    ...base,
    width: `${member.percent}%`,
    background,
    boxShadow: member.running ? `inset 0 -3px 0 ${COLORS.green}` : undefined,
    borderLeft: `1px solid ${COLORS.raised}`,
  }
}

/**
 * Token composition bar: 已归位 vs 机动 token segments (running members get a green
 * underline), count chips, per-member legend and explicit unknown accounting.
 */
export function TokenShareBar({ nodes, plannedSeatIds, execution, ambiguous = false }: TokenShareBarProps): ReactNode {
  const state = execution ?? (nodes === undefined ? 'unavailable' : nodes.length === 0 ? 'empty' : 'live')
  if (state === 'unavailable') {
    return (
      <div data-chart="token-share" data-execution="unavailable" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
          <h4 style={{ margin: 0, fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.4, color: COLORS.text }}>Token 构成</h4>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>已归位 / 机动</span>
        </div>
        <p data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>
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
        <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
          <h4 style={{ margin: 0, fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.4, color: COLORS.text }}>Token 构成</h4>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>已归位 / 机动</span>
        </div>
        <div role="img" aria-label={ambiguous ? 'Token 构成：可读范围内暂无可识别成员，无法判断是否为空' : emptyModel.ariaLabel} data-token-share-visual="true">
          <p data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>{note}</p>
        </div>
      </div>
    )
  }
  const model: TokenShareModel = tokenShare(nodesList, plannedSeatIds)
  const shownMembers = model.members.slice(0, 8)
  const hiddenMembers = model.members.length - shownMembers.length
  const totalKnown = model.total
  return (
    <div data-chart="token-share" data-execution="live" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: FONT_TITLE, fontWeight: 700, lineHeight: 1.4, color: COLORS.text }}>Token 构成</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted }}>
          已归位 / 机动 · 成员占比 · 非成本结论{model.inheritedCount > 0 ? ' · 含继承历史' : ''}
        </span>
        <span data-token-total="true" style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 11.5, fontWeight: 700, color: totalKnown === null ? COLORS.muted : COLORS.text, whiteSpace: 'nowrap' }}>
          已知合计 {model.totalText}{model.inheritedCount > 0 && totalKnown !== null ? '（含继承）' : ''}
        </span>
      </div>
      <div
        role="img"
        aria-label={model.ariaLabel}
        title={model.ariaLabel}
        data-token-share-visual="true"
        style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}
      >
        <div
          data-token-share-bar="true"
          style={{
            position: 'relative',
            display: 'flex',
            width: '100%',
            height: 10,
            minWidth: 0,
            borderRadius: 999,
            border: `1px solid ${COLORS.line}`,
            background: COLORS.surface,
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {totalKnown === null || model.members.length === 0 ? (
            <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: FONT_META, color: COLORS.muted }}>—</span>
          ) : model.members.map((member) => (
            <span
              key={member.agentId}
              data-token-segment={member.agentId}
              data-assigned={member.assigned ? 'true' : 'false'}
              data-running={member.running ? 'true' : 'false'}
              data-inherited={member.inherited ? 'true' : 'false'}
              title={`${member.agentName}：${member.tokensText}（${formatSharePercent(member.percent)}）${member.running ? ' · 运行中' : ''}${member.inherited ? ' · 含继承历史（可能重复）' : ''}`}
              style={tokenBarSegmentStyle(member)}
            />
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 5px', minWidth: 0 }} data-token-chips="true">
          <span data-chip="token-assigned" style={{ ...chipBase, border: `1px solid color-mix(in srgb, ${COLORS.accent} 45%, ${COLORS.line})`, color: COLORS.text }}>
            已归位 {model.counts.assigned} 人 · {totalKnown === null ? '—' : `${formatCompactTokens(model.assignedTokens)}（${formatSharePercent(model.assignedPercent)}）`}
          </span>
          <span data-chip="token-mobile" style={{ ...chipBase, border: `1px dashed ${COLORS.lineStrong}`, color: COLORS.text }}>
            机动 {model.counts.mobile} 人 · {totalKnown === null ? '—' : `${formatCompactTokens(model.mobileTokens)}（${formatSharePercent(model.mobilePercent)}）`}
          </span>
          <span data-chip="token-running" style={{ ...chipBase, color: COLORS.text }}>
            <StatusDot status="running" size={6} />
            运行中 {model.counts.running} 人 · {totalKnown === null ? '—' : formatCompactTokens(model.runningTokens)}
          </span>
          <span data-chip="token-coverage" style={{ ...chipBase, border: `1px dashed ${COLORS.lineStrong}` }}>
            有读数 {model.counts.knownTokens}/{model.counts.total}
          </span>
          {model.inheritedCount > 0 ? (
            <span data-chip="token-inherited" style={{ ...chipBase, border: `1px solid color-mix(in srgb, ${COLORS.accent} 45%, ${COLORS.line})`, color: COLORS.text }}>
              含继承 {model.inheritedCount} 人（合计可能重复）
            </span>
          ) : null}
          {model.unknownTokens > 0 ? (
            <span data-chip="token-unknown" style={{ ...chipBase, border: `1px dashed ${COLORS.muted}` }}>
              Token 未知 {model.unknownTokens} 人（不计入合计，不按 0 计）
            </span>
          ) : null}
        </div>
        {shownMembers.length > 0 ? (
          <ul aria-label="Token 构成成员图例" data-token-legend="true" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '3px 6px', minWidth: 0 }}>
            {shownMembers.map((member) => (
              <li
                key={member.agentId}
                data-token-member={member.agentId}
                data-assigned={member.assigned ? 'true' : 'false'}
                data-running={member.running ? 'true' : 'false'}
                data-inherited={member.inherited ? 'true' : 'false'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, maxWidth: '100%', fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 8,
                    height: 8,
                    flexShrink: 0,
                    borderRadius: 2,
                    background: member.assigned
                      ? (member.inherited
                        ? `repeating-linear-gradient(135deg, ${COLORS.accent} 0 2px, color-mix(in srgb, ${COLORS.accent} 52%, ${COLORS.raised}) 2px 4px)`
                        : COLORS.accent)
                      : `repeating-linear-gradient(135deg, color-mix(in srgb, ${COLORS.accent} 58%, ${COLORS.raised}) 0 2px, color-mix(in srgb, ${COLORS.accent} 26%, ${COLORS.raised}) 2px 4px)`,
                    border: member.assigned ? undefined : `1px solid ${COLORS.accent}`,
                  }}
                />
                <span style={{ color: COLORS.text, fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{member.agentName}</span>
                {member.inherited ? <span data-badge="inherited" style={{ ...chipBase, padding: '0 4px', flexShrink: 0 }}>含继承</span> : null}
                {member.running ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: COLORS.textGreen, flexShrink: 0 }}>运行中</span> : null}
                <span style={{ fontFamily: MONO, fontSize: FONT_META, color: COLORS.muted, flexShrink: 0 }}>{member.tokensText} · {formatSharePercent(member.percent)}</span>
              </li>
            ))}
            {hiddenMembers > 0 ? (
              <li data-token-legend-more="true" style={{ fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}>+{hiddenMembers} 个较小成员（见上方分段）</li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {model.notes.map((note) => (
        <p key={note} data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word' }}>{note}</p>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mini formation graph (floating session panel)
// ---------------------------------------------------------------------------

function MiniMemberList({ members }: { members: readonly GraphAgentCard[] }): ReactNode {
  if (members.length === 0) return null
  return (
    <div data-mini-members="true" style={{ display: 'flex', flexWrap: 'wrap', gap: '3px 5px', minWidth: 0 }}>
      {members.map((agent) => (
        <span
          key={agent.agentId}
          data-mini-member={agent.agentId}
          data-assigned={agent.assigned ? 'true' : 'false'}
          data-status={agent.status}
          title={agent.ariaLabel}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            maxWidth: '100%',
            minWidth: 0,
            padding: '0 5px',
            borderRadius: 6,
            border: `1px ${agent.assigned ? 'solid' : 'dashed'} ${COLORS.line}`,
            background: agent.assigned ? COLORS.raised : COLORS.surface,
            fontSize: FONT_META,
            lineHeight: 1.55,
            color: COLORS.text,
            boxSizing: 'border-box',
          }}
        >
          <StatusDot status={agent.status} size={6} />
          <span
            title={agent.agentName}
            style={{ display: 'inline-block', maxWidth: 104, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
          >{agent.agentName}</span>
          {agent.assigned ? null : <span style={{ color: COLORS.muted, flexShrink: 0 }}>· 机动</span>}
        </span>
      ))}
    </div>
  )
}

/** High-density mini network for the floating card: lead → stage branches → dots + KPI badges. */
export function MiniFormationGraph({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = buildFormationGraph(snapshot, 360)
  if (!model.available) return null
  const execution = model.execution
  const live = execution === 'live'
  const unavailable = execution === 'unavailable'
  const ambiguous = model.ambiguous
  const noCounts = unavailable || ambiguous
  const hiddenNote = model.hiddenByLimit !== null && model.hiddenByLimit > 0 ? ` · 另有 ${model.hiddenByLimit} 个未入图` : ''
  // Keep the floating card short: running + assigned members first, at most 4 chips.
  const rankedMembers = model.agents
    .map((agent, index) => ({ agent, index }))
    .sort((a, b) => {
      const running = Number(b.agent.status === 'running') - Number(a.agent.status === 'running')
      if (running !== 0) return running
      const assigned = Number(b.agent.assigned) - Number(a.agent.assigned)
      if (assigned !== 0) return assigned
      // Prefer members with a known state over unknown-projection members when slots are tight.
      const known = Number(a.agent.status === 'unknown') - Number(b.agent.status === 'unknown')
      if (known !== 0) return known
      return a.index - b.index
    })
    .map((entry) => entry.agent)
  const shownMembers = rankedMembers.slice(0, 4)
  const hiddenMembers = Math.max(0, rankedMembers.length - shownMembers.length)
  const kpi = {
    dispatched: noCounts ? '—' : String(model.stats.totalAgents),
    running: noCounts ? '—' : `${model.stats.running}${model.stats.unknown > 0 ? `（${model.stats.unknown} 未知）` : ''}`,
    bound: noCounts ? '—' : `${model.stats.assigned}/${model.stats.planned}`,
    tokens: noCounts || model.stats.totalTokens === null
      ? '—'
      : formatCompactTokens(model.stats.totalTokens),
  }
  const leadNote = unavailable
    ? '仅计划 · 执行数据不可用'
    : execution === 'empty'
      ? (ambiguous ? '可读范围内无成员 · 仅计划' : '当前无子代理 · 仅计划')
      : `编队 ${model.stats.totalAgents} 人 · 运行中 ${model.stats.running}${model.stats.unknown > 0 ? `（${model.stats.unknown} 未知）` : ''}${hiddenNote}`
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
      data-execution={execution}
      data-ambiguous={ambiguous ? 'true' : 'false'}
      data-has-agent-data={model.hasAgentData ? 'true' : 'false'}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          minWidth: 0,
          padding: '7px 8px 8px',
        borderRadius: 10,
        border: `1px solid ${COLORS.line}`,
        background: `color-mix(in srgb, ${COLORS.surface} 72%, transparent)`,
        boxSizing: 'border-box',
      }}
    >
      <GraphStyle />
      <div role="img" aria-label={miniAria} data-mini-network="true" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: 999, border: `1px solid ${COLORS.lineStrong}`, background: COLORS.raised, maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
            <span style={{ display: 'inline-flex', color: COLORS.accent, flexShrink: 0 }}><SwarmHubIcon size={14} /></span>
            <span style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.35, color: COLORS.text, flexShrink: 0 }}>主理人</span>
            <span style={{ fontSize: FONT_META, lineHeight: 1.4, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{leadNote}</span>
          </span>
        </div>
        <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'center', height: 6, minWidth: 0 }}>
          <span style={{ width: 1.5, height: 6, background: COLORS.lineStrong }} />
        </div>
        <div
          data-mini-stages="true"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(model.stages.length, 1)}, minmax(0, 1fr))`,
            gap: 5,
            minWidth: 0,
          }}
        >
          {model.stages.map((stage) => (
            <div
              key={stage.id}
              data-mini-stage={stage.number}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                minWidth: 0,
                padding: '4px 2px 5px',
                borderRadius: 8,
                border: `1px ${stage.hasWrite ? 'solid' : 'dashed'} ${stage.hasWrite ? `color-mix(in srgb, ${COLORS.accent} 55%, ${COLORS.line})` : COLORS.line}`,
                background: COLORS.raised,
                boxSizing: 'border-box',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, maxWidth: '100%', minWidth: 0 }}>
                <span style={{ fontFamily: MONO, fontSize: FONT_META, fontWeight: 700, color: stage.hasWrite ? COLORS.textAccent : COLORS.muted, lineHeight: 1.4, flexShrink: 0 }}>{stage.number}</span>
                <span style={{ fontSize: FONT_META, fontWeight: 600, lineHeight: 1.4, color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0, textAlign: 'center' }}>{stage.name}</span>
              </span>
              <span data-mini-dots={stage.number} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 10, minWidth: 0 }}>
                {stage.seats.map((seat) => (
                  <span
                    key={seat.id}
                    data-mini-seat={seat.seatId ?? seat.roleKey}
                    data-status={seat.status}
                    title={seat.ariaLabel}
                    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 12, height: 12, flexShrink: 0 }}
                  >
                    <StatusDot status={seat.status} size={8} />
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
        {live ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 7px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="running" size={6} />运行中</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="idle" size={6} />未运行</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="unknown" size={6} />状态未知</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="planned" size={6} />未归位</span>
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 7px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: COLORS.muted }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="planned" size={6} />计划席位</span>
            <span>{unavailable ? '无执行成员数据（不显示 0）' : ambiguous ? '可读范围内无成员（不判断为 0）' : '尚未派出成员'}</span>
          </div>
        )}
        {live ? <MiniMemberList members={shownMembers} /> : null}
      </div>
      <div
        role="list"
        aria-label="编队 KPI"
        data-mini-kpis="true"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(64px, 1fr))', gap: 4, minWidth: 0 }}
      >
        {[
          { key: 'dispatched', label: '已派', value: kpi.dispatched },
          { key: 'running', label: '运行中', value: kpi.running },
          { key: 'bound', label: '归位', value: kpi.bound },
          { key: 'tokens', label: 'Token', value: kpi.tokens },
        ].map((item) => (
          <span
            key={item.key}
            role="listitem"
            data-kpi={item.key}
            title={item.key === 'tokens' && live ? TOKEN_SCOPE_NOTE : undefined}
            style={{
              display: 'inline-flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 3,
              minWidth: 0,
              padding: '2px 4px',
              borderRadius: 6,
              border: `1px solid ${COLORS.line}`,
              background: COLORS.raised,
              fontSize: FONT_META,
              lineHeight: 1.5,
              color: COLORS.muted,
              boxSizing: 'border-box',
              textAlign: 'center',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span style={{ color: item.value === '—' ? COLORS.muted : COLORS.text, fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>
              {`${item.label} ${item.value}`}
            </span>
          </span>
        ))}
      </div>
      <p data-note="mini-token-scope" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.45, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {`${hiddenMembers > 0 ? `+${hiddenMembers} 未展开 · ` : ''}子代理累计 Token（含缓存/继承；非计费）`}
      </p>
    </div>
  )
}
