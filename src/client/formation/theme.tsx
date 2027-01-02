/**
 * Quiet Precision design tokens, shared stylesheet and reduced-motion fallback (v0.10).
 *
 * The surface follows the host light/dark theme. Accent and semantic colours are
 * derived from the host aliases by mixing toward the primary label, so small text keeps
 * AA contrast on both themes. There are no gradients, glows, keyframes or perpetual
 * animations; green means "running" only, and receipt "covered" uses ink.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/theme
 */
import type { CSSProperties, ReactNode } from 'react'

/** Radius scale: tags 5, cards/buttons 8, sheets 12, the floating card 14. */
export const RADIUS = { tag: 5, card: 8, sheet: 12, float: 14 } as const

const FLOAT_SHADOW_VALUE =
  '0 22px 46px -34px rgba(15,17,21,.38), 0 2px 6px -2px rgba(15,17,21,.08)'

/** The only shadow in the product UI, reserved for the floating session card. */
export const SHADOW_FLOAT = `var(--sw-shadow-float, ${FLOAT_SHADOW_VALUE})`

/**
 * Theme-bound semantic colours.
 *
 * - `ink` / `muted` / `faint`: text hierarchy.
 * - `accent` is a fill (buttons, bars, the 56px baseline); `accentInk` is the matching
 *   text/outline colour.
 * - `green` = running only; `amber` = partial / awaiting independent review;
 *   `red` = uncovered / unverified. `covered` uses ink, never green.
 */
export const SW = {
  bg: 'var(--sw-bg, #ffffff)',
  sheet: 'var(--sw-sheet, #fafafa)',
  card: 'var(--sw-card, #ffffff)',
  card2: 'var(--sw-card-2, #f1f2f3)',
  card3: 'var(--sw-card-3, #e7e8ea)',
  ink: 'var(--sw-ink, #0f1115)',
  muted: 'var(--sw-muted, #61666b)',
  faint: 'var(--sw-faint, #525d72)',
  line: 'var(--sw-line, rgba(15,17,21,.10))',
  lineStrong: 'var(--sw-line-strong, rgba(15,17,21,.18))',
  track: 'var(--sw-track, rgba(15,17,21,.08))',
  accent: 'var(--sw-accent, #355eb4)',
  accentInk: 'var(--sw-accent-ink, #2d4e92)',
  accentSoft: 'var(--sw-accent-soft, color-mix(in srgb, var(--sw-accent, #355eb4) 10%, transparent))',
  /* The accent fill flips with the host theme (dark blue on light, light blue on
     dark), so the safe button label is the host background: white on light, dark on
     dark. This keeps "打开编队" ≥4.5:1 in both themes. */
  onAccent: 'var(--sw-on-accent, var(--sw-bg, #ffffff))',
  green: 'var(--sw-green, #19743d)',
  greenInk: 'var(--sw-green-ink, #19743d)',
  greenSoft: 'var(--sw-green-soft, color-mix(in srgb, var(--sw-green, #19743d) 10%, transparent))',
  amber: 'var(--sw-amber, #8e5f10)',
  amberInk: 'var(--sw-amber-ink, #8e5f10)',
  amberSoft: 'var(--sw-amber-soft, color-mix(in srgb, var(--sw-amber, #8e5f10) 12%, transparent))',
  red: 'var(--sw-red, #a13234)',
  redInk: 'var(--sw-red-ink, #8a2f31)',
  redSoft: 'var(--sw-red-soft, color-mix(in srgb, var(--sw-red, #a13234) 10%, transparent))',
  edge: 'var(--sw-edge, color-mix(in srgb, var(--sw-muted, #61666b) 45%, transparent))',
  edgeStrong: 'var(--sw-edge-strong, color-mix(in srgb, var(--sw-muted, #61666b) 70%, transparent))',
} as const

/** Internal white card: flat fill, 1px border, no shadow. */
export const CARD_SURFACE: CSSProperties = {
  background: SW.card,
  border: `1px solid ${SW.line}`,
  borderRadius: RADIUS.card,
  boxSizing: 'border-box',
  minWidth: 0,
}

/** Secondary ledger sheet (the network / cost / receipt grouping surface). */
export const SHEET_SURFACE: CSSProperties = {
  background: SW.sheet,
  border: `1px solid ${SW.line}`,
  borderRadius: RADIUS.sheet,
  boxSizing: 'border-box',
  minWidth: 0,
}

/** Focus ring for buttons inside the panel; the CSS :focus-visible rule owns the outline. */
export const focusRing: CSSProperties = {
  outline: 'none',
}

