import { DotTomato } from './DotTomato';

/**
 * The tomato specimen used across Overview and Interface.
 * Rendered as a Signal Red halftone particle field (see DotTomato).
 * Legacy props are mapped: crack → pre-rupture strain, shatter → rupture burst.
 */
export interface TomatoProps {
  cx: number;
  cy: number;
  r: number;
  tilt?: number;
  spin?: number;
  compress?: number;
  crack?: number;
  shatter?: number;
  /** Kept for call-site compatibility; the particle field has no mesh lines. */
  lat?: number;
  lon?: number;
  calyx?: boolean;
  xray?: boolean;
  className?: string;
  seed?: number;
  time?: number;
}

export function Tomato({ cx, cy, r, tilt, spin, compress, crack, shatter, className, seed, time }: TomatoProps) {
  return (
    <DotTomato cx={cx} cy={cy} r={r} tilt={tilt} spin={spin} compress={compress} strain={crack} rupture={shatter} seed={seed} time={time} className={className} />
  );
}
