/**
 * Planning-layer charts: SVG stage flow, R/W composition, model distribution,
 * plan-vs-budget ruler and the constraint overview / gate rail / verification meter.
 *
 * Every visual has a text equivalent or a complete `aria-label`; colours are never
 * the only signal (patterns, shapes and words are redundant). Keyword data uses the
 * primary/secondary text tokens, never the faint tertiary token, and every font is
 * ≥11px. No chart draws progress, completion or a "current stage".
 *
 * @module @jiyr0119/dsh-swarm-preset/client/PlanCharts
 */
import { useId, type CSSProperties, type ReactNode } from 'react'
import type { DirectionSpec, ModeSpec, SeatAssignment } from '../shared'
import { COLORS, MIN_FONT_SIZE, MONO } from './tokens'
import {
  accessMix,
  accessMixAriaLabel,
  accessMixLegend,
  budgetRulerModel,
  constraintOverviewModel,
  gateRailModel,
  modelMix,
  modelMixAriaLabel,
  modelMixLegend,
  stageFlowLayout,
  verificationLevel,
  verificationMeterLabel,
  type AccessKind,
  type ModelGroupKey,
  type StageFlowConnectorLayout,
  type StageFlowLayout,
  type StageFlowNodeLayout,
  type StageFlowRunRole,
  type StageFlowStageLayout,
  type StageFlowTextRun,
} from './planModel'
import { useContainerWidth } from './useContainerWidth'

const FONT = MIN_FONT_SIZE

// ---------------------------------------------------------------------------
// Shared visual helpers
// ---------------------------------------------------------------------------

function accessPattern(kind: AccessKind): CSSProperties {
  if (kind === 'write') {
    return {
      background: `repeating-linear-gradient(135deg, ${COLORS.accent} 0 4px, color-mix(in srgb, ${COLORS.accent} 26%, ${COLORS.raised}) 4px 8px)`,
      border: `1px solid ${COLORS.accent}`,
    }
  }
  if (kind === 'read') {
    return {
      background: `color-mix(in srgb, ${COLORS.accent} 34%, ${COLORS.raised})`,
      border: `1px solid color-mix(in srgb, ${COLORS.accent} 55%, transparent)`,
    }
  }
  return {
    background: `radial-gradient(${COLORS.muted} 1px, transparent 1.2px), ${COLORS.raised}`,
    backgroundSize: '5px 5px',
    border: `1px dotted ${COLORS.lineStrong}`,
  }
}

function modelPattern(key: ModelGroupKey): CSSProperties {
  if (key === 'primary') {
    return {
      background: `repeating-linear-gradient(135deg, ${COLORS.accent} 0 4px, color-mix(in srgb, ${COLORS.accent} 26%, ${COLORS.raised}) 4px 8px)`,
      border: `1px solid ${COLORS.accent}`,
    }
  }
  if (key === 'independent') {
    return {
      background: `color-mix(in srgb, ${COLORS.green} 58%, ${COLORS.raised})`,
      border: `1px solid color-mix(in srgb, ${COLORS.green} 75%, ${COLORS.line})`,
    }
  }
  if (key === 'light') {
    return {
      background: `color-mix(in srgb, ${COLORS.amber} 58%, ${COLORS.raised})`,
      border: `1px solid color-mix(in srgb, ${COLORS.amber} 75%, ${COLORS.line})`,
    }
  }
  return {
    background: `radial-gradient(${COLORS.muted} 1px, transparent 1.2px), ${COLORS.raised}`,
    backgroundSize: '5px 5px',
    border: `1px dotted ${COLORS.lineStrong}`,
  }
}

const chartCard: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  minWidth: 0,
  padding: '8px 9px 9px',
  border: `1px solid ${COLORS.line}`,
  borderRadius: 9,
  background: COLORS.surface,
  boxSizing: 'border-box',
}

const chartTitle: CSSProperties = {
  margin: 0,
  fontSize: 12,
  fontWeight: 650,
  lineHeight: 1.4,
  color: COLORS.text,
}

const legendWrap: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '3px 9px',
  minWidth: 0,
  fontSize: FONT,
  lineHeight: 1.5,
  color: COLORS.text,
}

const legendItem: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  minWidth: 0,
  maxWidth: '100%',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
}

const swatch: CSSProperties = {
  display: 'inline-block',
  width: 10,
  height: 10,
  borderRadius: 2,
  flexShrink: 0,
  boxSizing: 'border-box',
}

