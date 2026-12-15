import { Button } from '../components/Button';
import { project } from '../config/project';
import { assets } from '../config/assets';
import { RenderReveal } from '../components/RenderReveal';

export function HeroSection() {
  const scrollQR = () => {
    const el = document.querySelector<HTMLElement>('.xp__scan') ?? document.getElementById('experience');
    if (!el) return;
    const head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height')) || 64;
    const r = el.getBoundingClientRect();
    const room = window.innerHeight - head;
    const top = window.scrollY + r.top - head - Math.max(16, (room - r.height) / 2);
    window.scrollTo({ top, behavior: 'smooth' });
  };
  const scrollNext = () => document.getElementById('background')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const hero = assets.heroRender;
  return (
    <section className="hero2" aria-labelledby="hero-title">
      <RenderReveal src={hero.src!} alt={hero.alt} title={project.name}>
        <div className="hero2__shade" aria-hidden="true" />
        <div className="hero2__type">
          <h1 id="hero-title" className="visually-hidden">
            {project.name}
          </h1>
          <p className="hero2__sub">{project.subtitle}</p>
        </div>
      </RenderReveal>
      <div className="container hero2__below">
        <p className="hero2__tagline t-display">{project.tagline}</p>
        <p className="hero2__concept ko t-body-lg">{project.concept.replace(/\.$/, '')}을 제안합니다.</p>
        <div className="hero__actions">
          <Button onClick={scrollQR}>Explore Interface</Button>
          <Button variant="text" onClick={scrollNext}>
            View Project
          </Button>
        </div>
      </div>
    </section>
  );
}
