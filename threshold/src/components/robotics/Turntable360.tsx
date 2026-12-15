import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent, type PointerEvent } from 'react';
import { assetUrl } from '../../config/assets';
import { frameUrl, type TurntableSource } from '../../config/turntable';
import { prefersReducedMotion } from '../../simulation/useFrame';

export interface TurntableMarker {
  id: string;
  label: string;
}

interface Turntable360Props {
  source: TurntableSource;
  startFrame?: number;
  /** Renders frame i for the procedural source. */
  renderFrame?: (i: number) => ReactNode;
  /** Procedural marker positions per frame, in % of the viewer box. */
  markerAt?: (i: number, id: string) => { x: number; y: number; front: boolean } | null;
  markers?: TurntableMarker[];
  label: string;
  ratio?: string;
}

/**
 * Image-sequence 360° viewer. Drag (mouse or touch) or use the arrow keys to
 * rotate; frames wrap around. Works with a rendered image sequence or with a
 * procedural frame renderer — the interaction is identical.
 */
export function Turntable360({ source, startFrame = 0, renderFrame, markerAt, markers = [], label, ratio }: Turntable360Props) {
  const count = source.count;
  const [frame, setFrame] = useState(startFrame % count);
  const [touched, setTouched] = useState(false);
  const [loaded, setLoaded] = useState(source.type === 'procedural' ? count : 0);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; f: number; t: number; v: number } | null>(null);
  const spin = useRef(0);

  const urls = useMemo(
    () => (source.type === 'images' ? Array.from({ length: count }, (_, i) => assetUrl(frameUrl(source.pattern, i))) : []),
    [source, count],
  );

  // preload the whole sequence so rotation never waits on the network
  useEffect(() => {
    if (source.type !== 'images') return;
    let alive = true;
    let n = 0;
    urls.forEach((u) => {
      const img = new Image();
      img.onload = () => alive && setLoaded(++n);
      img.onerror = () => alive && setFailed(true);
      img.src = u;
    });
    return () => {
      alive = false;
    };
  }, [source.type, urls]);

  const wrap = useCallback((i: number) => ((Math.round(i) % count) + count) % count, [count]);
  const pxPerFrame = () => Math.max(8, (box.current?.clientWidth ?? 600) / (count * 0.9));

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    cancelAnimationFrame(spin.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, f: frame, t: performance.now(), v: 0 };
    setTouched(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    const dx = e.clientX - d.x;
    // drag right → object turns to show its left side
    const next = wrap(d.f - dx / pxPerFrame());
    d.v = (e.movementX || 0) / Math.max(1, now - d.t);
    d.t = now;
    setFrame(next);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || prefersReducedMotion()) return;
    // short inertia
    let v = -d.v * 16; // frames per second-ish
    let f = frame;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      v *= Math.pow(0.04, dt);
      f += (v * dt * 60) / pxPerFrame();
      setFrame(wrap(f));
      if (Math.abs(v) > 0.3) spin.current = requestAnimationFrame(step);
    };
    if (Math.abs(v) > 0.5) spin.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(spin.current), []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') setFrame((f) => wrap(f - 1));
    else if (e.key === 'ArrowRight') setFrame((f) => wrap(f + 1));
    else if (e.key === 'Home') setFrame(startFrame);
    else return;
    e.preventDefault();
    setTouched(true);
  };

  const angle = Math.round((frame / count) * 360);
  const ready = source.type === 'procedural' || loaded === count;
  const useImages = source.type === 'images' && !failed;

  return (
    <figure className="tt">
      <div
        ref={box}
        className={`tt__stage${drag.current ? ' is-dragging' : ''}`}
        style={{ aspectRatio: ratio ?? (source.type === 'images' ? source.ratio : undefined) }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={360 - 360 / count}
        aria-valuenow={angle}
        aria-valuetext={`${angle} degrees`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
      >
        {useImages ? (
          ready ? (
            <img className="tt__img" src={urls[frame]} alt="" draggable={false} />
          ) : (
            <p className="tt__loading t-mono">
              {loaded} / {count}
            </p>
          )
        ) : (
          renderFrame?.(frame)
        )}
        {ready &&
          markers.map((m) => {
            const p =
              source.type === 'images' && !failed
                ? source.markers?.[m.id]?.[frame]
                  ? { ...source.markers[m.id][frame], front: true }
                  : null
                : (markerAt?.(frame, m.id) ?? null);
            if (!p) return null;
            return (
              <span key={m.id} className={`tt__marker${p.front ? '' : ' is-back'}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-hidden="true">
                {m.id}
              </span>
            );
          })}
      </div>
      <figcaption className="tt__bar">
        <button type="button" className="tt__btn" aria-label="Rotate left" onClick={() => (setFrame((f) => wrap(f - 1)), setTouched(true))}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 L5 8 L10 13" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
        <span className={`tt__hint${touched ? ' is-quiet' : ''}`}>Drag to rotate</span>
        <span className="tt__ticks" aria-hidden="true">
          {Array.from({ length: count }).map((_, i) => (
            <span key={i} className={i === frame ? 'is-on' : ''} />
          ))}
        </span>
        <button type="button" className="tt__btn" aria-label="Rotate right" onClick={() => (setFrame((f) => wrap(f + 1)), setTouched(true))}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6 3 L11 8 L6 13" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </figcaption>
    </figure>
  );
}
