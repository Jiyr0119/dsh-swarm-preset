/**
 * Quiet Precision typography tokens (v0.10).
 *
 * Six sizes only — 12 / 13 / 14 / 16 / 20 / 28 — and three weights — 400 / 500 / 600.
 * Product text never goes below 12px, Chinese text carries no letter-spacing, and
 * numeric/mono styling is limited to ASCII identifiers and numbers. Every component
 * spreads one of the roles below instead of writing a raw `fontSize` / `fontWeight`.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/typography
 */
import type { CSSProperties } from 'react'

/** The only font sizes allowed in the product UI. */
export const TYPE_SIZES = [12, 13, 14, 16, 20, 28] as const

/** The only font weights allowed in the product UI. */
export const TYPE_WEIGHTS = [400, 500, 600] as const

/**
 * Semantic typography roles. Spread into a style object, then add a colour:
 * `style={{ ...TYPE.body, color: SW.muted }}`.
 */
export const TYPE = {
  /** The single 28px metric on a surface: total tokens. */
  kpiHero: { fontSize: 28, lineHeight: 1.15, fontWeight: 600 },
  /** Hero formation title, compact-card title and the 20px cost metrics. */
  display: { fontSize: 20, lineHeight: 1.3, fontWeight: 600 },
  /** Section and top-level card titles. */
  section: { fontSize: 16, lineHeight: 1.4, fontWeight: 600 },
  /** Stage / lane names, card titles, empty-state titles. */
  card: { fontSize: 14, lineHeight: 1.45, fontWeight: 600 },
  /** 14px small numbers: hero facts, member tokens, chart figures. */
  kpiSmall: { fontSize: 14, lineHeight: 1.4, fontWeight: 600 },
  /** Member, seat and lead names. */
  name: { fontSize: 13, lineHeight: 1.45, fontWeight: 600 },
  /** Chinese body copy: 13px / 21px. */
  body: { fontSize: 13, lineHeight: '21px', fontWeight: 400 },
  /** Compact single-line body text. */
  bodyTight: { fontSize: 13, lineHeight: 1.5, fontWeight: 400 },
  /** Emphasised inline body (acceptance criteria, compact direction name). */
  bodyStrong: { fontSize: 13, lineHeight: 1.5, fontWeight: 500 },
  /** Strong name/body hybrid used for criteria and compact labels. */
  nameTight: { fontSize: 13, lineHeight: 1.45, fontWeight: 600 },
  /** Strong labels, status text and badges. */
  label: { fontSize: 12, lineHeight: 1.5, fontWeight: 600 },
  /** Secondary chips and tags. */
  labelMedium: { fontSize: 12, lineHeight: 1.5, fontWeight: 500 },
  /** Field names, table headers and compact numeric details. */
  field: { fontSize: 12, lineHeight: 1.5, fontWeight: 500 },
  /** Footnotes, scope notes and multi-line captions. */
  meta: { fontSize: 12, lineHeight: 1.6, fontWeight: 400 },
  /** Times, legends, model paths and one-line captions. */
  metaTight: { fontSize: 12, lineHeight: 1.5, fontWeight: 400 },
  /** Primary buttons. */
  button: { fontSize: 13, lineHeight: 1.4, fontWeight: 600 },
  /** Secondary buttons / fold controls. */
  buttonSmall: { fontSize: 12, lineHeight: 1.5, fontWeight: 600 },
  /** Single glyphs and in-place numbers without descenders. */
  glyph: { fontSize: 12, lineHeight: 1, fontWeight: 400 },
} as const satisfies Record<string, CSSProperties>

export type TypeRole = keyof typeof TYPE

/** Smallest font size allowed in the product UI (11px is retired). */
export const MIN_FONT_SIZE = 12

/**
 * Host code stack with CJK fallbacks; never ends in a bare `monospace` tail.
 * The host's `--ds-font-family-code` wins whenever it is present.
 */
export const FONT_MONO =
  "var(--ds-font-family-code, 'SF Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'PingFang SC', 'Microsoft YaHei')"

/** Monospace + tabular numerals for ASCII IDs, counts, tokens, times and axes. */
export const MONO_STYLE: CSSProperties = {
  fontFamily: FONT_MONO,
  fontVariantNumeric: 'tabular-nums',
}
