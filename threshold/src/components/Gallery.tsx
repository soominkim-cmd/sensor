import { useEffect, useRef, useState } from 'react';
import { TechnicalFigure } from './TechnicalFigure';
import type { AssetKey } from '../config/assets';

export interface GalleryItem {
  asset: AssetKey;
  title: string;
  body?: string;
}

/**
 * Horizontal gallery: swipe or scroll sideways, use the arrows, or pick an
 * image by name. One image is shown large at a time, the next one peeks in.
 */
export function Gallery({ items, label, ratio = '4 / 3' }: { items: GalleryItem[]; label: string; ratio?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const slides = [...el.children] as HTMLElement[];
        const mid = el.scrollLeft + el.clientWidth * 0.35;
        let best = 0;
        slides.forEach((s, i) => {
          if (Math.abs(s.offsetLeft - mid) < Math.abs(slides[best].offsetLeft - mid)) best = i;
        });
        setActive(best);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const go = (i: number) => {
    const el = track.current;
    const s = el?.children[i] as HTMLElement | undefined;
    if (!el || !s) return;
    el.scrollTo({ left: s.offsetLeft - el.offsetLeft, behavior: 'smooth' });
    setActive(i);
  };

  return (
    <div className="gal" role="region" aria-roledescription="carousel" aria-label={label}>
      <div className="gal__bar">
        <div className="gal__tabs" role="tablist" aria-label={`${label} images`}>
          {items.map((it, i) => (
            <button key={it.asset} type="button" role="tab" aria-selected={i === active} className={i === active ? 'is-active' : ''} onClick={() => go(i)}>
              {it.title}
            </button>
          ))}
        </div>
        <div className="gal__arrows">
          <button type="button" aria-label="Previous image" disabled={active === 0} onClick={() => go(active - 1)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M10 3 L5 8 L10 13" />
            </svg>
          </button>
          <button type="button" aria-label="Next image" disabled={active === items.length - 1} onClick={() => go(active + 1)}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6 3 L11 8 L6 13" />
            </svg>
          </button>
        </div>
      </div>
      <div className="gal__track" ref={track} tabIndex={0}>
        {items.map((it, i) => (
          <figure key={it.asset} className={`gal__slide${i === active ? ' is-active' : ''}`} aria-label={`${i + 1} / ${items.length}: ${it.title}`}>
            <TechnicalFigure asset={it.asset} ratio={ratio} />
            <figcaption>
              <span className="gal__title">{it.title}</span>
              {it.body && <span className="gal__body ko">{it.body}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
