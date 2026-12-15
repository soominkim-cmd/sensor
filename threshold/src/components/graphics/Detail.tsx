import {
  type P,
  add,
  sub,
  mul,
  norm,
  perp,
  len,
  capsulePath,
  offsetLine,
  polar,
  pt,
  polyline,
} from './geom';

const innerNormal = (p0: P, p1: P, toward: P): P => {
  const n = norm(perp(sub(p1, p0)));
  const mid = mul(add(p0, p1), 0.5);
  return (toward[0] - mid[0]) * n[0] + (toward[1] - mid[1]) * n[1] >= 0 ? n : mul(n, -1);
};

/* --------------------------------------------------------------------------
   Palm-side orthographic view with the 12 virtual tactile regions
   -------------------------------------------------------------------------- */

export interface PalmViewProps {
  regions?: boolean;
  activeRegions?: string[];
  /** 0–1 activation share per region (Analysis contact map). */
  regionLevels?: Partial<Record<string, number>>;
  labels?: boolean;
  curl?: number;
  className?: string;
}

const palmFingers = [
  { key: 'I', name: 'Index', base: [196, 300] as P, dir: -96, L: [74, 54, 42] },
  { key: 'M', name: 'Middle', base: [262, 292] as P, dir: -90, L: [82, 60, 46] },
  { key: 'R', name: 'Ring', base: [326, 302] as P, dir: -84, L: [72, 52, 40] },
];

