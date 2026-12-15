import { applyTheme, OVERVIEW_MODE_KEY } from '../store/theme';
import { useEffect, useRef, useState } from 'react';
import { Tomato } from './graphics/Tomato';
import { assetUrl } from '../config/assets';

/** Geometry measured on the render (image pixels, 1448 × 1086). */
const W = 1448;
const H = 1086;
const HEAD = { cx: 581, rx: 159, top: 226, bottom: 293, ry: 9 };
const NECK = { x0: 740, x1: 823 };
const ARM = { x0: 823, x1: 1013, y0: 222, y1: 275 };
const POST = { x0: 955, x1: 1013, y0: 275, y1: 682 };
const BLOCK = { x0: 935, x1: 1035, y0: 677, y1: 820 };
const PLATE = { cx: 707, cy: 722, rx: 222, ry: 50, t: 22 };
const RING = { cx: 707, cy: 738, rx: 244, ry: 58, h: 70 };
const TOMATO = { cx: 690, cy: 632, r: 103 };
/** Product cut out of the render (crop box in image pixels), layered over the title. */
const CUTOUT = { src: 'assets/threshold-render-cutout.webp', x: 418, y: 217, w: 621, h: 654 };

/**
 * Title set behind the product, in image coordinates so it stays locked to the
 * render at every size. Two lengths: the wide frame shows the whole image, the
 * narrow (phone) frame only its middle.
 */
function TitleText({ text, inverted }: { text: string; inverted?: boolean }) {
  const one = (layer: string) => (
    <>
      <text className={`rr__title rr__title--wide ${layer}`} x="716" y="540" textAnchor="middle">
        {text}
      </text>
      <text className={`rr__title rr__title--narrow ${layer}`} x="690" y="508" textAnchor="middle">
        {text}
      </text>
    </>
  );
  // inside the lens the title stays a solid fill, set against the dark technical layer
  return <g aria-hidden="true">{one(inverted ? 'rr__title--lens' : '')}</g>;
}

const f = (n: number) => n.toFixed(1);
const lowerArc = (cx: number, cy: number, rx: number, ry: number) => `M${f(cx - rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 0 0 ${f(cx + rx)} ${f(cy)}`;
const upperArc = (cx: number, cy: number, rx: number, ry: number) => `M${f(cx - rx)} ${f(cy)} A${f(rx)} ${f(ry)} 0 0 1 ${f(cx + rx)} ${f(cy)}`;

function cylinderLongitudes(cx: number, rx: number, y0: number, y1: number, ry: number, n: number) {
  let d = '';
  for (let i = 1; i < n; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    const x = cx + rx * Math.sin(a);
    const dy = ry * Math.cos(a);
    d += `M${f(x)} ${f(y0 + dy)} L${f(x)} ${f(y1 + dy)}`;
  }
  return d;
}

