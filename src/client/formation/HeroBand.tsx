/**
 * Quiet Precision masthead (v0.10): the host-surface hero band.
 *
 * Not a card and not a dark surface: the hero sits directly on the host sidebar, marked
 * only by a 56px accent segment on a 1px neutral baseline. It shows the Chinese eyebrow
 * (the sole eyebrow; the English version line is retired), the direction/build, the
 * locked mode tag, the selection source + selection time, the observation time, the
 * formation title/description, four facts and the receipt-aligned "还差" line.
 *
 * The facts and "还差" are derived from the same cost/receipt/graph models as the
 * sections below, so the hero never disagrees with them. Green is reserved for the
 * running state and never marks receipt coverage: covered is ink, partial amber,
 * uncovered red, matching the receipt card's shape + text + colour redundancy.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/HeroBand
 */
import type { CSSProperties, ReactNode } from 'react'
import type { FormationSnapshot } from '../../shared'
import { buildFormationGraph } from '../formationGraphModel'
import { budgetText, parallelWidth, slotsOf, verificationShort } from '../planModel'
import { MONO_STYLE, TYPE } from '../typography'
import { RADIUS, SW } from './theme'
import { costModelOf } from './costModel'
import { receiptModelOf, type ReceiptOverall } from './receiptModel'

const EYEBROW_TEXT = '蜂群编队 / 编队与执行'

interface HeroStat {
  readonly key: 'running' | 'bound' | 'tokens' | 'receipt' | 'seats' | 'budget' | 'verify' | 'receipt-plan'
  readonly label: string
  readonly value: string
  readonly note: string
  readonly detail: string
  /** Optional covered/partial/uncovered glyph shown in front of the receipt value. */
  readonly glyph?: ReceiptOverall
  readonly noteTone?: 'muted' | 'faint'
  readonly scale?: readonly { readonly filled: boolean; readonly tone: 'accent' | 'ink' | 'amber' | 'red' }[]
}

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

function numericCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/** Three-state receipt glyph: filled ink circle / amber half circle / red hollow circle. */
function HeroReceiptGlyph({ status, tone }: { status: ReceiptOverall; tone: string }): ReactNode {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
      data-hero-receipt-glyph={status}
      style={{ flexShrink: 0, color: tone }}
    >
      {status === 'covered' ? (
        <circle cx="5" cy="5" r="4" fill="currentColor" />
      ) : status === 'partial' ? (
        <>
          <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth={1.3} />
          <path d="M5 1.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" />
        </>
      ) : (
        <circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth={1.3} />
      )}
    </svg>
  )
}

const SCALE_TONE: Record<'accent' | 'ink' | 'amber' | 'red', string> = {
  accent: SW.accent,
  ink: SW.ink,
  amber: SW.amber,
  red: SW.red,
}

/** Thin static progress rail for the bound seats (accent) and receipt coverage (ink/amber/red). */
function HeroScale({ stat }: { stat: HeroStat }): ReactNode {
  if (stat.scale === undefined || stat.scale.length === 0) return null
  return (
    <span
      aria-hidden="true"
      data-hero-scale={stat.key}
      style={{ display: 'flex', gap: 2, height: 3, minWidth: 0, width: '100%', maxWidth: 132, marginTop: 2 }}
    >
      {stat.scale.map((segment, index) => (
        <span
          key={index}
          data-hero-scale-segment="true"
          data-hero-scale-tone={segment.tone}
          data-hero-scale-filled={segment.filled ? 'true' : 'false'}
          style={{
            display: 'block',
            flex: '1 1 0',
            minWidth: 2,
            height: 3,
            borderRadius: 1.5,
            background: segment.filled ? SCALE_TONE[segment.tone] : SW.track,
          }}
        />
      ))}
    </span>
  )
}

