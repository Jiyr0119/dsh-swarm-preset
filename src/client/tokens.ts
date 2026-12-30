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
  faint: 'var(--dsw-alias-label-tertiary, #8c959f)',
  line: 'var(--dsw-alias-border-l1, rgba(127,127,127,.18))',
  lineStrong: 'var(--dsw-alias-border-l2, rgba(127,127,127,.28))',
  surface: 'var(--dsw-alias-card-fill, #f6f8fa)',
  surfaceHover: 'var(--dsw-alias-card-fill-hover, #eef1f5)',
  raised: 'var(--dsw-alias-bg-layer-3, #ffffff)',
  accent: 'var(--dsw-alias-button-info-fill, #4176e6)',
  onAccent: 'var(--dsw-alias-label-on-color, #ffffff)',
  green: 'var(--dsw-alias-state-success-primary, #2da44e)',
  amber: 'var(--dsw-alias-state-warn-primary, #bf8700)',
  red: 'var(--dsw-alias-state-error-primary, #cf222e)',
} as const

export const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

/** Metrics floor for every chart label (matches the panel's meta typography floor). */
export const MIN_FONT_SIZE = 11