export function PalmView({ regions = true, activeRegions = [], regionLevels, labels = true, curl = 0, className = '' }: PalmViewProps) {
  const w = 40;
  const fingerPts = palmFingers.map((fg) => {
    const pts: P[] = [fg.base];
    let a = fg.dir;
    fg.L.forEach((L, i) => {
      if (i > 0) a += (fg.dir < -90 ? -4 : fg.dir > -90 ? 4 : 0) * (1 - curl);
      const Lc = L * (1 - curl * 0.35 * (i + 1) * 0.5);
      pts.push(polar(pts[pts.length - 1], Lc, a));
    });
    return pts;
  });
  // thumb: CMC on the palm edge, opposition axis, two flexion joints
  const cmc: P = [176, 430];
  const thumb: P[] = [cmc, polar(cmc, 62, -150), polar(polar(cmc, 62, -150), 50, -122)];
  thumb.push(polar(thumb[2], 40, -102));
  const palmOutline = `M170 296 Q262 268 352 298 L360 470 Q330 520 262 524 Q190 520 170 482 Z`;
  const palmFrame = `M198 330 Q262 312 326 332 L330 450 Q300 486 262 488 Q222 486 198 456 Z`;

  const pad = (a: P, b: P, wi: number) => {
    const c = mul(add(a, b), 0.5);
    const d = norm(sub(b, a));
    const L = len(sub(b, a));
    return capsulePath(sub(c, mul(d, L * 0.3)), add(c, mul(d, L * 0.3)), wi);
  };

  const reg: { id: string; d: string; c: P }[] = [];
  fingerPts.forEach((pts, fi) => {
    pts.slice(0, -1).forEach((p, i) => {
      const q = pts[i + 1];
      reg.push({ id: `${palmFingers[fi].key}${i + 1}`, d: pad(p, q, w * 0.62), c: mul(add(p, q), 0.5) });
    });
  });
  thumb.slice(2).forEach((_, k) => {
    const i = k + 1;
    const p = thumb[i];
    const q = thumb[i + 1];
    reg.push({ id: `T${i}`, d: pad(p, q, w * 0.66), c: mul(add(p, q), 0.5) });
  });
  reg.push({ id: 'P1', d: `M222 382 Q262 370 304 384 L306 440 Q286 462 262 462 Q238 462 220 440 Z`, c: [262, 420] });

  return (
    <g className={`tech ${className}`}>
      {/* opposition axis of the thumb */}
      <path d={`M${pt(polar(cmc, -40, -150 + 30))} L${pt(polar(cmc, 150, -150 + 30))}`} className="ln-axis" />
      <path d={palmOutline} className="ln-sil fill-xray" />
      <path d={palmFrame} className="ln-str" />
      <path d="M262 312 L262 488 M198 392 L330 392" className="ln-mesh" />
      <path d={capsulePath(thumb[0], thumb[1], w * 1.08)} className="ln-sil fill-xray" />
      {fingerPts.map((pts, fi) =>
        pts.slice(0, -1).map((p, i) => <path key={`${fi}-${i}`} d={capsulePath(p, pts[i + 1], w * (1 - i * 0.07))} className="ln-sil fill-xray" />),
      )}
      {thumb.slice(1, -1).map((p, i) => (
        <path key={`t${i}`} d={capsulePath(p, thumb[i + 2], w * (1.02 - i * 0.07))} className="ln-sil fill-xray" />
      ))}
      {/* tendon cables along each finger to the wrist */}
      {fingerPts.map((pts, fi) => (
        <path key={`c${fi}`} d={`${polyline(pts.slice(0, -1).concat([mul(add(pts[2], pts[3]), 0.5)]).reverse())} L${pt([pts[0][0] * 0.7 + 262 * 0.3, 540])}`} className="ln-cable" />
      ))}
      <path d={`${polyline([mul(add(thumb[2], thumb[3]), 0.5), thumb[2], thumb[1], thumb[0]])} L${pt([240, 540])}`} className="ln-cable" />
      {regions &&
        reg.map((g) => (
          <g key={g.id}>
            {regionLevels?.[g.id] ? (
              <path d={g.d} className="ln-contact" style={{ fill: 'var(--color-active-contact)', fillOpacity: 0.08 + 0.42 * (regionLevels[g.id] ?? 0) }} />
            ) : (
              <path d={g.d} className={activeRegions.includes(g.id) ? 'ln-contact fill-contact' : 'ln-region'} />
            )}
            {labels && (
              <text x={g.c[0]} y={g.c[1] + 3.5} textAnchor="middle" className="region-id">
                {g.id}
              </text>
            )}
          </g>
        ))}
      {fingerPts.map((pts, fi) =>
        pts.slice(0, -1).map((p, i) => (
          <g key={`j${fi}${i}`}>
            <circle cx={p[0]} cy={p[1]} r={w * 0.2} className="ln-str fill-solid" />
          </g>
        )),
      )}
      {thumb.slice(0, -1).map((p, i) => (
        <circle key={`tj${i}`} cx={p[0]} cy={p[1]} r={w * (i === 0 ? 0.3 : 0.2)} className="ln-str fill-solid" />
      ))}
      <path d="M226 524 L232 572 L292 572 L298 524" className="ln-sil fill-xray" />
      <ellipse cx="262" cy="572" rx="40" ry="8" className="ln-str" />
    </g>
  );
}

/* --------------------------------------------------------------------------
   Finger detail drawings
   -------------------------------------------------------------------------- */

