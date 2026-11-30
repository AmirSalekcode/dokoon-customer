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

      {/* The Dokoon logo on the front (app-icon shapes: white «D», orange mark). */}
      <svg x="94" y="110" width="52" height="52" viewBox="0 0 128.16 128.16">
        <path
          style={fill('white')}
          d="M110.54,50.07v28.02c0,7.12-2.29,13.69-6.14,18.96-1.46,2-3.15,3.82-5.02,5.4-5.27,4.47-12.01,7.15-19.36,7.15h-28.56v-12.55c0,.72,20.49-.29,22.43-.64,7.39-1.32,13.95-5,18.7-11.05,8.58-10.93,9.26-28.39,1.74-40.1-2.1-3.28-4.79-6.15-7.9-8.41-5.46-3.97-12.26-5.27-18.82-5.83-7.01-.6-15.06-.34-21.7,2.3-2.86,1.16-5.5,2.88-7.76,5.03-4.59,4.37-7.47,10.47-7.96,16.91-.05.67-.08,1.35-.08,2.02v24.46c0,2.58,0,5.15,0,7.73,0,2.44.51,4.88-.2,7.23s-2.02,4.5-3.62,6.32c-1.9,2.17-4.62,4.72-7.28,5.81-.39-1.85-.06-4.22-.06-6.14v-56.39s0-.03,0-.04c0-5.59,1.61-10.8,4.37-15.16,1.81-2.85,4.12-5.34,6.79-7.34,4.41-3.28,9.82-5.21,15.67-5.21h34.25c7.35,0,14.09,2.68,19.36,7.15,7.02,5.94,11.16,14.99,11.16,24.36Z"
        />
        <path
          fill="url(#dkm-orange)"
          d="M89.11,57.5c0,4.75.4,9.72,0,14.44-.3-4.77-2.39-9.2-5.83-12.4-2-1.87-4.27-3.39-6.71-4.58-2.89-1.41-6.07-2.16-9.26-2.16-.89,0-1.77.05-2.63.16-2.73.34-5.31,1.2-7.63,2.48-4.43,2.45-7.95,6.42-9.89,11.25-1.06,2.65-1.65,5.56-1.65,8.61v34.3h-6.63v-55.37c0-5.01,2.67-9.38,6.63-11.66,1.38-.8,2.93-1.35,4.57-1.57h24.88c7.98.99,14.16,8,14.16,16.5Z"
        />
      </svg>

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
