/**
 * Pure session-cost model for the v0.9 cost console.
 *
 * Scope: lead session total (`leadTokens`, four buckets incl. cache reads) plus the
 * known token totals of the selected `agentNodes`. Unknown or missing values are
 * never coerced to 0: any missing core input degrades the total to `—` with a reason,
 * partial coverage is reported as `x/y`, and truncation (`subagentCount > nodes`)
 * is called out. Nothing here is a billing figure.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/costModel
 */
import type { FormationSnapshot, ModeSpec, RuntimeCapacity } from '../../shared'
import {
  emptyCountsAmbiguous,
  executionStateOf,
  formatCompactTokens,
  plannedSeatIdsOf,
} from '../formationGraphModel'
import { budgetText } from '../planModel'

/** Short, always-visible scope caption. */
export const COST_SHORT_SCOPE = '四桶合计 · 含缓存读 · fork 继承可能重复 · 非计费'
/** Full accounting footnote. */
export const COST_SCOPE_NOTE = '口径：主理人 Token + 子代理会话累计（四桶合计、含缓存读）；fork 继承的上下文可能父子重复计入；仅作规模参考，不是计费账单。'
/** One-line accounting statement used in aria labels. */
export const COST_ACCOUNTING = '主理人 + 子代理会话累计（四桶合计，含缓存读；fork 继承可能重复；非计费）'

export interface CostBudget {
  /** Mode label for the budget row (never a judgement). */
  readonly defaultText: string
  readonly complexText: string
  readonly maxText: string
  readonly max: number | null
  readonly defaultLow: number | null
  readonly defaultHigh: number | null
  readonly complexLow: number | null
  readonly complexHigh: number | null
  /** Neutral budget-vs-dispatched statement. */
  readonly compareText: string
}

export interface SessionCostModel {
  /** Any v0.9 cost field present on the snapshot (old Hosts ⇒ false). */
  readonly available: boolean
  readonly leadTokens: number | null
  readonly leadTokensText: string
  readonly childrenTokens: number | null
  readonly childrenTokensText: string
  /** Children known x / total from the selected agent nodes (null when unavailable). */
  readonly childrenKnown: number
  readonly childrenTotal: number | null
  readonly childrenUnknown: number | null
  readonly childrenAvailable: boolean
  readonly childrenTruncated: boolean
  readonly hiddenChildren: number | null
  readonly totalTokens: number | null
  readonly totalTokensText: string
  readonly totalExactText: string | null
  readonly leadPercent: number | null
  readonly childrenPercent: number | null
  readonly leadCacheReadTokens: number | null
  readonly childrenCacheReadTokens: number | null
  readonly cacheReadTokens: number | null
  readonly cacheReadTokensText: string
  readonly cacheReadPercent: number | null
  readonly cacheReadPercentText: string
  readonly cacheReadDegradedReason: string | null
  readonly coverageText: string
  readonly capacity: RuntimeCapacity | null
  readonly capacityText: string
  readonly capacityPercent: number | null
  readonly running: number | null
  readonly runningText: string
  readonly dispatched: number | null
  readonly dispatchedText: string
  readonly boundText: string
  readonly budget: CostBudget
  readonly notes: readonly string[]
  readonly degraded: boolean
  readonly ariaLabel: string
}

