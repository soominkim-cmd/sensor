import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Wordmark } from './Wordmark';
import { project } from '../config/project';

export function Header() {
  const { pathname } = useLocation();
  const onOverview = pathname === '/';
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!onOverview) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? window.scrollY / max : 0);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [onOverview]);

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="wordmark" aria-label={`${project.name} — Overview`}>
          <Wordmark />
        </Link>
      </div>
      {onOverview && (
        <div className="site-header__progress" aria-hidden="true">
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      )}
    </header>
  );
}
