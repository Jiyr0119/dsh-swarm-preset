/**
 * Quiet Precision delivery receipt card (v0.10).
 *
 * Renders only for a Host that knows the `receipt` field:
 * - object → self-contained section (16/600 title, overall state, neutral self-report
 *   badge, written time) + ledger sheet (coverage bar + legend + one `覆盖 ≠ 通过`,
 *   summary, 2-column acceptance grid, independent verification / unverified items,
 *   direction, consolidated footnote);
 * - `null` → honest empty state ("尚未写交付回执", no 0/0 coverage);
 * - `undefined` (old Host) → nothing at all.
 *
 * Three-state redundancy everywhere: SVG glyph (filled ink circle / amber half circle /
 * red hollow circle) + text (已覆盖 / 部分覆盖 / 未覆盖) + colour (covered = ink, never
 * green; green means running only). The self-report badge is visible exactly once and
 * "覆盖" never reads as "通过".
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/ReceiptCard
 */
import type { ReactNode } from 'react'
import type { FormationSnapshot, ReceiptStatus } from '../../shared'
import { MONO_STYLE, TYPE } from '../typography'
import { RADIUS, SHEET_SURFACE, SW } from './theme'
import {
  RECEIPT_EMPTY_HINT,
  RECEIPT_SELF_REPORT_BADGE,
  receiptModelOf,
  type ReceiptItemView,
  type ReceiptOverall,
} from './receiptModel'

interface ItemTone {
  /** Status text colour (AA on sheet/card). */
  readonly ink: string
  /** 2px left bar and glyph fill. */
  readonly bar: string
}

/** Covered = ink (never green), partial = amber, uncovered = red. */
const ITEM_TONE: Record<ReceiptStatus, ItemTone> = {
  covered: { ink: SW.ink, bar: SW.ink },
  partial: { ink: SW.amberInk, bar: SW.amber },
  uncovered: { ink: SW.redInk, bar: SW.red },
}

const OVERALL_TONE: Record<ReceiptOverall, ItemTone> = {
  covered: ITEM_TONE.covered,
  partial: ITEM_TONE.partial,
  uncovered: ITEM_TONE.uncovered,
  none: { ink: SW.muted, bar: SW.muted },
}

const EMPTY_NOTE = '主理人可在收尾时调用 swarm_receipt 汇总验收证据；尚未写回执时不显示覆盖进度（不按 0 计）。'
const RECEIPT_FOOTNOTE_QP = '独立验证以子代理回执为准；「待复核」≠「通过」，未验证项不推断通过。'

interface ReceiptGlyphProps {
  readonly status: ReceiptStatus | ReceiptOverall
  readonly tone: string
  readonly role: 'overall' | 'item' | 'legend' | 'mini'
}

