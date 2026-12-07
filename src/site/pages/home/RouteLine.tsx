import s from './RouteLine.module.css';

/**
 * The courier riding from the restaurant to the home above «سه قدم تا غذا» (KAN-184,
 * prototype-site/RouteLine.dc.html). Pure decoration; it stands still under reduced motion.
 */
export function RouteLine() {
  return (
    <div className={s.wrap} aria-hidden="true" data-route-line="">
      <svg className={s.bg} viewBox="0 0 900 110" focusable="false">
        <path className={s.road} d="M60 62 H840" />
        <g transform="translate(840 62)">
          <circle r="38" className={s.shopRing} />
          <path className={s.awning} d="M-20 -8L-16 -22H16L20 -8Z" />
          <path className={s.scallop} d="M-20 -8q5 7 10 0q5 7 10 0q5 7 10 0q5 7 10 0" />
          <path className={s.wall} d="M-16 -1V19H16V-1" />
          <rect className={s.door} x="-5" y="6" width="10" height="13" rx="2" />
          <path className={s.windows} d="M-10 6h.01M10 6h.01" />
        </g>
        <g transform="translate(60 62)">
          <circle r="38" className={s.homeRing} />
          <path className={s.roof} d="M-20 -2L0 -22L20 -2" />
          <path className={s.house} d="M-14 -4V18H14V-4L0 -17Z" />
          <rect className={s.homeDoor} x="-5" y="5" width="10" height="13" rx="2" />
          <path className={s.chimney} d="M12 -20V-12" />
        </g>
      </svg>
      <div className={s.bike}>
        <svg viewBox="-48 -44 96 78" focusable="false">
          <ellipse className={s.shadow} cx="0" cy="30" rx="42" ry="4" />
          <g className={s.body}>
            <rect className={s.box} x="8" y="-26" width="32" height="24" rx="5" />
            <path className={s.boxLine} d="M15 -14h18" />
            <path className={s.ink} d="M-6 -4L2 -28L10 -6Z" />
            <path className={s.frame} d="M-22 -2L-12 -8H8L16 12H-14Z" />
            <path className={`${s.arm} ${s.thick}`} d="M-4 -14L-20 -8" />
            <circle className={s.head} cx="-2" cy="-30" r="8" />
            <path className={s.visor} d="M-9 -29h6" />
            <path className={s.arm} d="M-26 20L-22 -2M-26 -2H-14" />
          </g>
          <g className={s.wheel}>
            <circle cx="-28" cy="20" r="11" />
            <path d="M-28 12v16M-36 20h16" />
          </g>
          <g className={s.wheel}>
            <circle cx="26" cy="20" r="11" />
            <path d="M26 12v16M18 20h16" />
          </g>
          <path className={s.arm} d="M26 20L16 12" />
        </svg>
      </div>
    </div>
  );
}