/** Side elevation of one long finger: rotation axes, guide pulleys, flexor cable. */
export function FingerSideDetail({ curl = 0.35, labels = true }: { curl?: number; labels?: boolean }) {
  const w = 46;
  const L = [150, 112, 88];
  const base: P = [70, 150];
  const pts: P[] = [base];
  let a = 0;
  L.forEach((l, i) => {
    a += i === 0 ? 4 * curl : 22 * curl;
    pts.push(polar(pts[pts.length - 1], l, a));
  });
  const cable: P[] = [];
  pts.forEach((p, i) => {
    if (i === pts.length - 1) return;
    const q = pts[i + 1];
    const n = innerNormal(p, q, [p[0], p[1] + 200]);
    cable.push(add(p, mul(n, w * 0.42)));
    if (i === pts.length - 2) cable.push(add(sub(q, mul(norm(sub(q, p)), 16)), mul(n, w * 0.3)));
  });
  return (
    <g className="tech">
      <path d={`M10 ${base[1]} L${base[0]} ${base[1]}`} className="ln-str" />
      <path d={`M${base[0] - 52} ${base[1] - 40} L${base[0] - 52} ${base[1] + 40}`} className="ln-sil" />
      {pts.slice(0, -1).map((p, i) => (
        <path key={i} d={capsulePath(p, pts[i + 1], w * (1 - i * 0.08))} className="ln-sil fill-xray" />
      ))}
      {pts.slice(0, -1).map((p, i) => {
        const q = pts[i + 1];
        const [s0, s1] = offsetLine(p, q, -w * 0.2, w * 0.5);
        const [t0, t1] = offsetLine(p, q, -w * 0.04, w * 0.5);
        return <path key={`b${i}`} d={`M${pt(s0)} L${pt(s1)} M${pt(t0)} L${pt(t1)}`} className="ln-mesh" />;
      })}
      {/* soft pads on the palmar side */}
      {pts.slice(0, -1).map((p, i) => {
        const q = pts[i + 1];
        const n = innerNormal(p, q, [p[0], p[1] + 200]);
        const d = norm(sub(q, p));
        const Ls = len(sub(q, p));
        const c = add(mul(add(p, q), 0.5), mul(n, w * 0.5));
        return <path key={`p${i}`} d={capsulePath(sub(c, mul(d, Ls * 0.28)), add(c, mul(d, Ls * 0.28)), 12)} className="ln-str fill-solid" />;
      })}
      <path d={polyline(cable)} className="ln-cable ln-cable--strong" />
      {pts.slice(0, -1).map((p, i) => {
        const q = pts[i + 1];
        const n = innerNormal(p, q, [p[0], p[1] + 200]);
        const g = add(p, mul(n, w * 0.42));
        return (
          <g key={`j${i}`}>
            <circle cx={p[0]} cy={p[1]} r={w * 0.34} className="ln-str fill-solid" />
            <circle cx={p[0]} cy={p[1]} r={3} className="ln-sil" />
            <circle cx={g[0]} cy={g[1]} r={6} className="ln-str fill-solid" />
            {labels && (
              <text x={p[0]} y={p[1] - w * 0.62} textAnchor="middle" className="region-id">
                {['J1', 'J2', 'J3'][i]}
              </text>
            )}
          </g>
        );
      })}
      <circle cx={pts[3][0]} cy={pts[3][1]} r="2" className="ln-sil" />
    </g>
  );
}

/** Cross-section through a phalanx: hatched rigid core, cable channel, soft pad meeting the tomato skin. */
export function FingerSection() {
  const hatch: string[] = [];
  for (let k = -80; k < 120; k += 9) hatch.push(`M${150 + k} 70 L${150 + k + 60} 130`);
  return (
    <g className="tech">
      <defs>
        <clipPath id="core-clip">
          <rect x="110" y="70" width="100" height="60" rx="6" />
        </clipPath>
      </defs>
      <path d="M92 60 L228 60 Q236 60 236 70 L236 150 Q236 214 160 220 Q84 214 84 150 L84 70 Q84 60 92 60 Z" className="ln-sil fill-xray" />
      <rect x="110" y="70" width="100" height="60" rx="6" className="ln-str fill-solid" />
      <g clipPath="url(#core-clip)">
        <path d={hatch.join(' ')} className="ln-mesh" />
      </g>
      <circle cx="160" cy="146" r="8" className="ln-str fill-solid" />
      <circle cx="160" cy="146" r="2.5" className="ln-cable" />
      {/* soft pad internal mesh */}
      {[160, 172, 184, 196].map((y, i) => (
        <path key={y} d={`M${96 + i * 3} ${y} Q160 ${y + 22 + i * 4} ${224 - i * 3} ${y}`} className="ln-mesh" />
      ))}
      {/* tomato skin in contact */}
      <path d="M40 262 Q160 206 280 262" className="ln-tomato" />
      <path d="M60 280 Q160 230 260 280" className="ln-tomato-mesh" />
      <path d="M128 216 Q160 211 192 216" className="ln-contact" />
      <path d="M160 176 L160 208 M154 200 L160 208 L166 200" className="ln-force" />
    </g>
  );
}


