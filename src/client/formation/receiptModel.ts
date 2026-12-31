/**
 * Pure delivery-receipt model.
 *
 * A receipt is the lead's self-report plus cited evidence — never an automatic
 * acceptance verdict. Coverage is counted from the acceptance items (covered /
 * partial / uncovered); gaps are listed separately. Missing (`undefined`, old Host)
 * and empty (`null`, new Host with no receipt yet) are distinct states so the old
 * Host never grows a "no receipt" hint that its contract cannot honour.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/receiptModel
 */
import type { DeliveryReceipt, FormationSnapshot, ReceiptItem, ReceiptStatus } from '../../shared'

export type ReceiptState = 'present' | 'empty' | 'legacy'
export type ReceiptOverall = 'covered' | 'partial' | 'uncovered' | 'none'

export interface ReceiptItemView {
  readonly index: number
  readonly criterion: string
  readonly evidence: string
  readonly status: ReceiptStatus
  readonly statusText: string
  /** Shape/icon redundancy: ✓ / ◐ / ○ (never colour alone). */
  readonly glyph: string
  readonly ariaLabel: string
}

export interface ReceiptModel {
  readonly state: ReceiptState
  readonly receipt: DeliveryReceipt | null
  readonly overall: ReceiptOverall
  readonly overallText: string
  readonly covered: number
  readonly partial: number
  readonly uncovered: number
  readonly total: number
  readonly coveredPercent: number | null
  readonly items: readonly ReceiptItemView[]
  readonly summary: string | null
  readonly verificationText: string
  readonly hasVerification: boolean
  readonly gaps: readonly string[]
  readonly createdAtText: string | null
  readonly createdAtIso: string | null
  readonly directionText: string
  readonly coverageLegend: string
  readonly ariaLabel: string
}

export const RECEIPT_SELF_REPORT_BADGE = '主理人自报 + 证据 · 非自动验收'
export const RECEIPT_FOOTNOTE = '回执由主理人自报并附证据，非自动验收；「覆盖」≠「通过」；独立验证以子代理回执为准，未验证项不推断通过。'
export const RECEIPT_EMPTY_HINT = '尚未写交付回执'
export const RECEIPT_EMPTY_NOTE = '主理人可在收尾时调用 swarm_receipt 汇总验收证据；回执为主理人自报 + 证据，非自动验收。尚未写回执时不显示覆盖进度（不按 0 计）。'

const STATUS_META: Record<ReceiptStatus, { text: string; glyph: string; order: number }> = {
  covered: { text: '已覆盖', glyph: '✓', order: 0 },
  partial: { text: '部分覆盖', glyph: '◐', order: 1 },
  uncovered: { text: '未覆盖', glyph: '○', order: 2 },
}

const DEFAULT_META = { text: '未覆盖', glyph: '○', order: 2 }

function statusMeta(status: unknown): { text: string; glyph: string } {
  const meta = STATUS_META[status as ReceiptStatus] ?? DEFAULT_META
  return { text: meta.text, glyph: meta.glyph }
}

function formatReceiptTime(iso: string): { text: string | null; iso: string | null } {
  if (typeof iso !== 'string' || iso.trim() === '') return { text: null, iso: null }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return { text: null, iso: null }
  try {
    return {
      text: date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      iso: date.toISOString(),
    }
  } catch {
    return { text: iso, iso }
  }
}

function directionLabel(receiptDirection: string | null, snapshot: FormationSnapshot): string {
  if (typeof receiptDirection !== 'string' || receiptDirection === '') return '—'
  const summary = Array.isArray(snapshot.directions)
    ? snapshot.directions.find((item) => item.id === receiptDirection)
    : undefined
  if (summary !== undefined && typeof summary.name === 'string' && summary.name !== '') {
    return `${summary.name} · ${receiptDirection}`
  }
  return receiptDirection
}

function itemView(item: ReceiptItem, index: number): ReceiptItemView {
  const meta = statusMeta(item.status)
  const criterion = typeof item.criterion === 'string' ? item.criterion : ''
  const evidence = typeof item.evidence === 'string' ? item.evidence : ''
  return {
    index: index + 1,
    criterion,
    evidence,
    status: item.status,
    statusText: meta.text,
    glyph: meta.glyph,
    ariaLabel: `验收项 ${index + 1}，${meta.text}：${criterion}；证据：${evidence === '' ? '未提供' : evidence}`,
  }
}

