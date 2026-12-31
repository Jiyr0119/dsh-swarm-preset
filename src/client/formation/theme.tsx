/**
 * Aurora Command design tokens, shared keyframes and the single injected style sheet.
 *
 * `--sw-*` custom properties are declared on `[data-swarm-v09-root]` and bind the host's
 * DSH semantic tokens (same strategy as `tokens.ts`): the hero band is always deep-space
 * dark, while every regular card follows the host light/dark theme. Text is always a
 * solid colour — gradients only decorate fills, bars, borders and halos.
 *
 * Motion is limited to `transform` / `opacity` / `stroke-dashoffset`; the keyframes and
 * the reduced-motion switch live in one static string so polling never rebuilds the
 * style text and restarts a running animation.
 *
 * @module @jiyr0119/dsh-swarm-preset/client/formation/theme
 */
import type { CSSProperties, ReactNode } from 'react'

/** Fixed deep-space palette for the hero band and the mini hero header. */
export const HERO = {
  ink: '#f8fafc',
  muted: '#c9d6f2',
  faint: '#a8b8dc',
  line: 'rgba(255,255,255,.14)',
  chip: 'rgba(255,255,255,.08)',
  chipStrong: 'rgba(255,255,255,.15)',
  grad: 'linear-gradient(135deg, #070b1a 0%, #0c1431 46%, #141c44 74%, #0b1230 100%)',
  aurora: {
    cyan: '#22d3ee',
    indigo: '#818cf8',
    violet: '#c084fc',
    green: '#34d399',
    blue: '#60a5fa',
    amber: '#fbbf24',
    red: '#f87171',
  },
  /** Static aurora glow layers (no blur filter; max alpha .34). */
  auroraLayers: [
    'radial-gradient(42% 62% at 78% 6%, rgba(34,211,238,.34), transparent 66%)',
    'radial-gradient(36% 58% at 97% 44%, rgba(192,132,252,.30), transparent 68%)',
    'radial-gradient(46% 72% at 10% 92%, rgba(99,102,241,.32), transparent 70%)',
    'radial-gradient(28% 42% at 50% 0%, rgba(56,189,248,.22), transparent 70%)',
  ].join(', '),
  /** Top hairline: cyan → indigo → violet → transparent. */
  accentLine: 'linear-gradient(90deg, #22d3ee 0%, #818cf8 38%, #c084fc 72%, rgba(192,132,252,0) 100%)',
  shadow: '0 28px 64px -34px rgba(7,11,26,.8), inset 0 0 0 1px rgba(255,255,255,.06)',
} as const

/** Stage swimlane decorative colours (fill + a host-adaptive ink derived by color-mix). */
export const LANE_COLORS = [
  { fill: '#818cf8', ink: '#4338ca' },
  { fill: '#22d3ee', ink: '#0e6f85' },
  { fill: '#c084fc', ink: '#7e22ce' },
  { fill: '#60a5fa', ink: '#1d4ed8' },
] as const

export function laneColor(index: number): { fill: string; ink: string; soft: string } {
  const lane = LANE_COLORS[((index % LANE_COLORS.length) + LANE_COLORS.length) % LANE_COLORS.length] ?? LANE_COLORS[0]
  return {
    fill: lane.fill,
    ink: `color-mix(in srgb, ${lane.fill} 45%, var(--sw-ink, #141c33))`,
    soft: `color-mix(in srgb, ${lane.fill} 12%, transparent)`,
  }
}

/**
 * Theme-bound semantic colours used by the v0.9 components.
 *
 * `ink` values are solid/mixed text colours (AA on the host card); `fill` values are
 * for dots, bars, edges and halos only. The fallbacks mirror the light theme so a
 * standalone render (tests, no host tokens) still resolves.
 */
