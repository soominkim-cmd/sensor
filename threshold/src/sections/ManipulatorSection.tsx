import { Reveal } from '../components/Reveal';
import { Turntable360, type TurntableMarker } from '../components/robotics/Turntable360';
import { H04LineFrame, useH04Frames } from '../components/robotics/H04LineModel';
import { H04_TURNTABLE } from '../config/turntable';
import type { ModelAnchors } from '../robotics/h04Model3D';

const POINTS: (TurntableMarker & { key: keyof ModelAnchors; body: string })[] = [
  { id: '01', key: 'base', label: 'Circular Base', body: '낮고 넓은 원형 베이스와 볼트 서클을 가진 회전 테이블입니다.' },
  { id: '02', key: 'shoulder', label: 'Shoulder Joint', body: '두 장의 요크 플레이트 사이에 외곽 링, 베어링 레이스, 중심축을 둔 원형 관절입니다.' },
  { id: '03', key: 'link', label: 'Modular Arm Link', body: '평행한 두 장의 프레임, 내부 채널과 트러스 리브, 경량 창으로 구성한 알루미늄 링크입니다.' },
  { id: '04', key: 'elbow', label: 'Elbow Joint', body: '어깨와 같은 구조를 작은 지름으로 반복한 원형 관절입니다.' },
  { id: '05', key: 'forearm', label: 'Forearm', body: '부분 하우징으로 덮인 얇은 링크로 손목까지 이어집니다.' },
  { id: '06', key: 'flange', label: 'Wrist Interface', body: '손목 칼라와 볼트 플랜지가 손을 팔에 고정합니다.' },
  { id: '07', key: 'cable', label: 'Guided Cable', body: '링크 바깥면의 클립을 따라 케이블이 손목까지 안내됩니다.' },
  { id: '08', key: 'hand', label: 'Anthropomorphic Hand', body: '대향 엄지와 긴 손가락 3개, 반개방형 손바닥, 촉각 패드를 가진 네 손가락 손입니다.' },
];

const SPECS: [string, string][] = [
  ['Model', 'H04'],
  ['Configuration', 'Four-finger anthropomorphic hand'],
  ['Grasp Type', 'Spherical Grasp'],
  ['Finger Structure', 'Hybrid Rigid-Soft'],
  ['Articulation', 'Three major joints per long finger'],
  ['Actuation Concept', 'Tendon-driven'],
  ['Palm Structure', 'Semi-open Frame'],
  ['Tactile System', 'Distributed Contact Surface'],
  ['Arm Frame', 'Modular Aluminium Structure'],
  ['Joint Geometry', 'Circular'],
  ['Cable Routing', 'Guided'],
];


export function ManipulatorSection() {
  const src = H04_TURNTABLE.source;
  const { frames, viewBox } = useH04Frames(src.count);
  const [vx, vy, vw, vh] = viewBox.split(' ').map(Number);

  return (
    <section id="inspect" className="section inspect" aria-labelledby="inspect-title">
      <div className="container">
        <div className="inspect__grid">
          <Reveal className="inspect__viewer">
            <Turntable360
              source={src}
              startFrame={H04_TURNTABLE.startFrame}
              label="H04 manipulator, 360 degree viewer. Drag or use the arrow keys to rotate."
              ratio={src.type === 'procedural' ? `${vw} / ${vh}` : undefined}
              renderFrame={(i) => <H04LineFrame frame={frames[i]} viewBox={viewBox} label={`H04 line model, ${Math.round((i / src.count) * 360)} degrees`} />}
              markerAt={(i, id) => {
                const pt = POINTS.find((p) => p.id === id);
                if (!pt) return null;
                const a = frames[i].anchors[pt.key];
                return { x: ((a.x - vx) / vw) * 100, y: ((a.y - vy) / vh) * 100, front: a.front };
              }}
            />
            <p className="t-caption inspect__note ko">H04는 제작되지 않은 디자인 제안이며, 설계 형상으로 만든 24프레임 라인 모델입니다.</p>
          </Reveal>

          <div className="inspect__text">
            <h2 id="inspect-title" className="t-h1">Inspect H04</h2>
            <div className="ko t-body-lg c-secondary inspect__body">
              <p>H04는 토마토와 같이 연약한 대상을 감싸는 파지 방식을 탐색하기 위해 인간 손의 구조와 산업용 로봇의 기계적 조형을 결합한 가상의 로봇 디자인입니다. </p>
            </div>
          </div>
        </div>


        <Reveal className="manip__specs">
          <h3 className="t-h3">Robot Design Specifications</h3>
          <dl>
            {SPECS.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