/**
 * Static CSS: tokens, focus-visible, quiet hover transitions and the reduced-motion
 * fallback. Never interpolate dynamic data here — the text stays identical across polls.
 */
export const SWARM_STYLE_CSS = `
[data-swarm-v09-root] {
  --sw-bg: var(--dsw-alias-bg-layer-1, #ffffff);
  --sw-sheet: var(--dsw-alias-card-fill, #fafafa);
  --sw-card: var(--dsw-alias-bg-layer-3, #ffffff);
  --sw-ink: var(--dsw-alias-label-primary, #0f1115);
  --sw-muted: var(--dsw-alias-label-secondary, #61666b);
  --sw-faint: color-mix(in srgb, var(--dsw-alias-label-secondary, #61666b) 78%, var(--dsw-alias-label-tertiary, #81858c) 22%);
  --sw-line: var(--dsw-alias-border-l1, rgba(15,17,21,.10));
  --sw-line-strong: var(--dsw-alias-border-l2, rgba(15,17,21,.18));
  --sw-card-2: color-mix(in srgb, var(--dsw-alias-card-fill, #fafafa) 94%, var(--sw-ink) 6%);
  --sw-card-3: color-mix(in srgb, var(--dsw-alias-card-fill, #fafafa) 86%, var(--sw-ink) 14%);
  --sw-track: color-mix(in srgb, var(--sw-ink) 8%, transparent);
  --sw-info: var(--dsw-alias-button-info-fill, #2f5ecb);
  --sw-accent: color-mix(in srgb, var(--sw-info) 76%, var(--sw-ink));
  --sw-accent-ink: color-mix(in srgb, var(--sw-info) 60%, var(--sw-ink));
  --sw-accent-soft: color-mix(in srgb, var(--sw-accent) 10%, transparent);
  --sw-on-accent: var(--sw-bg);
  --sw-success: var(--dsw-alias-state-success-primary, #16a34a);
  --sw-warn: var(--dsw-alias-state-warn-primary, #9a6700);
  --sw-error: var(--dsw-alias-state-error-primary, #cf222e);
  --sw-green: color-mix(in srgb, var(--sw-success) 55%, var(--sw-ink));
  --sw-green-ink: var(--sw-green);
  --sw-green-soft: color-mix(in srgb, var(--sw-green) 10%, transparent);
  --sw-amber: color-mix(in srgb, var(--sw-warn) 66%, var(--sw-ink));
  --sw-amber-ink: color-mix(in srgb, var(--sw-warn) 55%, var(--sw-ink));
  --sw-amber-soft: color-mix(in srgb, var(--sw-amber) 12%, transparent);
  --sw-red: color-mix(in srgb, var(--sw-error) 72%, var(--sw-ink));
  --sw-red-ink: color-mix(in srgb, var(--sw-error) 65%, var(--sw-ink));
  --sw-red-soft: color-mix(in srgb, var(--sw-red) 10%, transparent);
  --sw-focus: var(--sw-accent-ink);
  --sw-edge: color-mix(in srgb, var(--sw-muted) 45%, transparent);
  --sw-edge-strong: color-mix(in srgb, var(--sw-muted) 70%, transparent);
  --sw-shadow-float: ${FLOAT_SHADOW_VALUE};
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  color: var(--sw-ink);
}
[data-swarm-v09-root] button:focus-visible,
[data-swarm-v09-root] summary:focus-visible,
[data-swarm-v09-root] a:focus-visible {
  outline: 2px solid var(--sw-focus);
  outline-offset: 2px;
}
.sw-hover-card { transition: border-color 120ms ease, background-color 120ms ease; }
.sw-hover-card:hover { border-color: color-mix(in srgb, var(--sw-accent-ink) 36%, var(--sw-line)); }
.sw-fold-btn { transition: border-color 120ms ease, background-color 120ms ease, color 120ms ease; }
.sw-fold-btn:hover {
  border-color: color-mix(in srgb, var(--sw-accent-ink) 36%, var(--sw-line-strong));
  background: var(--sw-card-2);
}
[data-chart="mini-formation"] { container-type: inline-size; }
[data-swarm-v09-root][data-variant="aside"] { container-type: inline-size; }
@media (prefers-reduced-motion: reduce) {
  [data-swarm-v09-root] *,
  [data-swarm-v09-root] *::before,
  [data-swarm-v09-root] *::after {
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
}
`

/** The single injected style element (same content in every surface, never rebuilt). */
export function SwarmStyle(): ReactNode {
  return <style data-swarm-graph-style="true" data-swarm-style="v10">{SWARM_STYLE_CSS}</style>
}
