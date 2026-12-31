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
import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import type { AgentNode, FormationSnapshot } from '../shared'
import { COLORS, MONO } from './tokens'
import { useContainerWidth } from './useContainerWidth'
import {
  CARD_SURFACE,
  CARD_SHADOW,
  GLOW_SHADOW,
  HERO,
  SW,
  SwarmStyle,
  laneColor,
} from './formation/theme'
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

/** Mobile / unassigned root cards shown before the fold control appears. */
export const MOBILE_FOLD_LIMIT = 6
/** Fleet timeline rows shown before the fold control appears. */
export const TIMELINE_FOLD_LIMIT = 8

const mono = MONO

const foldButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  minHeight: 32,
  padding: '4px 11px',
  borderRadius: 9,
  border: '1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 46%, var(--sw-line, rgba(20,28,51,.11)))',
  background: SW.card2,
  color: SW.ink,
  fontSize: 11.5,
  fontWeight: 650,
  lineHeight: 1.5,
  cursor: 'pointer',
  fontFamily: 'inherit',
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
        <span
          data-dot-core="true"
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 999,
            background: SW.green,
            boxShadow: `0 0 0 3px color-mix(in srgb, ${SW.green} 22%, transparent), 0 0 10px color-mix(in srgb, ${SW.green} 72%, transparent)`,
          }}
        />
        <span
          data-swarm-pulse="true"
          style={{
            position: 'absolute',
            inset: -3,
            borderRadius: 999,
            border: `1.5px solid ${SW.green}`,
            animation: 'swarmPulse 1.8s ease-out infinite',
          }}
        />
      </span>
    )
  }
  const style: CSSProperties = status === 'idle'
    ? { width: size, height: size, borderRadius: 999, boxSizing: 'border-box', background: SW.card, border: `1.8px solid color-mix(in srgb, ${SW.accent} 70%, ${SW.lineStrong})` }
    : status === 'unknown'
      ? { width: size, height: size, borderRadius: 999, boxSizing: 'border-box', background: SW.card, border: `1.5px dashed ${SW.muted}` }
      : { width: size, height: size, borderRadius: 3, boxSizing: 'border-box', background: SW.card2, border: `1.5px dashed ${SW.lineStrong}` }
  return <span data-state-shape={status === 'idle' ? 'ring' : status === 'unknown' ? 'dashed-ring' : 'planned-ring'} aria-hidden="true" style={{ display: 'inline-flex', flexShrink: 0, ...style }} />
}

function statusColor(status: AgentStatus): string {
  return status === 'running' ? SW.greenInk : SW.muted
}

