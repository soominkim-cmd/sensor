import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TechnicalFigure } from './TechnicalFigure';
import { assets, assetUrl, type AssetKey } from '../config/assets';

/** true when the asset has a real image (placeholders are not shown on the Overview) */
export const hasImage = (a: AssetKey) => !!assets[a].src;

/* -------------------------------------------------------------------------
   Shared: scroll progress through a tall section (sticky stage inside).
   No scroll locking — the page scrolls normally, the stage just reads it.
   ------------------------------------------------------------------------- */
export function useScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      setP(Math.min(1, Math.max(0, -r.top / Math.max(1, span))));
    };
    const on = () => raf || (raf = requestAnimationFrame(update));
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return [ref, p] as const;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Interpolates a viewBox through keyframes; each stop holds, then moves to the next. */
export function viewBoxAt(stops: number[][], p: number) {
  const n = stops.length;
  const x = p * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  const local = x - i;
  // hold 40% of each segment at the stop, move during the rest
  const t = ease(Math.min(1, Math.max(0, (local - 0.4) / 0.6)));
  const a = stops[i];
  const b = stops[i + 1];
  const vb = a.map((v, k) => v + (b[k] - v) * t);
  const active = local < 0.7 ? i : i + 1;
  return { vb: vb.map((v) => v.toFixed(1)).join(' '), active };
}

/* -------------------------------------------------------------------------
   Radial carousel — images ride a large circular orbit; the active one sits
   at the top of the arc, larger. Drag, swipe, arrow keys or buttons.
   ------------------------------------------------------------------------- */
export interface CarouselItem {
  key: string;
  title: string;
  caption?: string;
  render: () => ReactNode;
  /** element inside that keeps its own drag (e.g. a 3D viewer) */
  ownDrag?: boolean;
}