/* --------------------------------------------------------------------------
   Circular joint construction — face view and half section
   -------------------------------------------------------------------------- */

export function JointConstruction() {
  const c: P = [120, 130];
  const r = 92;
  const balls = 18;
  const bolts = 8;
  const hatch: string[] = [];
  for (let k = -40; k < 160; k += 8) hatch.push(`M${300 + k} 40 L${300 + k + 60} 220`);
  return (
    <g className="tech">
      <defs>
        <clipPath id="jc-housing">
          <path d="M300 38 L380 38 L380 72 L340 72 L340 188 L380 188 L380 222 L300 222 Z" />
        </clipPath>
      </defs>
      {/* face view */}
      <circle cx={c[0]} cy={c[1]} r={r} className="ln-sil" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.93} className="ln-mesh" />
      {Array.from({ length: bolts }).map((_, i) => {
        const a = (i / bolts) * Math.PI * 2 + Math.PI / bolts;
        return <circle key={i} cx={c[0] + Math.cos(a) * r * 0.82} cy={c[1] + Math.sin(a) * r * 0.82} r="4" className="ln-str" />;
      })}
      <circle cx={c[0]} cy={c[1]} r={r * 0.68} className="ln-str" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.46} className="ln-str" />
      {Array.from({ length: balls }).map((_, i) => {
        const a = (i / balls) * Math.PI * 2;
        return <circle key={`b${i}`} cx={c[0] + Math.cos(a) * r * 0.57} cy={c[1] + Math.sin(a) * r * 0.57} r={r * 0.075} className="ln-mesh" />;
      })}
      <circle cx={c[0]} cy={c[1]} r={r * 0.26} className="ln-sil" />
      <circle cx={c[0]} cy={c[1]} r={r * 0.1} className="ln-str" />
      <path d={`M${c[0] - r - 16} ${c[1]} L${c[0] + r + 16} ${c[1]} M${c[0]} ${c[1] - r - 16} L${c[0]} ${c[1] + r + 16}`} className="ln-axis" />
      {/* half section through the joint */}
      <path d="M300 38 L380 38 L380 72 L340 72 L340 188 L380 188 L380 222 L300 222 Z" className="ln-sil" />
      <g clipPath="url(#jc-housing)">
        <path d={hatch.join(' ')} className="ln-mesh" />
      </g>
      <rect x="384" y="102" width="70" height="56" className="ln-sil" />
      <path d="M384 130 L470 130" className="ln-axis" />
      {[78, 182].map((y) => (
        <g key={y}>
          <rect x="344" y={y - 14} width="36" height="28" className="ln-str" />
          <circle cx="362" cy={y} r="9" className="ln-str" />
        </g>
      ))}
      <path d="M380 92 L384 92 L384 168 L380 168" className="ln-str" />
      <path d="M454 102 L470 102 M454 158 L470 158" className="ln-mesh" />
      {[
        { p: [c[0] + r * 0.82 * Math.cos(Math.PI / 8), c[1] + r * 0.82 * Math.sin(Math.PI / 8)] as P, t: 'Bolt circle', l: [230, 250] as P },
        { p: [c[0] - r * 0.57, c[1]] as P, t: 'Bearing race', l: [-6, 250] as P },
        { p: [420, 130] as P, t: 'Shaft', l: [420, 250] as P },
        { p: [310, 60] as P, t: 'Housing', l: [310, 16] as P },
      ].map((a) => (
        <g key={a.t}>
          <circle cx={a.p[0]} cy={a.p[1]} r="2.4" className="callout__dot" />
          <path d={`M${pt(a.p)} L${pt(a.l)}`} className="ln-axis-solid" />
          <text x={a.l[0] + 4} y={a.l[1] + (a.l[1] > 200 ? 16 : -4)} className="detail-label">
            {a.t}
          </text>
        </g>
      ))}
    </g>
  );
}