// ---------------------------------------------------------------------------
// SVG stage flow
// ---------------------------------------------------------------------------

function runColor(run: StageFlowTextRun): string {
  if (run.color === 'accent') return COLORS.textAccent
  if (run.color === 'muted') return COLORS.muted
  return COLORS.text
}

function SvgRun({ run }: { run: StageFlowTextRun }): ReactNode {
  return (
    <text
      x={run.x}
      y={run.top + run.fontSize}
      fontSize={run.fontSize}
      fontWeight={run.fontWeight}
      fill={runColor(run)}
      textAnchor={run.anchor ?? 'start'}
      style={{ fontFamily: run.mono === true ? MONO : 'inherit', fontSize: `${run.fontSize}px` }}
    >
      {run.text}
    </text>
  )
}

function SvgStage({ stage }: { stage: StageFlowStageLayout }): ReactNode {
  const writeStage = stage.accessSummary.includes('写域')
  return (
    <g data-stage={stage.index + 1}>
      {stage.column === null ? null : (
        <rect
          x={stage.column.x}
          y={stage.column.y}
          width={stage.column.width}
          height={stage.column.height}
          rx={stage.column.rx}
          fill={COLORS.surface}
          stroke={COLORS.line}
          strokeWidth={1}
        />
      )}
      {stage.band === null ? null : (
        <rect
          x={stage.band.x}
          y={stage.band.y}
          width={stage.band.width}
          height={stage.band.height}
          rx={stage.band.rx}
          fill={COLORS.surface}
          stroke={COLORS.line}
          strokeWidth={1}
        />
      )}
      {stage.dot === null ? null : (
        <circle
          cx={stage.dot.cx}
          cy={stage.dot.cy}
          r={stage.dot.r}
          fill={COLORS.raised}
          stroke={writeStage ? COLORS.accent : COLORS.lineStrong}
          strokeWidth={1.4}
        />
      )}
      {stage.runs.map((run, index) => {
        if (run.role === 'parallel') {
          return (
            <g key={`${run.role}-${index}`} aria-label={`并行宽 ${stage.parallel}`} data-parallel={stage.parallel}>
              <SvgRun run={run} />
            </g>
          )
        }
        return <SvgRun key={`${run.role}-${index}`} run={run} />
      })}
    </g>
  )
}