/** Three-state SVG glyph: filled circle (covered) / half circle (partial) / hollow (uncovered). */
function ReceiptGlyph({ status, tone, role }: ReceiptGlyphProps): ReactNode {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
      data-receipt-glyph={status}
      data-receipt-glyph-role={role}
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

export interface ReceiptCardProps {
  readonly snapshot: FormationSnapshot
}

/**
 * Full sidebar delivery-receipt section. Returns null on old Hosts (no `receipt` field).
 * Self-contained section + header; FormationPanel renders it as-is.
 */
export function ReceiptCard({ snapshot }: ReceiptCardProps): ReactNode {
  const model = receiptModelOf(snapshot)
  if (model.state === 'legacy') return null
  const empty = model.state === 'empty'
  const overallTone = OVERALL_TONE[model.overall]
  const hasItems = model.total > 0
  return (
    <section
      data-swarm-v09="receipt"
      data-chart="receipt"
      data-receipt-state={model.state}
      data-receipt-status={model.overall}
      aria-label="交付回执"
      style={{ display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}
    >
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '5px 9px', minWidth: 0 }}>
        <h2 style={{ margin: 0, ...TYPE.section, color: SW.ink }}>交付回执</h2>
        <span
          data-receipt-pill="true"
          data-receipt-overall={model.overall}
          aria-label={`回执状态：${model.overallText}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            flexShrink: 0,
            ...TYPE.name,
            color: overallTone.ink,
            whiteSpace: 'nowrap',
          }}
        >
          <ReceiptGlyph status={model.overall} tone={overallTone.bar} role="overall" />
          {model.overallText}
        </span>
        <span
          data-receipt-badge="true"
          data-receipt-self-report="true"
          title="回执是主理人自报并附证据，不是自动验收或平台门禁结论"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            maxWidth: '100%',
            minHeight: 22,
            padding: '1px 7px',
            borderRadius: RADIUS.tag,
            border: `1px solid ${SW.line}`,
            background: SW.card,
            color: SW.muted,
            ...TYPE.labelMedium,
            wordBreak: 'break-word',
            minWidth: 0,
            boxSizing: 'border-box',
          }}
        >{RECEIPT_SELF_REPORT_BADGE}</span>
        {model.createdAtText === null ? null : (
          <span
            data-receipt-time="true"
            data-receipt-created-at={model.createdAtIso ?? ''}
            style={{ marginLeft: 'auto', ...TYPE.metaTight, color: SW.faint, whiteSpace: 'nowrap' }}
          >写于 {model.createdAtText}</span>
        )}
      </header>

      <div data-receipt-sheet="true" style={{ ...SHEET_SURFACE, padding: '11px 16px 10px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {empty ? (
          <>
            <p data-receipt-empty="true" style={{ margin: 0, ...TYPE.bodyStrong, color: SW.ink }}>{RECEIPT_EMPTY_HINT}</p>
            <p style={{ margin: '4px 0 0', ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
              {EMPTY_NOTE}
            </p>
          </>
        ) : (
          <>
            {model.summary === null ? null : (
              <p
                data-receipt-summary="true"
                style={{
                  margin: 0,
                  ...TYPE.body,
                  color: SW.ink,
                  wordBreak: 'break-word',
                  overflowWrap: 'anywhere',
                  whiteSpace: 'pre-wrap',
                }}
              >{model.summary}</p>
            )}

            {hasItems ? (
              <div
                data-receipt-coverage="true"
                style={{ display: 'flex', flexDirection: 'column', minWidth: 0, marginTop: model.summary === null ? 0 : 6 }}
              >
                <div
                  role="img"
                  aria-label={`验收覆盖 ${model.covered}/${model.total}（${model.coveredPercent === null ? '—' : `${model.coveredPercent}%`}）：${model.coverageLegend}`}
                  data-receipt-segments="true"
                  data-receipt-cover-percent={model.coveredPercent === null ? '—' : `${model.coveredPercent}%`}
                  style={{ display: 'flex', gap: 3, width: '100%', minWidth: 0 }}
                >
                  {model.items.map((item) => (
                    <span
                      key={item.index}
                      data-receipt-segment={item.status}
                      data-receipt-segment-index={item.index}
                      title={`${item.statusText}：${item.criterion}`}
                      style={{
                        display: 'block',
                        flex: '1 1 0',
                        minWidth: 2,
                        height: 6,
                        borderRadius: 2,
                        background: ITEM_TONE[item.status].bar,
                      }}
                    />
                  ))}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '3px 13px',
                    marginTop: 6,
                    minWidth: 0,
                  }}
                >
                  <span data-receipt-legend="true" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: '3px 13px', minWidth: 0 }}>
                    {(['covered', 'partial', 'uncovered'] as const).map((status) => (
                      <span
                        key={status}
                        data-receipt-legend-item={status}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, ...TYPE.labelMedium, color: ITEM_TONE[status].ink }}
                      >
                        <ReceiptGlyph status={status} tone={ITEM_TONE[status].bar} role="legend" />
                        {status === 'covered' ? '已覆盖' : status === 'partial' ? '部分覆盖' : '未覆盖'} {model[status]}
                      </span>
                    ))}
                  </span>
                  <span data-receipt-cover-eq="true" style={{ marginLeft: 'auto', ...TYPE.field, color: SW.ink }}>
                    「覆盖」≠「通过」
                  </span>
                </div>
              </div>
            ) : (
              <p data-receipt-no-items="true" style={{ margin: 0, ...TYPE.body, color: SW.muted }}>
                回执未列出验收项；覆盖进度不显示（不按 0 计）。
              </p>
            )}

            {hasItems ? (
              <ol
                aria-label="验收项列表"
                data-receipt-items="true"
                style={{
                  listStyle: 'none',
                  margin: '7px 0 0',
                  padding: 0,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                  columnGap: 22,
                  rowGap: 0,
                  minWidth: 0,
                }}
              >
                {model.items.map((item) => <ReceiptItemRow key={item.index} item={item} />)}
              </ol>
            ) : null}

            <div
              data-receipt-verify-band="true"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
                gap: '8px 22px',
                marginTop: 7,
                paddingTop: 6,
                borderTop: `1px solid ${SW.line}`,
                minWidth: 0,
                alignItems: 'start',
              }}
            >
              <div data-receipt-verification="true" style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                <span data-receipt-verification-title="true" style={{ ...TYPE.field, color: SW.ink }}>独立验证</span>
                <span
                  data-receipt-verification-text="true"
                  style={{
                    ...TYPE.meta,
                    color: model.hasVerification ? SW.ink : SW.muted,
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere',
                    whiteSpace: 'pre-wrap',
                  }}
                >{model.verificationText}</span>
                {model.hasVerification ? null : (
                  <span style={{ ...TYPE.metaTight, color: SW.muted }}>未填写独立验证：不推断通过。</span>
                )}
              </div>

              <div data-receipt-gaps="true" style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                <span
                  data-receipt-gaps-title="true"
                  style={{ ...TYPE.field, color: model.gaps.length > 0 ? SW.amberInk : SW.muted }}
                >未验证项（{model.gaps.length}）</span>
                {model.gaps.length === 0 ? (
                  <span style={{ ...TYPE.metaTight, color: SW.muted }}>主理人未列出未验证项；不代表全部已验证。</span>
                ) : (
                  <ol
                    aria-label="未验证项列表"
                    data-receipt-gap-list="true"
                    style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
                  >
                    {model.gaps.map((gap, index) => (
                      <li
                        key={`${index}-${gap}`}
                        data-receipt-gap-item="true"
                        style={{ display: 'flex', gap: 5, minWidth: 0, ...TYPE.meta, color: SW.ink }}
                      >
                        <span aria-hidden="true" style={{ flexShrink: 0, ...TYPE.field, ...MONO_STYLE, color: SW.amberInk }}>{index + 1}.</span>
                        <span style={{ wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}>{gap}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

          </>
        )}

        <p
          data-receipt-footnote="true"
          style={{
            margin: '5px 0 0',
            paddingTop: 5,
            borderTop: `1px solid ${SW.line}`,
            ...TYPE.meta,
            color: SW.faint,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}
        >
          {empty ? null : (
            <>
              <span data-receipt-direction="true">方向：{model.directionText}</span>
              <span aria-hidden="true"> · </span>
            </>
          )}
          {RECEIPT_FOOTNOTE_QP}
        </p>
      </div>
    </section>
  )
}

function ReceiptItemRow({ item }: { item: ReceiptItemView }): ReactNode {
  const tone = ITEM_TONE[item.status]
  return (
    <li
      data-receipt-item="true"
      data-receipt-index={item.index}
      data-status={item.status}
      aria-label={item.ariaLabel}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        minWidth: 0,
        padding: '5px 0 5px 9px',
        borderTop: `1px solid ${SW.line}`,
        borderLeft: `2px solid ${tone.bar}`,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 7px', minWidth: 0 }}>
        <span
          data-receipt-state-text="true"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, ...TYPE.label, color: tone.ink }}
        >
          <ReceiptGlyph status={item.status} tone={tone.bar} role="item" />
          {item.statusText}
        </span>
        <span data-receipt-ac-id="true" style={{ flexShrink: 0, ...TYPE.field, ...MONO_STYLE, color: SW.faint }}>AC-{item.index}</span>
        <span
          data-receipt-criterion="true"
          style={{ ...TYPE.bodyStrong, color: SW.ink, wordBreak: 'break-word', overflowWrap: 'anywhere', minWidth: 0 }}
        >{item.criterion}</span>
      </div>
      <span
        data-receipt-evidence="true"
        style={{ ...TYPE.body, color: SW.muted, wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', minWidth: 0 }}
      >
        <span style={{ ...TYPE.bodyStrong, color: SW.ink }}>证据：</span>{item.evidence === '' ? '—（未提供证据）' : item.evidence}
      </span>
    </li>
  )
}

/** Compact receipt row for the floating session card: tone glyph + state + segments. */
export function ReceiptMiniRow({ snapshot }: { snapshot: FormationSnapshot }): ReactNode {
  const model = receiptModelOf(snapshot)
  if (model.state === 'legacy') return null
  if (model.state === 'empty') {
    return (
      <div
        data-chart="receipt-mini"
        data-receipt-mini="true"
        data-receipt-state="empty"
        data-receipt-status="none"
        aria-label={`交付回执：${RECEIPT_EMPTY_HINT}（不显示覆盖进度，不按 0 计）；${RECEIPT_SELF_REPORT_BADGE}`}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '3px 8px',
          minWidth: 0,
          ...TYPE.bodyTight,
          color: SW.muted,
          boxSizing: 'border-box',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, ...TYPE.name, color: SW.ink }}>
          <ReceiptGlyph status="none" tone={SW.muted} role="mini" />
          回执 尚未生成
        </span>
      </div>
    )
  }
  const overallTone = OVERALL_TONE[model.overall]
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
        ...TYPE.bodyTight,
        color: SW.muted,
        boxSizing: 'border-box',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0, ...TYPE.name, color: overallTone.ink }}>
        <ReceiptGlyph status={model.overall} tone={overallTone.bar} role="mini" />
        回执 {model.overallText}
      </span>
      {model.total > 0 ? (
        <span
          role="img"
          aria-label={`回执覆盖 ${model.covered}/${model.total}：${model.coverageLegend}`}
          data-receipt-mini-segments="true"
          style={{
            display: 'inline-flex',
            flex: '1 1 60px',
            gap: 2,
            height: 6,
            minWidth: 40,
            maxWidth: 120,
            borderRadius: 2,
            overflow: 'hidden',
            background: SW.track,
          }}
        >
          {model.items.map((item) => (
            <span
              key={item.index}
              data-receipt-mini-segment={item.status}
              style={{ display: 'block', flex: '1 1 0', minWidth: 1, height: '100%', background: ITEM_TONE[item.status].bar }}
            />
          ))}
        </span>
      ) : null}
    </div>
  )
}
