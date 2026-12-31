/**
 * Session cost console (v0.9): big total, lead/children split, cache-read ring,
 * Host-capacity vs mode-budget gauge and the explicit non-billing accounting note.
 *
 * Only renders for a Host that provides the v0.9 cost fields (`leadTokens`,
 * `leadCacheReadTokens`, `childrenCacheReadTokens`); an old Host keeps the existing
 * child-only `TokenShareBar` and never sees a fabricated 0 here. Missing values are
 * shown as `—` with a reason.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/CostConsole
 */
import type { CSSProperties, ReactNode } from 'react'
import type { FormationSnapshot } from '../../shared'
import { formatCompactTokens } from '../formationGraphModel'
import { CARD_SURFACE, SW } from './theme'
import {
  COST_ACCOUNTING,
  COST_SCOPE_NOTE,
  COST_SHORT_SCOPE,
  costModelOf,
  type CostBudget,
  type SessionCostModel,
} from './costModel'

const mono: CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontVariantNumeric: 'tabular-nums',
}

function percentText(percent: number | null): string {
  return percent === null ? '—' : `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

/** Conic-gradient cache-read ring (decorative; the same value is in the text + aria). */
function CacheRing({ model }: { model: SessionCostModel }): ReactNode {
  const percent = model.cacheReadPercent
  const clamped = percent === null ? 0 : clampPercent(percent)
  const deg = clamped * 3.6
  const ringAria = percent === null
    ? `缓存读占比：—（${model.cacheReadDegradedReason ?? '数据不可用'}）`
    : `缓存读占比 ${percent}%：缓存读 ${model.cacheReadTokensText} / 总 Token ${model.totalTokensText}；四桶合计、含缓存读、非计费`
  return (
    <div
      role="img"
      aria-label={ringAria}
      data-cost-ring={percent === null ? '—' : String(percent)}
      data-cost-ring-visual="true"
      style={{ position: 'relative', width: 92, height: 92, flexShrink: 0, borderRadius: 999 }}
    >
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: 999,
          background: percent === null
            ? SW.ringTrack
            : `conic-gradient(from -90deg, #22d3ee 0deg, #818cf8 ${deg}deg, ${SW.ringTrack} ${deg}deg)`,
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 9,
          borderRadius: 999,
          background: SW.card,
          border: `1px solid ${SW.line}`,
          boxShadow: 'inset 0 1px 2px rgba(13,21,45,.06)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0,
          boxSizing: 'border-box',
        }}
      >
        <strong
          data-cost-cache-percent="true"
          style={{ ...mono, fontSize: 21, fontWeight: 700, lineHeight: 1.15, color: percent === null ? SW.muted : SW.ink }}
        >{percentText(percent)}</strong>
        <span style={{ fontSize: 11, lineHeight: 1.4, color: SW.muted }}>缓存读</span>
      </span>
    </div>
  )
}

