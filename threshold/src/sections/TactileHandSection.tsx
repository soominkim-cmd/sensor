import { AllegroHand as RobotMesh } from '../components/robotics/AllegroHand';
import { Tomato } from '../components/graphics/Tomato';
import { HERO_POSE, handToScene, GRIP_CENTRE, R, REGION_IDS } from '../robotics/h04';
import { useScrollProgress, viewBoxAt } from '../components/Explore';
import { useEffect, useRef, useState } from 'react';

const pose = HERO_POSE();
const held = handToScene(pose, GRIP_CENTRE);
const contact = [...REGION_IDS];

/**
 * Progressive zoom through one drawing of the Allegro Hand V5 Sense (official STL + URDF):
 * the whole hand, the palm, the fingers, a joint and a fingertip. The camera (viewBox) moves
 * with the scroll; dragging turns the hand around its vertical axis.
 */
const STOPS: { vb: number[]; title: string; body: string }[] = [
  { vb: [-330, 150, 1000, 600], title: 'Allegro Hand V5 Sense', body: 'Wonik Robotics의 상용 로봇 핸드를 기반으로 농업용 파지를 가상으로 프로토타이핑합니다.' },
  { vb: [230, 200, 420, 300], title: 'Palm', body: '손바닥 하우징에 네 손가락의 첫 관절이 모이고, 손목 플랜지로 이어집니다.' },
  { vb: [-60, 220, 640, 420], title: 'Fingers', body: '손가락 3개와 마주 보는 엄지 1개로 물체를 감싸 쥡니다.' },
  { vb: [110, 250, 300, 220], title: 'Joint', body: '손가락마다 관절 4개가 DC 모터로 구동되어 16개의 능동 자유도를 만듭니다.' },
  { vb: [60, 380, 300, 220], title: 'Fingertip', body: '손끝과 관절의 압력 센서가 접촉을 감지합니다.' },
];

/**
 * Product image (official render from the Wonik Robotics repository, MIT License):
 * the zoom stops after the first show the real hand. Focus boxes in image pixels (2048²).
 */
const PHOTO = `${import.meta.env.BASE_URL}assets/allegro/allegro-hand-v5-sense.webp`;
const PHOTO_FOCUS: number[][] = [
  [516, 115, 1484, 1873], // whole hand
  [560, 1080, 760, 760], // palm
  [500, 110, 860, 980], // fingers
  [740, 470, 420, 560], // joints of the middle finger
  [470, 60, 900, 430], // fingertips (pressure sensing)
];
/** Puts a focus box in the upper right of the stage (upper middle on phones), clear of the copy. */
const focusVB = ([x, y, w, h]: number[], narrow: boolean) => {
  if (narrow) {
    const W = w / 0.86;
    const H = Math.max(W * 1.35, h / 0.8);
    return [x + w / 2 - 0.5 * W, y + h / 2 - 0.45 * H, W, H];
  }
  const H = h / 0.62;
  const W = Math.max(H * 1.6, w / 0.5);
  return [x + w / 2 - 0.62 * W, y + h / 2 - 0.4 * H, W, H];
};
function useNarrow() {
  const q = '(max-width: 767px)';
  const [n, setN] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setN(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return n;
}

const SPECS: [string, string][] = [
  ['Manufacturer', 'Wonik Robotics'],
  ['Model', 'Allegro Hand V5 Sense'],
  ['Fingers', '4 Fingers (3 Fingers + 1 Thumb)'],
  ['Degrees of Freedom', '16 Active Degrees of Freedom'],
  ['Sensing', '16 Pressure Sensing Channels'],
  ['Actuation', 'DC Motor Actuation'],
  ['Feedback', 'Tactile Feedback'],
];

/** Horizontal drag turns the hand (yaw); vertical movement keeps scrolling the page. */
function useDragYaw(initial: number) {
  const [yaw, setYaw] = useState(initial);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  return {
    yaw,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        drag.current = { x: e.clientX, yaw };
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (!drag.current) return;
        setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.5);
      },
      onPointerUp: () => {
        drag.current = null;
      },
      onPointerCancel: () => {
        drag.current = null;
      },
    },
  };
}

export function TactileHandSection() {
  const [ref, p] = useScrollProgress<HTMLElement>();
  const { vb, active } = viewBoxAt(
    STOPS.map((s) => s.vb),
    p,
  );
  const s = STOPS[active];
  const narrow = useNarrow();
  const photo = viewBoxAt(PHOTO_FOCUS.map((f) => focusVB(f, narrow)), p).vb;
  const { yaw, handlers } = useDragYaw(-38);
  return (
    <section ref={ref} id="hand" className="pzoom" aria-labelledby="pzoom-title">
      <div className="pzoom__stage">
        <svg viewBox={vb} className={`tech pzoom__svg pzoom__svg--drag${active >= 1 ? ' is-off' : ''}`} role="img" aria-label="Allegro Hand V5 Sense drawing, from the whole hand to a fingertip. Drag to rotate." {...handlers}>
          <RobotMesh
            pose={pose}
            yaw={yaw}
            contact={active >= 3 ? contact : []}
            between={
              <g style={{ opacity: active >= 3 ? 0.4 : 1, transition: 'opacity 0.5s' }}>
                <Tomato cx={held[0]} cy={held[1]} r={R} compress={0.08 + 0.3 * (active / 4)} />
              </g>
            }
          />
        </svg>
        <svg viewBox={photo} className={`pzoom__svg pzoom__photo${active >= 1 ? ' is-on' : ''}`} aria-hidden={active < 1} role="img" aria-label={`Allegro Hand V5 Sense product image, ${s.title}`}>
          <image href={PHOTO} x={0} y={0} width={2048} height={2048} />
        </svg>
        <div className="container pzoom__copy">
          <ol className="pzoom__path" aria-label="Zoom levels">
            {STOPS.map((st, i) => (
              <li key={st.title} className={i === active ? 'is-active' : i < active ? 'is-past' : ''}>
                {st.title}
              </li>
            ))}
          </ol>
          <div key={s.title} className="pzoom__text swap-text">
            <h3 id="pzoom-title" className="t-h2">
              {s.title}
            </h3>
            <p className="ko c-secondary">{s.body}</p>
            {active === 0 && (
              <dl className="pzoom__specs">
                {SPECS.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            {active === 0 && (
              <p className="t-caption ko pzoom__note">
                손목 위의 연결 구조는 시각화를 위한 가상 마운트입니다. 3D 형상과 관절 구조: Wonik Robotics, allegro_hand_ros2_V5_Sense (MIT License).
              </p>
            )}
            {active >= 1 && <p className="t-caption ko pzoom__note">제품 이미지: Wonik Robotics, allegro_hand_ros2_V5_Sense (MIT License)</p>}
          </div>
        </div>
      </div>
    </section>
  );
}
