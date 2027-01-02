/**
 * Theme tokens shared by the formation charts.
 *
 * The keys mirror the DSH semantic theme tokens (with light-theme fallbacks) so the
 * charts follow the host shell; nothing here depends on React or the DOM. Typography
 * lives in `typography.ts`; `MONO` and `MIN_FONT_SIZE` are re-exported there for the
 * chart modules.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/tokens
 */
import { FONT_MONO, MIN_FONT_SIZE } from './typography'

export { FONT_MONO as MONO, MIN_FONT_SIZE }

/**
 * DSH semantic theme tokens (fallbacks cover a shell without the host theme).
 *
 * Fills use the semantic/token colours; text uses the *text* variants below, mixed
 * toward the primary label so small text keeps ≥4.5:1 on real light and dark hosts.
 * Green means running only; amber is partial/awaiting review; red is uncovered/error.
 */
export const COLORS = {
  text: 'var(--dsw-alias-label-primary, #0f1115)',
  muted: 'var(--dsw-alias-label-secondary, #61666b)',
  faint:
    'color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 78%, var(--dsw-alias-label-tertiary, #81858c) 22%)',
  line: 'var(--dsw-alias-border-l1, rgba(15,17,21,.10))',
  lineStrong: 'var(--dsw-alias-border-l2, rgba(15,17,21,.18))',
  surface: 'var(--dsw-alias-card-fill, #fafafa)',
  surfaceHover: 'var(--dsw-alias-card-fill-hover, #eef1f5)',
  raised: 'var(--dsw-alias-bg-layer-3, #ffffff)',
  accent:
    'color-mix(in srgb, var(--dsw-alias-button-info-fill, #2f5ecb) 76%, var(--dsw-alias-label-primary, #0f1115))',
  onAccent: 'var(--sw-bg, #ffffff)',
  green:
    'color-mix(in srgb, var(--dsw-alias-state-success-primary, #16a34a) 55%, var(--dsw-alias-label-primary, #0f1115))',
  amber:
    'color-mix(in srgb, var(--dsw-alias-state-warn-primary, #9a6700) 66%, var(--dsw-alias-label-primary, #0f1115))',
  red:
    'color-mix(in srgb, var(--dsw-alias-state-error-primary, #cf222e) 72%, var(--dsw-alias-label-primary, #0f1115))',
  textGreen:
    'color-mix(in srgb, var(--dsw-alias-state-success-primary, #16a34a) 55%, var(--dsw-alias-label-primary, #0f1115))',
  textAmber:
    'color-mix(in srgb, var(--dsw-alias-state-warn-primary, #9a6700) 55%, var(--dsw-alias-label-primary, #0f1115))',
  textAccent:
    'color-mix(in srgb, var(--dsw-alias-button-info-fill, #2f5ecb) 60%, var(--dsw-alias-label-primary, #0f1115))',
  textRed:
    'color-mix(in srgb, var(--dsw-alias-state-error-primary, #cf222e) 65%, var(--dsw-alias-label-primary, #0f1115))',
  textFaint:
    'color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 78%, var(--dsw-alias-label-tertiary, #81858c) 22%)',
} as const