function SvgConnector({ connector }: { connector: StageFlowConnectorLayout }): ReactNode {
  return (
    <g
      data-connector={connector.kind}
      data-from={connector.from + 1}
      data-to={connector.to + 1}
      data-connector-label={connector.label}
    >
      {connector.paths.map((path, index) => (
        <path
          key={`${path}-${index}`}
          d={path}
          fill="none"
          stroke={COLORS.lineStrong}
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {connector.arrows.map((arrow, index) => (
        <polygon
          key={`arrow-${index}`}
          points={arrow.direction === 'right'
            ? `${arrow.x},${arrow.y} ${arrow.x - 6},${arrow.y - 3} ${arrow.x - 6},${arrow.y + 3}`
            : `${arrow.x},${arrow.y} ${arrow.x - 3},${arrow.y - 6} ${arrow.x + 3},${arrow.y - 6}`}
          fill={COLORS.lineStrong}
        />
      ))}
    </g>
  )
}

function SvgNode({ node, hatchId }: { node: StageFlowNodeLayout; hatchId: string }): ReactNode {
  const stroke = node.accessKind === 'write' ? COLORS.accent : COLORS.lineStrong
  const dash = node.accessKind === 'write' ? undefined : node.accessKind === 'read' ? '4 3' : '1 3'
  return (
    <g
      data-seat={node.seatId}
      data-access={node.accessKind}
      data-bound={node.bound ? 'true' : 'false'}
      data-role={node.roleName}
    >
      <rect
        x={node.x}
        y={node.y}
        width={node.width}
        height={node.height}
        rx={7}
        fill={node.accessKind === 'write' ? `url(#${hatchId})` : COLORS.raised}
        stroke={stroke}
        strokeWidth={1}
        strokeDasharray={dash}
      />
      {node.sourceBox === null ? null : (
        <rect
          x={node.sourceBox.x}
          y={node.sourceBox.y}
          width={node.sourceBox.width}
          height={node.sourceBox.height}
          rx={4}
          fill={COLORS.surface}
          stroke={COLORS.line}
          strokeWidth={1}
        />
      )}
      {node.runs.map((run, index) => <SvgRun key={`${run.role}-${index}`} run={run} />)}
    </g>
  )
}

export interface StageFlowProps {
  readonly direction: DirectionSpec
  readonly assignments: readonly SeatAssignment[]
  /** Explicit width for tests / deterministic rendering; otherwise measured. */
  readonly width?: number
}

/**
 * SVG stage flow: wide columns when there is room (≥400px, ≤4 stages, ≤3 roles per
 * stage), otherwise a vertical rail with wrapping node cards. No stage → null.
 */
export function StageFlow({ direction, assignments, width: explicitWidth }: StageFlowProps): ReactNode {
  const measured = useContainerWidth()
  const rawHatchId = useId()
  const hatchId = `stage-hatch-${rawHatchId.replace(/[^a-zA-Z0-9_-]/gu, '')}`
  const width = explicitWidth ?? measured.width
  const layout: StageFlowLayout | null = stageFlowLayout(direction, assignments, width)
  if (layout === null) return null
  return (
    <div ref={measured.ref} data-chart-root="stage-flow" style={{ width: '100%', minWidth: 0 }}>
      <svg
        role="img"
        aria-label={layout.label}
        data-chart="stage-flow"
        data-layout={layout.layout}
        data-width={layout.width}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width={layout.width}
        height={layout.height}
        preserveAspectRatio="xMinYMin meet"
        style={{ display: 'block', width: layout.width, maxWidth: '100%', height: 'auto' }}
      >
        <defs>
          <pattern id={hatchId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill={COLORS.raised} />
            <rect width={3} height={6} fill={COLORS.accent} fillOpacity={0.22} />
          </pattern>
        </defs>
        {layout.layout === 'narrow' ? (
          <>
            {/* Narrow: links run behind the next stage header band and emerge at its nodes. */}
            {layout.rails.map((rail, index) => (
              <line
                key={`rail-${index}`}
                x1={rail.x}
                y1={rail.y1}
                x2={rail.x}
                y2={rail.y2}
                stroke={COLORS.lineStrong}
                strokeWidth={1.2}
              />
            ))}
            {layout.connectors.map((connector) => (
              <SvgConnector key={`${connector.from}-${connector.to}`} connector={connector} />
            ))}
            {layout.stages.map((stage) => <SvgStage key={`stage-${stage.index}`} stage={stage} />)}
          </>
        ) : (
          <>
            {/* Wide: column backgrounds first so gap connectors and arrowheads stay visible. */}
            {layout.stages.map((stage) => <SvgStage key={`stage-${stage.index}`} stage={stage} />)}
            {layout.connectors.map((connector) => (
              <SvgConnector key={`${connector.from}-${connector.to}`} connector={connector} />
            ))}
          </>
        )}
        {layout.nodes.map((node) => <SvgNode key={node.key} node={node} hatchId={hatchId} />)}
      </svg>
    </div>
  )
}

// ---------------------------------------------------------------------------
// R/W composition bar
// ---------------------------------------------------------------------------

export function AccessMixChart({ direction }: { direction: DirectionSpec }): ReactNode {
  const mix = accessMix(direction)
  if (mix.total === 0) return null
  const label = accessMixAriaLabel(mix)
  const visible = mix.groups.filter((group) => group.count > 0)
  return (
    <div data-chart="access-mix" style={chartCard}>
      <h4 style={chartTitle}>读写构成</h4>
      <div
        role="img"
        aria-label={label}
        title={label}
        style={{
          display: 'flex',
          height: 10,
          minWidth: 0,
          borderRadius: 999,
          overflow: 'hidden',
          border: `1px solid ${COLORS.line}`,
          background: COLORS.raised,
          boxSizing: 'border-box',
        }}
      >
        {visible.map((group) => (
          <span
            key={group.key}
            aria-hidden="true"
            data-access-kind={group.key}
            style={{
              width: `${(group.count / mix.total) * 100}%`,
              minWidth: 2,
              height: '100%',
              boxSizing: 'border-box',
              ...accessPattern(group.key),
            }}
          />
        ))}
      </div>
      <div style={legendWrap}>
        {mix.groups.map((group) => (
          <span key={group.key} data-legend={group.key} style={legendItem}>
            <span aria-hidden="true" style={{ ...swatch, ...accessPattern(group.key) }} />
            <span>{accessMixLegend(group)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Model distribution bar
// ---------------------------------------------------------------------------

export function ModelMixChart({ direction }: { direction: DirectionSpec }): ReactNode {
  const mix = modelMix(direction)
  if (mix.total === 0) return null
  const label = modelMixAriaLabel(mix)
  return (
    <div data-chart="model-mix" style={chartCard}>
      <h4 style={chartTitle}>模型分布</h4>
      <div
        role="img"
        aria-label={label}
        title={label}
        style={{
          display: 'flex',
          height: 10,
          minWidth: 0,
          borderRadius: 999,
          overflow: 'hidden',
          border: `1px solid ${COLORS.line}`,
          background: COLORS.raised,
          boxSizing: 'border-box',
        }}
      >
        {mix.groups.map((group) => (
          <span
            key={group.key}
            aria-hidden="true"
            data-model-group={group.key}
            style={{
              width: `${(group.count / mix.total) * 100}%`,
              minWidth: 2,
              height: '100%',
              boxSizing: 'border-box',
              ...modelPattern(group.key),
            }}
          />
        ))}
      </div>
      <div style={legendWrap}>
        {mix.groups.map((group) => (
          <span key={group.key} data-legend={group.key} style={legendItem}>
            <span aria-hidden="true" style={{ ...swatch, ...modelPattern(group.key) }} />
            <span>{modelMixLegend(group)}</span>
          </span>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Plan vs. budget ruler
// ---------------------------------------------------------------------------

function budgetLaneBase(): CSSProperties {
  return {
    position: 'relative',
    height: 10,
    borderRadius: 999,
    background: COLORS.raised,
    border: `1px solid ${COLORS.line}`,
    boxSizing: 'border-box',
    overflow: 'hidden',
  }
}

/** Horizontal 0..max track with regular/complex bands and the plan marker. */
export function BudgetRulerChart({ direction, mode, preset = null }: {
  readonly direction: DirectionSpec
  readonly mode: ModeSpec | null
  readonly preset?: string | null
}): ReactNode {
  const model = budgetRulerModel(direction, mode, preset)
  if (model === null) return null
  const regularFill = `color-mix(in srgb, ${COLORS.accent} 34%, ${COLORS.raised})`
  const complexFill = `repeating-linear-gradient(135deg, color-mix(in srgb, ${COLORS.accent} 36%, transparent) 0 4px, color-mix(in srgb, ${COLORS.accent} 12%, transparent) 4px 8px)`
  return (
    <div
      role="img"
      aria-label={model.ariaLabel}
      title={model.ariaLabel}
      data-chart="budget-ruler"
      data-status={model.status}
      data-overflow={model.overflow ? 'true' : 'false'}
      style={chartCard}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '2px 8px', minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 650, lineHeight: 1.4, color: COLORS.text }}>{model.texts.plan}</span>
        <span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: FONT, lineHeight: 1.4, color: COLORS.muted }}>
          {`0–${model.max}`}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, minWidth: 0 }}>
        <div aria-hidden="true" style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          width: 28,
          flexShrink: 0,
          fontSize: FONT,
          lineHeight: 1,
          color: COLORS.muted,
        }}>
          <span style={{ height: 10, display: 'flex', alignItems: 'center' }}>常规</span>
          <span style={{ height: 10, display: 'flex', alignItems: 'center' }}>复杂</span>
        </div>
        <div style={{ position: 'relative', flex: '1 1 0%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div aria-hidden="true" style={budgetLaneBase()}>
            {model.regular === null ? null : (
              <span
                data-band="regular"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${model.regular.start * 100}%`,
                  width: `${Math.max(model.regular.end - model.regular.start, 0.02) * 100}%`,
                  background: regularFill,
                  borderRight: `1px solid color-mix(in srgb, ${COLORS.accent} 62%, transparent)`,
                }}
              />
            )}
          </div>
          <div aria-hidden="true" style={budgetLaneBase()}>
            {model.complex === null ? null : (
              <span
                data-band="complex"
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${model.complex.start * 100}%`,
                  width: `${Math.max(model.complex.end - model.complex.start, 0.02) * 100}%`,
                  background: complexFill,
                }}
              />
            )}
          </div>
          <span
            data-marker="plan"
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: -2,
              bottom: -2,
              left: `calc(${model.markerPercent * 100}% - 1px)`,
              width: 2,
              borderRadius: 2,
              background: COLORS.text,
              boxShadow: `0 0 0 1px ${COLORS.raised}`,
            }}
          />
        </div>
      </div>
      <div style={legendWrap}>
        {model.texts.regular === null ? null : (
          <span style={legendItem}>
            <span aria-hidden="true" style={{ ...swatch, height: 8, background: regularFill, border: `1px solid color-mix(in srgb, ${COLORS.accent} 55%, transparent)` }} />
            <span>{model.texts.regular}</span>
          </span>
        )}
        {model.texts.complex === null ? null : (
          <span style={legendItem}>
            <span aria-hidden="true" style={{ ...swatch, height: 8, background: complexFill, border: `1px solid color-mix(in srgb, ${COLORS.accent} 55%, transparent)` }} />
            <span>{model.texts.complex}</span>
          </span>
        )}
        <span style={legendItem}>{model.texts.max}</span>
      </div>
      {model.hint === null ? null : (
        <p
          data-budget-hint="true"
          style={{
            margin: 0,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: COLORS.muted,
            borderLeft: `2px solid ${COLORS.accent}`,
            paddingLeft: 6,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}
        >
          {model.hint}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Constraint overview / gate rail / verification meter
// ---------------------------------------------------------------------------

/** 4-cell overview: gates count, verification level, W/R scopes, output count. */
export function ConstraintOverview({ direction, mode }: {
  readonly direction: DirectionSpec
  readonly mode: ModeSpec | null
}): ReactNode {
  const model = constraintOverviewModel(direction, mode)
  const cell: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: 3,
    minWidth: 0,
    padding: '7px 8px',
    border: `1px solid ${COLORS.line}`,
    borderRadius: 8,
    background: COLORS.raised,
    boxSizing: 'border-box',
  }
  const labelStyle: CSSProperties = { fontSize: FONT, lineHeight: 1.4, color: COLORS.muted }
  const valueStyle: CSSProperties = {
    fontSize: 12.5,
    lineHeight: 1.3,
    fontWeight: 700,
    color: COLORS.text,
    fontVariantNumeric: 'tabular-nums',
    wordBreak: 'break-word',
  }
  const graphic: CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 3, minHeight: 12, minWidth: 0, flexWrap: 'wrap' }
  const writeTotal = model.write.write + model.write.read + model.write.other
  return (
    <div
      role="list"
      aria-label="约束总览"
      data-chart="constraint-overview"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))', gap: 6, minWidth: 0 }}
    >
      <div role="listitem" aria-label={model.gates.ariaLabel} data-overview="gates" style={cell}>
        <span style={labelStyle}>闸门</span>
        <strong style={valueStyle}>{model.gates.value}</strong>
        <span aria-hidden="true" style={graphic}>
          {model.gates.items.slice(0, 5).map((item, index) => (
            <svg key={`${item}-${index}`} width="9" height="9" viewBox="0 0 10 10">
              <path d="M5 0.8 9.2 5 5 9.2 0.8 5Z" fill={COLORS.amber} />
            </svg>
          ))}
          {model.gates.count > 5 ? <span style={{ fontSize: FONT, color: COLORS.muted }}>{`+${model.gates.count - 5}`}</span> : null}
          {model.gates.count === 0 ? <span style={{ fontSize: FONT, color: COLORS.muted }}>—</span> : null}
        </span>
      </div>
      <div role="listitem" aria-label={model.verification.ariaLabel} data-overview="verification" style={cell}>
        <span style={labelStyle}>验收</span>
        <strong style={valueStyle}>{model.verification.value}</strong>
        <span aria-hidden="true" style={{ display: 'inline-flex', gap: 2, minHeight: 12, alignItems: 'center' }}>
          {[1, 2, 3].map((step) => (
            <span
              key={step}
              style={{
                flex: 1,
                minWidth: 8,
                height: 6,
                borderRadius: 2,
                background: step <= model.verification.level ? COLORS.accent : COLORS.line,
              }}
            />
          ))}
        </span>
      </div>
      <div role="listitem" aria-label={model.write.ariaLabel} data-overview="write" style={cell}>
        <span style={labelStyle}>写域</span>
        <strong style={valueStyle}>{model.write.value}</strong>
        <span aria-hidden="true" style={{
          display: 'flex',
          height: 7,
          borderRadius: 999,
          overflow: 'hidden',
          border: `1px solid ${COLORS.line}`,
          background: COLORS.raised,
          boxSizing: 'border-box',
        }}>
          {writeTotal === 0 ? null : (
            <>
              {model.write.write > 0 ? <span style={{ width: `${(model.write.write / writeTotal) * 100}%`, ...accessPattern('write') }} /> : null}
              {model.write.read > 0 ? <span style={{ width: `${(model.write.read / writeTotal) * 100}%`, ...accessPattern('read') }} /> : null}
              {model.write.other > 0 ? <span style={{ width: `${(model.write.other / writeTotal) * 100}%`, ...accessPattern('other') }} /> : null}
            </>
          )}
        </span>
      </div>
      <div role="listitem" aria-label={model.outputs.ariaLabel} data-overview="outputs" style={cell}>
        <span style={labelStyle}>交付</span>
        <strong style={valueStyle}>{model.outputs.value}</strong>
        <span aria-hidden="true" style={graphic}>
          {model.outputs.items.slice(0, 5).map((item, index) => (
            <span
              key={`${item}-${index}`}
              style={{
                width: 15,
                height: 15,
                borderRadius: 4,
                border: `1px solid ${COLORS.line}`,
                background: COLORS.surface,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: MONO,
                fontSize: FONT,
                lineHeight: 1,
                color: COLORS.muted,
                boxSizing: 'border-box',
              }}
            >
              {index + 1}
            </span>
          ))}
          {model.outputs.count > 5 ? <span style={{ fontSize: FONT, color: COLORS.muted }}>{`+${model.outputs.count - 5}`}</span> : null}
          {model.outputs.count === 0 ? <span style={{ fontSize: FONT, color: COLORS.muted }}>—</span> : null}
        </span>
      </div>
    </div>
  )
}

/**
 * Gate list: ordinal + amber diamond + text. Counting only — no pass/block state and
 * no stage/seat attribution.
 */
export function GateRail({ direction }: { direction: DirectionSpec }): ReactNode {
  const model = gateRailModel(direction)
  return (
    <div data-chart="gate-rail" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <div role="img" aria-label={model.ariaLabel} title={model.ariaLabel} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        {model.items.map((item) => (
          <div key={item.code} data-gate={item.code} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 12, lineHeight: 1.45, minWidth: 0 }}>
            <span style={{ fontFamily: MONO, fontSize: FONT, fontWeight: 700, color: COLORS.textAmber, flexShrink: 0, lineHeight: 1.65, whiteSpace: 'nowrap' }}>{item.code}</span>
            <svg aria-hidden="true" width="9" height="9" viewBox="0 0 10 10" style={{ flexShrink: 0, marginTop: 4 }}>
              <path d="M5 0.8 9.2 5 5 9.2 0.8 5Z" fill={COLORS.amber} />
            </svg>
            <span style={{ color: COLORS.text, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{item.text}</span>
          </div>
        ))}
        {model.items.length === 0 ? <span style={{ fontSize: 11.5, color: COLORS.muted }}>（无计划闸门）</span> : null}
      </div>
      <p style={{ margin: 0, fontSize: FONT, lineHeight: 1.5, color: COLORS.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{model.note}</p>
    </div>
  )
}

const VERIFICATION_STEPS = [
  { step: 1, label: '可选' },
  { step: 2, label: '建议' },
  { step: 3, label: '强制' },
] as const

/** Three-segment meter (optional=1 / recommended=2 / required=3) + caption. */
export function VerificationMeter({ mode }: { mode: ModeSpec | null }): ReactNode {
  const level = verificationLevel(mode)
  const label = verificationMeterLabel(mode)
  const aria = `验收等级：${label}；可选=1 级，建议=2 级，强制=3 级`
  return (
    <div data-chart="verification-meter" data-level={level} style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
      <div role="img" aria-label={aria} title={aria} style={{ display: 'flex', gap: 3 }}>
        {VERIFICATION_STEPS.map((item) => (
          <span
            key={item.step}
            aria-hidden="true"
            style={{
              flex: 1,
              height: 7,
              borderRadius: 2,
              background: item.step <= level ? COLORS.accent : COLORS.line,
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: FONT, lineHeight: 1.4 }}>
        {VERIFICATION_STEPS.map((item) => (
          <span
            key={item.step}
            style={{
              color: item.step === level ? COLORS.text : COLORS.muted,
              fontWeight: item.step === level ? 650 : 400,
            }}
          >
            {item.label}
          </span>
        ))}
      </div>
      <div style={{ fontSize: 11.5, lineHeight: 1.45, fontWeight: 600, color: COLORS.text }}>{label}</div>
    </div>
  )
}

/** Exact style re-exports used by FormationPanel's legend chips. */
export const chartColors = COLORS
export const chartMono = MONO
