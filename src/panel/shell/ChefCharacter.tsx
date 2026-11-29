import type { CSSProperties } from 'react';
import m from './ChefCharacter.module.css';

const fill = (t: string): CSSProperties => ({ fill: `var(--ch-${t})` });
const stroke = (t: string): CSSProperties => ({ stroke: `var(--ch-${t})` });
const stop = (t: string): CSSProperties => ({ stopColor: `var(--ch-${t})` });

/**
 * Restaurant app character for the entry animation (owner request 2026-11-28, D-148): a shaded, 3D-style chef —
 * puffy toque, white double-breasted coat with an orange neckerchief, moustache — walking in with a silver
 * cloche on a tray, steam rising. Faces left: it walks right → left, the way Persian reads.
 * Colours: the restaurant `--ch-*` tokens (whites, warm darks, brand orange; no green, restaurant rule 1).
 */
export function ChefCharacter() {
  return (
    <svg className={m.chef} viewBox="0 0 240 200" role="presentation" focusable="false">
      <defs>
        <linearGradient id="chf-coat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('white')} />
          <stop offset="1" style={stop('coat-lo')} />
        </linearGradient>
        <radialGradient id="chf-hat" cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" style={stop('white')} />
          <stop offset="1" style={stop('coat-lo')} />
        </radialGradient>
        <radialGradient id="chf-skin" cx="0.35" cy="0.35" r="0.8">
          <stop offset="0" style={stop('skin')} />
          <stop offset="1" style={stop('skin-lo')} />
        </radialGradient>
        <linearGradient id="chf-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={stop('metal-hi')} />
          <stop offset="0.5" style={stop('metal')} />
          <stop offset="1" style={stop('metal-lo')} />
        </linearGradient>
        <linearGradient id="chf-scarf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={stop('orange-hi')} />
          <stop offset="1" style={stop('orange-lo')} />
        </linearGradient>
      </defs>

      {/* Legs (they step) and shoes. */}
      <g className={m.legBack}>
        <path d="M132 150 V182" style={stroke('pants-lo')} strokeWidth="13" strokeLinecap="round" />
        <ellipse cx="127" cy="186" rx="11" ry="5.5" style={fill('shoe')} />
      </g>
      <g className={m.legFront}>
        <path d="M112 150 V182" style={stroke('pants')} strokeWidth="13" strokeLinecap="round" />
        <ellipse cx="107" cy="186" rx="11" ry="5.5" style={fill('shoe')} />
      </g>

      {/* Back arm (under the tray). */}
      <path
        d="M140 92 Q128 116 96 116"
        fill="none"
        style={stroke('coat-lo')}
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* Coat: body with shading, side panel, buttons, hem. */}
      <path d="M96 80 Q120 70 146 80 L152 150 Q122 158 92 150 Z" fill="url(#chf-coat)" />
      <path d="M140 80 Q148 82 146 80 L152 150 Q146 152 140 152 Z" style={fill('coat-lo')} opacity="0.8" />
      <path d="M102 92 V146" style={stroke('white')} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
      {[96, 112, 128].map((y) => (
        <g key={y}>
          <circle cx="114" cy={y} r="2.6" style={fill('button')} />
          <circle cx="128" cy={y} r="2.6" style={fill('button')} />
        </g>
      ))}
      <path d="M92 150 Q122 158 152 150" fill="none" style={stroke('coat-lo')} strokeWidth="3" />

      {/* Neckerchief. */}
      <path d="M106 76 Q121 86 136 76 L132 88 Q121 94 110 88 Z" fill="url(#chf-scarf)" />
      <path d="M118 88 L114 100 L122 96 Z" fill="url(#chf-scarf)" />

      {/* Head: face, ear, eye, moustache, smile, cheek. */}
      <ellipse cx="120" cy="56" rx="20" ry="21" fill="url(#chf-skin)" />
      <ellipse cx="139" cy="58" rx="5" ry="6.5" style={fill('skin-lo')} />
      <ellipse cx="110" cy="52" rx="2.6" ry="3.4" style={fill('eye')} />
      <circle cx="109.2" cy="51" r="0.9" style={fill('white')} />
      <path d="M101 63 Q107 58 113 62 Q119 58 125 63 Q118 68 113 65 Q107 68 101 63 Z" style={fill('hair')} />
      <path
        d="M106 70 Q112 74 118 70"
        fill="none"
        style={stroke('skin-dk')}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <ellipse cx="124" cy="62" rx="5" ry="3" style={fill('cheek')} opacity="0.55" />

      {/* Toque: band and three puffs, shaded. */}
      <rect x="100" y="30" width="40" height="12" rx="4" fill="url(#chf-coat)" />
      <circle cx="104" cy="22" r="13" fill="url(#chf-hat)" />
      <circle cx="136" cy="22" r="13" fill="url(#chf-hat)" />
      <circle cx="120" cy="14" r="16" fill="url(#chf-hat)" />
      <path
        d="M110 10 Q116 4 124 5"
        fill="none"
        style={stroke('white')}
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Tray and cloche in front (to the left), with a highlight and knob. */}
      <ellipse cx="66" cy="112" rx="38" ry="6" fill="url(#chf-metal)" />
      <path d="M34 110 Q34 76 66 74 Q98 76 98 110 Z" fill="url(#chf-metal)" />
      <path
        d="M44 100 Q46 84 62 80"
        fill="none"
        style={stroke('white')}
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.75"
      />
      <rect x="62" y="66" width="8" height="9" rx="4" style={fill('metal-lo')} />
      <path d="M34 110 H98" style={stroke('metal-lo')} strokeWidth="2" />

      {/* Steam rising from the cloche. */}
      <g className={m.steam} fill="none" style={stroke('steam')} strokeWidth="3" strokeLinecap="round">
        <path d="M54 60 Q48 52 54 44 Q60 36 54 28" />
        <path d="M70 56 Q64 48 70 40 Q76 32 70 24" />
        <path d="M86 60 Q80 52 86 44 Q92 36 86 28" />
      </g>

      {/* Front arm holding the tray; hand under the rim. */}
      <path
        d="M108 90 Q96 112 84 114"
        fill="none"
        stroke="url(#chf-coat)"
        strokeWidth="12"
        strokeLinecap="round"
      />
      <circle cx="82" cy="115" r="6.5" fill="url(#chf-skin)" />
    </svg>
  );
}
