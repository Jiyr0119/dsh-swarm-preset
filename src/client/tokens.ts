/**
 * Theme tokens shared by the formation charts.
 *
 * The keys mirror the DSH semantic theme tokens (with light-theme fallbacks) so the
 * charts follow the host shell; nothing here depends on React or the DOM.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/tokens
 */

/** DSH semantic theme tokens (fallbacks cover a shell without the host theme). */
export const COLORS = {
  text: 'var(--dsw-alias-label-primary, #1f2328)',
  muted: 'var(--dsw-alias-label-secondary, #57606a)',
  // Fallbacks are AA on white/surface: faint #656d76 ≈ 5.3:1, muted #57606a ≈ 6.1:1.
  faint: 'var(--dsw-alias-label-tertiary, #656d76)',
  line: 'var(--dsw-alias-border-l1, rgba(127,127,127,.18))',
  lineStrong: 'var(--dsw-alias-border-l2, rgba(127,127,127,.28))',
  surface: 'var(--dsw-alias-card-fill, #f6f8fa)',
  surfaceHover: 'var(--dsw-alias-card-fill-hover, #eef1f5)',
  raised: 'var(--dsw-alias-bg-layer-3, #ffffff)',
  accent: 'var(--dsw-alias-button-info-fill, #2f5ecb)',
  onAccent: 'var(--dsw-alias-label-on-color, #ffffff)',
  green: 'var(--dsw-alias-state-success-primary, #1a7f37)',
  amber: 'var(--dsw-alias-state-warn-primary, #9a6700)',
  red: 'var(--dsw-alias-state-error-primary, #cf222e)',
  // Text-only variants: 55% semantic hue + 45% primary label. Host themes may override
  // the fill tokens with light colors (green #22c55e, amber #f59e0b, accent #4176e6,
  // tertiary #81858c) that fail 4.5:1 as small text; mixing toward the label color
  // darkens on light themes (≈4.8–7.4:1) and lightens on dark themes (≥8.7:1) while
  // keeping the same hue. Use these for `color`/`fill` text; keep COLORS.* for
  // fills, borders, dots, bars and strokes.
  textGreen: 'color-mix(in srgb, var(--dsw-alias-state-success-primary, #1a7f37) 55%, var(--dsw-alias-label-primary, #1f2328))',
  textAmber: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary, #9a6700) 55%, var(--dsw-alias-label-primary, #1f2328))',
  textAccent: 'color-mix(in srgb, var(--dsw-alias-button-info-fill, #2f5ecb) 55%, var(--dsw-alias-label-primary, #1f2328))',
  textRed: 'color-mix(in srgb, var(--dsw-alias-state-error-primary, #cf222e) 58%, var(--dsw-alias-label-primary, #1f2328))',
  textTeal: 'color-mix(in srgb, var(--sw-teal, #0d9488) 58%, var(--sw-ink, #1f2328))',
  textViolet: 'color-mix(in srgb, var(--sw-violet, #7c3aed) 50%, var(--sw-ink, #1f2328))',
  textFaint: 'color-mix(in srgb, var(--dsw-alias-label-tertiary, #656d76) 55%, var(--dsw-alias-label-primary, #1f2328))',
} as const

export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

/** Metrics floor for every chart label (matches the panel's meta typography floor). */
export const MIN_FONT_SIZE = 11