function BudgetGauge({ model }: { model: SessionCostModel }): ReactNode {
  const budget: CostBudget = model.budget
  const capacity = model.capacity
  const axis = capacity?.limit ?? budget.max
  if (axis === null || axis <= 0) {
    return (
      <p data-note="cost-gauge" style={{ margin: 0, fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
        无容量上限/模式上限读数：不绘制刻度仪表（不显示 0）。
      </p>
    )
  }
  const budgetLow = budget.defaultLow
  const budgetHigh = budget.defaultHigh
  const bandLeft = budgetLow === null ? null : clampPercent((budgetLow / axis) * 100)
  const bandWidth = budgetLow === null || budgetHigh === null
    ? null
    : clampPercent(((budgetHigh - budgetLow) / axis) * 100)
  const runningPct = capacity === null ? null : clampPercent((capacity.running / axis) * 100)
  const dispatchPct = model.dispatched === null ? null : clampPercent((model.dispatched / axis) * 100)
  const dispatchClamped = model.dispatched !== null && model.dispatched > axis
  return (
    <div data-cost-gauge="true" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
      <div
        role="img"
        aria-label={`并发容量刻度 0–${axis}：运行中 ${model.runningText}，已派 ${model.dispatchedText}，模式预算 ${budget.defaultText}，Host 容量 ${capacity === null ? '—' : capacity.limit}`}
        data-capacity-gauge="true"
        style={{
          position: 'relative',
          height: 12,
          minWidth: 0,
          borderRadius: 999,
          background: SW.card3,
          border: `1px solid ${SW.line}`,
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        {bandLeft !== null && bandWidth !== null ? (
          <span
            aria-hidden="true"
            data-budget-band="true"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${bandLeft}%`,
              width: `${bandWidth}%`,
              background: 'color-mix(in srgb, var(--sw-accent, #2f5ecb) 20%, transparent)',
              borderLeft: `1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 70%, transparent)`,
              borderRight: `1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 70%, transparent)`,
              boxSizing: 'border-box',
            }}
          />
        ) : null}
        {runningPct === null ? null : (
          <span
            aria-hidden="true"
            data-capacity-fill="true"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: `${runningPct}%`,
              minWidth: runningPct > 0 ? 3 : 0,
              background: 'linear-gradient(90deg, color-mix(in srgb, var(--sw-green, #16a34a) 72%, transparent), var(--sw-green, #16a34a))',
              boxShadow: '0 0 10px -2px color-mix(in srgb, var(--sw-green, #16a34a) 60%, transparent)',
            }}
          />
        )}
        {dispatchPct === null ? null : (
          <span
            aria-hidden="true"
            data-dispatch-marker="true"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `calc(${dispatchPct}% - 1px)`,
              width: 2,
              background: SW.ink,
              opacity: 0.72,
            }}
          />
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 9px', minWidth: 0, fontSize: 11, lineHeight: 1.45, color: SW.muted }}>
        <span data-gauge-legend="running" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: SW.ink, fontWeight: 600 }}>
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 2, background: SW.green, flexShrink: 0 }} />
          运行中 {model.runningText}
        </span>
        {budgetLow !== null && budgetHigh !== null ? (
          <span data-gauge-legend="budget" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <span aria-hidden="true" style={{ width: 8, height: 7, borderRadius: 2, background: 'color-mix(in srgb, var(--sw-accent, #2f5ecb) 22%, transparent)', border: `1px solid color-mix(in srgb, var(--sw-accent, #2f5ecb) 70%, transparent)`, boxSizing: 'border-box', flexShrink: 0 }} />
            预算 {budgetLow}–{budgetHigh}
          </span>
        ) : null}
        <span data-gauge-legend="dispatched" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <span aria-hidden="true" style={{ width: 2, height: 9, background: SW.ink, opacity: 0.72, flexShrink: 0 }} />
          已派 {model.dispatchedText}{dispatchClamped ? '（超出刻度，已贴边）' : ''}
        </span>
        <span data-gauge-legend="capacity" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <span aria-hidden="true" style={{ width: 1.5, height: 9, background: SW.edgeStrong, flexShrink: 0 }} />
          Host 容量 {capacity === null ? '—' : capacity.limit}
        </span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, minWidth: 0, fontSize: 11, lineHeight: 1.4, color: SW.faint, ...mono }}>
        <span>0</span>
        <span>{axis}</span>
      </div>
    </div>
  )
}

/**
 * The session cost console. Renders nothing for an old Host (no v0.9 cost fields).
 */
export function SessionCostPanel({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = costModelOf(snapshot)
  if (!model.available) return null
  const totalHasValue = model.totalTokens !== null
  const cachePercent = model.cacheReadPercent
  const cacheDegraded = cachePercent === null
  const restTokens = totalHasValue && model.cacheReadTokens !== null && model.totalTokens !== null && model.totalTokens >= model.cacheReadTokens
    ? model.totalTokens - model.cacheReadTokens
    : null
  const restPercent = restTokens === null || model.totalTokens === null || model.totalTokens <= 0
    ? (restTokens === 0 ? 0 : null)
    : Math.round((restTokens / model.totalTokens) * 1000) / 10
  const leadBar = model.leadPercent === null ? 0 : clampPercent(model.leadPercent)
  const childrenBar = model.childrenPercent === null ? 0 : clampPercent(model.childrenPercent)
  const cacheBar = cachePercent === null ? 0 : clampPercent(cachePercent)
  const restBar = restPercent === null ? 0 : clampPercent(restPercent)

  return (
    <section
      data-swarm-v09="cost"
      data-chart="session-cost"
      data-cost-available="true"
      data-cost-degraded={model.degraded ? 'true' : 'false'}
      aria-label="会话成本"
      style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0, borderRadius: 16, padding: '13px 14px 12px', overflow: 'hidden', ...CARD_SURFACE }}
    >
      <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, #22d3ee 0%, #818cf8 42%, #c084fc 74%, rgba(192,132,252,0) 100%)' }} />
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '3px 8px', minWidth: 0 }}>
        <h4 style={{ margin: 0, fontSize: 14, fontWeight: 680, lineHeight: 1.35, color: SW.ink }}>会话成本</h4>
        <span aria-hidden="true" style={{ fontFamily: mono.fontFamily, fontSize: 11, fontWeight: 650, letterSpacing: '.14em', color: SW.faint }}>SESSION COST</span>
        <span
          data-cost-chip="scope"
          style={{ display: 'inline-flex', alignItems: 'center', padding: '0 7px', borderRadius: 999, border: `1px solid ${SW.line}`, background: SW.card2, color: SW.muted, fontSize: 11, lineHeight: 1.65, whiteSpace: 'nowrap' }}
        >非计费 · 估算口径</span>
        <span data-cost-short-scope="true" style={{ marginLeft: 'auto', fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{COST_SHORT_SCOPE}</span>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(158px, 1fr))', gap: 12, minWidth: 0, alignItems: 'start' }}>
        {/* 1. total + lead/children split */}
        <div data-cost-col="total" style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
          <span style={{ fontSize: 11, lineHeight: 1.45, color: SW.muted, letterSpacing: '.06em' }}>总 Token</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 6px', minWidth: 0 }}>
            <strong
              data-cost-total="true"
              data-cost-total-exact={model.totalExactText ?? ''}
              title={model.totalExactText === null ? '总 Token 不可用（不显示 0）' : `精确 ${model.totalExactText}`}
              style={{ ...mono, fontSize: 32, fontWeight: 700, lineHeight: 1.12, color: totalHasValue ? SW.ink : SW.muted, wordBreak: 'break-word' }}
            >{model.totalTokensText}</strong>
            {model.totalExactText === null ? null : (
              <span style={{ fontSize: 11, lineHeight: 1.4, color: SW.faint, ...mono }}>精确 {model.totalExactText}</span>
            )}
          </div>
          <span data-cost-split-text="true" style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
            主理人 {model.leadTokensText} + 子代理 {model.childrenTokensText}
          </span>
          <div
            role="img"
            aria-label={`主理人/子代理 Token 拆分：主理人 ${model.leadTokensText}（${percentText(model.leadPercent)}），子代理 ${model.childrenTokensText}（${percentText(model.childrenPercent)}）${totalHasValue ? '' : '；总 Token 不可用'}`}
            data-cost-split-bar="true"
            style={{ display: 'flex', gap: 2, height: 8, width: '100%', minWidth: 0, borderRadius: 999, background: SW.card3, border: `1px solid ${SW.line}`, overflow: 'hidden', boxSizing: 'border-box' }}
          >
            {totalHasValue ? (
              <>
                {model.leadPercent !== null && model.leadPercent > 0 ? (
                  <span data-cost-segment="lead" style={{ display: 'block', height: '100%', width: `${leadBar}%`, background: 'linear-gradient(90deg, #6366f1, #818cf8)' }} />
                ) : null}
                {model.childrenPercent !== null && model.childrenPercent > 0 ? (
                  <span data-cost-segment="children" style={{ display: 'block', height: '100%', width: `${childrenBar}%`, background: 'linear-gradient(90deg, #22d3ee, #a78bfa)' }} />
                ) : null}
              </>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', minWidth: 0, fontSize: 11, lineHeight: 1.45, color: SW.muted }}>
            <span data-cost-legend="lead" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: SW.ink }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'linear-gradient(90deg, #6366f1, #818cf8)', flexShrink: 0 }} />
              主理人 {model.leadTokensText} · {percentText(model.leadPercent)}
            </span>
            <span data-cost-legend="children" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: SW.ink }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'linear-gradient(90deg, #22d3ee, #a78bfa)', flexShrink: 0 }} />
              子代理 {model.childrenTokensText} · {percentText(model.childrenPercent)}
            </span>
          </div>
          <span data-cost-coverage="true" style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>覆盖：{model.coverageText}</span>
        </div>

        {/* 2. cache-read ring + cache split */}
        <div data-cost-col="cache" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span style={{ fontSize: 11, lineHeight: 1.45, color: SW.muted, letterSpacing: '.06em' }}>缓存读占比</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px', minWidth: 0 }}>
            <CacheRing model={model} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: '1 1 92px' }}>
              <span data-cost-cache-ratio="true" style={{ fontSize: 11, lineHeight: 1.5, color: SW.ink, fontWeight: 600, wordBreak: 'break-word' }}>
                缓存读 {model.cacheReadTokensText} / 总 {model.totalTokensText}
              </span>
              <span style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
                主理人 {model.leadCacheReadTokens === null ? '—' : formatCompactTokens(model.leadCacheReadTokens)} + 子代理 {model.childrenCacheReadTokens === null ? '—' : formatCompactTokens(model.childrenCacheReadTokens)}
              </span>
              <span style={{ fontSize: 11, lineHeight: 1.45, color: SW.faint, wordBreak: 'break-word' }}>缓存读已含在总 Token 内</span>
            </div>
          </div>
          <div
            role="img"
            aria-label={cacheDegraded
              ? `缓存读占比不可用：${model.cacheReadDegradedReason ?? '数据缺失'}`
              : `缓存读 ${model.cacheReadTokensText}（${percentText(cachePercent)}），其余（输入/输出/缓存写）${restTokens === null ? '—' : formatCompactTokens(restTokens)}（${percentText(restPercent)}）；分母为总 Token ${model.totalTokensText}`}
            data-cost-cache-bar="true"
            style={{ display: 'flex', gap: 2, height: 8, width: '100%', minWidth: 0, borderRadius: 999, background: SW.card3, border: `1px solid ${SW.line}`, overflow: 'hidden', boxSizing: 'border-box' }}
          >
            {cacheDegraded ? null : (
              <>
                {cacheBar > 0 ? <span data-cost-cache-segment="cache" style={{ display: 'block', height: '100%', width: `${cacheBar}%`, background: 'linear-gradient(90deg, #0891b2, #22d3ee)' }} /> : null}
                {restBar > 0 ? <span data-cost-cache-segment="rest" style={{ display: 'block', height: '100%', width: `${restBar}%`, background: 'linear-gradient(90deg, #94a3b8, #cbd5e1)' }} /> : null}
              </>
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', minWidth: 0, fontSize: 11, lineHeight: 1.45, color: SW.muted }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'linear-gradient(90deg, #0891b2, #22d3ee)', flexShrink: 0 }} />
              缓存读 {model.cacheReadTokensText} · {percentText(cachePercent)}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: 'linear-gradient(90deg, #94a3b8, #cbd5e1)', flexShrink: 0 }} />
              其余（输入/输出/缓存写） {restTokens === null ? '—' : formatCompactTokens(restTokens)} · {percentText(restPercent)}
            </span>
          </div>
          {!cacheDegraded ? null : (
            <span data-note="cost-cache" style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{model.cacheReadDegradedReason}</span>
          )}
        </div>

        {/* 3. capacity vs mode budget */}
        <div data-cost-col="capacity" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          <span style={{ fontSize: 11, lineHeight: 1.45, color: SW.muted, letterSpacing: '.06em' }}>Host 并发容量 vs 模式预算</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 12px', minWidth: 0 }}>
            {[
              { key: 'running', label: '运行中', value: model.runningText },
              { key: 'dispatched', label: '已派', value: model.dispatchedText },
              { key: 'bound', label: '归位', value: model.boundText },
            ].map((item) => (
              <span key={item.key} data-cost-stat={item.key} style={{ display: 'inline-flex', flexDirection: 'column', gap: 0, minWidth: 0 }}>
                <strong style={{ ...mono, fontSize: 20, fontWeight: 700, lineHeight: 1.2, color: SW.ink, wordBreak: 'break-word' }}>{item.value}</strong>
                <span style={{ fontSize: 11, lineHeight: 1.4, color: SW.muted }}>{item.label}</span>
              </span>
            ))}
          </div>
          <BudgetGauge model={model} />
          <span data-cost-budget-compare="true" style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{model.budget.compareText}</span>
        </div>
      </div>

      {model.notes.length > 0 ? (
        <div data-cost-notes="true" style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          {model.notes.map((note) => (
            <p key={note} style={{ margin: 0, fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>{note}</p>
          ))}
        </div>
      ) : null}

      <p data-cost-scope-note="true" style={{ margin: 0, fontSize: 11, lineHeight: 1.55, color: SW.faint, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {COST_SCOPE_NOTE}
      </p>
      <p data-cost-accounting="true" style={{ margin: 0, fontSize: 11, lineHeight: 1.5, color: SW.faint, wordBreak: 'break-word' }}>
        {COST_ACCOUNTING}；总 Token = 主理人 + 已知子代理，缺失显示 —，不伪造 0。
      </p>
    </section>
  )
}

/**
 * Minimal cost row for the floating session card (300–360px): total, cache-read
 * percent and Host concurrency only. Hidden for old Hosts.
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
        alignItems: 'center',
        gap: '2px 9px',
        minWidth: 0,
        padding: '4px 8px',
        borderRadius: 8,
        border: `1px solid ${SW.line}`,
        background: `linear-gradient(90deg, color-mix(in srgb, var(--sw-accent, #2f5ecb) 6%, transparent), transparent 60%), ${SW.card2}`,
        fontSize: 11,
        lineHeight: 1.5,
        color: SW.muted,
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: 'linear-gradient(135deg, #22d3ee, #818cf8)', flexShrink: 0 }} />
      <span data-mini-cost="total" style={{ color: SW.muted }}>总 Token <strong style={{ ...mono, fontSize: 12, fontWeight: 700, color: model.totalTokens === null ? SW.muted : SW.ink }}>{model.totalTokensText}</strong></span>
      <span aria-hidden="true" style={{ color: SW.faint }}>·</span>
      <span data-mini-cost="cache" style={{ color: SW.muted }}>缓存读 <strong style={{ ...mono, fontSize: 12, fontWeight: 700, color: model.cacheReadPercent === null ? SW.muted : SW.ink }}>{model.cacheReadPercentText}</strong></span>
      <span aria-hidden="true" style={{ color: SW.faint }}>·</span>
      <span data-mini-cost="capacity" style={{ color: SW.muted }}>并发 <strong style={{ ...mono, fontSize: 12, fontWeight: 700, color: model.capacity === null ? SW.muted : SW.ink }}>{model.capacityText}</strong></span>
    </div>
  )
}
