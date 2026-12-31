/**
 * Delivery receipt card (v0.9).
 *
 * Renders only for a Host that knows the `receipt` field:
 * - `receipt` object → full self-report card (status band, coverage segments, three-state
 *   acceptance rows, independent verification, unverified gaps, footnote);
 * - `receipt: null` → honest empty state ("尚未写交付回执", no 0/0 coverage);
 * - `receipt: undefined` (old Host) → nothing at all.
 *
 * Three-state redundancy: glyph (✓ / ◐ / ○) + text (已覆盖 / 部分覆盖 / 未覆盖) + ink
 * colour. The "主理人自报 + 证据 · 非自动验收" badge is always visible; "覆盖" never
 * reads as "通过".
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/ReceiptCard
 */
import type { CSSProperties, ReactNode } from 'react'
import type { FormationSnapshot, ReceiptStatus } from '../../shared'
import { CARD_SURFACE, SW } from './theme'
import {
  RECEIPT_EMPTY_HINT,
  RECEIPT_EMPTY_NOTE,
  RECEIPT_FOOTNOTE,
  RECEIPT_SELF_REPORT_BADGE,
  receiptModelOf,
  type ReceiptItemView,
  type ReceiptModel,
  type ReceiptOverall,
} from './receiptModel'

const mono: CSSProperties = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontVariantNumeric: 'tabular-nums',
}

interface Tone {
  readonly ink: string
  readonly fill: string
  readonly soft: string
  readonly border: string
  readonly band: string
}

const ITEM_TONES: Record<ReceiptStatus, Tone> = {
  covered: {
    ink: SW.greenInk,
    fill: SW.green,
    soft: SW.greenSoft,
    border: 'color-mix(in srgb, var(--sw-green, #16a34a) 42%, var(--sw-line, rgba(20,28,51,.11)))',
    band: 'linear-gradient(90deg, #34d399, #22d3ee)',
  },
  partial: {
    ink: SW.amberInk,
    fill: SW.amber,
    soft: SW.amberSoft,
    border: 'color-mix(in srgb, var(--sw-amber, #9a6700) 42%, var(--sw-line, rgba(20,28,51,.11)))',
    band: 'linear-gradient(90deg, #fbbf24, #818cf8 55%, #22d3ee)',
  },
  uncovered: {
    ink: SW.redInk,
    fill: SW.red,
    soft: SW.redSoft,
    border: 'color-mix(in srgb, var(--sw-red, #cf222e) 42%, var(--sw-line, rgba(20,28,51,.11)))',
    band: 'linear-gradient(90deg, #f87171, #fbbf24)',
  },
}

const OVERALL_TONE: Record<ReceiptOverall, Tone> = {
  covered: ITEM_TONES.covered,
  partial: ITEM_TONES.partial,
  uncovered: ITEM_TONES.uncovered,
  none: {
    ink: SW.muted,
    fill: SW.edge,
    soft: SW.card2,
    border: SW.line,
    band: SW.line,
  },
}

function overallGlyph(overall: ReceiptOverall): string {
  if (overall === 'covered') return '●'
  if (overall === 'partial') return '◐'
  if (overall === 'uncovered') return '○'
  return '○'
}

export interface ReceiptCardProps {
  readonly snapshot: FormationSnapshot
}

/**
 * Full sidebar delivery-receipt section. Returns null on old Hosts (no `receipt` field).
 */