export const SW = {
  bg: 'var(--sw-bg, #eef1f8)',
  card: 'var(--sw-card, #ffffff)',
  card2: 'var(--sw-card-2, #f7f8fd)',
  card3: 'var(--sw-card-3, #eef1f9)',
  ink: 'var(--sw-ink, #141c33)',
  muted: 'var(--sw-muted, #45526b)',
  faint: 'var(--sw-faint, #5c6882)',
  line: 'var(--sw-line, rgba(20,28,51,.11))',
  lineStrong: 'var(--sw-line-strong, rgba(20,28,51,.22))',
  accent: 'var(--sw-accent, #2f5ecb)',
  accentInk: 'color-mix(in srgb, var(--sw-accent, #2f5ecb) 55%, var(--sw-ink, #141c33))',
  accentSoft: 'color-mix(in srgb, var(--sw-accent, #2f5ecb) 10%, transparent)',
  green: 'var(--sw-green, #16a34a)',
  greenInk: 'color-mix(in srgb, var(--sw-green, #16a34a) 50%, var(--sw-ink, #141c33))',
  greenSoft: 'color-mix(in srgb, var(--sw-green, #16a34a) 9%, transparent)',
  amber: 'var(--sw-amber, #9a6700)',
  amberInk: 'color-mix(in srgb, var(--sw-amber, #9a6700) 55%, var(--sw-ink, #141c33))',
  amberSoft: 'color-mix(in srgb, var(--sw-amber, #9a6700) 11%, transparent)',
  red: 'var(--sw-red, #cf222e)',
  redInk: 'color-mix(in srgb, var(--sw-red, #cf222e) 58%, var(--sw-ink, #141c33))',
  redSoft: 'color-mix(in srgb, var(--sw-red, #cf222e) 9%, transparent)',
  teal: '#0d9488',
  tealInk: 'color-mix(in srgb, #0d9488 58%, var(--sw-ink, #141c33))',
  tealSoft: 'color-mix(in srgb, #0d9488 10%, transparent)',
  violet: '#7c3aed',
  violetInk: 'color-mix(in srgb, #7c3aed 50%, var(--sw-ink, #141c33))',
  violetSoft: 'color-mix(in srgb, #7c3aed 10%, transparent)',
  ringTrack: 'var(--sw-ring-track, rgba(20,28,51,.10))',
  edge: 'var(--sw-edge, #a9b5cc)',
  edgeStrong: 'var(--sw-edge-strong, #7d8cab)',
} as const

/** Card / panel shadow tokens. */
export const CARD_SHADOW = 'var(--sw-shadow-card, 0 1px 2px rgba(13,21,45,.04), 0 14px 34px -26px rgba(24,35,80,.42))'
export const GLOW_SHADOW = 'var(--sw-shadow-glow, 0 0 0 1px color-mix(in srgb, var(--sw-green, #16a34a) 26%, transparent), 0 10px 26px -14px color-mix(in srgb, var(--sw-green, #16a34a) 38%, transparent))'

/** Inline style helper for the host-themed card surface (glass-like, no backdrop-filter). */
export const CARD_SURFACE: CSSProperties = {
  background: 'linear-gradient(180deg, color-mix(in srgb, var(--sw-card, #ffffff) 96%, transparent), var(--sw-card, #ffffff))',
  border: '1px solid var(--sw-line, rgba(20,28,51,.11))',
  boxShadow: CARD_SHADOW,
  boxSizing: 'border-box',
  minWidth: 0,
}

/** Focus ring for buttons inside the panel (never removed). */
export const focusRing: CSSProperties = {
  outline: 'none',
}

/**
 * Static CSS: tokens, keyframes, hover/focus and reduced-motion switch.
 * Never interpolate dynamic data here — the text must stay identical across polls.
 */