/** Build the receipt model; never fabricates coverage for an empty or missing receipt. */
export function receiptModelOf(snapshot: FormationSnapshot): ReceiptModel {
  const raw = snapshot.receipt
  if (raw === undefined) {
    return {
      state: 'legacy',
      receipt: null,
      overall: 'none',
      overallText: '—',
      covered: 0,
      partial: 0,
      uncovered: 0,
      total: 0,
      coveredPercent: null,
      items: [],
      summary: null,
      verificationText: '—',
      hasVerification: false,
      gaps: [],
      createdAtText: null,
      createdAtIso: null,
      directionText: '—',
      coverageLegend: '旧 Host 未提供交付回执（不显示 0/0）。',
      ariaLabel: '交付回执：旧 Host 未提供回执字段',
    }
  }
  if (raw === null) {
    return {
      state: 'empty',
      receipt: null,
      overall: 'none',
      overallText: '未生成',
      covered: 0,
      partial: 0,
      uncovered: 0,
      total: 0,
      coveredPercent: null,
      items: [],
      summary: null,
      verificationText: '—',
      hasVerification: false,
      gaps: [],
      createdAtText: null,
      createdAtIso: null,
      directionText: '—',
      coverageLegend: '尚未写交付回执：不显示覆盖进度（不按 0 计）。',
      ariaLabel: '交付回执：尚未写交付回执（不显示覆盖进度，不按 0 计）',
    }
  }

  const acceptance = Array.isArray(raw.acceptance) ? raw.acceptance : []
  const items = acceptance.map((item, index) => itemView(item, index))
  const covered = items.filter((item) => item.status === 'covered').length
  const partial = items.filter((item) => item.status === 'partial').length
  const uncovered = items.filter((item) => item.status === 'uncovered').length
  const total = items.length
  const overall: ReceiptOverall = total === 0
    ? 'none'
    : covered === total
      ? 'covered'
      : uncovered === total
        ? 'uncovered'
        : 'partial'
  const overallText = total === 0
    ? '无验收项'
    : overall === 'covered'
      ? `已覆盖 ${covered}/${total}`
      : overall === 'uncovered'
        ? `未覆盖 ${uncovered}/${total}`
        : `部分覆盖 ${covered}/${total}`
  const coveredPercent = total === 0 ? null : Math.round((covered / total) * 1000) / 10
  const gaps = Array.isArray(raw.gaps) ? raw.gaps.filter((gap): gap is string => typeof gap === 'string' && gap.trim() !== '') : []
  const verification = typeof raw.verification === 'string' && raw.verification.trim() !== '' ? raw.verification.trim() : null
  const time = formatReceiptTime(raw.createdAt)
  const directionText = directionLabel(raw.direction, snapshot)
  const coverageLegend = total === 0
    ? '无验收项'
    : `已覆盖 ${covered} · 部分覆盖 ${partial} · 未覆盖 ${uncovered}`
  const summary = typeof raw.summary === 'string' && raw.summary.trim() !== '' ? raw.summary.trim() : null
  const ariaParts = [
    `交付回执（主理人自报 + 证据，非自动验收）：${overallText}`,
    summary === null ? null : `摘要：${summary}`,
    `验收项 ${total} 项：已覆盖 ${covered}、部分覆盖 ${partial}、未覆盖 ${uncovered}`,
    ...items.map((item) => item.ariaLabel),
    `独立验证：${verification ?? '—'}`,
    gaps.length === 0 ? '未验证项：无' : `未验证项：${gaps.join('；')}`,
    `写于 ${time.text ?? '—'}；方向 ${directionText}`,
    '「覆盖」≠「通过」；未验证项不推断通过',
  ].filter((part): part is string => part !== null)
  return {
    state: 'present',
    receipt: raw,
    overall,
    overallText,
    covered,
    partial,
    uncovered,
    total,
    coveredPercent,
    items,
    summary,
    verificationText: verification ?? '—',
    hasVerification: verification !== null,
    gaps,
    createdAtText: time.text,
    createdAtIso: time.iso,
    directionText,
    coverageLegend,
    ariaLabel: ariaParts.join('；'),
  }
}

/** Item status order used by the legend / segment bar (covered → partial → uncovered). */
export const RECEIPT_STATUS_ORDER: readonly ReceiptStatus[] = ['covered', 'partial', 'uncovered']
