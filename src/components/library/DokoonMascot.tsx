import type { CSSProperties } from 'react';
import m from './DokoonMascot.module.css';

const fill = (t: string): CSSProperties => ({ fill: `var(--dm-${t})` });
const stroke = (t: string): CSSProperties => ({ stroke: `var(--dm-${t})` });
const stop = (t: string): CSSProperties => ({ stopColor: `var(--dm-${t})` });

/**
 * Customer app and public site mascot for the entry animation (owner request 2026-11-28, D-148): the Dokoon order bag — a
 * shaded, 3D-style navy paper bag (front, lighter top, darker side gusset) that carries the Dokoon logo
 * (white «D» + orange mark, the app icon's colours) on its front, with eyes, a smile, arms and sneakers.
 * It hops in, waves and blinks. Faces left: it travels right → left, the way Persian reads.
 * Colours: the `--dm-*` tokens (logo navy and orange).
 */
export function DokoonMascot() {
  return (
    <svg className={m.mascot} viewBox="0 0 240 200" role="presentation" focusable="false">
      <defs>
        <linearGradient id="dkm-front" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('navy-hi')} />
          <stop offset="0.6" style={stop('navy')} />
          <stop offset="1" style={stop('navy-lo')} />
        </linearGradient>
        <linearGradient id="dkm-side" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop('navy-lo')} />
          <stop offset="1" style={stop('navy-deep')} />
        </linearGradient>
        <linearGradient id="dkm-orange" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop('orange-hi')} />
          <stop offset="1" style={stop('orange-lo')} />
        </linearGradient>
        <radialGradient id="dkm-shoe" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" style={stop('orange-hi')} />
          <stop offset="1" style={stop('orange-lo')} />
        </radialGradient>
      </defs>

      {/* Back handle (behind the bag). */}
      <path
        d="M118 46 C118 16 158 16 158 46"
        fill="none"
        style={stroke('navy-deep')}
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Far arm, hanging behind the gusset. */}
      <path
        d="M170 112 L184 134"
        fill="none"
        style={stroke('navy-lo')}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <circle cx="186" cy="137" r="6.5" fill="url(#dkm-shoe)" />

      {/* Legs and sneakers (pointing left). */}
      <path d="M104 166 V182" style={stroke('navy-deep')} strokeWidth="8" strokeLinecap="round" />
      <path d="M140 166 V182" style={stroke('navy-deep')} strokeWidth="8" strokeLinecap="round" />
      <ellipse cx="99" cy="187" rx="12" ry="6.5" fill="url(#dkm-shoe)" />
      <ellipse cx="135" cy="187" rx="12" ry="6.5" fill="url(#dkm-shoe)" />
      <path d="M90 185 H100" style={stroke('white')} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
      <path d="M126 185 H136" style={stroke('white')} strokeWidth="2" strokeLinecap="round" opacity="0.7" />

      {/* The bag: side gusset, top rim, front, folded band, gloss. */}
      <path d="M166 52 L184 44 V160 L166 170 Z" fill="url(#dkm-side)" />
      <path d="M74 52 L92 44 H184 L166 52 Z" style={fill('navy-hi')} />
      <rect x="74" y="52" width="92" height="118" rx="7" fill="url(#dkm-front)" />
      <path d="M74 52 H166 V64 H74 Z" style={fill('navy-lo')} opacity="0.55" />
      <path d="M80 70 V158" style={stroke('white')} strokeWidth="3" strokeLinecap="round" opacity="0.18" />
      <path
        d="M84 168 H160"
        style={stroke('navy-deep')}
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.6"
      />

      {/* Front handle (in front of the rim). */}
      <path
        d="M100 54 C100 22 140 22 140 54"
        fill="none"
        stroke="url(#dkm-orange)"
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Face: eyes looking the way it goes, blush, smile. */}
      <g className={m.eyes}>
        <ellipse cx="104" cy="84" rx="9" ry="11" style={fill('white')} />
        <ellipse cx="136" cy="84" rx="9" ry="11" style={fill('white')} />
        <circle cx="101" cy="86" r="5" style={fill('pupil')} />
        <circle cx="133" cy="86" r="5" style={fill('pupil')} />
        <circle cx="99" cy="83" r="1.8" style={fill('white')} />
        <circle cx="131" cy="83" r="1.8" style={fill('white')} />
      </g>
      <ellipse cx="92" cy="99" rx="6" ry="3.5" style={fill('cheek')} opacity="0.6" />
      <ellipse cx="146" cy="99" rx="6" ry="3.5" style={fill('cheek')} opacity="0.6" />
      <path
        d="M110 98 Q118 107 128 98"
        fill="none"
        style={stroke('white')}
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* The app-icon symbol on the front (brand/logo/app-icon-symbol.svg). */}
      <use href="#dk-app-symbol" x="94" y="110" width="52" height="52" />

      {/* Near arm, waving. */}
      <g className={m.wave}>
        <path
          d="M76 108 Q58 100 52 80"
          fill="none"
          style={stroke('navy')}
          strokeWidth="9"
          strokeLinecap="round"
        />
        <circle cx="51" cy="76" r="7" fill="url(#dkm-shoe)" />
      </g>
    </svg>
  );
}
