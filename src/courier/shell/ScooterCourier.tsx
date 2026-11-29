import type { CSSProperties } from 'react';
import m from './ScooterCourier.module.css';

/** Fill / stroke / stop colour from a courier splash token (`--sc-*`); CSS variables only work as styles. */
const fill = (t: string): CSSProperties => ({ fill: `var(--sc-${t})` });
const stop = (t: string): CSSProperties => ({ stopColor: `var(--sc-${t})` });

/**
 * Shaded, 3D-style courier on a delivery scooter for the entry animation (EntrySplash). Facing left — it rides
 * right → left, the way Persian reads. Light comes from the top-left: every body part has a light → dark
 * gradient, a highlight and a darker underside, so it reads as volume rather than a flat icon. Colours are
 * the courier `--sc-*` tokens (orange body and warm darks only, courier rule 1).
 */
export function ScooterCourier() {
  const wheelClass = m.wheel;
  return (
    <svg className={m.bike} viewBox="0 0 240 180" role="presentation" focusable="false">
      <defs>
        <linearGradient id="dks-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop('body-hi')} />
          <stop offset="0.55" style={stop('body')} />
          <stop offset="1" style={stop('body-lo')} />
        </linearGradient>
        <linearGradient id="dks-side" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('body-hi')} />
          <stop offset="1" style={stop('body-lo')} />
        </linearGradient>
        <linearGradient id="dks-box" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('body')} />
          <stop offset="1" style={stop('deep')} />
        </linearGradient>
        <radialGradient id="dks-rim" cx="0.38" cy="0.35" r="0.7">
          <stop offset="0" style={stop('rim')} />
          <stop offset="1" style={stop('rim-lo')} />
        </radialGradient>
        <radialGradient id="dks-helmet" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" style={stop('body-hi')} />
          <stop offset="0.6" style={stop('body')} />
          <stop offset="1" style={stop('deep')} />
        </radialGradient>
        <linearGradient id="dks-skin" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('skin')} />
          <stop offset="1" style={stop('skin-lo')} />
        </linearGradient>
      </defs>

      {/* Rear wheel (behind the body). */}
      <Wheel cx={182} cy={146} className={wheelClass} />

      {/* Delivery box: front face, lighter top, darker side → a small cube. */}
      <path d="M150 50 L160 40 H214 L206 50 Z" style={fill('body-hi')} />
      <path d="M206 50 L214 40 V86 L206 96 Z" style={fill('deep')} />
      <rect x="150" y="50" width="56" height="46" rx="5" fill="url(#dks-box)" />
      <rect x="160" y="66" width="36" height="7" rx="3.5" style={fill('glass')} opacity="0.9" />
      <path d="M154 54 H200" stroke="var(--sc-glass)" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
      {/* Rack under the box. */}
      <rect x="146" y="96" width="62" height="6" rx="3" style={fill('seat')} />

      {/* Rider: trousers (behind the body), torso, arm, head. */}
      <path
        d="M138 98 L106 102 L102 128"
        fill="none"
        stroke="var(--sc-pants)"
        strokeWidth="15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M96 126 H112 Q116 126 116 131 H94 Z" style={fill('tyre')} />

      {/* Scooter rear body: the big rounded shell, with a highlight streak and a dark lower edge. */}
      <path
        d="M98 124 Q102 100 132 98 H176 Q200 98 204 122 Q206 136 190 138 H112 Q98 138 98 124 Z"
        fill="url(#dks-body)"
      />
      <path
        d="M118 106 Q140 101 178 103"
        fill="none"
        stroke="var(--sc-glass)"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path d="M112 138 H190 Q200 137 203 130 Q196 141 186 142 H116 Z" style={fill('deep')} />
      {/* Seat. */}
      <rect x="124" y="88" width="58" height="13" rx="6.5" style={fill('seat')} />
      <path d="M130 91 H174" stroke="var(--sc-glass)" strokeWidth="2" strokeLinecap="round" opacity="0.25" />

      {/* Torso (jacket) and the near arm reaching the handlebar. */}
      <path d="M116 52 Q140 44 150 62 L148 96 Q132 104 114 96 Q108 72 116 52 Z" fill="url(#dks-side)" />
      <path d="M120 58 Q128 54 136 56" fill="none" stroke="var(--sc-glass)" strokeWidth="3" opacity="0.3" strokeLinecap="round" />
      <path
        d="M124 62 Q104 70 86 62"
        fill="none"
        stroke="var(--sc-body-lo)"
        strokeWidth="11"
        strokeLinecap="round"
      />
      <circle cx="84" cy="61" r="6" fill="url(#dks-skin)" />

      {/* Head: face, helmet with a glossy dark visor. */}
      <path d="M106 32 Q104 50 120 50 Q128 50 130 42 L130 30 Z" fill="url(#dks-skin)" />
      <path d="M103 30 Q104 10 124 9 Q144 10 144 30 Q144 44 134 48 L130 32 H104 Z" fill="url(#dks-helmet)" />
      <path d="M101 28 H131 Q133 28 133 31 V35 H104 Q101 35 101 32 Z" style={fill('visor')} />
      <path d="M106 30 H120" stroke="var(--sc-glass)" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      <path d="M116 14 Q126 11 134 16" fill="none" stroke="var(--sc-glass)" strokeWidth="3" strokeLinecap="round" opacity="0.5" />

      {/* Floorboard and the front: leg shield, steering column, handlebar, headlight, mudguard. */}
      <rect x="74" y="128" width="54" height="10" rx="5" style={fill('body-lo')} />
      <path d="M62 136 Q50 100 72 60 L88 64 Q74 100 84 132 Z" fill="url(#dks-side)" />
      <path d="M70 70 Q62 96 68 124" fill="none" stroke="var(--sc-glass)" strokeWidth="3" opacity="0.4" strokeLinecap="round" />
      <path d="M68 58 L92 52" stroke="var(--sc-seat)" strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="66" cy="72" rx="7" ry="8" style={fill('light')} />
      <ellipse cx="64" cy="70" rx="2.5" ry="3" style={fill('glass')} />

      {/* Front wheel and its mudguard. */}
      <Wheel cx={58} cy={146} className={wheelClass} />
      <path d="M32 142 Q36 118 60 116 Q82 118 86 138 H76 Q72 126 59 126 Q44 126 42 142 Z" fill="url(#dks-body)" />
    </svg>
  );
}

/** Tyre, shaded rim and a hub notch (the notch makes the spin visible). */
function Wheel({ cx, cy, className }: { cx: number; cy: number; className?: string }) {
  return (
    <g className={className}>
      <circle cx={cx} cy={cy} r="22" style={fill('tyre')} />
      <circle cx={cx} cy={cy} r="12" fill="url(#dks-rim)" />
      <circle cx={cx} cy={cy} r="4" style={fill('tyre')} />
      <rect x={cx - 1.5} y={cy - 12} width="3" height="6" rx="1.5" style={fill('tyre')} />
    </g>
  );
}