/** The same lamp and specimen, drawn in the site's technical language. */
export function TechnicalLamp({ title, viewBox }: { title?: string; viewBox?: string } = {}) {
  let plateRad = '';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    plateRad += `M${f(PLATE.cx + Math.cos(a) * PLATE.rx * 0.18)} ${f(PLATE.cy + Math.sin(a) * PLATE.ry * 0.18)} L${f(PLATE.cx + Math.cos(a) * PLATE.rx * 0.96)} ${f(PLATE.cy + Math.sin(a) * PLATE.ry * 0.96)}`;
  }
  let postWire = '';
  for (let y = POST.y0 + 12; y < POST.y1; y += 12) postWire += `M${POST.x0} ${y} L${POST.x1} ${y}`;
  let armWire = '';
  for (let x = ARM.x0 + 12; x < ARM.x1; x += 12) armWire += `M${x} ${ARM.y0} L${x} ${ARM.y1}`;
  return (
    <svg viewBox={viewBox ?? `0 0 ${W} ${H}`} preserveAspectRatio={viewBox ? 'xMidYMid meet' : 'xMidYMin slice'} className={viewBox ? 'tech' : 'tech rr__svg'} aria-hidden="true">
      <rect width={W} height={H} className="rr__bg" style={{ fill: 'var(--color-bg-primary)' }} />
      {/* the title, colour-inverted inside the lens */}
      {title && <TitleText text={title} inverted />}

      {/* platform: outer ring, plate, hidden load cell */}
      <path d={`${lowerArc(RING.cx, RING.cy + RING.h, RING.rx, RING.ry)} M${RING.cx - RING.rx} ${RING.cy} L${RING.cx - RING.rx} ${RING.cy + RING.h} M${RING.cx + RING.rx} ${RING.cy} L${RING.cx + RING.rx} ${RING.cy + RING.h}`} className="ln-sil" />
      <path d={lowerArc(RING.cx, RING.cy, RING.rx, RING.ry)} className="ln-str" />
      <path d={upperArc(RING.cx, RING.cy, RING.rx, RING.ry)} className="ln-hidden" />
      <path d={cylinderLongitudes(RING.cx, RING.rx, RING.cy, RING.cy + RING.h, RING.ry, 28)} className="ln-wire" />
      <path d={`${lowerArc(RING.cx, RING.cy + RING.h * 0.5, RING.rx, RING.ry)}`} className="ln-wire" />
      <ellipse cx={PLATE.cx} cy={PLATE.cy} rx={PLATE.rx} ry={PLATE.ry} className="ln-sil" />
      <path d={lowerArc(PLATE.cx, PLATE.cy + PLATE.t, PLATE.rx, PLATE.ry)} className="ln-str" />
      <ellipse cx={PLATE.cx} cy={PLATE.cy} rx={PLATE.rx * 0.82} ry={PLATE.ry * 0.82} className="ln-mesh" />
      <path d={plateRad} className="ln-wire" />
      <ellipse cx={PLATE.cx} cy={PLATE.cy + PLATE.t + 26} rx={PLATE.rx * 0.42} ry={PLATE.ry * 0.42} className="ln-hidden" />
      <path d={`M${PLATE.cx - 40} ${PLATE.cy + PLATE.t + 26} L${PLATE.cx + 40} ${PLATE.cy + PLATE.t + 26} M${PLATE.cx} ${PLATE.cy + PLATE.t + 6} L${PLATE.cx} ${PLATE.cy + PLATE.t + 46}`} className="ln-hidden" />

      {/* base block and vertical aluminium profile */}
      <rect x={BLOCK.x0} y={BLOCK.y0} width={BLOCK.x1 - BLOCK.x0} height={BLOCK.y1 - BLOCK.y0} rx="8" className="ln-sil" />
      <path d={`M${BLOCK.x0} ${BLOCK.y0 + 14} L${BLOCK.x1} ${BLOCK.y0 + 14} M${BLOCK.x0 + 10} ${BLOCK.y1 - 10} L${BLOCK.x1 - 10} ${BLOCK.y1 - 10}`} className="ln-mesh" />
      <rect x={POST.x0} y={POST.y0} width={POST.x1 - POST.x0} height={POST.y1 - POST.y0} className="ln-sil" />
      <path d={[966, 976, 984, 992, 1002].map((x) => `M${x} ${POST.y0} L${x} ${POST.y1}`).join('')} className="ln-mesh" />
      <path d={postWire} className="ln-wire" />

      {/* corner bracket */}
      <path d={`M882 ${ARM.y1} L${POST.x0} ${ARM.y1} L${POST.x0} 350 Z`} className="ln-sil" />
      <path d={`M896 ${ARM.y1 + 7} L${POST.x0 - 7} ${ARM.y1 + 7} L${POST.x0 - 7} 334 Z`} className="ln-str" />
      <circle cx="914" cy={ARM.y1 + 7} r="3" className="ln-str" />
      <circle cx={POST.x0 - 7} cy="318" r="3" className="ln-str" />

      {/* horizontal arm */}
      <rect x={ARM.x0} y={ARM.y0} width={ARM.x1 - ARM.x0} height={ARM.y1 - ARM.y0} className="ln-sil" />
      <path d={[236, 244, 262].map((y) => `M${ARM.x0} ${y} L${ARM.x1} ${y}`).join('')} className="ln-mesh" />
      <path d={armWire} className="ln-wire" />

      {/* light head: disc with diffuser, and the neck block */}
      <rect x={NECK.x0} y={HEAD.top - 2} width={NECK.x1 - NECK.x0} height={HEAD.bottom - HEAD.top + 2} rx="4" className="ln-sil" />
      <path d={`M${NECK.x0 + 10} ${HEAD.top + 20} L${NECK.x1 - 6} ${HEAD.top + 20} M${NECK.x0 + 10} ${HEAD.bottom - 16} L${NECK.x1 - 6} ${HEAD.bottom - 16}`} className="ln-mesh" />
      <ellipse cx={HEAD.cx} cy={HEAD.top} rx={HEAD.rx} ry={HEAD.ry} className="ln-sil" />
      <path d={`${lowerArc(HEAD.cx, HEAD.bottom, HEAD.rx, HEAD.ry)} M${HEAD.cx - HEAD.rx} ${HEAD.top} L${HEAD.cx - HEAD.rx} ${HEAD.bottom} M${HEAD.cx + HEAD.rx} ${HEAD.top} L${HEAD.cx + HEAD.rx} ${HEAD.bottom}`} className="ln-sil" />
      <path d={cylinderLongitudes(HEAD.cx, HEAD.rx, HEAD.top, HEAD.bottom, HEAD.ry, 30)} className="ln-wire" />
      <path d={`${lowerArc(HEAD.cx, HEAD.top + 22, HEAD.rx, HEAD.ry)} ${lowerArc(HEAD.cx, HEAD.top + 44, HEAD.rx, HEAD.ry)}`} className="ln-wire" />
      <ellipse cx={HEAD.cx} cy={HEAD.bottom} rx={HEAD.rx * 0.88} ry={HEAD.ry * 0.88} className="ln-str" />
      <ellipse cx={HEAD.cx} cy={HEAD.bottom - 12} rx={HEAD.rx * 0.8} ry={HEAD.ry * 0.8} className="ln-hidden" />

      {/* the specimen, in halftone */}
      <Tomato cx={TOMATO.cx} cy={TOMATO.cy} r={TOMATO.r} />
    </svg>
  );
}