function nonNegative(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function sharePercent(value: number | null, total: number | null): number | null {
  if (value === null || total === null) return null
  if (total <= 0) return value === 0 ? 0 : null
  return Math.round((value / total) * 1000) / 10
}

function capacityOf(snapshot: FormationSnapshot): RuntimeCapacity | null {
  const raw = snapshot.runtimeCapacity
  if (raw === null || raw === undefined || typeof raw !== 'object') return null
  const running = nonNegative(raw.running)
  const limit = nonNegative(raw.limit)
  if (running === null || limit === null || limit <= 0) return null
  return { running, limit }
}

function budgetOf(mode: ModeSpec | null, dispatched: number | null, capacity: RuntimeCapacity | null): CostBudget {
  const budget = mode?.budget
  const defaultLow = nonNegative(budget?.default?.[0])
  const defaultHigh = nonNegative(budget?.default?.[1])
  const complexLow = nonNegative(budget?.complex?.[0])
  const complexHigh = nonNegative(budget?.complex?.[1])
  const max = nonNegative(budget?.max)
  const defaultText = budgetText(mode, 'default')
  const complexText = budgetText(mode, 'complex')
  const maxText = budgetText(mode, 'max')
  const range = `预算 ${defaultText} · 复杂 ${complexText} · 上限 ${maxText}`
  let compareText: string
  if (mode === null || budget === undefined) {
    compareText = `模式预算未声明；已派 ${dispatched === null ? '—' : dispatched}`
  } else if (dispatched === null) {
    compareText = `模式预算 ${defaultText} · 复杂 ${complexText} · 上限 ${maxText}；已派 —（目录不可用，不显示 0）`
  } else if (max !== null && dispatched > max) {
    compareText = `模式预算 ${defaultText} · 复杂 ${complexText} · 上限 ${maxText}；已派 ${dispatched}，高于提示词上限 ${max}（中性提示：提示词建议，非硬并发）`
  } else {
    const capacityNote = capacity === null ? '' : `；Host 并发 ${capacity.running}/${capacity.limit}`
    compareText = `模式预算 ${defaultText} · 复杂 ${complexText} · 上限 ${maxText}；已派 ${dispatched}（提示词建议，非硬并发${capacityNote}）`
  }
  return { defaultText, complexText, maxText, max, defaultLow, defaultHigh, complexLow, complexHigh, compareText }
}

/**
 * Build the session-cost model from a snapshot.
 *
 * `total = leadTokens + known children tokens` — the total is only produced when the
 * lead reading and the children listing are both usable and no selected child is
 * missing tokens (real zeros are preserved). Truncated listings keep the known total
 * and expose `hiddenChildren` + a coverage note.
 */
export function costModelOf(snapshot: FormationSnapshot): SessionCostModel {
  const available = snapshot.leadTokens !== undefined
    || snapshot.leadCacheReadTokens !== undefined
    || snapshot.childrenCacheReadTokens !== undefined
  const direction = snapshot.direction
  const mode = snapshot.mode
  const lead = nonNegative(snapshot.leadTokens)
  const leadCacheRead = nonNegative(snapshot.leadCacheReadTokens)
  const childrenCacheRead = nonNegative(snapshot.childrenCacheReadTokens)

  const execution = executionStateOf(snapshot)
  const ambiguous = emptyCountsAmbiguous(snapshot)
  const childrenAvailable = execution !== 'unavailable' && !ambiguous
  const rawNodes = Array.isArray(snapshot.agentNodes) ? snapshot.agentNodes : []
  const nodes = childrenAvailable ? rawNodes : []
  const catalogCount = nonNegative(snapshot.subagentCount)

  let childrenKnown = 0
  let childrenSum = 0
  for (const node of nodes) {
    const tokens = nonNegative(node?.tokens)
    if (tokens === null) continue
    childrenKnown += 1
    childrenSum += tokens
  }
  const childrenTotal = childrenAvailable ? nodes.length : null
  const childrenUnknown = childrenTotal === null ? null : childrenTotal - childrenKnown
  const childrenTokens = childrenTotal === null
    ? null
    : childrenTotal === 0
      ? 0
      : childrenKnown > 0
        ? childrenSum
        : null
  const hiddenChildren = childrenTotal !== null && catalogCount !== null && catalogCount > childrenTotal
    ? catalogCount - childrenTotal
    : null
  const childrenTruncated = hiddenChildren !== null && hiddenChildren > 0

  const totalTokens = lead !== null && childrenAvailable && childrenTokens !== null
    ? lead + childrenTokens
    : null

  const leadPercent = sharePercent(lead, totalTokens)
  const childrenPercent = sharePercent(childrenTokens, totalTokens)

  const cacheReadTokens = leadCacheRead !== null && childrenCacheRead !== null
    ? leadCacheRead + childrenCacheRead
    : null
  const cacheReadPercent = cacheReadTokens !== null && totalTokens !== null
    ? sharePercent(cacheReadTokens, totalTokens)
    : null
  let cacheReadDegradedReason: string | null = null
  if (cacheReadPercent === null) {
    if (leadCacheRead === null && childrenCacheRead === null) {
      cacheReadDegradedReason = '主理人与子代理缓存读均不可用：缓存读占比 —（不显示 0）'
    } else if (leadCacheRead === null) {
      cacheReadDegradedReason = '主理人缓存读不可用：缓存读占比 —（不显示 0）'
    } else if (childrenCacheRead === null) {
      cacheReadDegradedReason = '子代理缓存读不可用（未知成员不计入）：缓存读占比 —（不显示 0）'
    } else if (totalTokens === null) {
      cacheReadDegradedReason = '总 Token 不可用：缓存读占比 —（不显示 0）'
    } else {
      cacheReadDegradedReason = '缓存读占比不可用（不显示 0）'
    }
  }

  const capacity = capacityOf(snapshot)
  const runningFromNodes = childrenAvailable
    ? nodes.filter((node) => node?.running === true).length
    : null
  const running = capacity !== null ? capacity.running : runningFromNodes
  const dispatched = catalogCount !== null
    ? catalogCount
    : childrenTotal !== null
      ? childrenTotal
      : null

  // Bound planned seats (current direction) among the selected agent nodes.
  const plannedIds = plannedSeatIdsOf(direction)
  let bound = 0
  if (childrenAvailable && plannedIds.size > 0) {
    const claimed = new Set<string>()
    for (const node of nodes) {
      const seatId = typeof node?.seatId === 'string' ? node.seatId : null
      if (seatId === null || !plannedIds.has(seatId) || claimed.has(seatId)) continue
      claimed.add(seatId)
      bound += 1
    }
  }
  const boundText = childrenAvailable && plannedIds.size > 0 ? `${bound}/${plannedIds.size}` : '—'

  const coverageParts: string[] = []
  coverageParts.push(lead !== null ? '主理人有读数' : '主理人 —')
  if (!childrenAvailable) {
    coverageParts.push('子代理不可用')
  } else {
    coverageParts.push(`子代理 ${childrenKnown}/${childrenTotal ?? 0} 有读数`)
  }
  if (childrenTruncated && hiddenChildren !== null) coverageParts.push(`另有 ${hiddenChildren} 个未入图未计入`)
  if (childrenUnknown !== null && childrenUnknown > 0) coverageParts.push(`${childrenUnknown} 个 Token 未知（不计入合计）`)
  const coverageText = coverageParts.join(' · ')

  const notes: string[] = []
  if (lead === null) notes.push('主理人 Token 缺失：总 Token 无法计算（显示 —，不伪造 0）。')
  if (!childrenAvailable) notes.push('子代理目录不可用或不可判定：子代理 Token 无法计入总 Token（显示 —，不显示 0）。')
  else if (childrenTotal !== null && childrenTotal > 0 && childrenKnown === 0) notes.push('子代理均未报告 Token：总 Token 无法计算（显示 —，不显示 0）。')
  else if (childrenUnknown !== null && childrenUnknown > 0) notes.push(`${childrenUnknown} 个子代理 Token 未知：不计入合计（不按 0 计）。`)
  if (childrenTruncated && hiddenChildren !== null) notes.push(`另有 ${hiddenChildren} 个子代理未入图（最多显示 32 个）：其 Token 未计入总 Token。`)
  if (cacheReadDegradedReason !== null) notes.push(cacheReadDegradedReason)
  if (dispatched !== null && mode !== null && typeof mode.budget?.max === 'number' && dispatched > mode.budget.max) {
    notes.push(`实际已派 ${dispatched} 高于提示词上限 ${mode.budget.max}（中性提示，非硬并发）。`)
  }
  const budget = budgetOf(mode, dispatched, capacity)
  const totalTokensText = totalTokens === null ? '—' : formatCompactTokens(totalTokens)
  const childrenTokensText = !childrenAvailable
    ? '—'
    : childrenTokens === null
      ? '—'
      : formatCompactTokens(childrenTokens)
  const cacheReadTokensText = cacheReadTokens === null ? '—' : formatCompactTokens(cacheReadTokens)
  const cacheReadPercentText = cacheReadPercent === null ? '—' : `${cacheReadPercent}%`
  const capacityText = capacity === null ? '—' : `${capacity.running}/${capacity.limit}`
  const capacityPercent = capacity === null ? null : Math.round((capacity.running / capacity.limit) * 1000) / 10
  const runningText = running === null ? '—' : String(running)
  const dispatchedText = dispatched === null ? '—' : String(dispatched)
  const totalExactText = totalTokens === null ? null : totalTokens.toLocaleString('en-US')

  const degraded = totalTokens === null || cacheReadPercent === null
  const parts: string[] = [
    `会话成本：总 Token ${totalTokensText}${totalExactText === null ? '' : `（精确 ${totalExactText}）`}；主理人 ${lead === null ? '—' : formatCompactTokens(lead)}，子代理 ${childrenTokensText}（${coverageText}）`,
    `缓存读 ${cacheReadTokensText}（${cacheReadPercentText}）`,
    `Host 并发 ${capacityText}${capacity === null ? '' : `（运行中 ${capacity.running}）`}；已派 ${dispatchedText}；归位 ${boundText}`,
    budget.compareText,
    COST_ACCOUNTING,
  ]
  if (hiddenChildren !== null && hiddenChildren > 0) parts.push(`另有 ${hiddenChildren} 个子代理未入图未计入`)
  if (notes.length > 0) parts.push(notes.join(' '))

  return {
    available,
    leadTokens: lead,
    leadTokensText: lead === null ? '—' : formatCompactTokens(lead),
    childrenTokens,
    childrenTokensText,
    childrenKnown,
    childrenTotal,
    childrenUnknown,
    childrenAvailable,
    childrenTruncated,
    hiddenChildren,
    totalTokens,
    totalTokensText,
    totalExactText,
    leadPercent,
    childrenPercent,
    leadCacheReadTokens: leadCacheRead,
    childrenCacheReadTokens: childrenCacheRead,
    cacheReadTokens,
    cacheReadTokensText,
    cacheReadPercent,
    cacheReadPercentText,
    cacheReadDegradedReason,
    coverageText,
    capacity,
    capacityText,
    capacityPercent,
    running,
    runningText,
    dispatched,
    dispatchedText,
    boundText,
    budget,
    notes,
    degraded,
    ariaLabel: parts.join('；'),
  }
}
