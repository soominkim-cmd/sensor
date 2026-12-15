import { useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { NavigationTab } from '../components/NavigationTab';
import { StatusIndicator } from '../components/StatusIndicator';
import { SensorReadout } from '../components/interface/SensorReadout';
import { PressureGauge } from '../components/PressureGauge';
import { LightToggle } from '../components/LightToggle';
import { Tomato } from '../components/graphics/Tomato';
import type { LightState } from '../types/hardware';

const COLORS = [
  { name: 'Background Primary', token: '--color-bg-primary', hex: '#14171C', bp: '#0B1D45', use: '페이지 기본 배경' },
  { name: 'Background Secondary', token: '--color-bg-secondary', hex: '#1B1C1E', bp: '#10265A', use: '이미지 프레임, 조명 스위치 배경' },
  { name: 'Background Elevated', token: '--color-bg-elevated', hex: '#242528', bp: '#163170', use: '연결 설정 패널, 그리드 도식' },
  { name: 'Primary', token: '--color-text-primary', hex: '#E5E5E5', bp: '#E8EEFA', use: '제목, 본문, 주요 수치, 로봇 외곽선, 게이지 활성 영역, 완료 표시' },
  { name: 'Secondary', token: '--color-text-secondary', hex: '#A3A3A3', bp: '#A9B8D9', use: '설명 본문, 로봇 내부 구조선, 기준축, 케이블, 접촉 패드' },
  { name: 'Muted', token: '--color-text-muted', hex: '#626262', bp: '#6F82AE', use: '캡션, 라벨, 단위' },
  { name: 'Divider', token: '--color-border', hex: '#333333', bp: '#2A447F', use: '디바이더, 게이지 비활성 영역, 그래프 그리드' },
  { name: 'Signal Red', token: '--color-signal-red', hex: '#FF2828', bp: '#FF2828', use: '토마토 입자에만 사용합니다. 두 테마에서 같은 값을 쓰며 다른 UI 요소에는 사용하지 않습니다.' },
];

const TYPE = [
  { name: 'Display', cls: 't-display', font: 'Inter', d: '96 / 600 / 1.02', m: '48', sample: 'THRESHOLD' },
  { name: 'H1', cls: 't-h1', font: 'Inter', d: '72 / 600 / 1.08', m: '40', sample: 'Designed Around Contact' },
  { name: 'H2', cls: 't-h2', font: 'Inter', d: '48 / 500 / 1.15', m: '32', sample: 'Between Contact and Damage.' },
  { name: 'H3', cls: 't-h3', font: 'Inter', d: '28 / 500 / 1.3', m: '22', sample: 'Adaptive Grasping' },
  { name: 'Body Large', cls: 't-body-lg ko', font: 'Pretendard', d: '18 / 400 / 1.7', m: '16', sample: '물리적 압력 입력을 통해 비손상 파지 동작을 탐색합니다.' },
  { name: 'Body', cls: 't-body ko', font: 'Pretendard', d: '16 / 400 / 1.7', m: '15', sample: '적재판 위에 토마토를 올려놓아 주세요.' },
  { name: 'Caption', cls: 't-caption', font: 'Inter / Pretendard', d: '13 / 400 / 1.5', m: '12', sample: 'Conceptual illustration. Not experimental data.' },
  { name: 'Technical Data', cls: 't-data', font: 'IBM Plex Mono', d: '32 / 500 / 1.1', m: '24', sample: '69.7' },
  { name: 'Primary Sensor Data', cls: 't-data-primary', font: 'IBM Plex Mono', d: '56 / 500 / 1.0', m: '48', sample: '19.5' },
];

const SPACING = [4, 8, 12, 16, 24, 32, 48, 64, 80, 96, 128, 160];
const SPACE_USE: Record<number, string> = {
  4: '상태 표시 내부 간격',
  8: '버튼 아이콘 간격, 라벨과 값',
  12: '모바일 그리드 간격, 목록 행',
  16: '버튼 좌우 여백, 데이터 그룹',
  24: 'Desktop 그리드 간격, 버튼 좌우 여백',
  32: 'Tablet 좌우 여백, Interface 섹션 간격',
  48: '블록 사이 간격',
  64: 'Desktop 좌우 여백, 제목 아래',
  80: '모바일 섹션 간격',
  96: 'Tablet 섹션 간격',
  128: 'Desktop 섹션 간격',
  160: '대형 화면 섹션 간격',
};
const RADII = [
  { v: '0px', use: '콘텐츠 영역, 이미지, 도판' },
  { v: '4px', use: 'Primary, Secondary Button, QR' },
  { v: '8px', use: '연결 설정 패널' },
  { v: '12px', use: '스마트폰 화면 프레임' },
  { v: '999px', use: '상태 표시, 조명 스위치, 접촉 패드' },
];

const VIZ = [
  { name: '외곽 구조선', spec: 'Technical White, 0.85px', use: '로봇 실루엣', cls: 'ln-sil' },
  { name: '내부 구조선', spec: 'Technical Grey, 0.32px', use: '골격, 프로파일 채널', cls: 'ln-mesh' },
  { name: '와이어프레임', spec: 'Technical White 42%, 0.22px', use: '단면 링, 표면 격자', cls: 'ln-wire' },
  { name: '기준축', spec: 'Technical Grey, 0.35px dashed', use: '관절축, 작업 위치', cls: 'ln-axis' },
  { name: '접촉 벡터', spec: 'Technical White, 1.1px', use: '가상 힘 방향', cls: 'ln-force' },
];

function Swatch({ c }: { c: (typeof COLORS)[number] }) {
  return (
    <li className="ds-swatch">
      <span className="ds-swatch__pair">
        <span className="ds-swatch__chip" style={{ background: c.hex }} title="Dark Technical" />
        <span className="ds-swatch__chip" style={{ background: c.bp }} title="Deep Cobalt Blueprint" />
      </span>
      <span className="ds-swatch__name">{c.name}</span>
      <span className="t-mono ds-swatch__hex">
        {c.hex} / {c.bp}
      </span>
      <span className="t-mono ds-swatch__token">{c.token}</span>
      <span className="ko ds-swatch__use">{c.use}</span>
    </li>
  );
}

function Comp({ title, use, children }: { title: string; use: string; children: ReactNode }) {
  return (
    <div className="ds-comp">
      <div className="ds-comp__head">
        <h4 className="ds-comp__title">{title}</h4>
        <p className="ko c-secondary">{use}</p>
      </div>
      <div className="ds-comp__demo">{children}</div>
    </div>
  );
}

function State({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-state">
      {children}
      <span className="ds-state__label">{label}</span>
    </div>
  );
}

export function DesignSystemSection() {
  const [light, setLight] = useState<LightState>('off');
  const [gauge, setGauge] = useState(0.42);
  const toggleDemo = () => {
    setLight(light === 'on' ? 'turningOff' : 'turningOn');
    setTimeout(() => setLight((l) => (l === 'turningOn' ? 'on' : 'off')), 600);
  };
  return (
    <div id="design-system" className="ds ds--embedded">
      <div>
        <div className="ds__head">
          <p className="ko t-body-lg c-secondary ds__lead">
            Overview와 Interface는 하나의 디자인 시스템을 공유합니다. 아래의 토큰과 컴포넌트는 이 페이지와 모바일 Interface의 실제 코드에서 그대로 사용합니다.
          </p>
        </div>

        <div className="ds__block">
          <h3 className="t-h2">Color</h3>
          <div className="ds-themes">
            <p className="ko c-secondary">
              두 테마는 같은 토큰 이름과 역할을 공유하며 값만 바뀝니다. 왼쪽 칩은 <strong>Dark Technical</strong>, 오른쪽 칩은 <strong>Deep Cobalt Blueprint</strong> 값을 표시합니다. Overview는 Dark Technical로 고정하고, 모바일 Interface에서만 두 테마를 전환합니다.
            </p>
          </div>
          <ul className="ds-colors">
            {COLORS.map((c) => (
              <Swatch key={c.token} c={c} />
            ))}
          </ul>
          <p className="t-caption ko">Monochromatic Interface와 Signal Red Specimen 원칙을 따릅니다. UI, 로봇, 컨베이어, 게이지, 상태 표시, 그래프는 무채색만 사용하고, Signal Red는 화면에서 유일한 유채색인 토마토 입자에만 사용합니다. 연결, 완료, 오류, 파열 상태는 텍스트, 아이콘 모양, 명도 차이로 구분합니다. 사진과 렌더링 이미지의 색상은 UI 토큰과 별도로 취급합니다.</p>
        </div>

        <div className="ds__block">
          <h3 className="t-h2">Typography</h3>
          <p className="ko c-secondary ds__note">영문 Inter, 국문 Pretendard, 수치와 기술 데이터 IBM Plex Mono. 크기는 clamp()로 Mobile에서 Desktop까지 자연스럽게 변합니다.</p>
          <ul className="ds-type">
            <li className="ds-type__head" aria-hidden="true">
              <span>Style</span>
              <span>Desktop size / weight / line-height</span>
              <span>Mobile</span>
              <span>Font</span>
            </li>
            {TYPE.map((t) => (
              <li key={t.name} className="ds-type__row">
                <span className="ds-type__name">{t.name}</span>
                <span className="t-mono">{t.d}</span>
                <span className="t-mono">{t.m}px</span>
                <span>{t.font}</span>
                <p className={`ds-type__sample ${t.cls}`}>{t.sample}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="ds__block ds__split">
          <div>
            <h3 className="t-h2">Spacing</h3>
            <p className="ko c-secondary ds__note">4px 단위를 기반으로 12단계 scale을 구성했습니다.</p>
            <ul className="ds-space">
              {SPACING.map((s) => (
                <li key={s}>
                  <span className="t-mono ds-space__v">{s}</span>
                  <span className="ds-space__bar" style={{ width: Math.min(s, 160) }} />
                  <span className="ko c-secondary ds-space__use">{SPACE_USE[s]}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="t-h2">Radius</h3>
            <p className="ko c-secondary ds__note">콘텐츠 영역은 직각을 유지하고, 버튼과 작은 기능 UI에만 radius를 적용합니다.</p>
            <ul className="ds-radius">
              {RADII.map((r) => (
                <li key={r.v}>
                  <span className="ds-radius__shape" style={{ borderTopLeftRadius: r.v === '999px' ? 40 : r.v }} />
                  <span className="t-mono">{r.v}</span>
                  <span className="ko c-secondary">{r.use}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="ds__block">
          <h3 className="t-h2">Components</h3>
          <div className="ds-comps">
            <Comp title="Primary Button" use="한 화면에서 가장 중요한 행동에 사용합니다. Explore Interface, Start Experiment, Reset Experiment가 해당합니다.">
              <State label="Default">
                <Button>Start Experiment</Button>
              </State>
              <State label="Hover">
                <Button className="is-hover">Start Experiment</Button>
              </State>
              <State label="Focus">
                <Button className="is-focus">Start Experiment</Button>
              </State>
              <State label="Disabled">
                <Button disabled>Start Experiment</Button>
              </State>
            </Comp>
            <Comp title="Secondary Button" use="보조 행동에 사용합니다. End Experiment, Remove Specimen, Export CSV가 해당합니다.">
              <State label="Default">
                <Button variant="secondary">End Experiment</Button>
              </State>
              <State label="Hover">
                <Button variant="secondary" className="is-hover">
                  End Experiment
                </Button>
              </State>
              <State label="Disabled">
                <Button variant="secondary" disabled>
                  End Experiment
                </Button>
              </State>
            </Comp>
            <Comp title="Navigation Tab" use="텍스트와 얇은 언더라인으로 현재 위치를 표시합니다. 사이트 헤더와 Interface의 실험 전환에 사용합니다.">
              <NavigationTab
                ariaLabel="Navigation tab example"
                items={[
                  { to: '/', label: 'Overview', end: true },
                  { to: '/interface', label: 'Interface' },
                ]}
              />
            </Comp>
            <Comp title="Connection Status" use="색 대신 텍스트와 표시 모양으로 구분합니다. Connected는 채운 원, Connecting은 회전하는 링, Disconnected는 빈 원, Error는 마름모, Demo Mode는 점선 원으로 표시합니다. Demo Mode는 Connected로 표시하지 않습니다.">
              <State label="Demo">
                <StatusIndicator state="connected" mode="demo" />
              </State>
              <State label="Connecting">
                <StatusIndicator state="connecting" mode="live" />
              </State>
              <State label="Connected">
                <StatusIndicator state="connected" mode="live" />
              </State>
              <State label="Disconnected">
                <StatusIndicator state="disconnected" mode="live" />
              </State>
              <State label="Error">
                <StatusIndicator state="error" mode="live" />
              </State>
            </Comp>
            <Comp title="Technical Data Display" use="큰 수치와 데이터 출처(Measured, Simulated, Demo input)를 항상 함께 표시합니다.">
              <div className="ds-wide">
                <SensorReadout label="Relative input" value="19.5" unit="/ 100" source="Measured" />
              </div>
            </Comp>
            <Comp title="Input Gauge" use="원형 적재판의 형태를 게이지에 적용했습니다. 활성 영역은 흰색, 비활성 영역은 짙은 회색으로 나누고 가상 파열 기준을 눈금으로 표시합니다.">
              <PressureGauge value={gauge} threshold={0.92} label="Input gauge" source="sample" size={150} />
              <input
                className="slider ds-gauge-slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(gauge * 100)}
                onChange={(e) => setGauge(Number(e.target.value) / 100)}
                style={{ ['--fill' as string]: `${gauge * 100}%` }}
                aria-label="Sample gauge value"
              />
            </Comp>
            <Comp title="Light Toggle" use="Station Light. 명령을 보낸 것만으로 켜짐을 표시하지 않고, 보드의 응답을 받은 뒤 상태를 갱신합니다.">
              <State label="Interactive sample">
                <LightToggle state={light} onToggle={toggleDemo} virtual />
              </State>
              <State label="Command Failed">
                <LightToggle state="failed" />
              </State>
              <State label="Disabled">
                <LightToggle state="off" disabled />
              </State>
            </Comp>
          </div>
        </div>

        <div className="ds__block">
          <h3 className="t-h2">Visualization Tokens</h3>
          <ul className="ds-viz">
            {VIZ.map((v) => (
              <li key={v.name}>
                <svg viewBox="0 0 160 40" className="tech" aria-hidden="true">
                  <path d="M8 20 L152 20" className={v.cls} />
                </svg>
                <span>{v.name}</span>
                <span className="t-mono c-muted">{v.spec}</span>
                <span className="ko c-secondary">{v.use}</span>
              </li>
            ))}
            <li>
              <svg viewBox="0 0 160 80" className="tech" aria-hidden="true">
                <Tomato cx={80} cy={42} r={32} lat={7} lon={14} />
              </svg>
              <span>토마토 입자</span>
              <span className="t-mono c-muted">Signal Red #FF2828, dither dots</span>
              <span className="ko c-secondary">정사각 격자 위 다섯 단계의 점 크기로 입체와 표면 얼룩을 표현합니다</span>
            </li>
            <li>
              <svg viewBox="0 0 160 80" className="tech" aria-hidden="true">
                <path d="M8 70 L152 70" className="ln-str" style={{ stroke: 'var(--color-border)' }} />
                <path d="M8 66 L40 64 L60 36 L100 30 L120 50 L152 52" className="ln-sil" />
                <path d="M100 10 L100 72" style={{ stroke: 'var(--color-technical-white)', strokeWidth: 1.5 }} />
              </svg>
              <span>센서 데이터 그래프</span>
              <span className="t-mono c-muted">Technical White 0.85px, lattice 0.22px</span>
              <span className="ko c-secondary">측정 입력을 실선으로 그리고, 가상 파열 이벤트는 굵은 실선과 굵은 라벨로 구분합니다</span>
            </li>
            <li>
              <svg viewBox="0 0 160 80" className="tech" aria-hidden="true">
                <Tomato cx={44} cy={42} r={30} lat={7} lon={12} calyx={false} />
                <Tomato cx={116} cy={42} r={30} compress={1} shatter={0.62} />
              </svg>
              <span>안정 상태 / 가상 손상 상태</span>
              <span className="t-mono c-muted">Signal Red particles</span>
              <span className="ko c-secondary">입자 밀집, 이탈, 비대칭 파열</span>
            </li>
          </ul>
        </div>

      </div>
    </div>
  );
}
