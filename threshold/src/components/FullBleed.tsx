import { useEffect, useRef, useState, type ElementType, type ReactNode } from 'react';
import { assets, assetUrl, type AssetKey } from '../config/assets';

function useInOnce<T extends Element>(margin = '0px 0px -15% 0px') {
  const ref = useRef<T>(null);
  const [inView, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return set(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (set(true), io.disconnect()), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [margin]);
  return [ref, inView] as const;
}

interface FullBleedProps {
  asset: AssetKey;
  /** Black overlay strength, 0.2–0.7. */
  overlay?: number;
  /** Extra gradient where text sits. */
  shade?: 'none' | 'left' | 'bottom' | 'center';
  align?: 'center' | 'left' | 'bottom-left';
  height?: 'screen' | 'tall' | 'medium';
  focal?: string;
  credit?: ReactNode;
  children?: ReactNode;
  label: string;
}

/**
 * Full-bleed photograph with a black overlay and type set directly on it.
 * Enters with a mask (the frame opens from an inset) rather than a fade-up.
 * The photo is cropped with object-fit: cover — never stretched.
 */
export function FullBleed({ asset, overlay = 0.5, shade = 'none', align = 'center', height = 'screen', focal = '50% 50%', credit, children, label }: FullBleedProps) {
  const a = assets[asset];
  const [ref, inView] = useInOnce<HTMLElement>();
  return (
    <section ref={ref} className={`fb fb--${height} fb--${align}${inView ? ' is-in' : ''}`} aria-label={label}>
      <div className="fb__frame">
        {a.src && <img className="fb__img" src={assetUrl(a.src)} alt={a.alt} style={{ objectPosition: focal }} loading="lazy" />}
        <div className="fb__overlay" style={{ opacity: overlay }} />
        {shade !== 'none' && <div className={`fb__shade fb__shade--${shade}`} />}
      </div>
      <div className="fb__content container">{children}</div>
      {credit && <p className="fb__credit">{credit}</p>}
    </section>
  );
}

/** Title revealed through a mask: the line rises inside its own box once, on entering. */
export function MaskTitle({ as: Tag = 'h2', className = '', children, id }: { as?: ElementType; className?: string; children: ReactNode; id?: string }) {
  const [ref, inView] = useInOnce<HTMLElement>('0px 0px -10% 0px');
  return (
    <Tag ref={ref} id={id} className={`mask-title ${className}${inView ? ' is-in' : ''}`}>
      <span className="mask-title__inner">{children}</span>
    </Tag>
  );
}
