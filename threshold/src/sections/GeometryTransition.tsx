import { useEffect, useRef, useState } from 'react';
import { TechnicalFigure } from '../components/TechnicalFigure';
import { Manipulator, CircularJointGlyph } from '../components/robotics/H04';
import { Tomato } from '../components/graphics/Tomato';
import { TRANSITION_GEOMETRY as G } from '../config/chapters';
import { ARM, HERO_POSE, handToScene, GRIP_CENTRE, R } from '../robotics/h04';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const STEPS = [
  { at: 0, text: '조명 렌더링 위에 원형 광원, 원형 적재판, 압력 센서의 도면이 겹쳐집니다.' },
  { at: 0.22, text: '원형 적재판과 압력 센서로 확대합니다. 물체의 하중이 입력되는 지점입니다.' },
  { at: 0.45, text: '적재판의 원형은 외곽 링, 베어링, 중심축을 갖춘 H04의 원형 관절로 이어집니다.' },
  { at: 0.65, text: '평행한 알루미늄 프레임은 모듈형 팔 프레임으로 이어집니다.' },
  { at: 0.9, text: '원형 구조와 평행 프레임을 계승한 H04의 전체 구조입니다.' },
];

// robot placed inside the 1000 × 1000 stage
const RK = 1000 / 700;
const RX = 130;
const RY = 140;
const toStage = (x: number, y: number) => [(x - RX) * RK, (y - RY) * RK] as const;
const pose = HERO_POSE();
const held = handToScene(pose, GRIP_CENTRE);

/**
 * Scroll-linked transition from the THRESHOLD lamp to the H04 robot.
 * The user's scroll drives every frame (no scroll-jacking, no autoplay).
 */
export function GeometryTransition() {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      setP(clamp(span > 0 ? -r.top / span : 0));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);

  const draw = ease(seg(p, 0.02, 0.2));
  const zoom = ease(seg(p, 0.22, 0.45));
  const joint = ease(seg(p, 0.45, 0.62));
  const pull = ease(seg(p, 0.65, 0.9));
  const done = ease(seg(p, 0.9, 1));

  // platform ellipse → top-view circle → shoulder joint
  const pl = { x: G.platform.x * 10, y: G.platform.y * 10, rx: G.platform.rx * 10, ry: G.platform.ry * 10 };
  const [sx, sy] = toStage(ARM.shoulder[0], ARM.shoulder[1]);
  const jr = ARM.w1 * 0.95 * RK;
  const cx = pull > 0 ? lerp(500, sx, pull) : lerp(pl.x, 500, zoom);
  const cy = pull > 0 ? lerp(500, sy, pull) : lerp(pl.y, 500, zoom);
  const rx = pull > 0 ? lerp(300, jr, pull) : lerp(pl.rx, 300, zoom);
  const ry = pull > 0 ? lerp(300, jr, pull) : lerp(pl.ry, 300, zoom);
  const imgScale = lerp(1, 3.4, zoom);
  const imgOpacity = (1 - zoom * 0.92) * (1 - joint);
  const reveal = lerp(0, 1500, pull);
  const step = [...STEPS].reverse().find((s) => p >= s.at) ?? STEPS[0];

  return (
    <section className="geo" ref={ref} aria-label="From the lamp platform to the H04 joint">
      <div className="geo__sticky">
        <div className="container geo__grid">
          <div className="geo__stage">
            <div className="geo__img" style={{ transform: `scale(${imgScale.toFixed(3)})`, transformOrigin: `${G.platform.x}% ${G.platform.y}%`, opacity: imgOpacity }}>
              <TechnicalFigure asset="offloadTransition" ratio="1 / 1" />
            </div>
            <svg className="geo__svg tech" viewBox="0 0 1000 1000" role="img" aria-label={step.text}>
              <defs>
                <clipPath id="geo-reveal">
                  <circle cx={sx} cy={sy} r={reveal} />
                </clipPath>
              </defs>
              {/* technical overlay on the lamp */}
              <g opacity={1 - zoom}>
                <ellipse cx={G.lightHead.x * 10} cy={G.lightHead.y * 10} rx={G.lightHead.rx * 10} ry={G.lightHead.ry * 10} className="ln-str" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - draw} />
                <path d={`M${pl.x} ${G.lightHead.y * 10 - 60} L${pl.x} ${pl.y + 90}`} className="ln-axis" opacity={draw} />
                <rect x={(G.sensor.x - G.sensor.w / 2) * 10} y={G.sensor.y * 10} width={G.sensor.w * 10} height={G.sensor.h * 10} className="ln-str" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - draw} />
                <g opacity={draw} className="geo__labels">
                  <text x={G.lightHead.x * 10 + G.lightHead.rx * 10 + 24} y={G.lightHead.y * 10 + 8}>Circular light head</text>
                  <text x={pl.x + pl.rx + 24} y={pl.y + 8}>Circular platform</text>
                  <text x={(G.sensor.x + G.sensor.w / 2) * 10 + 24} y={G.sensor.y * 10 + 28}>Pressure sensor</text>
                </g>
              </g>
              {/* the platform circle, carried through the whole sequence */}
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} className="ln-sil" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - draw} />
              {zoom > 0 && pull < 1 && (
                <g opacity={zoom * (1 - joint)}>
                  <ellipse cx={cx} cy={cy} rx={rx * 0.62} ry={ry * 0.62} className="ln-mesh" />
                  <ellipse cx={cx} cy={cy} rx={rx * 0.24} ry={ry * 0.24} className="ln-mesh" />
                  <rect x={cx - rx * 0.16} y={cy - ry * 0.1} width={rx * 0.32} height={ry * 0.2} className="ln-str" />
                  <text x={cx + rx * 0.2} y={cy + ry * 0.04} className="geo__label-in">Load cell</text>
                </g>
              )}
              {joint > 0 && (
                <g opacity={joint * (1 - pull)} transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)})`}>
                  <CircularJointGlyph r={rx} />
                </g>
              )}
              {pull > 0 && (
                <g clipPath="url(#geo-reveal)" transform={`scale(${RK}) translate(${-RX} ${-RY})`}>
                  <g opacity={done}>
                    <Tomato cx={held[0]} cy={held[1]} r={R} />
                  </g>
                  <Manipulator pose={pose} />
                </g>
              )}
            </svg>
          </div>
          <ol className="geo__steps" aria-hidden="true">
            {STEPS.map((s) => (
              <li key={s.at} className={s === step ? 'is-active' : ''}>
                <span className="ko">{s.text}</span>
              </li>
            ))}
          </ol>
          <p className="geo__caption ko" aria-live="polite">
            {step.text}
          </p>
        </div>
      </div>
    </section>
  );
}