/**
 * The render, with a lens that follows the pointer (or a finger) and shows
 * the same object in the technical layer underneath. Without a pointer the
 * lens rests on the specimen.
 */
type LensMode = 'dark' | 'blueprint';
const LENS_KEY = OVERVIEW_MODE_KEY;

export function RenderReveal({ alt, src, title, children }: { alt: string; src: string; title?: string; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<LensMode>(() => {
    try {
      return localStorage.getItem(LENS_KEY) === 'blueprint' ? 'blueprint' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const pick = (m: LensMode) => {
    setMode(m);
    try {
      localStorage.setItem(LENS_KEY, m);
    } catch {
      /* storage unavailable */
    }
  };
  // the switch changes the whole Overview, not only the lens
  useEffect(() => applyTheme(mode), [mode]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // rest position: the specimen, mapped through object-fit: cover anchored to the top edge
    const rest = () => {
      const r = el.getBoundingClientRect();
      const s = Math.max(r.width / W, r.height / H);
      return { x: r.width / 2 + (TOMATO.cx - W / 2) * s, y: TOMATO.cy * s, rad: Math.max(120, TOMATO.r * s * 2) };
    };
    let cur = { ...rest(), rad: 0 };
    let target = rest();
    let raf = 0;
    const tick = () => {
      const k = reduce ? 1 : 0.14;
      cur = { x: cur.x + (target.x - cur.x) * k, y: cur.y + (target.y - cur.y) * k, rad: cur.rad + (target.rad - cur.rad) * k };
      el.style.setProperty('--mx', `${cur.x.toFixed(1)}px`);
      el.style.setProperty('--my', `${cur.y.toFixed(1)}px`);
      el.style.setProperty('--mr', `${cur.rad.toFixed(1)}px`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target = { x: e.clientX - r.left, y: e.clientY - r.top, rad: Math.min(320, Math.max(150, r.width * 0.18)) };
    };
    const leave = () => (target = rest());
    const resize = () => (target = rest());
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', move);
    el.addEventListener('pointerleave', leave);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', move);
      el.removeEventListener('pointerleave', leave);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return (
    <div ref={ref} className={`rr rr--${mode}`}>
      <svg className="rr__photo" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin slice" role="img" aria-label={alt}>
        <image href={assetUrl(src)} width={W} height={H} />
        {title && (
          <>
            <TitleText text={title} />
            <image href={assetUrl(CUTOUT.src)} x={CUTOUT.x} y={CUTOUT.y} width={CUTOUT.w} height={CUTOUT.h} />
          </>
        )}
      </svg>
      <div className="rr__tech">
        <TechnicalLamp title={title} />
      </div>
      <div className="rr__glow" aria-hidden="true" />
      <div className="rr__ring" aria-hidden="true" />
      <div className="rr__modes" role="group" aria-label="Lens style" onPointerDown={(e) => e.stopPropagation()}>
        {(['dark', 'blueprint'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'is-active' : ''} onClick={() => pick(m)}>
            {m === 'dark' ? 'Dark' : 'Blueprint'}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