function HeroStatView({ stat, first }: { stat: HeroStat; first: boolean }): ReactNode {
  const glyphTone = stat.glyph === 'covered'
    ? SW.ink
    : stat.glyph === 'partial'
      ? SW.amber
      : stat.glyph === 'uncovered'
        ? SW.red
        : SW.muted
  const valueMuted = stat.value === '—' || stat.value === '未生成'
  const noteColor = stat.noteTone === 'muted' ? SW.muted : SW.faint
  return (
    <div
      role="listitem"
      data-hero-stat={stat.key}
      aria-label={`摘要 · ${stat.label}：${stat.value}；${stat.note}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        minWidth: 0,
        paddingLeft: first ? 0 : 12,
        borderLeft: first ? 'none' : `1px solid ${SW.line}`,
      }}
    >
      {/* Label + value share the first line (the mock's dt/dd row); only the note wraps below. */}
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 6px', minWidth: 0 }}>
        <span data-hero-stat-label="true" style={{ ...TYPE.field, color: SW.muted }}>{stat.label}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
          {stat.glyph === undefined || stat.glyph === 'none' ? null : <HeroReceiptGlyph status={stat.glyph} tone={glyphTone} />}
          <span
            data-hero-stat-value={stat.key}
            style={{ ...TYPE.kpiSmall, ...MONO_STYLE, color: valueMuted ? SW.muted : SW.ink, wordBreak: 'break-word' }}
          >{stat.value}</span>
        </span>
      </div>
      <HeroScale stat={stat} />
      <span
        data-hero-stat-note={stat.key}
        style={{ ...TYPE.metaTight, color: noteColor, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}
      >{stat.note}</span>
    </div>
  )
}

interface HeroNext {
  readonly tone: 'amber' | 'ink' | 'muted'
  /** True only when the line lists the outstanding gaps (gaps + non-covered items). */
  readonly pending: boolean
  readonly shown: readonly string[]
  readonly more: number
  readonly text: string | null
}

/** Hero band; returns null when no direction is selected (the panel keeps its own hint). */
export function HeroBand({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const direction = snapshot.direction
  if (direction === null || direction === undefined) return null
  const mode = snapshot.mode
  const preset = snapshot.preset
  const modeName = mode?.name ?? preset ?? '未知模式'
  const graph = buildFormationGraph(snapshot, 320)
  const cost = costModelOf(snapshot)
  const receipt = receiptModelOf(snapshot)
  const execution = graph.execution
  const planOnly = execution === 'unavailable'
  const countKnown = execution === 'live' || (execution === 'empty' && !graph.ambiguous)
  const dispatchedCount = numericCount(snapshot.subagentCount)
  const capacity = cost.capacity
  const capacityText = capacity === null ? '—' : `${capacity.running}/${capacity.limit}`
  const dispatchedText = dispatchedCount !== null
    ? String(dispatchedCount)
    : countKnown
      ? String(graph.stats.totalAgents)
      : '—'
  const receiptHasItems = receipt.state === 'present' && receipt.total > 0
  const receiptValue = receipt.state === 'present'
    ? receiptHasItems
      ? `${receipt.covered}/${receipt.total}`
      : '—'
    : receipt.state === 'empty'
      ? '未生成'
      : '—'
  // The stat note never repeats the non-automatic/non-billing declarations: the receipt
  // card owns "非自动验收" and the cost console owns "非计费".
  const receiptNote = receipt.state === 'present'
    ? receipt.overallText
    : receipt.state === 'empty'
      ? '尚未写交付回执'
      : '无回执字段'

  let stats: HeroStat[]
  if (planOnly) {
    // Plan-only hero: never print "运行中"/"已派"/"已归位" or a fabricated 0 for an old Host.
    stats = [
      {
        key: 'seats',
        label: '模板岗位',
        value: String(slotsOf(direction)),
        note: `${direction.stages.length} 阶段 · 并行宽 ${parallelWidth(direction)}`,
        detail: '计划层模板岗位（可拆分/复用）',
      },
      {
        key: 'budget',
        label: '模式预算',
        value: budgetText(mode, 'default'),
        note: `复杂 ${budgetText(mode, 'complex')} · 上限 ${budgetText(mode, 'max')}`,
        detail: '提示词建议，非硬并发',
      },
      {
        key: 'verify',
        label: '验收',
        value: verificationShort(mode) ?? '—',
        note: '模式要求',
        detail: '模式验收要求（提示词约束）',
      },
      {
        key: 'receipt-plan',
        label: '回执',
        value: receiptValue,
        note: receiptNote,
        noteTone: 'muted',
        detail: '主理人自报 + 证据',
      },
    ]
  } else {
    const boundFilled = countKnown ? graph.stats.assigned : 0
    const planned = graph.stats.planned
    stats = [
      {
        key: 'running',
        label: '运行中',
        value: countKnown ? String(graph.stats.running) : '—',
        note: countKnown
          ? `已派 ${dispatchedText} · 并发 ${capacityText}`
          : '执行数据不可用（不显示 0）',
        detail: countKnown ? `运行中 ${graph.stats.running} 人；状态未知 ${graph.stats.unknown} 人` : '执行数据不可用',
      },
      {
        key: 'bound',
        label: '已归位',
        value: countKnown ? `${graph.stats.assigned}/${planned}` : '—',
        note: countKnown
          ? `${Math.max(0, planned - graph.stats.assigned)} 席未归位 · 已派 ${dispatchedText}`
          : '目录不可用（不显示 0）',
        detail: countKnown ? `已归位 ${graph.stats.assigned}/${planned} 个模板席` : '目录不可用',
        scale: planned > 0
          ? Array.from({ length: planned }, (_, index) => ({
              filled: index < boundFilled,
              tone: 'accent' as const,
            }))
          : undefined,
      },
      {
        key: 'tokens',
        label: '总 Token',
        value: cost.available ? cost.totalTokensText : '—',
        note: cost.available
          ? `缓存读 ${cost.cacheReadPercentText}`
          : '旧 Host 无主理人 Token 口径',
        detail: cost.available ? cost.coverageText : '旧 Host 未提供主理人 Token',
      },
      {
        key: 'receipt',
        label: '交付回执',
        value: receiptValue,
        note: receiptNote,
        noteTone: 'muted',
        glyph: receipt.state === 'present' && receiptHasItems ? receipt.overall : undefined,
        detail: receipt.state === 'present' ? receipt.coverageLegend : receiptNote,
        scale: receiptHasItems
          ? receipt.items.map((item) => ({
              filled: true,
              tone: item.status === 'covered' ? 'ink' as const : item.status === 'partial' ? 'amber' as const : 'red' as const,
            }))
          : undefined,
      },
    ]
  }

  let next: HeroNext | null = null
  if (receipt.state === 'present') {
    // "还差" must agree with the receipt: gaps first, then every criterion that is
    // not fully covered (partial or uncovered). Only an all-covered receipt with no
    // gaps may claim full coverage.
    const pending = receipt.items
      .filter((item) => item.status !== 'covered')
      .map((item) => `${item.status === 'partial' ? '部分覆盖' : '未覆盖'} AC-${item.index} ${item.criterion}`)
    const remaining = [...receipt.gaps, ...pending]
    if (remaining.length > 0) {
      const shown = remaining.slice(0, 2)
      next = { tone: 'amber', pending: true, shown, more: remaining.length - shown.length, text: null }
    } else if (receipt.overall === 'covered') {
      next = {
        tone: 'ink',
        pending: false,
        shown: [],
        more: 0,
        text: '回执已覆盖全部验收项；独立验证与未验证项仍以回执为准。',
      }
    } else {
      // A receipt with no acceptance items is neither full nor partial coverage.
      next = {
        tone: 'muted',
        pending: false,
        shown: [],
        more: 0,
        text: '回执未列出验收项；覆盖进度不显示（不按 0 计）。',
      }
    }
  } else if (receipt.state === 'empty') {
    next = {
      tone: 'amber',
      pending: false,
      shown: [],
      more: 0,
      text: '尚未写交付回执：主理人可在收尾调用 swarm_receipt 汇总证据；覆盖进度不显示（不按 0 计）。',
    }
  } else if (planOnly) {
    next = {
      tone: 'muted',
      pending: false,
      shown: [],
      more: 0,
      text: '旧 Host：会话成本与回执不可用（显示 —，不伪造 0）。',
    }
  }

  const selectionText = [sourceTextOf(snapshot.source), when(snapshot.updatedAt)]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ')
  const observedText = when(snapshot.runtimeObservedAt ?? undefined)

  return (
    <header
      data-swarm-v09="hero"
      data-chart="hero"
      data-hero="true"
      aria-label="编队总览摘要"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        maxWidth: '100%',
        color: SW.ink,
        boxSizing: 'border-box',
      }}
    >
      {/* The only two marks in the hero: a 56px accent segment on a 1px neutral baseline. */}
      <span
        aria-hidden="true"
        data-hero-rule="true"
        style={{ position: 'relative', display: 'block', height: 1, flexShrink: 0, background: SW.line }}
      >
        <span style={{ position: 'absolute', left: 0, top: -1, width: 56, height: 2, borderRadius: 1, background: SW.accent }} />
      </span>

      <div
        data-hero-brand="true"
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '5px 8px',
          marginTop: 8,
          minWidth: 0,
          minHeight: 22,
        }}
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.35}
          strokeLinecap="round"
          aria-hidden="true"
          data-hero-mark="true"
          style={{ display: 'block', flexShrink: 0, color: SW.ink }}
        >
          <circle cx="4" cy="8" r="1.7" />
          <circle cx="12" cy="4" r="1.7" />
          <circle cx="12" cy="12" r="1.7" />
          <path d="M5.7 7.2 10.3 4.8M5.7 8.8 10.3 11.2" />
        </svg>
        <span data-hero-eyebrow="true" style={{ ...TYPE.labelMedium, color: SW.muted }}>{EYEBROW_TEXT}</span>
        <span data-hero-direction="true" style={{ ...TYPE.section, color: SW.ink, wordBreak: 'break-word', minWidth: 0 }}>
          {direction.name}
        </span>
        <span data-hero-direction-id="true" style={{ ...TYPE.field, ...MONO_STYLE, color: SW.muted }}>{direction.id}</span>
        <span
          data-hero-mode="true"
          title="标准 / 专业两档；模式在会话创建时锁定，不可热切换"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            maxWidth: '100%',
            height: 22,
            padding: '0 7px',
            borderRadius: RADIUS.tag,
            border: `1px solid ${SW.line}`,
            background: 'transparent',
            color: SW.muted,
            boxSizing: 'border-box',
            ...TYPE.labelMedium,
          }}
        >{modeName}</span>
        <span
          data-hero-meta="true"
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: '2px 8px',
            marginLeft: 'auto',
            minWidth: 0,
            ...TYPE.metaTight,
            color: SW.faint,
          }}
        >
          {selectionText === '' ? null : <span data-hero-selection="true">{selectionText}</span>}
          <span data-hero-observed={observedText === null ? 'readonly' : 'true'}>
            {observedText === null ? '只读' : `观察 ${observedText}`}
          </span>
        </span>
      </div>

      <h1
        data-hero-formation="true"
        style={{
          margin: '4px 0 0',
          ...TYPE.display,
          color: SW.ink,
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
        }}
      >{direction.formation}</h1>
      <p
        data-hero-description="true"
        style={{
          margin: '2px 0 0',
          maxWidth: '62ch',
          ...TYPE.body,
          color: SW.muted,
          wordBreak: 'break-word',
          overflowWrap: 'anywhere',
        }}
      >{direction.description}</p>
      {snapshot.note === undefined || snapshot.note === '' ? null : (
        <p
          data-hero-note="true"
          style={{ margin: '4px 0 0', ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word' }}
        >备注：{snapshot.note}</p>
      )}

      <div
        role="list"
        aria-label="编队摘要"
        data-hero-stats="true"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '8px 0',
          marginTop: 8,
          padding: '6px 0',
          borderTop: `1px solid ${SW.line}`,
          borderBottom: `1px solid ${SW.line}`,
          minWidth: 0,
        }}
      >
        {stats.map((stat, index) => <HeroStatView key={stat.key} stat={stat} first={index === 0} />)}
      </div>

      {next === null ? null : (
        <div
          data-hero-next="true"
          data-hero-next-tone={next.tone}
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            marginTop: 6,
            minWidth: 0,
            ...TYPE.body,
            color: next.tone === 'ink' ? SW.ink : SW.muted,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}
        >
          {next.pending ? (
            <span
              data-hero-next-label="true"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, ...TYPE.name, color: SW.amberInk }}
            >
              <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 1.5, background: SW.amber, flexShrink: 0 }} />
              还差
            </span>
          ) : (
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                marginTop: 7,
                borderRadius: 1.5,
                flexShrink: 0,
                background: next.tone === 'amber' ? SW.amber : next.tone === 'ink' ? SW.ink : SW.edge,
              }}
            />
          )}
          <span data-hero-next-text="true" style={{ minWidth: 0 }}>
            {next.pending ? (
              <>
                {next.shown.map((part, index) => (
                  <span key={`${index}-${part}`}>
                    {index > 0 ? ' · ' : ''}
                    {index === 0
                      ? <span data-hero-next-lead="true" style={{ ...TYPE.bodyStrong, color: SW.ink }}>{part}</span>
                      : <span style={{ ...TYPE.body, color: SW.muted }}>{part}</span>}
                  </span>
                ))}
                {next.more > 0 ? <span style={{ ...TYPE.body, color: SW.muted }}>{` · 另 ${next.more} 项`}</span> : null}
              </>
            ) : (
              <span style={{ ...TYPE.body, color: next.tone === 'ink' ? SW.ink : SW.muted }}>{next.text}</span>
            )}
          </span>
        </div>
      )}
    </header>
  )
}