export const SWARM_STYLE_CSS = `
[data-swarm-v09-root] {
  --sw-bg: var(--dsw-alias-bg-layer-1, #eef1f8);
  --sw-card: var(--dsw-alias-bg-layer-3, #ffffff);
  --sw-card-2: var(--dsw-alias-card-fill, #f7f8fd);
  --sw-card-3: var(--dsw-alias-card-fill-hover, #eef1f9);
  --sw-ink: var(--dsw-alias-label-primary, #141c33);
  --sw-muted: var(--dsw-alias-label-secondary, #45526b);
  /* Real DSH light tertiary (#81858c) fails 4.5:1 as 11px text; mix it 55/45 toward
     the primary label (same method as tokens.ts textFaint) so it passes on light
     and stays bright on dark hosts. */
  --sw-faint: color-mix(in srgb, var(--dsw-alias-label-tertiary, #5c6882) 55%, var(--dsw-alias-label-primary, #141c33));
  --sw-line: var(--dsw-alias-border-l1, rgba(20,28,51,.11));
  --sw-line-strong: var(--dsw-alias-border-l2, rgba(20,28,51,.22));
  --sw-accent: var(--dsw-alias-button-info-fill, #2f5ecb);
  --sw-accent-ink: color-mix(in srgb, var(--sw-accent) 55%, var(--sw-ink));
  --sw-green: var(--dsw-alias-state-success-primary, #16a34a);
  --sw-green-ink: color-mix(in srgb, var(--sw-green) 50%, var(--sw-ink));
  --sw-amber: var(--dsw-alias-state-warn-primary, #9a6700);
  --sw-amber-ink: color-mix(in srgb, var(--sw-amber) 55%, var(--sw-ink));
  --sw-red: var(--dsw-alias-state-error-primary, #cf222e);
  --sw-red-ink: color-mix(in srgb, var(--sw-red) 58%, var(--sw-ink));
  --sw-teal: #0d9488;
  --sw-teal-ink: color-mix(in srgb, var(--sw-teal) 58%, var(--sw-ink));
  --sw-violet: #7c3aed;
  --sw-violet-ink: color-mix(in srgb, var(--sw-violet) 50%, var(--sw-ink));
  --sw-ring-track: color-mix(in srgb, var(--sw-ink) 12%, transparent);
  --sw-focus: color-mix(in srgb, var(--sw-accent) 70%, #ffffff);
  --sw-shadow-card: 0 1px 2px rgba(13,21,45,.04), 0 14px 34px -26px rgba(24,35,80,.42);
  --sw-shadow-glow: 0 0 0 1px color-mix(in srgb, var(--sw-green) 26%, transparent),
                    0 10px 26px -14px color-mix(in srgb, var(--sw-green) 38%, transparent);
  --sw-edge: #a9b5cc;
  --sw-edge-strong: #7d8cab;
}
[data-swarm-v09-root] button:focus-visible,
[data-swarm-v09-root] summary:focus-visible,
[data-swarm-v09-root] a:focus-visible {
  outline: 2px solid var(--sw-focus);
  outline-offset: 2px;
}
@keyframes swarmPulse {
  0%   { transform: scale(.8); opacity: .7; }
  70%  { transform: scale(2);  opacity: 0; }
  100% { transform: scale(2);  opacity: 0; }
}
@keyframes swarmHalo {
  0%   { transform: scale(1);     opacity: .38; }
  70%  { transform: scale(1.022); opacity: 0; }
  100% { transform: scale(1.022); opacity: 0; }
}
@keyframes swarmDash {
  to { stroke-dashoffset: -24; }
}
@keyframes swarmAuroraDrift {
  0%   { transform: translate3d(-2.5%, -1.5%, 0) scale(1.02); }
  100% { transform: translate3d(2.5%, 1.5%, 0) scale(1.06); }
}
@keyframes swarmRise {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: none; }
  }
[data-swarm-pulse="true"] { animation: swarmPulse 1.8s ease-out infinite; transform-origin: center; }
[data-swarm-halo="true"] { animation: swarmHalo 3.6s ease-out infinite; transform-origin: center; pointer-events: none; }
[data-swarm-flow="true"] { stroke-dasharray: 3 7; animation: swarmDash 1.5s linear infinite; }
[data-swarm-dense="true"] [data-swarm-halo="true"] { display: none; }
.sw-aurora { animation: swarmAuroraDrift 18s ease-in-out infinite alternate; will-change: transform; }
.sw-rise { animation: swarmRise 420ms cubic-bezier(.22,.8,.24,1) both; }
.sw-hover-card { transition: border-color 140ms ease, box-shadow 140ms ease; }
.sw-hover-card:hover { border-color: color-mix(in srgb, var(--sw-accent) 42%, var(--sw-line)); }
.sw-fold-btn { transition: border-color 140ms ease, box-shadow 140ms ease, color 140ms ease; }
.sw-fold-btn:hover { border-color: color-mix(in srgb, var(--sw-accent) 55%, var(--sw-line-strong)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--sw-accent) 12%, transparent); }
/* Floating-card density: the mini network owns a container; at 300–360px the
   four-state legend (already carried by dots + aria + KPI) folds away, and at
   ≤319px the gate chips fold away so the card stays ≤360px tall. */
[data-chart="mini-formation"] { container-type: inline-size; }
[data-swarm-v09-root][data-variant="aside"] { container-type: inline-size; }
@container (max-width: 361px) {
  [data-mini-legend="true"] { display: none; }
}
@container (max-width: 319px) {
  [data-chips="gates"] { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  [data-swarm-v09-root] *,
  [data-swarm-v09-root] *::before,
  [data-swarm-v09-root] *::after {
    animation: none !important;
    transition-duration: .01ms !important;
    scroll-behavior: auto !important;
  }
  [data-swarm-pulse="true"] { animation: none !important; opacity: .35; }
  [data-swarm-halo="true"] { animation: none !important; opacity: 0 !important; }
  [data-swarm-flow="true"] { animation: none !important; opacity: 0; }
  .sw-aurora { animation: none !important; transform: none !important; }
}
`

/** The single injected style element (same content in every surface, never rebuilt). */
export function SwarmStyle(): ReactNode {
  return <style data-swarm-graph-style="true" data-swarm-style="v09">{SWARM_STYLE_CSS}</style>
}
