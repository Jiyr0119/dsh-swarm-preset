/**
 * Aurora Command hero band (v0.9): the only always-dark surface.
 *
 * Shows the mode (static pill — the mode is locked at session creation), the direction,
 * the formation line/description and four live summary stats. The stats are derived
 * from the same models as the cost console, network and receipt card so the hero
 * never disagrees with the sections below. Key text is solid `#f8fafc` / `#c9d6f2` /
 * `#a8b8dc` on the deep-space gradient (all ≥4.5:1; no translucent white body text).
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/HeroBand
 */
import type { CSSProperties, ReactNode } from 'react'
import type { FormationSnapshot } from '../../shared'
import { buildFormationGraph } from '../formationGraphModel'
import { budgetText, parallelWidth, slotsOf, verificationShort } from '../planModel'
import { HERO } from './theme'
import { costModelOf } from './costModel'
import { receiptModelOf } from './receiptModel'

const mono: CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontVariantNumeric: 'tabular-nums',
}

interface HeroStat {
  readonly key: 'running' | 'bound' | 'tokens' | 'receipt' | 'seats' | 'budget' | 'verify' | 'receipt-plan'
  readonly label: string
  readonly value: string
  readonly note: string
  readonly detail: string
  readonly scale?: readonly { readonly filled: boolean; readonly tone?: 'green' | 'amber' | 'red' }[]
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

function HeroScale({ stat, tone = 'accent' }: { stat: HeroStat; tone?: 'accent' }): ReactNode {
  if (stat.scale === undefined || stat.scale.length === 0) return null
  const colors: Record<string, string> = {
    green: HERO.aurora.green,
    amber: HERO.aurora.amber,
    red: HERO.aurora.red,
    accent: HERO.aurora.indigo,
  }
  return (
    <span aria-hidden="true" data-hero-scale={stat.key} style={{ display: 'flex', gap: 2, height: 4, minWidth: 0, width: '100%', maxWidth: 132, marginTop: 1 }}>
      {stat.scale.map((segment, index) => (
        <span
          key={index}
          style={{
            display: 'block',
            flex: '1 1 0',
            minWidth: 2,
            height: 4,
            borderRadius: 2,
            background: segment.filled ? colors[segment.tone ?? tone] ?? HERO.aurora.indigo : 'transparent',
            border: segment.filled ? undefined : '1px dashed rgba(255,255,255,.34)',
            boxSizing: 'border-box',
          }}
        />
      ))}
    </span>
  )
}

function HeroStatView({ stat }: { stat: HeroStat }): ReactNode {
  return (
    <div
      role="listitem"
      data-hero-stat={stat.key}
      aria-label={`摘要 · ${stat.label}：${stat.value}；${stat.note}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        minWidth: 0,
        paddingLeft: 10,
        borderLeft: `1px solid ${HERO.line}`,
      }}
    >
      <span style={{ fontSize: 11, lineHeight: 1.4, letterSpacing: '.08em', color: HERO.faint }}>{stat.label}</span>
      <strong style={{ ...mono, fontSize: 22, fontWeight: 700, lineHeight: 1.2, color: HERO.ink, wordBreak: 'break-word' }}>{stat.value}</strong>
      <HeroScale stat={stat} />
      <span style={{ fontSize: 11, lineHeight: 1.45, color: HERO.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{stat.note}</span>
    </div>
  )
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
  const receiptValue = receipt.state === 'present'
    ? `${receipt.covered}/${receipt.total}`
    : receipt.state === 'empty'
      ? '未生成'
      : '—'
  const receiptNote = receipt.state === 'present'
    ? receipt.overallText
    : receipt.state === 'empty'
      ? '尚未写交付回执 · 非自动验收'
      : '旧 Host 无回执字段'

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
        detail: '主理人自报 + 证据 · 非自动验收',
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
          ? Array.from({ length: planned }, (_, index) => ({ filled: index < boundFilled }))
          : undefined,
      },
      {
        key: 'tokens',
        label: '总 Token',
        value: cost.available ? cost.totalTokensText : '—',
        note: cost.available
          ? `缓存读 ${cost.cacheReadPercentText} · 非计费`
          : '旧 Host 无主理人 Token 口径',
        detail: cost.available ? cost.coverageText : '旧 Host 未提供主理人 Token',
      },
      {
        key: 'receipt',
        label: '验收覆盖',
        value: receiptValue,
        note: receiptNote,
        detail: receipt.state === 'present' ? receipt.coverageLegend : receiptNote,
        scale: receipt.state === 'present'
          ? receipt.items.map((item) => ({
              filled: true,
              tone: item.status === 'covered' ? 'green' : item.status === 'partial' ? 'amber' : 'red',
            }))
          : undefined,
      },
    ]
  }

  let nextLine: string | null = null
  let nextTone: 'amber' | 'green' | 'muted' = 'amber'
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
      const more = remaining.length - shown.length
      nextLine = `还差：${shown.join(' · ')}${more > 0 ? ` · 另 ${more} 项` : ''}`
    } else {
      nextLine = '回执已覆盖全部验收项；独立验证与未验证项仍以回执为准（非自动验收）。'
      nextTone = 'green'
    }
  } else if (receipt.state === 'empty') {
    nextLine = '尚未写交付回执：主理人可在收尾调用 swarm_receipt 汇总证据；覆盖不显示 0/0。'
  } else if (planOnly) {
    nextLine = '旧 Host：会话成本与回执不可用（显示 —，不伪造 0）。'
    nextTone = 'muted'
  }

  const metaText = [sourceTextOf(snapshot.source), when(snapshot.updatedAt)].filter((part): part is string => part !== null && part !== '').join(' · ')

  return (
    <header
      data-swarm-v09="hero"
      data-chart="hero"
      aria-label="编队总览摘要"
      className="sw-rise"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 11,
        minWidth: 0,
        maxWidth: '100%',
        padding: '16px 18px 14px',
        borderRadius: 20,
        background: HERO.grad,
        color: HERO.ink,
        boxShadow: HERO.shadow,
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" className="sw-aurora" style={{ position: 'absolute', inset: '-22%', background: HERO.auroraLayers, pointerEvents: 'none' }} />
      <span
        aria-hidden="true"
        data-hero-grid="true"
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'radial-gradient(rgba(255,255,255,.10) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
          opacity: 0.7,
          WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,.9), transparent 72%)',
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,.9), transparent 72%)',
          pointerEvents: 'none',
        }}
      />
      <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: HERO.accentLine, pointerEvents: 'none' }} />

      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', flexWrap: 'wrap', gap: '5px 8px', minWidth: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: '1 1 220px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '3px 7px', minWidth: 0, fontSize: 11, lineHeight: 1.5 }}>
              <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: HERO.aurora.cyan, boxShadow: '0 0 10px 1px rgba(34,211,238,.8)', flexShrink: 0 }} />
              <span style={{ ...mono, fontWeight: 650, letterSpacing: '.16em', color: HERO.ink }}>SWARM FORMATION · v0.9</span>
              <span aria-hidden="true" style={{ color: HERO.faint }}>·</span>
              <span data-hero-eyebrow="true" style={{ fontWeight: 650, letterSpacing: '.08em', color: HERO.muted }}>蜂群编队 / 编队与执行</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', minWidth: 0 }}>
              <span
                data-hero-mode="true"
                title="标准 / 专业两档；模式在会话创建时锁定，不可热切换"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  maxWidth: '100%',
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: `linear-gradient(135deg, ${HERO.aurora.cyan}, ${HERO.aurora.indigo})`,
                  color: '#061024',
                  fontSize: 11.5,
                  fontWeight: 700,
                  lineHeight: 1.55,
                  boxSizing: 'border-box',
                }}
              >
                <span aria-hidden="true" style={{ width: 5, height: 5, borderRadius: 999, background: '#061024', opacity: 0.7, flexShrink: 0 }} />
                <span>{modeName}</span>
              </span>
              <span
                data-hero-direction="true"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  maxWidth: '100%',
                  padding: '2px 8px',
                  borderRadius: 999,
                  border: `1px solid ${HERO.line}`,
                  background: HERO.chip,
                  color: HERO.ink,
                  fontSize: 11.5,
                  fontWeight: 650,
                  lineHeight: 1.55,
                  wordBreak: 'break-word',
                  boxSizing: 'border-box',
                }}
              >
                {direction.name}
                <span aria-hidden="true" style={{ marginLeft: 5, fontFamily: mono.fontFamily, fontSize: 11, color: HERO.faint }}>{direction.id}</span>
              </span>
              {metaText === '' ? null : (
                <span data-hero-meta="true" style={{ marginLeft: 'auto', fontSize: 11, lineHeight: 1.5, color: HERO.faint, whiteSpace: 'nowrap' }}>{metaText}</span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          <div data-hero-formation="true" style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3, color: HERO.ink, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{direction.formation}</div>
          <p data-hero-description="true" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: HERO.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{direction.description}</p>
          {snapshot.note === undefined || snapshot.note === '' ? null : (
            <div style={{ fontSize: 11.5, lineHeight: 1.5, color: HERO.muted, wordBreak: 'break-word' }}>备注：{snapshot.note}</div>
          )}
        </div>

        <div
          role="list"
          aria-label="编队摘要"
          data-hero-stats="true"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(138px, 1fr))',
            gap: '9px 10px',
            minWidth: 0,
            paddingTop: 9,
            borderTop: `1px solid ${HERO.line}`,
          }}
        >
          {stats.map((stat) => <HeroStatView key={stat.key} stat={stat} />)}
        </div>

        {nextLine === null ? null : (
          <div
            data-hero-next="true"
            data-hero-next-tone={nextTone}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 6,
              minWidth: 0,
              paddingTop: 7,
              borderTop: `1px solid ${HERO.line}`,
              fontSize: 11.5,
              lineHeight: 1.5,
              color: nextTone === 'green' ? HERO.aurora.green : HERO.muted,
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
            }}
          >
            <span
              aria-hidden="true"
              style={{ width: 5, height: 5, marginTop: 5, borderRadius: 999, flexShrink: 0, background: nextTone === 'green' ? HERO.aurora.green : nextTone === 'amber' ? HERO.aurora.amber : HERO.faint }}
            />
            <span>{nextLine}</span>
          </div>
        )}
      </div>
    </header>
  )
}