export function ReceiptCard({ snapshot }: ReceiptCardProps): ReactNode {
  const model = receiptModelOf(snapshot)
  if (model.state === 'legacy') return null
  const tone = OVERALL_TONE[model.overall]
  const empty = model.state === 'empty'
  return (
    <section
      data-swarm-v09="receipt"
      data-chart="receipt"
      data-receipt-state={model.state}
      data-receipt-status={model.overall}
      aria-label="交付回执"
      style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0, borderRadius: 16, padding: '13px 14px 12px', overflow: 'hidden', ...CARD_SURFACE }}
    >
      <span
        aria-hidden="true"
        data-receipt-band="true"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 4, background: tone.band }}
      />
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 8px', minWidth: 0, paddingTop: 2 }}>
        <h4 style={{ margin: 0, fontSize: 14, fontWeight: 680, lineHeight: 1.35, color: SW.ink }}>交付回执</h4>
        <span aria-hidden="true" style={{ fontFamily: mono.fontFamily, fontSize: 11, fontWeight: 650, letterSpacing: '.14em', color: SW.faint }}>DELIVERY RECEIPT</span>
        <span
          data-receipt-pill="true"
          data-receipt-overall={model.overall}
          aria-label={`回执状态：${model.overallText}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '0 8px',
            borderRadius: 999,
            border: `1px solid ${tone.border}`,
            background: tone.soft,
            color: tone.ink,
            fontSize: 11.5,
            fontWeight: 650,
            lineHeight: 1.7,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <span aria-hidden="true" style={{ fontSize: 11, lineHeight: 1 }}>{overallGlyph(model.overall)}</span>
          {model.overallText}
        </span>
        <span
          data-receipt-badge="true"
          title="回执是主理人自报并附证据，不是自动验收或平台门禁结论"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '1px 7px',
            borderRadius: 7,
            border: '1px dashed color-mix(in srgb, var(--sw-violet, #7c3aed) 50%, var(--sw-line, rgba(20,28,51,.11)))',
            background: SW.violetSoft,
            color: SW.violetInk,
            fontSize: 11,
            fontWeight: 600,
            lineHeight: 1.6,
            wordBreak: 'break-word',
            minWidth: 0,
          }}
        >
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true" style={{ flexShrink: 0 }}>
            <path d="M4.6 7.4 7.4 4.6M4.2 5.3 3 6.5a1.9 1.9 0 0 0 2.7 2.7l1.2-1.2M7.8 6.7 9 5.5A1.9 1.9 0 0 0 6.3 2.8L5.1 4" />
          </svg>
          {RECEIPT_SELF_REPORT_BADGE}
        </span>
        {model.createdAtText === null ? null : (
          <span data-receipt-time="true" style={{ marginLeft: 'auto', fontSize: 11, lineHeight: 1.5, color: SW.faint, whiteSpace: 'nowrap' }}>
            写于 {model.createdAtText}
          </span>
        )}
      </header>

      {empty ? (
        <>
          <p data-receipt-empty="true" style={{ margin: 0, fontSize: 12.5, fontWeight: 650, lineHeight: 1.45, color: SW.ink }}>{RECEIPT_EMPTY_HINT}</p>
          <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.55, color: SW.muted, wordBreak: 'break-word' }}>{RECEIPT_EMPTY_NOTE}</p>
        </>
      ) : (
        <>
          {model.summary === null ? null : (
            <p data-receipt-summary="true" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: SW.ink, fontWeight: 600, wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
              {model.summary}
            </p>
          )}

          <div data-receipt-coverage="true" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div
              role="img"
              aria-label={`验收覆盖 ${model.covered}/${model.total}：${model.coverageLegend}`}
              data-receipt-segments="true"
              style={{ display: 'flex', gap: 2, height: 8, width: '100%', minWidth: 0, borderRadius: 999, overflow: 'hidden', background: SW.card3 }}
            >
              {model.items.map((item) => (
                <span
                  key={item.index}
                  data-receipt-segment={item.status}
                  data-receipt-segment-index={item.index}
                  title={`${item.glyph} ${item.statusText}：${item.criterion}`}
                  style={{ display: 'block', flex: '1 1 0', minWidth: 2, height: '100%', background: ITEM_TONES[item.status].fill }}
                />
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 8px', minWidth: 0, fontSize: 11, lineHeight: 1.45, color: SW.muted }}>
              <span data-receipt-legend="true">{model.coverageLegend}</span>
              <span aria-hidden="true" style={{ color: SW.faint }}>·</span>
              <span data-receipt-cover-percent="true">覆盖 {model.covered}/{model.total}（{model.coveredPercent === null ? '—' : `${model.coveredPercent}%`}）</span>
              <span aria-hidden="true" style={{ color: SW.faint }}>·</span>
              <span>「覆盖」≠「通过」</span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, minWidth: 0, alignItems: 'start' }}>
            <div data-receipt-col="items" style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 650, letterSpacing: '.06em', color: SW.muted }}>验收项（{model.total}）</span>
              <ol aria-label="验收项列表" data-receipt-items="true" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                {model.items.map((item) => <ReceiptItemRow key={item.index} item={item} />)}
              </ol>
            </div>
            <div data-receipt-col="verification" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <div
                data-receipt-verification="true"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 3,
                  minWidth: 0,
                  padding: '8px 9px',
                  borderRadius: 11,
                  border: `1px solid color-mix(in srgb, var(--sw-violet, #7c3aed) 30%, var(--sw-line, rgba(20,28,51,.11)))`,
                  background: SW.card2,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 650, letterSpacing: '.06em', color: SW.muted }}>独立验证</span>
                <span data-receipt-verification-text="true" style={{ fontSize: 12, lineHeight: 1.5, color: model.hasVerification ? SW.ink : SW.muted, fontWeight: model.hasVerification ? 600 : 400, wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                  {model.verificationText}
                </span>
                <span style={{ fontSize: 11, lineHeight: 1.5, color: SW.muted, wordBreak: 'break-word' }}>
                  {model.hasVerification ? '以子代理回执为准；待复核 ≠ 通过。' : '未填写独立验证：不推断通过。'}
                </span>
              </div>
              <div
                data-receipt-gaps="true"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                  minWidth: 0,
                  padding: '8px 9px',
                  borderRadius: 11,
                  border: `1px ${model.gaps.length > 0 ? 'solid color-mix(in srgb, var(--sw-amber, #9a6700) 34%, var(--sw-line, rgba(20,28,51,.11)))' : 'solid ' + SW.line}`,
                  background: model.gaps.length > 0 ? SW.amberSoft : SW.card2,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 650, letterSpacing: '.06em', color: model.gaps.length > 0 ? SW.amberInk : SW.muted }}>未验证项（{model.gaps.length}）</span>
                {model.gaps.length === 0 ? (
                  <span style={{ fontSize: 11.5, lineHeight: 1.5, color: SW.muted }}>主理人未列出未验证项；不代表全部已验证。</span>
                ) : (
                  <ol aria-label="未验证项列表" data-receipt-gap-list="true" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                    {model.gaps.map((gap, index) => (
                      <li key={`${index}-${gap}`} style={{ display: 'flex', gap: 5, minWidth: 0, fontSize: 11.5, lineHeight: 1.5, color: SW.ink }}>
                        <span aria-hidden="true" style={{ flexShrink: 0, fontFamily: mono.fontFamily, fontSize: 11, fontWeight: 700, color: SW.amberInk }}>{index + 1}.</span>
                        <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{gap}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 10px', minWidth: 0, fontSize: 11, lineHeight: 1.5, color: SW.muted, paddingTop: 6, borderTop: `1px solid ${SW.line}` }}>
            <span data-receipt-direction="true">方向：{model.directionText}</span>
            <span data-receipt-created-at={model.createdAtIso ?? ''}>写于：{model.createdAtText ?? '—'}</span>
            <span data-receipt-self-report="true" style={{ color: SW.violetInk, fontWeight: 600 }}>{RECEIPT_SELF_REPORT_BADGE}</span>
          </div>
        </>
      )}

      <p data-receipt-footnote="true" style={{ margin: 0, fontSize: 11, lineHeight: 1.55, color: SW.faint, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
        {RECEIPT_FOOTNOTE}
      </p>
    </section>
  )
}

function ReceiptItemRow({ item }: { item: ReceiptItemView }): ReactNode {
  const tone = ITEM_TONES[item.status]
  return (
    <li
      data-receipt-item="true"
      data-receipt-index={item.index}
      data-status={item.status}
      aria-label={item.ariaLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0,
        padding: '7px 9px',
        borderRadius: 11,
        border: `1px solid ${tone.border}`,
        borderLeft: `3px solid ${tone.fill}`,
        background: tone.soft,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '3px 7px', minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, fontSize: 11, fontWeight: 700, lineHeight: 1.5, color: tone.ink }}>
          <span aria-hidden="true" data-receipt-glyph={item.status} style={{ fontSize: 12, lineHeight: 1 }}>{item.glyph}</span>
          {item.statusText}
        </span>
        <span style={{ fontFamily: mono.fontFamily, fontSize: 11, fontWeight: 700, lineHeight: 1.5, color: SW.faint, flexShrink: 0 }}>AC-{item.index}</span>
        <span data-receipt-criterion="true" style={{ fontSize: 12.5, fontWeight: 650, lineHeight: 1.45, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{item.criterion}</span>
      </div>
      <span
        data-receipt-evidence="true"
        style={{ fontSize: 11.5, lineHeight: 1.55, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', minWidth: 0 }}
      >
        <span style={{ color: SW.ink, fontWeight: 600 }}>证据：</span>{item.evidence === '' ? '—（未提供证据）' : item.evidence}
      </span>
    </li>
  )
}

/** Compact receipt row for the floating session card (segments + status text). */
export function ReceiptMiniRow({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = receiptModelOf(snapshot)
  if (model.state === 'legacy') return null
  const tone = OVERALL_TONE[model.overall]
  if (model.state === 'empty') {
    return (
      <div
        data-chart="receipt-mini"
        data-receipt-mini="true"
        data-receipt-state="empty"
        data-receipt-status="none"
        aria-label={`交付回执：${RECEIPT_EMPTY_HINT}（不显示覆盖进度，不按 0 计）`}
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 8px', minWidth: 0, padding: '4px 8px', borderRadius: 8, border: `1px dashed ${SW.lineStrong}`, background: SW.card2, fontSize: 11, lineHeight: 1.5, color: SW.muted, boxSizing: 'border-box' }}
      >
        <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, border: `1.5px dashed ${SW.muted}`, flexShrink: 0, boxSizing: 'border-box' }} />
        <span style={{ color: SW.ink, fontWeight: 600 }}>回执 尚未生成</span>
        <span style={{ color: SW.faint }}>· 主理人自报 + 证据，非自动验收</span>
      </div>
    )
  }
  return (
    <div
      data-chart="receipt-mini"
      data-receipt-mini="true"
      data-receipt-state="present"
      data-receipt-status={model.overall}
      data-receipt-covered={model.covered}
      data-receipt-total={model.total}
      aria-label={`交付回执：${model.overallText}；${model.coverageLegend}；${RECEIPT_SELF_REPORT_BADGE}`}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '3px 8px',
        minWidth: 0,
        padding: '4px 8px',
        borderRadius: 8,
        border: `1px solid ${tone.border}`,
        background: `linear-gradient(90deg, ${tone.soft}, transparent 70%), ${SW.card2}`,
        fontSize: 11,
        lineHeight: 1.5,
        color: SW.muted,
        boxSizing: 'border-box',
      }}
    >
      <span aria-hidden="true" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: tone.ink, fontWeight: 700, flexShrink: 0 }}>
        <span style={{ fontSize: 12, lineHeight: 1 }}>{overallGlyph(model.overall)}</span>
        回执 {model.overallText}
      </span>
      <span
        role="img"
        aria-label={`回执覆盖 ${model.covered}/${model.total}：${model.coverageLegend}`}
        data-receipt-mini-segments="true"
        style={{ display: 'inline-flex', flex: '1 1 60px', gap: 2, height: 6, minWidth: 40, maxWidth: 120, borderRadius: 999, overflow: 'hidden', background: SW.card3 }}
      >
        {model.items.map((item) => (
          <span key={item.index} data-receipt-mini-segment={item.status} style={{ display: 'block', flex: '1 1 0', minWidth: 1, height: '100%', background: ITEM_TONES[item.status].fill }} />
        ))}
      </span>
      <span style={{ color: SW.faint, flexShrink: 0 }}>非自动验收</span>
    </div>
  )
}
