/**
 * Quiet Precision session cost console (v0.10): a two-column ledger sheet.
 *
 * Left column: total tokens (the single 28px metric on the page) + exact value,
 * lead/children split (ink / accent) and the cache-read breakdown. Right column:
 * cache-read share as a 20px metric with a static horizontal bar, and Host
 * concurrency as a 20px metric with an 8-cell static rail (running green = the only
 * green; dispatched neutral; idle track). Budget comparison stays textual so no
 * precision is lost without the retired gauge. One scope footnote carries the single
 * visible "非计费" and the complete Token accounting sentence.
 *
 * Only renders for a Host that provides the v0.9 cost fields; an old Host never sees a
 * fabricated 0 here. Missing values are shown as `—` with a reason.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/CostConsole
 */
import type { ReactNode } from 'react'
import type { FormationSnapshot } from '../../shared'
import { formatCompactTokens } from '../formationGraphModel'
import { MONO_STYLE, TYPE } from '../typography'
import { SHEET_SURFACE, SW } from './theme'
import { COST_ACCOUNTING, costModelOf, type SessionCostModel } from './costModel'

/** The static Host-concurrency rail always has eight cells. */
const CAPACITY_CELLS = 8

/** Mono numeric fragment inside a sans sentence: 12/500 in meta, 13/500 in body. */
function Num({ children, muted = false, large = false }: { children: ReactNode; muted?: boolean; large?: boolean }): ReactNode {
  return (
    <span style={{ ...(large ? TYPE.bodyStrong : TYPE.field), ...MONO_STYLE, color: muted ? SW.muted : SW.ink }}>
      {children}
    </span>
  )
}