export function RadialCarousel({ items, label }: { items: CarouselItem[]; label: string }) {
  const n = items.length;
  const [pos, setPos] = useState(0); // continuous index
  const [dragging, setDragging] = useState(false);
  const st = useRef({ x: 0, start: 0, w: 1 });
  const active = ((Math.round(pos) % n) + n) % n;
  const go = (d: number) => setPos((p) => Math.round(p) + d);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-own-drag]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    st.current = { x: e.clientX, start: pos, w: e.currentTarget.clientWidth };
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - st.current.x;
    setPos(st.current.start - dx / (st.current.w * 0.42));
  };
  const up = () => {
    if (!dragging) return;
    setDragging(false);
    setPos((p) => Math.round(p));
  };

  const step = 36; // orbit spacing in degrees
  return (
    <div className="rc" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className={`rc__stage${dragging ? ' is-dragging' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDragStart={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') go(-1);
          if (e.key === 'ArrowRight') go(1);
        }}
        tabIndex={0}
      >
        {items.map((it, i) => {
          // signed distance from the active slot, wrapped
          let d = i - pos;
          d = ((((d + n / 2) % n) + n) % n) - n / 2;
          const a = (d * step * Math.PI) / 180;
          const R = 1.1; // orbit radius in card widths
          const x = Math.sin(a) * R * 100;
          const y = (1 - Math.cos(a)) * R * 100 * 1.333; // % of the card height (4:3)
          const s = 1 - Math.min(0.5, Math.abs(d) * 0.24);
          const isActive = i === active;
          return (
            <figure
              key={it.key}
              className={`rc__item${isActive ? ' is-active' : ''}`}
              style={{
                transform: `translate(-50%, 0) translate(${x}%, ${y}%) rotate(${d * step * 0.5}deg) scale(${s})`,
                zIndex: 10 - Math.round(Math.abs(d) * 2),
                opacity: Math.abs(d) > 1.6 ? 0 : 1,
                pointerEvents: Math.abs(d) > 1.6 ? 'none' : undefined,
              }}
              aria-hidden={!isActive}
              onClick={() => !isActive && setPos((p) => Math.round(p) + Math.round(d))}
            >
              <div className="rc__media" {...(it.ownDrag && isActive ? { 'data-own-drag': '' } : {})}>
                {it.render()}
              </div>
            </figure>
          );
        })}
      </div>
      <div className="rc__bar">
        <button type="button" className="rc__btn" aria-label="Previous" onClick={() => go(-1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 L5 8 L10 13" />
          </svg>
        </button>
        <div className="rc__label" aria-live="polite">
          <span className="rc__title">{items[active].title}</span>
          {items[active].caption && <span className="rc__cap">{items[active].caption}</span>}
        </div>
        <button type="button" className="rc__btn" aria-label="Next" onClick={() => go(1)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3 L11 8 L6 13" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   Chooser — a fixed large image area and a list; picking an item swaps the
   image (mask wipe) and the text together. Size never changes.
   ------------------------------------------------------------------------- */
export interface ChoiceItem {
  asset: AssetKey;
  title: string;
  body: string;
}

export function Chooser({ items: all, ratio = '4 / 3', label }: { items: ChoiceItem[]; ratio?: string; label: string }) {
  const items = all.filter((c) => hasImage(c.asset));
  const [i, setI] = useState(0);
  const it = items[Math.min(i, items.length - 1)];
  if (!it) return null;
  return (
    <div className="chooser">
      <div className="chooser__media" style={{ aspectRatio: ratio }}>
        <div key={it.asset} className="swap-in">
          <TechnicalFigure asset={it.asset} ratio={ratio} />
        </div>
      </div>
      <div className="chooser__side">
        <ul className="chooser__list" role="tablist" aria-label={label}>
          {items.map((c, k) => (
            <li key={c.asset}>
              <button type="button" role="tab" aria-selected={k === i} className={k === i ? 'is-active' : ''} onClick={() => setI(k)}>
                {c.title}
              </button>
            </li>
          ))}
        </ul>
        <p key={it.asset} className="chooser__body ko c-secondary swap-text">
          {it.body}
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   Before / After — same frame, the other state is revealed over it.
   ------------------------------------------------------------------------- */
export function BeforeAfter({ before, after, title, body, note }: { before: AssetKey; after: AssetKey; title: string; body: string; note: string }) {
  const [state, setState] = useState<'before' | 'after'>('before');
  const both = hasImage(before) && hasImage(after);
  return (
    <article className="ba">
      {both && (
        <>
      <div className="ba__frame">
        <div className="ba__layer">
          <TechnicalFigure asset={before} ratio="4 / 3" />
        </div>
        <div className={`ba__layer ba__layer--after${state === 'after' ? ' is-on' : ''}`} aria-hidden={state !== 'after'}>
          <TechnicalFigure asset={after} ratio="4 / 3" />
        </div>
      </div>
      <div className="ba__toggle" role="group" aria-label={`${title}: before or after`}>
        {(['before', 'after'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={state === s} className={state === s ? 'is-active' : ''} onClick={() => setState(s)}>
            {s === 'before' ? 'Before' : 'After'}
          </button>
        ))}
      </div>
        </>
      )}
      <h4 className="ba__title ko">{title}</h4>
      <p className="ko c-secondary ba__body">{body}</p>
      <p className="ba__note ko">{note}</p>
    </article>
  );
}

/* -------------------------------------------------------------------------
   Filmstrip — three equal panels on one baseline; swipe on phones.
   ------------------------------------------------------------------------- */
export function Filmstrip({ items: all }: { items: { asset: AssetKey; title: string; body: string }[] }) {
  const items = all.filter((it) => hasImage(it.asset));
  if (!items.length) return null;
  return (
    <ol className="film">
      {items.map((it) => (
        <li key={it.asset} className="film__panel">
          <TechnicalFigure asset={it.asset} ratio="4 / 5" />
          <h4 className="film__title">{it.title}</h4>
          <p className="ko c-secondary film__body">{it.body}</p>
        </li>
      ))}
    </ol>
  );
}

/* -------------------------------------------------------------------------
   Scroll burst — two renders from the same camera. The image holds in place
   while the page scrolls; one more scroll step switches instantly to the
   ruptured state, scrolling back restores it. No scroll locking.
   ------------------------------------------------------------------------- */
export function PressReveal({ base, burst }: { base: AssetKey; burst: AssetKey }) {
  const [ref, p] = useScrollProgress<HTMLDivElement>();
  const on = p > 0.5;
  return (
    <div ref={ref} className="press">
      <div className="press__sticky">
        <div className="press__stage" role="img" aria-label={on ? 'Concept render: the tomato bursts between the light head and the platform' : 'Render of the lamp'}>
          <span className="press__layer">
            <TechnicalFigure asset={base} ratio="4 / 3" />
          </span>
          <span className={`press__layer press__layer--burst${on ? ' is-on' : ''}`} aria-hidden={!on}>
            <TechnicalFigure asset={burst} ratio="4 / 3" />
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
   Swatches — material samples side by side. The picked one opens wide, the
   others fold into narrow strips that still show their surface.
   ------------------------------------------------------------------------- */
export function Swatches({ items: all, label }: { items: ChoiceItem[]; label: string }) {
  const items = all.filter((c) => hasImage(c.asset));
  const [i, setI] = useState(0);
  if (!items.length) return null;
  return (
    <div className="cmfs" role="tablist" aria-label={label}>
      {items.map((c, k) => {
        const on = k === i;
        const e = assets[c.asset];
        return (
          <button
            key={c.asset}
            type="button"
            role="tab"
            aria-selected={on}
            className={`cmfs__item${on ? ' is-on' : ''}`}
            onClick={() => setI(k)}
            onMouseEnter={() => setI(k)}
            onFocus={() => setI(k)}
          >
            <img className="cmfs__img" src={assetUrl(e.src!)} alt={e.alt} loading="lazy" draggable={false} />
            <span className="cmfs__label">{c.title}</span>
            <span className="cmfs__text">
              <span className="cmfs__title">{c.title}</span>
              <span className="cmfs__body ko">{c.body}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------
   Sequence — interaction steps in one frame. Steps advance on their own
   while the frame is on screen (paused on hover or focus); each step's rule
   fills as its time runs. Clicking a step jumps to it.
   ------------------------------------------------------------------------- */
const STEP_MS = 4200;
export function Sequence({ items: all, label }: { items: ChoiceItem[]; label: string }) {
  const items = all.filter((c) => hasImage(c.asset));
  const [i, setI] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cycle, setCycle] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.45 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const running = visible && !paused && !reduce && items.length > 1;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setI((k) => (k + 1) % items.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [running, i, cycle, items.length]);
  if (!items.length) return null;
  const go = (k: number) => {
    setI(k);
    setCycle((c) => c + 1);
  };
  return (
    <div
      ref={ref}
      className={`seq${running ? ' is-running' : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="seq__frame">
        {items.map((c, k) => {
          const e = assets[c.asset];
          return (
            <img
              key={c.asset}
              className={`seq__img${k === i ? ' is-on' : ''}`}
              src={assetUrl(e.src!)}
              alt={e.alt}
              aria-hidden={k !== i}
              loading="lazy"
              draggable={false}
            />
          );
        })}
      </div>
      <ol className="seq__steps" role="tablist" aria-label={label}>
        {items.map((c, k) => (
          <li key={c.asset}>
            <button type="button" role="tab" aria-selected={k === i} className={k === i ? 'is-on' : k < i ? 'is-done' : ''} onClick={() => go(k)}>
              <span className="seq__thumb">
                <img src={assetUrl(assets[c.asset].src!)} alt="" loading="lazy" draggable={false} />
              </span>
              <span className="seq__rule">
                <span key={`${i}-${cycle}`} className="seq__fill" style={{ animationDuration: `${STEP_MS}ms` }} />
              </span>
              <span className="seq__title">{c.title}</span>
              <span className="seq__body ko">{c.body}</span>
            </button>
          </li>
        ))}
      </ol>
      <p key={i} className="seq__now ko c-secondary swap-text">{items[i].body}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------
   PlaceReveal — the final lamp starts empty; clicking (or tapping) the
   platform drops the tomato onto it. Clicking again lifts it off.
   ------------------------------------------------------------------------- */
export function PlaceReveal({ empty, specimen, alt }: { empty: string; specimen: string; alt: string }) {
  const [on, setOn] = useState(false);
  return (
    <button type="button" className={`place${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={on ? 'Remove the tomato' : 'Place the tomato'} onClick={() => setOn((v) => !v)}>
      <img className="place__base" src={assetUrl(empty)} alt={alt} draggable={false} />
      <span className="place__shadow" aria-hidden="true" />
      <img className="place__tomato" src={assetUrl(specimen)} alt="" aria-hidden="true" draggable={false} />
      <span className="place__hint">{on ? 'Click to remove' : 'Click to place the tomato'}</span>
    </button>
  );
}
