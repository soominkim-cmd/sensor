import { useEffect, useState, type ReactNode } from 'react';
import { MaskTitle } from './FullBleed';
import { CHAPTERS } from '../config/chapters';

type ChapterDef = (typeof CHAPTERS)[number];

/** A chapter of the Overview: an opener card followed by its sections. */
export function Chapter({ ch, children, opener = true }: { ch: ChapterDef; children: ReactNode; opener?: boolean }) {
  return (
    <div className="chapter" id={ch.id} data-chapter={ch.no}>
      {opener && (
        <header className="chapter__opener">
          <div className="container chapter__inner">
            <MaskTitle className="chapter__title t-display balance">{ch.title}</MaskTitle>
          </div>
        </header>
      )}
      {children}
    </div>
  );
}

/** Chapter index: a quiet list on wide screens, a sheet behind one button on phones. */
export function ChapterNav() {
  const [active, setActive] = useState<string>(CHAPTERS[0].id);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const els = CHAPTERS.map((c) => document.getElementById(c.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  const go = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setOpen(false);
  };
  const cur = CHAPTERS.find((c) => c.id === active) ?? CHAPTERS[0];
  return (
    <>
      <nav className="chnav" aria-label="Chapters">
        <ol>
          {CHAPTERS.map((c) => (
            <li key={c.id}>
              <button type="button" className={`chnav__item${c.id === active ? ' is-active' : ''}`} onClick={() => go(c.id)} aria-current={c.id === active ? 'true' : undefined}>
                <span className="chnav__label">{c.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="chsheet">
        <button type="button" className="chsheet__btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="chsheet__cur">{cur.title}</span>
        </button>
        {open && (
          <ol className="chsheet__list">
            {CHAPTERS.map((c) => (
              <li key={c.id}>
                <button type="button" className={c.id === active ? 'is-active' : ''} onClick={() => go(c.id)}>
                  {c.title}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </>
  );
}