function percentText(percent: number | null): string {
  return percent === null ? '—' : `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

type CapacityCell = 'running' | 'dispatched' | 'idle'

/**
 * Eight static cells over the Host capacity: running cells are green (running only),
 * dispatched-but-not-running cells are neutral, the rest are idle track. When the
 * capacity is unavailable every cell stays idle and the aria label says so.
 */
function capacityCellsOf(model: SessionCostModel): CapacityCell[] {
  const capacity = model.capacity
  return Array.from({ length: CAPACITY_CELLS }, (_, index) => {
    if (capacity === null || capacity.limit <= 0) return 'idle' as const
    const unit = capacity.limit / CAPACITY_CELLS
    const start = index * unit
    if (model.running !== null && start < model.running) return 'running' as const
    if (model.dispatched !== null && start < model.dispatched) return 'dispatched' as const
    return 'idle' as const
  })
}

interface BudgetParts {
  readonly dispatched: string
  readonly budget: string
  readonly full: string
}

/** Budget vs dispatched as neutral text: keeps the range, complex range, cap and edge. */
function budgetPartsOf(model: SessionCostModel): BudgetParts {
  const budget = model.budget
  const declared = budget.defaultLow !== null
    || budget.defaultHigh !== null
    || budget.complexLow !== null
    || budget.complexHigh !== null
    || budget.max !== null
  const dispatched = model.dispatched
  if (!declared) {
    const dispatchedPart = `已派 ${model.dispatchedText}${dispatched === null ? '（目录不可用，不显示 0）' : ''}`
    const budgetPart = '模式预算未声明'
    return { dispatched: dispatchedPart, budget: budgetPart, full: `${dispatchedPart} · ${budgetPart}` }
  }
  const range = `模式预算 ${budget.defaultText} · 复杂 ${budget.complexText} · 上限 ${budget.maxText}`
  if (dispatched === null) {
    const dispatchedPart = '已派 —（目录不可用，不显示 0）'
    const budgetPart = `${range}（提示词建议，非硬并发）`
    return { dispatched: dispatchedPart, budget: budgetPart, full: `${dispatchedPart} · ${budgetPart}` }
  }
  if (budget.max !== null && dispatched > budget.max) {
    const dispatchedPart = `已派 ${dispatched}，高于提示词上限 ${budget.max}（中性提示：提示词建议，非硬并发）`
    return { dispatched: dispatchedPart, budget: range, full: `${dispatchedPart} · ${range}` }
  }
  const edge = budget.defaultHigh !== null && dispatched === budget.defaultHigh
    ? '（达预算上沿）'
    : budget.defaultHigh !== null && dispatched > budget.defaultHigh
      ? `（高于默认预算上限 ${budget.defaultHigh}）`
      : ''
  const dispatchedPart = `已派 ${dispatched}${edge}`
  const budgetPart = `${range}（提示词建议，非硬并发）`
  return { dispatched: dispatchedPart, budget: budgetPart, full: `${dispatchedPart} · ${budgetPart}` }
}

/** Explicit caveats only: the readings line already carries coverage, and the cache
 *  reason is printed next to the cache bar, so those notes are not repeated. */
function caveatNotesOf(model: SessionCostModel): readonly string[] {
  if (!model.degraded && !model.childrenTruncated) return []
  return model.notes.filter((note) => {
    if (note.includes('缓存读')) return false
    if (note.includes('高于提示词上限')) return false
    // Coverage text already states unknown children ("N 个 Token 未知（不计入合计）").
    if (note.includes('个子代理 Token 未知')) return false
    if (model.childrenTruncated && note.startsWith('另有')) return false
    return true
  })
}

/**
 * Compact reading-coverage clause for the single readings footnote line. Keeps every
 * fact of `model.coverageText` (lead readable / children known-of-total / hidden children
 * / unknown tokens excluded) while fitting one line on wide sidebars.
 */
function readingsOf(model: SessionCostModel): string {
  const parts: string[] = []
  parts.push(model.leadTokens !== null ? '主理人有读数' : '主理人 —')
  if (!model.childrenAvailable) {
    parts.push('子代理不可用')
  } else {
    parts.push(`子代理 ${model.childrenKnown}/${model.childrenTotal ?? 0} 有读数`)
  }
  const hidden = model.childrenTruncated && model.hiddenChildren !== null ? model.hiddenChildren : null
  const unknown = model.childrenUnknown !== null && model.childrenUnknown > 0 ? model.childrenUnknown : null
  if (hidden !== null && unknown !== null) parts.push(`另有 ${hidden} 个未入图、${unknown} 个 Token 未知不计入合计`)
  else if (hidden !== null) parts.push(`另有 ${hidden} 个未入图未计入`)
  else if (unknown !== null) parts.push(`${unknown} 个 Token 未知（不计入合计）`)
  return parts.join(' · ')
}

/**
 * The session cost console. Renders nothing for an old Host (no v0.9 cost fields).
 * Self-contained section with its own 16/600 title; FormationPanel renders it as-is.
 */
export function SessionCostPanel({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = costModelOf(snapshot)
  if (!model.available) return null
  const totalHasValue = model.totalTokens !== null
  const cachePercent = model.cacheReadPercent
  const cacheKnown = model.cacheReadTokens !== null
  const cachedDegraded = cachePercent === null
  const restTokens = totalHasValue && model.cacheReadTokens !== null && model.totalTokens !== null && model.totalTokens >= model.cacheReadTokens
    ? model.totalTokens - model.cacheReadTokens
    : null
  const restPercent = restTokens === null || model.totalTokens === null || model.totalTokens <= 0
    ? (restTokens === 0 ? 0 : null)
    : Math.round((restTokens / model.totalTokens) * 1000) / 10
  const restText = restTokens === null ? '—' : formatCompactTokens(restTokens)
  const leadBar = model.leadPercent === null ? 0 : clampPercent(model.leadPercent)
  const childrenBar = model.childrenPercent === null ? 0 : clampPercent(model.childrenPercent)
  const cacheBar = cachePercent === null ? 0 : clampPercent(cachePercent)
  const restBar = restPercent === null ? 0 : clampPercent(restPercent)
  const leadCacheText = model.leadCacheReadTokens === null ? '—' : formatCompactTokens(model.leadCacheReadTokens)
  const childrenCacheText = model.childrenCacheReadTokens === null ? '—' : formatCompactTokens(model.childrenCacheReadTokens)
  const capacity = model.capacity
  const cells = capacityCellsOf(model)
  const budgetParts = budgetPartsOf(model)
  const caveatNotes = caveatNotesOf(model)

  const splitAria = `主理人/子代理 Token 拆分：主理人 ${model.leadTokensText}（${percentText(model.leadPercent)}），子代理 ${model.childrenTokensText}（${percentText(model.childrenPercent)}）${totalHasValue ? '' : '；总 Token 不可用'}`
  const cacheBarAria = cachedDegraded
    ? `缓存读占比不可用：${model.cacheReadDegradedReason ?? '数据缺失'}`
    : `缓存读 ${model.cacheReadTokensText} / 总 Token ${model.totalTokensText}，占 ${percentText(cachePercent)}；其余（输入/输出/缓存写）${restText}（${percentText(restPercent)}）`
  const railAria = capacity === null
    ? `Host 并发容量不可用（不显示 0）：运行中 ${model.runningText}，已派 ${model.dispatchedText}；${budgetParts.budget}`
    : `Host 并发容量 0–${capacity.limit}：运行中 ${model.runningText}，已派 ${model.dispatchedText}；${budgetParts.budget}`

  return (
    <section
      data-swarm-v09="cost"
      data-chart="session-cost"
      data-cost-available="true"
      data-cost-degraded={model.degraded ? 'true' : 'false'}
      aria-label="会话成本"
      style={{ display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}
    >
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '3px 10px', minWidth: 0 }}>
        <h2 style={{ margin: 0, ...TYPE.section, color: SW.ink }}>会话成本</h2>
        <span data-cost-chip="scope" data-cost-short-scope="true" style={{ ...TYPE.metaTight, color: SW.muted }}>
          四桶合计 · 含缓存读
        </span>
        <span data-cost-readonly="true" style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.muted }}>
          与编队总览同源 · 只读
        </span>
      </header>

      <div data-cost-sheet="true" style={{ ...SHEET_SURFACE, padding: '12px 16px 10px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '12px 22px',
            minWidth: 0,
            alignItems: 'start',
          }}
        >
          {/* 1. total + lead/children split + cache breakdown */}
          <div data-cost-col="total" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span data-cost-label="total" style={{ ...TYPE.field, color: SW.muted }}>总 Token</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 9px', marginTop: 1, minWidth: 0 }}>
              <strong
                data-cost-total="true"
                data-cost-total-exact={model.totalExactText ?? ''}
                title={model.totalExactText === null ? '总 Token 不可用（不显示 0）' : `精确 ${model.totalExactText}`}
                style={{
                  ...TYPE.kpiHero,
                  ...MONO_STYLE,
                  color: totalHasValue ? SW.ink : SW.muted,
                  wordBreak: 'break-word',
                }}
              >{model.totalTokensText}</strong>
              {model.totalExactText === null ? null : (
                <span data-cost-exact="true" style={{ ...TYPE.metaTight, color: SW.muted }}>
                  精确 <Num muted>{model.totalExactText}</Num>
                </span>
              )}
            </div>

            <div
              data-cost-split-text="true"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '2px 14px',
                marginTop: 6,
                minWidth: 0,
                ...TYPE.bodyTight,
                color: SW.muted,
              }}
            >
              <span
                data-cost-legend="lead"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', ...TYPE.bodyTight, color: SW.muted }}
              >
                <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: SW.ink, flexShrink: 0 }} />
                主理人 <Num large muted={model.leadTokens === null}>{model.leadTokensText}</Num> · <Num large muted={model.leadPercent === null}>{percentText(model.leadPercent)}</Num>
              </span>
              <span
                data-cost-legend="children"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', ...TYPE.bodyTight, color: SW.muted }}
              >
                <span aria-hidden="true" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: SW.accent, flexShrink: 0 }} />
                子代理 <Num large muted={model.childrenTokens === null}>{model.childrenTokensText}</Num> · <Num large muted={model.childrenPercent === null}>{percentText(model.childrenPercent)}</Num>
              </span>
            </div>

            <div
              role="img"
              aria-label={splitAria}
              data-cost-split-bar="true"
              style={{
                display: 'flex',
                gap: 2,
                height: 6,
                width: '100%',
                minWidth: 0,
                marginTop: 6,
                borderRadius: 2,
                background: SW.track,
                overflow: 'hidden',
              }}
            >
              {totalHasValue ? (
                <>
                  {model.leadPercent !== null && model.leadPercent > 0 ? (
                    <span data-cost-segment="lead" style={{ display: 'block', height: '100%', width: `${leadBar}%`, background: SW.ink }} />
                  ) : null}
                  {model.childrenPercent !== null && model.childrenPercent > 0 ? (
                    <span data-cost-segment="children" style={{ display: 'block', height: '100%', width: `${childrenBar}%`, background: SW.accent }} />
                  ) : null}
                </>
              ) : null}
            </div>

            <p
              data-cost-cache-ratio="true"
              style={{ margin: '5px 0 0', ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
            >
              {cacheKnown && !cachedDegraded ? (
                <>
                  缓存读 <Num>{model.cacheReadTokensText}</Num>（<Num>{percentText(cachePercent)}</Num>）：主理人 <Num muted={model.leadCacheReadTokens === null}>{leadCacheText}</Num> + 子代理 <Num muted={model.childrenCacheReadTokens === null}>{childrenCacheText}</Num>；其余 <Num>{restText}</Num>（<Num>{percentText(restPercent)}</Num>）为输入 / 输出 / 缓存写。
                </>
              ) : (
                <>
                  缓存读 <Num muted={!cacheKnown}>{model.cacheReadTokensText}</Num>（<Num muted>{percentText(cachePercent)}</Num>）：主理人 <Num muted={model.leadCacheReadTokens === null}>{leadCacheText}</Num> + 子代理 <Num muted={model.childrenCacheReadTokens === null}>{childrenCacheText}</Num>；其余 <Num muted={restTokens === null}>{restText}</Num>{restPercent === null ? '' : <>（<Num muted>{percentText(restPercent)}</Num>）</>}{restTokens === null ? '；缺失显示 —，不伪造 0' : ''}。
                </>
              )}
            </p>
          </div>

          {/* 2. cache-read share + Host concurrency */}
          <div data-cost-col="metrics" style={{ display: 'flex', flexDirection: 'column', gap: 11, minWidth: 0 }}>
            <div data-cost-block="cache" style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                <span style={{ ...TYPE.field, color: SW.muted }}>缓存读占比</span>
                <strong
                  data-cost-cache-percent="true"
                  style={{ marginLeft: 'auto', ...TYPE.display, ...MONO_STYLE, color: cachedDegraded ? SW.muted : SW.ink, wordBreak: 'break-word' }}
                >{model.cacheReadPercentText}</strong>
              </div>
              <div
                role="img"
                aria-label={cacheBarAria}
                data-cost-cache-bar="true"
                style={{
                  display: 'flex',
                  gap: 2,
                  height: 6,
                  marginTop: 7,
                  minWidth: 0,
                  borderRadius: 2,
                  background: SW.track,
                  overflow: 'hidden',
                }}
              >
                {cachedDegraded ? null : (
                  <>
                    <span data-cost-cache-segment="cache" style={{ display: 'block', height: '100%', width: `${cacheBar}%`, background: SW.accent }} />
                    {restBar > 0 ? (
                      <span data-cost-cache-segment="rest" style={{ display: 'block', height: '100%', width: `${restBar}%`, background: SW.track }} />
                    ) : null}
                  </>
                )}
              </div>
              <p style={{ margin: '4px 0 0', ...TYPE.metaTight, color: SW.muted }}>缓存读已含在总 Token 内。</p>
              {cachedDegraded ? (
                <p data-note="cost-cache" style={{ margin: '2px 0 0', ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word' }}>
                  {model.cacheReadDegradedReason ?? '缓存读占比不可用（不显示 0）'}
                </p>
              ) : null}
            </div>

            <div
              data-cost-block="capacity"
              style={{ display: 'flex', flexDirection: 'column', minWidth: 0, paddingTop: 10, borderTop: `1px solid ${SW.line}` }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0 }}>
                <span style={{ ...TYPE.field, color: SW.muted }}>Host 并发 · 运行 / 容量</span>
                <strong
                  data-cost-stat="running"
                  style={{ marginLeft: 'auto', ...TYPE.display, ...MONO_STYLE, color: capacity === null ? SW.muted : SW.ink, wordBreak: 'break-word' }}
                >{model.capacityText}</strong>
              </div>
              <div
                role="img"
                aria-label={railAria}
                data-cost-capacity-rail="true"
                data-cost-cell-count={CAPACITY_CELLS}
                style={{ display: 'flex', gap: 3, marginTop: 7, minWidth: 0 }}
              >
                {cells.map((state, index) => (
                  <span
                    key={index}
                    data-cost-capacity-cell={state}
                    data-cost-cell-index={index}
                    aria-hidden="true"
                    style={{
                      display: 'block',
                      flex: '1 1 0',
                      minWidth: 2,
                      height: 8,
                      borderRadius: 2,
                      background: state === 'running' ? SW.green : state === 'dispatched' ? SW.card3 : SW.track,
                    }}
                  />
                ))}
              </div>
              <div
                data-cost-axis="true"
                aria-hidden="true"
                style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 2, ...TYPE.metaTight, ...MONO_STYLE, color: SW.faint }}
              >
                <span>0</span>
                <span>容量 {capacity === null ? '—' : capacity.limit}</span>
              </div>
              <p
                data-cost-budget-compare="true"
                style={{ margin: '4px 0 0', ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
              >
                <span
                  data-cost-stat="dispatched"
                  style={{ ...TYPE.field, color: model.dispatched === null ? SW.muted : SW.ink }}
                >{budgetParts.dispatched}</span>
                {' · '}
                <span style={{ ...TYPE.metaTight, color: SW.muted }}>{budgetParts.budget}</span>
              </p>
            </div>
          </div>
        </div>

        <div
          data-cost-foot="true"
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTop: `1px solid ${SW.line}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 1,
            minWidth: 0,
          }}
        >
          <p
            data-cost-scope-note="true"
            data-cost-accounting="true"
            style={{ margin: 0, ...TYPE.meta, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
          >
            口径：主理人 + 已知子代理会话累计（四桶合计、含缓存读）；fork 继承可能父子重复；仅作规模参考，非计费，非账单。
          </p>
          <p
            data-cost-readings="true"
            style={{ margin: 0, ...TYPE.meta, color: SW.faint, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
          >
            读数：<span data-cost-coverage="true">{readingsOf(model)}</span>；缺失显示 —，不伪造 0。
          </p>
          {caveatNotes.length > 0 ? (
            <div data-cost-notes="true" style={{ display: 'flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
              {caveatNotes.map((note) => (
                <p
                  key={note}
                  style={{ margin: 0, ...TYPE.metaTight, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                >{note}</p>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

/**
 * Minimal cost row for the floating session card (300–360px): a plain 12/1.5 line with
 * total, cache-read percent, Host concurrency and the single visible "非计费".
 * Borderless — the compact card owns the divider above it. Hidden for old Hosts.
 */
export function CostMiniRow({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = costModelOf(snapshot)
  if (!model.available) return null
  return (
    <div
      data-chart="cost-mini"
      data-cost-mini="true"
      data-cost-total={model.totalTokensText}
      data-cost-cache={model.cacheReadPercentText}
      data-cost-capacity={model.capacityText}
      aria-label={`成本摘要：总 Token ${model.totalTokensText}，缓存读 ${model.cacheReadPercentText}，Host 并发 ${model.capacityText}；${COST_ACCOUNTING}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        gap: '2px 10px',
        minWidth: 0,
        ...TYPE.metaTight,
        color: SW.muted,
        boxSizing: 'border-box',
      }}
    >
      <span data-mini-cost="total" style={{ ...TYPE.metaTight, color: SW.muted }}>总 Token <Num muted={model.totalTokens === null}>{model.totalTokensText}</Num></span>
      <span data-mini-cost="cache" style={{ ...TYPE.metaTight, color: SW.muted }}>缓存读 <Num muted={model.cacheReadPercent === null}>{model.cacheReadPercentText}</Num></span>
      <span data-mini-cost="capacity" style={{ ...TYPE.metaTight, color: SW.muted }}>并发 <Num muted={model.capacity === null}>{model.capacityText}</Num></span>
      <span data-mini-cost="scope" style={{ ...TYPE.metaTight, color: SW.faint }}>非计费</span>
    </div>
  )
}