/** Shared keyframes + tokens (static text; never rebuilt with polling data). */
function GraphStyle(): ReactNode {
  return <SwarmStyle />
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
        height: 6,
        borderRadius: 999,
        background: SW.card3,
        border: `1px solid ${SW.line}`,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${percent}%`, borderRadius: 999, background: 'linear-gradient(90deg, var(--sw-accent, #2f5ecb), #22d3ee)' }} />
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
        border: '1px solid color-mix(in srgb, var(--sw-violet, #7c3aed) 48%, var(--sw-line, rgba(20,28,51,.11)))',
        background: SW.violetSoft,
        color: SW.violetInk,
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
      {agent.orphan ? <span data-badge="orphan" style={{ ...chipBase, border: `1px dashed ${SW.muted}`, color: SW.muted }}>父级成环</span> : null}
      {agent.unassignedReason === 'duplicate-seat' ? <span data-badge="duplicate-seat" style={{ ...chipBase, border: `1px dashed ${SW.muted}`, color: SW.muted }}>席位已占</span> : null}
      {agent.unassignedReason === 'unknown-seat' ? <span data-badge="unknown-seat" style={{ ...chipBase, border: `1px dashed ${SW.muted}`, color: SW.muted }}>未知席位</span> : null}
    </>
  )
}

function AgentMeta({ agent, maxTokens }: { agent: GraphAgentCard; maxTokens: number }): ReactNode {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <span style={{ fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, flexShrink: 0 }}>Token</span>
        <strong
          data-token-value="true"
          style={{
            fontFamily: MONO,
            fontSize: 11.5,
            fontWeight: 700,
            lineHeight: 1.45,
            color: agent.tokens === null ? SW.muted : SW.ink,
            fontVariantNumeric: 'tabular-nums',
            flexShrink: 0,
          }}
        >{agent.tokensText}</strong>
        <TokenMiniBar tokens={agent.tokens} maxTokens={maxTokens} />
        <span style={{ fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }} data-counts="true">{agent.countsText}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 6px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}>
        <span style={{ flexShrink: 0 }}>模型</span>
        <span
          data-agent-model="true"
          style={{
            fontFamily: MONO,
            fontSize: FONT_META,
            color: agent.modelText === '—' ? SW.muted : SW.ink,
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
            width: 8,
            height: 7,
            borderRadius: agent.assigned ? 999 : 2,
            flexShrink: 0,
            background: agent.assigned ? SW.accent : 'transparent',
            border: agent.assigned ? `1px solid ${SW.accent}` : `1.5px solid ${SW.lineStrong}`,
            boxSizing: 'border-box',
          }}
        />
        <span style={{ fontSize: 13, fontWeight: 660, lineHeight: 1.4, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{agent.agentName}</span>
        <SourceBadge text={agent.sourceText} />
        <AgentTags agent={agent} />
      </div>
      {mode === 'nested' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.tealInk, wordBreak: 'break-word' }}>↳ 来自 {agent.parentName}</span>
      ) : null}
      {mode === 'seat' && agent.parentName !== null ? (
        <span data-parent-label="true" style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.tealInk, wordBreak: 'break-word' }}>↳ 父级 {agent.parentName}</span>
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
            borderLeft: child.status === 'running'
              ? `1.5px solid ${SW.green}`
              : '1px dashed color-mix(in srgb, var(--sw-teal, #0d9488) 55%, var(--sw-line, rgba(20,28,51,.11)))',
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
      className="sw-hover-card"
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '3px 7px',
        maxWidth: '100%',
        minWidth: 0,
        padding: '8px 11px',
        borderRadius: 12,
        border: '1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 28%, var(--sw-line, rgba(20,28,51,.11)))',
        background: 'linear-gradient(135deg, color-mix(in srgb, var(--sw-accent, #2f5ecb) 8%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff))',
        boxShadow: CARD_SHADOW,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, #22d3ee, #818cf8 55%, rgba(192,132,252,0))' }} />
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 26, height: 26, borderRadius: 9, background: 'linear-gradient(135deg, color-mix(in srgb, var(--sw-accent, #2f5ecb) 22%, transparent), color-mix(in srgb, #22d3ee 18%, transparent))', color: SW.accentInk, flexShrink: 0 }}>
        <SwarmHubIcon />
      </span>
      <span style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.35, color: SW.ink, flexShrink: 0 }}>{lead.label}</span>
      <span data-lead-chip="true" style={{ ...chipBase, padding: '0 5px', border: `1px solid ${SW.line}`, background: SW.card2, color: SW.muted, fontWeight: 700, letterSpacing: '.08em', flexShrink: 0 }}>LEAD</span>
      <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{lead.note}</span>
    </div>
  )
}

function StageHeaderView({ stage }: { stage: GraphStageColumn }): ReactNode {
  const lane = laneColor(stage.index)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            borderRadius: 8,
            border: `1px solid color-mix(in srgb, ${lane.fill} 46%, transparent)`,
            background: `linear-gradient(135deg, color-mix(in srgb, ${lane.fill} 22%, transparent), color-mix(in srgb, ${lane.fill} 8%, transparent))`,
            color: lane.ink,
            fontFamily: MONO,
            fontSize: FONT_META,
            fontWeight: 700,
            lineHeight: 1,
            boxSizing: 'border-box',
            flexShrink: 0,
          }}
        >{stage.number}</span>
        <strong style={{ fontSize: 13, fontWeight: 680, lineHeight: 1.35, color: SW.ink, wordBreak: 'break-word', minWidth: 0 }}>{stage.name}</strong>
        {stage.runningCount > 0 ? (
          <span aria-hidden="true" style={{ display: 'inline-flex', width: 6, height: 6, borderRadius: 999, background: SW.green, boxShadow: `0 0 8px 1px color-mix(in srgb, ${SW.green} 80%, transparent)`, flexShrink: 0 }} />
        ) : null}
        <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, whiteSpace: 'nowrap', flexShrink: 0 }}>并行宽 {stage.parallel}</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1px 6px', fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, minWidth: 0 }}>
        <span data-stage-stage="true">阶段 {stage.number}</span>
        {stage.seats.length === 0 ? <span>无席位</span> : (
          <span data-stage-bound={stage.boundCount}>
            {stage.boundCount > 0 ? `已归位 ${stage.boundCount}/${stage.seats.length}` : `计划 ${stage.seats.length} 席`}
          </span>
        )}
        {stage.runningCount > 0 ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: SW.greenInk, fontWeight: 600 }}>
            <StatusDot status="running" size={6} />
            {stage.runningCount} 运行中
          </span>
        ) : null}
      </div>
      {stage.seats.length === 0 ? null : (
        <span aria-hidden="true" data-stage-progress="true" style={{ display: 'block', height: 2, width: '100%', borderRadius: 999, background: SW.card3, overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: `${Math.round((stage.boundCount / stage.seats.length) * 100)}%`, borderRadius: 999, background: `linear-gradient(90deg, ${lane.fill}, color-mix(in srgb, ${lane.fill} 40%, transparent))` }} />
        </span>
      )}
    </div>
  )
}

function SeatCardView({ seat, maxTokens }: { seat: GraphSeatCard; maxTokens: number }): ReactNode {
  const bound = seat.bound && seat.agent !== null
  const running = bound && seat.status === 'running'
  const unknown = seat.status === 'unknown'
  const cardStyle: CSSProperties = {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: 5,
    minWidth: 0,
    padding: '8px 9px 8px 11px',
    borderRadius: 12,
    boxSizing: 'border-box',
    border: running
      ? '1px solid color-mix(in srgb, var(--sw-green, #16a34a) 42%, var(--sw-line, rgba(20,28,51,.11)))'
      : bound
        ? `1px solid ${SW.line}`
        : unknown
          ? `1px dashed ${SW.lineStrong}`
          : `1px dashed ${SW.lineStrong}`,
    background: running
      ? 'linear-gradient(180deg, color-mix(in srgb, var(--sw-green, #16a34a) 7%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff))'
      : bound
        ? CARD_SURFACE.background
        : SW.card2,
    boxShadow: running ? GLOW_SHADOW : bound ? CARD_SHADOW : undefined,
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
        <>
          <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 9, bottom: 9, width: 3, borderRadius: 3, background: 'linear-gradient(180deg, #34d399, #22d3ee)' }} />
          <span
            aria-hidden="true"
            data-swarm-halo="true"
            style={{ position: 'absolute', inset: -1, borderRadius: 13, border: '1.5px solid color-mix(in srgb, var(--sw-green, #16a34a) 46%, transparent)', pointerEvents: 'none' }}
          />
        </>
      ) : null}
      {!bound ? (
        <span
          aria-hidden="true"
          data-planned-ghost="true"
          style={{ position: 'absolute', left: 3, top: 9, bottom: 9, width: 3, borderRadius: 3, borderLeft: `1.5px dashed ${SW.lineStrong}` }}
        />
      ) : null}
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
        <span style={{ fontSize: 13, fontWeight: 660, lineHeight: 1.4, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{seat.roleName}</span>
        <span style={{ fontFamily: MONO, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-all', minWidth: 0 }}>{seat.seatId ?? '无 id'}</span>
      </div>
      {bound && seat.agent !== null ? (
        <div data-edge={`seat-agent:${seat.roleKey}`} data-edge-kind="seat-agent" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <AgentCore agent={seat.agent} maxTokens={maxTokens} mode="seat" />
        </div>
      ) : (
        <div data-chart="graph-seat-planned" style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, wordBreak: 'break-word' }}>
            计划模型 <span style={{ fontFamily: MONO, color: SW.ink }}>{seat.model}</span> · 强度 <span style={{ fontFamily: MONO, color: SW.ink }}>{seat.effort}</span>
          </span>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>尚未绑定真实 agent；归位后显示在此</span>
        </div>
      )}
    </div>
  )
}

function StageColumnView({ stage, maxTokens, wide }: { stage: GraphStageColumn; maxTokens: number; wide: boolean }): ReactNode {
  const lane = laneColor(stage.index)
  return (
    <div
      data-chart="graph-stage"
      data-node={stage.id}
      data-stage={stage.number}
      data-lane={stage.number}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 7,
        minWidth: 0,
        padding: wide ? '9px 7px 9px' : '10px 9px 10px',
        borderRadius: 14,
        border: `1px solid ${SW.line}`,
        background: `linear-gradient(180deg, color-mix(in srgb, ${lane.fill} 8%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff) 96px)`,
        boxShadow: CARD_SHADOW,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${lane.fill}, color-mix(in srgb, ${lane.fill} 30%, transparent))` }} />
      <StageHeaderView stage={stage} />
      {stage.seats.length === 0 ? (
        <span style={{ fontSize: FONT_META, color: SW.muted, lineHeight: 1.45 }}>本阶段无计划席位</span>
      ) : (
        <div
          data-stage-seats="true"
          style={{
            display: 'grid',
            gridTemplateColumns: wide ? 'minmax(0, 1fr)' : 'repeat(auto-fit, minmax(148px, 1fr))',
            gap: 8,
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
  const running = agent.status === 'running'
  return (
    <div
      data-node={agent.id}
      data-edge={`mobile-agent:${agent.agentId}`}
      data-edge-kind="mobile-agent"
      data-running={running ? 'true' : 'false'}
      className="sw-hover-card"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        minWidth: 0,
        padding: '7px 8px',
        borderRadius: 11,
        border: running
          ? '1px solid color-mix(in srgb, var(--sw-green, #16a34a) 42%, var(--sw-line, rgba(20,28,51,.11)))'
          : '1px dashed color-mix(in srgb, var(--sw-teal, #0d9488) 42%, var(--sw-line, rgba(20,28,51,.11)))',
        background: running
          ? 'linear-gradient(180deg, color-mix(in srgb, var(--sw-green, #16a34a) 7%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff))'
          : SW.card,
        boxShadow: running ? GLOW_SHADOW : CARD_SHADOW,
        boxSizing: 'border-box',
      }}
    >
      {running ? (
        <span
          aria-hidden="true"
          data-swarm-halo="true"
          style={{ position: 'absolute', inset: -1, borderRadius: 12, border: '1.5px solid color-mix(in srgb, var(--sw-green, #16a34a) 46%, transparent)', pointerEvents: 'none' }}
        />
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 5px', minWidth: 0 }}>
        <span aria-hidden="true" style={{ width: 5, height: 5, borderRadius: 2, background: SW.teal, transform: 'rotate(45deg)', flexShrink: 0 }} />
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.tealInk, fontWeight: 600 }}>直属机动</span>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>·</span>
        <StatusDot status={agent.status} />
        <span style={{ fontSize: FONT_META, fontWeight: 650, color: statusColor(agent.status) }}>{agent.statusText}</span>
      </div>
      <AgentCore agent={agent} maxTokens={maxTokens} mode="mobile" />
    </div>
  )
}

function MobileGroupView({ model, maxTokens, roots, collapsedCount, rootsId }: {
  model: FormationGraphModel
  maxTokens: number
  /** Roots to render (all, or the first N when folded). */
  roots: readonly GraphAgentCard[]
  /** Root cards hidden by the fold control (0 when fully expanded). */
  collapsedCount: number
  rootsId: string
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
        marginTop: 10,
        padding: '10px 10px 10px',
        borderRadius: 14,
        border: '1px dashed color-mix(in srgb, var(--sw-teal, #0d9488) 40%, var(--sw-line, rgba(20,28,51,.11)))',
        background: 'linear-gradient(180deg, color-mix(in srgb, var(--sw-teal, #0d9488) 7%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff) 84px)',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, color-mix(in srgb, var(--sw-teal, #0d9488) 85%, transparent), transparent 72%)' }} />
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 680, lineHeight: 1.4, color: SW.ink }}>机动 / 未归位</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>直属未归位 + 嵌套后代</span>
        <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, whiteSpace: 'nowrap' }}>
          {mobile.count} 人{mobile.runningCount > 0 ? ` · ${mobile.runningCount} 运行中` : ''}
        </span>
      </div>
      {empty ? (
        <p data-note="mobile-empty" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
          {model.execution === 'empty' && model.ambiguous
            ? '可读范围内暂无可识别成员；无法据此判断没有机动成员（不显示 0）。'
            : '无机动成员：所有成员均已归位，或尚未派出额外成员。'}
        </p>
      ) : (
        <>
          {mobile.rootCount === 0 ? (
            <p data-note="mobile-nested-only" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
              无直属机动成员；嵌套后代显示在对应父 agent 卡内。
            </p>
          ) : null}
          <div
            id={rootsId}
            data-mobile-roots="true"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(158px, 1fr))',
              gap: 8,
              minWidth: 0,
            }}
          >
            {roots.map((agent) => <MobileAgentView key={agent.agentId} agent={agent} maxTokens={maxTokens} />)}
          </div>
          {collapsedCount > 0 ? (
            <p data-note="mobile-folded" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
              已折叠 {collapsedCount} 个机动根成员（含其嵌套子成员）；用下方按钮展开，完整成员始终在可读列表中。
            </p>
          ) : null}
          {mobile.orphanCount > 0 || mobile.duplicateCount > 0 || mobile.unknownSeatCount > 0 ? (
            <p data-note="mobile-caveats" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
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
      <defs>
        <linearGradient id="swarmEdgeRun" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#818cf8" />
          <stop offset="55%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#34d399" />
        </linearGradient>
      </defs>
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
              stroke={active ? 'url(#swarmEdgeRun)' : SW.edge}
              strokeWidth={active ? 2 : 1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {active ? (
              <>
                <path
                  data-edge-flow={`lead-stage:${stage.index}`}
                  data-swarm-flow="true"
                  d={path}
                  fill="none"
                  stroke="#e0f2fe"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.9}
                />
                <rect x={Math.max(0, Math.min(99, x - 0.4))} y={bottom - 3} width={0.8} height={3} rx={0.4} fill="#34d399" />
              </>
            ) : null}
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
  const [mobileExpanded, setMobileExpanded] = useState(false)
  const mobileRootsId = useId()
  if (!model.available) {
    return (
      <div ref={measured.ref} data-chart="formation-network" data-available="false" style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: FONT_BODY, lineHeight: 1.5, color: COLORS.muted }}>尚未选择编队方向：无编队图。</p>
      </div>
    )
  }
  const maxTokens = maxTokensOf(model.agents)
  const wide = model.layout === 'wide'
  const foldableRoots = model.hasAgentData && model.mobile.roots.length > MOBILE_FOLD_LIMIT
  const folded = foldableRoots && !mobileExpanded
  const visibleRoots = folded ? model.mobile.roots.slice(0, MOBILE_FOLD_LIMIT) : model.mobile.roots
  const hiddenRoots = model.mobile.roots.length - visibleRoots.length
  const dense = model.stats.running > 16
  const ariaLabel = folded
    ? `${model.ariaLabel}；当前折叠：机动根成员显示前 ${MOBILE_FOLD_LIMIT}/${model.mobile.roots.length} 个（另 ${hiddenRoots} 个已折叠，可用图外按钮展开，完整成员见可读列表）`
    : model.ariaLabel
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
      style={{ display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0, width: '100%', boxSizing: 'border-box' }}
    >
      <GraphStyle />
      {model.hasAgentData ? (
        <div
          data-graph-legend="true"
          aria-label="编队图例"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 10px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: SW.green, boxShadow: `0 0 7px 1px color-mix(in srgb, ${SW.green} 70%, transparent)` }} />
            运行中
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, border: `1.6px solid ${SW.accent}`, boxSizing: 'border-box' }} />
            未运行
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, border: `1.4px dashed ${SW.muted}`, boxSizing: 'border-box' }} />
            状态未知
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 2, border: `1.4px dashed ${SW.lineStrong}`, boxSizing: 'border-box' }} />
            未归位
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 2, background: SW.violet, opacity: 0.8 }} />
            继承
          </span>
          <span style={{ marginLeft: 'auto', color: SW.faint }}>连线 = 归属 · 只读</span>
        </div>
      ) : null}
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
          padding: wide ? '11px 10px 12px' : '11px 9px 12px',
          borderRadius: 14,
          border: `1px solid ${SW.line}`,
          background: 'linear-gradient(180deg, color-mix(in srgb, var(--sw-card-2, #f7f8fd) 82%, transparent), color-mix(in srgb, var(--sw-card, #ffffff) 72%, transparent))',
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
            <div
              data-graph-rail="true"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
                minWidth: 0,
                marginLeft: 4,
                paddingLeft: 12,
                backgroundImage: 'linear-gradient(180deg, #818cf8 0%, #22d3ee 52%, color-mix(in srgb, var(--sw-edge, #a9b5cc) 70%, transparent) 100%)',
                backgroundSize: '2px 100%',
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'left top',
                boxSizing: 'border-box',
              }}
            >
              {model.stages.map((stage) => (
                <div key={stage.id} data-edge={`lead-stage:${stage.index}`} data-edge-kind="lead-stage" style={{ minWidth: 0 }}>
                  <StageColumnView stage={stage} maxTokens={maxTokens} wide={false} />
                </div>
              ))}
            </div>
          </>
        )}
        {model.hasAgentData ? (
          <MobileGroupView
            model={model}
            maxTokens={maxTokens}
            roots={visibleRoots}
            collapsedCount={folded ? hiddenRoots : 0}
            rootsId={mobileRootsId}
          />
        ) : null}
      </div>
      {foldableRoots ? (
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
          <span data-graph-fold-status="mobile" style={{ fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
            当前显示 {visibleRoots.length}/{model.mobile.roots.length} 个机动根成员（共 {model.mobile.count} 人）；完整成员始终在可读列表中。
          </span>
        </div>
      ) : null}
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
    ? 'linear-gradient(90deg, #6366f1, #34d399)'
    : barStyleName === 'ended-unknown'
      ? `repeating-linear-gradient(135deg, ${SW.muted} 0 3px, transparent 3px 6px)`
      : 'linear-gradient(90deg, #94a3b8, #64748b)'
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
      className="sw-hover-card"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        padding: '7px 8px 7px 10px',
        borderRadius: 10,
        border: barStyleName === 'running'
          ? '1px solid color-mix(in srgb, var(--sw-green, #16a34a) 38%, var(--sw-line, rgba(20,28,51,.11)))'
          : `1px solid ${SW.line}`,
        background: barStyleName === 'running'
          ? 'linear-gradient(180deg, color-mix(in srgb, var(--sw-green, #16a34a) 6%, var(--sw-card, #ffffff)), var(--sw-card, #ffffff))'
          : SW.card,
        boxShadow: CARD_SHADOW,
        boxSizing: 'border-box',
      }}
    >
      {barStyleName === 'running' ? (
        <span aria-hidden="true" style={{ position: 'absolute', left: 0, top: 8, bottom: 8, width: 3, borderRadius: 3, background: 'linear-gradient(180deg, #34d399, #22d3ee)' }} />
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 5px', minWidth: 0 }}>
        <StatusDot status={row.status} />
        <span style={{ fontSize: FONT_BODY, fontWeight: 660, lineHeight: 1.4, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{row.agentName}</span>
        <span style={{ ...chipBase, border: `1px ${row.assigned ? 'solid' : 'dashed'} ${SW.lineStrong}`, color: SW.muted, flexShrink: 0 }}>
          {row.assigned && row.roleName !== null ? `${row.roleName}${row.seatId === null ? '' : ` · ${row.seatId}`}` : '机动 / 未归位'}
        </span>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: statusColor(row.status), fontWeight: 600, flexShrink: 0 }}>{row.statusText}</span>
        {row.inherited === true ? (
          <span
            data-badge="inherited"
            aria-label="继承上下文：token/回合/步数含继承历史"
            title="继承上下文：token/回合/步数含继承历史"
            style={{ ...chipBase, border: '1px solid color-mix(in srgb, var(--sw-violet, #7c3aed) 48%, var(--sw-line, rgba(20,28,51,.11)))', background: SW.violetSoft, color: SW.violetInk, fontWeight: 600, flexShrink: 0 }}
          >{row.inheritedText}</span>
        ) : null}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, flexShrink: 0 }}>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>Token</span>
          <strong data-token-value="true" style={{ fontFamily: MONO, fontSize: 12, fontWeight: 700, lineHeight: 1.45, color: row.tokens === null ? SW.muted : SW.ink, fontVariantNumeric: 'tabular-nums' }}>{row.tokensText}</strong>
          {row.tokenPercent === null ? null : (
            <span aria-hidden="true" style={{ position: 'relative', display: 'inline-block', width: 34, height: 5, borderRadius: 999, background: SW.card3, border: `1px solid ${SW.line}`, overflow: 'hidden', boxSizing: 'border-box' }}>
              <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${row.tokenPercent}%`, background: 'linear-gradient(90deg, var(--sw-accent, #2f5ecb), #22d3ee)' }} />
            </span>
          )}
        </span>
      </div>
      {hasTrack && row.startPercent !== null ? (
        <div aria-hidden="true" data-track="true" style={{ position: 'relative', height: 20, minWidth: 0, padding: '0 5px', boxSizing: 'border-box' }}>
          <span style={{ position: 'absolute', left: 5, right: 5, top: 9, height: 2, borderRadius: 2, background: SW.card3 }} />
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
                borderRadius: 999,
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
                  borderRadius: 999,
                  boxSizing: 'border-box',
                  background: SW.card,
                  border: `2px solid ${SW.green}`,
                  boxShadow: `0 0 0 3px color-mix(in srgb, ${SW.green} 20%, transparent), 0 0 10px color-mix(in srgb, ${SW.green} 65%, transparent)`,
                }}
              >
                <span
                  data-swarm-pulse="true"
                  style={{ position: 'absolute', inset: -3, borderRadius: 999, border: `1.5px solid ${SW.green}`, animation: 'swarmPulse 1.8s ease-out infinite' }}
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
                  background: row.status === 'unknown' ? SW.card : SW.accent,
                  border: `1px solid ${row.status === 'unknown' ? SW.muted : SW.accent}`,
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
                  background: SW.ink,
                  opacity: 0.55,
                }}
              />
            ) : null}
          </span>
        </div>
      ) : (
        <div data-track="none" style={{ display: 'flex', alignItems: 'center', gap: 5, minHeight: 20, fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, minWidth: 0 }}>
          <span aria-hidden="true" style={{ fontFamily: MONO, color: SW.muted, flexShrink: 0 }}>—</span>
          <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>
            {row.trackState === 'missing-observed' ? '观察时间缺失：未绘制轨道（不使用当前时间代替）' : '缺少创建时间：未绘制轨道'}
          </span>
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 8px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>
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
  const [timelineExpanded, setTimelineExpanded] = useState(false)
  const rowsId = useId()
  const hasRows = model.rows.length > 0
  const foldable = model.rows.length > TIMELINE_FOLD_LIMIT
  const folded = foldable && !timelineExpanded
  const visibleRows = folded ? model.rows.slice(0, TIMELINE_FOLD_LIMIT) : model.rows
  const hiddenRows = model.rows.length - visibleRows.length
  const axisStartText = model.axisStart === null ? '—' : formatClockOf(model.axisStart)
  const axisEndText = model.axisEnd === null ? '—' : formatClockOf(model.axisEnd)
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
        <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 680, lineHeight: 1.4, color: SW.ink }}>舰队时间线</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>共享时间轴 · 只读</span>
        {hasRows ? (
          <span style={{ marginLeft: 'auto', fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, whiteSpace: 'nowrap' }}>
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
            {timelineExpanded ? `收起至前 ${TIMELINE_FOLD_LIMIT} 行` : `展开其余 ${hiddenRows} 行`}
          </button>
        ) : null}
      </div>
      {!hasRows ? (
        <p data-note="timeline-empty" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
          {model.notes[0] ?? '暂无时间线数据。'}
        </p>
      ) : (
        <div role="group" aria-label={model.ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          {model.canDraw && model.axisStart !== null && model.axisEnd !== null ? (
            <div aria-hidden="true" data-axis="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0, padding: '0 2px', fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>
              <span data-axis-start="true" style={{ fontFamily: MONO }}>{axisStartText}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <span aria-hidden="true" style={{ width: 14, height: 2, borderRadius: 2, background: 'linear-gradient(90deg, #6366f1, #94a3b8)' }} />
                <span>起点 → 终点</span>
              </span>
              <span data-axis-end="true" style={{ fontFamily: MONO }}>{axisEndText}</span>
            </div>
          ) : null}
          <div
            id={rowsId}
            data-timeline-rows="true"
            style={{
              display: 'grid',
              gridTemplateColumns: wide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)',
              gap: 6,
              minWidth: 0,
            }}
          >
            {visibleRows.map((row) => <TimelineRowView key={row.agentId} row={row} />)}
          </div>
          {folded ? (
            <p data-note="timeline-fold" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
              已折叠 {hiddenRows} 行（默认显示前 {TIMELINE_FOLD_LIMIT} 行）；用上方按钮展开，完整行数据始终在可读列表中。
            </p>
          ) : null}
          <ul aria-label="舰队时间线可读列表" data-timeline-readable-list="true" style={{ ...srOnly, listStyle: 'none', margin: 0 }}>
            {model.rows.map((row) => <li key={row.agentId}>{row.ariaLabel}</li>)}
          </ul>
          {model.notes.map((note) => (
            <p key={note} data-note="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {note}
            </p>
          ))}
          <p data-caption="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {FLEET_TIMELINE_CAPTION}
          </p>
        </div>
      )}
      {!hasRows && model.notes.length > 1 ? model.notes.slice(1).map((note) => (
        <p key={note} data-note="timeline" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{note}</p>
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
      ? `repeating-linear-gradient(135deg, #818cf8 0 3px, color-mix(in srgb, #818cf8 52%, var(--sw-card, #ffffff)) 3px 6px)`
      : 'linear-gradient(90deg, #6366f1, #818cf8)')
    : `repeating-linear-gradient(135deg, color-mix(in srgb, #22d3ee 72%, var(--sw-card, #ffffff)) 0 3px, color-mix(in srgb, #22d3ee 30%, var(--sw-card, #ffffff)) 3px 6px)`
  return {
    ...base,
    width: `${member.percent}%`,
    background,
    boxShadow: member.running ? `inset 0 -3px 0 ${SW.green}` : undefined,
    borderLeft: `1px solid ${SW.card}`,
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
          <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 680, lineHeight: 1.4, color: SW.ink }}>Token 构成</h4>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>已归位 / 机动 · 子代理口径（不含主理人）</span>
        </div>
        <p data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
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
          <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 680, lineHeight: 1.4, color: SW.ink }}>Token 构成</h4>
          <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>已归位 / 机动 · 子代理口径（不含主理人）</span>
        </div>
        <div role="img" aria-label={ambiguous ? 'Token 构成：可读范围内暂无可识别成员，无法判断是否为空' : emptyModel.ariaLabel} data-token-share-visual="true">
          <p data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{note}</p>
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
        <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 680, lineHeight: 1.4, color: SW.ink }}>Token 构成</h4>
        <span style={{ fontSize: FONT_META, lineHeight: 1.45, color: SW.muted }}>
          已归位 / 机动 · 成员占比 · 非成本结论{model.inheritedCount > 0 ? ' · 含继承历史' : ''}
        </span>
        <span data-token-total="true" style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 11.5, fontWeight: 700, color: totalKnown === null ? SW.muted : SW.ink, whiteSpace: 'nowrap' }}>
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
            height: 12,
            minWidth: 0,
            borderRadius: 999,
            border: `1px solid ${SW.line}`,
            background: SW.card3,
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          {totalKnown === null || model.members.length === 0 ? (
            <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: FONT_META, color: SW.muted }}>—</span>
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
          <span data-chip="token-assigned" style={{ ...chipBase, border: '1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 45%, var(--sw-line, rgba(20,28,51,.11)))', color: SW.ink }}>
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
            <span data-chip="token-inherited" style={{ ...chipBase, border: '1px solid color-mix(in srgb, var(--sw-violet, #7c3aed) 48%, var(--sw-line, rgba(20,28,51,.11)))', background: SW.violetSoft, color: SW.violetInk }}>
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
          <ul aria-label="Token 构成成员图例" data-token-legend="true" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '3px 6px', minWidth: 0 }}>
            {shownMembers.map((member) => (
              <li
                key={member.agentId}
                data-token-member={member.agentId}
                data-assigned={member.assigned ? 'true' : 'false'}
                data-running={member.running ? 'true' : 'false'}
                data-inherited={member.inherited ? 'true' : 'false'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, maxWidth: '100%', fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}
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
                        ? `repeating-linear-gradient(135deg, #818cf8 0 2px, color-mix(in srgb, #818cf8 52%, var(--sw-card, #ffffff)) 2px 4px)`
                        : 'linear-gradient(90deg, #6366f1, #818cf8)')
                      : `repeating-linear-gradient(135deg, color-mix(in srgb, #22d3ee 72%, var(--sw-card, #ffffff)) 0 2px, color-mix(in srgb, #22d3ee 30%, var(--sw-card, #ffffff)) 2px 4px)`,
                    border: member.assigned ? undefined : `1px solid #22d3ee`,
                  }}
                />
                <span style={{ color: SW.ink, fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{member.agentName}</span>
                {member.inherited ? <span data-badge="inherited" style={{ ...chipBase, padding: '0 4px', flexShrink: 0 }}>含继承</span> : null}
                {member.running ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: SW.greenInk, flexShrink: 0 }}>运行中</span> : null}
                <span style={{ fontFamily: MONO, fontSize: FONT_META, color: SW.muted, flexShrink: 0 }}>{member.tokensText} · {formatSharePercent(member.percent)}</span>
              </li>
            ))}
            {hiddenMembers > 0 ? (
              <li data-token-legend-more="true" style={{ fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}>+{hiddenMembers} 个较小成员（见上方分段）</li>
            ) : null}
          </ul>
        ) : null}
      </div>
      {model.notes.map((note) => (
        <p key={note} data-note="token-share" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{note}</p>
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
            border: `1px ${agent.assigned ? 'solid' : 'dashed'} ${SW.line}`,
            background: agent.assigned ? SW.card : SW.card2,
            fontSize: FONT_META,
            lineHeight: 1.55,
            color: SW.ink,
            boxSizing: 'border-box',
          }}
        >
          <StatusDot status={agent.status} size={6} />
          <span
            title={agent.agentName}
            style={{ display: 'inline-block', maxWidth: 104, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
          >{agent.agentName}</span>
          {agent.assigned ? null : <span style={{ color: SW.muted, flexShrink: 0 }}>· 机动</span>}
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
  const observedText = typeof snapshot.runtimeObservedAt === 'string' && snapshot.runtimeObservedAt !== ''
    ? (() => {
        const ms = new Date(snapshot.runtimeObservedAt as string).getTime()
        return Number.isFinite(ms) ? formatClockOf(ms) : null
      })()
    : null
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
        gap: 5,
        minWidth: 0,
        padding: '0 0 6px',
        borderRadius: 12,
        border: `1px solid ${SW.line}`,
        background: SW.card,
        boxShadow: CARD_SHADOW,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <GraphStyle />
      <div
        data-mini-hero="true"
        className="sw-rise"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '11px 11px 9px 9px',
          background: HERO.grad,
          color: HERO.ink,
          padding: '7px 10px 7px',
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.06)',
          boxSizing: 'border-box',
        }}
      >
        <span aria-hidden="true" className="sw-aurora" style={{ position: 'absolute', inset: '-34%', background: HERO.auroraLayers, pointerEvents: 'none' }} />
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: 'radial-gradient(rgba(255,255,255,.10) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
            opacity: 0.65,
            WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,.9), transparent 80%)',
            maskImage: 'linear-gradient(180deg, rgba(0,0,0,.9), transparent 80%)',
            pointerEvents: 'none',
          }}
        />
        <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: HERO.accentLine, pointerEvents: 'none' }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 6px', minWidth: 0, fontSize: 11, lineHeight: 1.5 }}>
          <span style={{ display: 'inline-flex', color: HERO.aurora.cyan, flexShrink: 0 }}><SwarmHubIcon size={13} /></span>
          <span style={{ fontFamily: mono, fontWeight: 650, letterSpacing: '.14em', color: HERO.ink }}>SWARM · v0.9</span>
          <span aria-hidden="true" style={{ color: HERO.faint }}>·</span>
          <span style={{ color: HERO.muted, fontWeight: 600 }}>编队总览</span>
          <span style={{ marginLeft: 'auto', color: HERO.faint, whiteSpace: 'nowrap' }}>
            {observedText === null ? '只读' : `观察 ${observedText}`}
          </span>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0, padding: '0 8px' }}>
        <div role="img" aria-label={miniAria} data-mini-network="true" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 0 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 8px', borderRadius: 999, border: '1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 30%, var(--sw-line, rgba(20,28,51,.11)))', background: `linear-gradient(135deg, color-mix(in srgb, var(--sw-accent, #2f5ecb) 9%, ${SW.card}), ${SW.card})`, maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
              <span style={{ display: 'inline-flex', color: SW.accentInk, flexShrink: 0 }}><SwarmHubIcon size={14} /></span>
              <span style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.35, color: SW.ink, flexShrink: 0 }}>主理人</span>
              <span style={{ fontSize: FONT_META, lineHeight: 1.4, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{leadNote}</span>
            </span>
          </div>
          <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'center', height: 6, minWidth: 0 }}>
            <span style={{ width: 1.5, height: 6, background: 'linear-gradient(180deg, #818cf8, #22d3ee)' }} />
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
            {model.stages.map((stage) => {
              const lane = laneColor(stage.index)
              return (
                <div
                  key={stage.id}
                  data-mini-stage={stage.number}
                  data-mini-lane={stage.number}
                  style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    minWidth: 0,
                    padding: '6px 2px 5px',
                    borderRadius: 9,
                    border: `1px ${stage.hasWrite ? 'solid' : 'dashed'} ${stage.hasWrite ? `color-mix(in srgb, ${lane.fill} 46%, var(--sw-line, rgba(20,28,51,.11)))` : SW.line}`,
                    background: `linear-gradient(180deg, color-mix(in srgb, ${lane.fill} 9%, ${SW.card}), ${SW.card} 34px)`,
                    overflow: 'hidden',
                    boxSizing: 'border-box',
                  }}
                >
                  <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${lane.fill}, color-mix(in srgb, ${lane.fill} 30%, transparent))` }} />
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, maxWidth: '100%', minWidth: 0 }}>
                    <span style={{ fontFamily: mono, fontSize: FONT_META, fontWeight: 700, color: lane.ink, lineHeight: 1.4, flexShrink: 0 }}>{stage.number}</span>
                    <span style={{ fontSize: FONT_META, fontWeight: 600, lineHeight: 1.4, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0, textAlign: 'center' }}>{stage.name}</span>
                  </span>
                  <span data-mini-dots={stage.number} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 10, minWidth: 0 }}>
                    {stage.seats.map((seat) => (
                      <span
                        key={seat.id}
                        data-mini-seat={seat.seatId ?? seat.roleKey}
                        data-status={seat.status}
                        title={seat.ariaLabel}
                        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 13, height: 13, flexShrink: 0 }}
                      >
                        <StatusDot status={seat.status} size={8} />
                      </span>
                    ))}
                  </span>
                </div>
              )
            })}
          </div>
          {live ? (
            <div data-mini-legend="true" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 7px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="running" size={6} />运行中</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="idle" size={6} />未运行</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="unknown" size={6} />状态未知</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><StatusDot status="planned" size={6} />未归位</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 7px', minWidth: 0, fontSize: FONT_META, lineHeight: 1.5, color: SW.muted }}>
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
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, minWidth: 0 }}
        >
          {[
            { key: 'dispatched', label: '已派', value: kpi.dispatched },
            { key: 'running', label: '运行中', value: kpi.running },
            { key: 'bound', label: '归位', value: kpi.bound },
            { key: 'tokens', label: '子代理', value: kpi.tokens },
          ].map((item) => (
            <span
              key={item.key}
              role="listitem"
              data-kpi={item.key}
              title={item.key === 'tokens' && live ? TOKEN_SCOPE_NOTE : undefined}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                minWidth: 0,
                padding: '3px 2px 2px',
                borderRadius: 8,
                border: `1px solid ${SW.line}`,
                background: `linear-gradient(180deg, ${SW.card2}, ${SW.card})`,
                fontSize: FONT_META,
                lineHeight: 1.35,
                color: SW.muted,
                boxSizing: 'border-box',
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span style={{ color: item.value === '—' ? SW.muted : SW.ink, fontSize: 11.5, fontWeight: 650, lineHeight: 1.4, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0, fontVariantNumeric: 'tabular-nums' }}>
                {`${item.label} ${item.value}`}
              </span>
            </span>
          ))}
        </div>
        <p data-note="mini-token-scope" style={{ margin: 0, fontSize: FONT_META, lineHeight: 1.45, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          {`${hiddenMembers > 0 ? `+${hiddenMembers} 未展开 · ` : ''}子代理累计 Token（含缓存/继承；非计费）`}
        </p>
      </div>
    </div>
  )
}
