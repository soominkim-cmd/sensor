# Styles and Motion

현재 스타일의 기준 파일은 `src/index.css`이며, SVG 형상 계산은 `src/App.tsx`의 `MaterialObject`에 있다.

## 1. CSS 구성 규칙

1. 파일 첫 줄에서 Tailwind CSS v4를 import한다.
2. `:root`에 색상, 글꼴, 페이지 여백, radius, easing token을 정의한다.
3. 전역 element 기본값은 `@layer base` 안에 둔다.
4. 실제 화면은 `.site-*`, `.material-*`, `.preview-*`, `.graph-*` 같은 의미 기반 class로 스타일링한다.
5. 상태는 `.is-connected`, `.is-live`, `.is-active` modifier를 사용한다.

배경은 `--canvas` 위에 화면 상단 중앙 기준의 페일 블루 radial gradient를 겹친다. 데이터 섹션은 반투명 `--surface` 계열 배경과 1px 구분선을 사용한다.

## 2. 오브제 형상

`MaterialObject`는 `viewBox="0 0 600 410"` SVG를 사용한다. 오브제 바닥 `y=326`은 고정하고 압력에 따라 반너비와 반높이를 바꾼다.

```text
p = clamp(pressure, 0, 1)
deformation = clamp((p - 0.42) / 0.58)
halfWidth = 130 + p × 82
halfHeight = 130 - p × 76
sideRipple = deformation × 12
topDent = deformation × 12
```

형상은 닫힌 cubic Bézier path이며 단순 원형 scale이 아니다. 높은 압력에서 좌우 제어점과 상단 중심점이 더 크게 이동해 눌린 재질의 불균일함을 만든다.

## 3. 광원과 깊이

- 몸체: `--matter-highlight` → `--matter-mid` → `--matter-base` → `--matter-shadow` 선형 그라디언트
- 하이라이트: 좌상단 중심 radial gradient
- 외곽선: white에서 `--navy` 투명색으로 이어지는 1.5px 그라디언트 stroke
- drop shadow: `dy = 12 - p × 4`, `stdDeviation = 15 - p × 5`
- 바닥 그림자: 압력과 함께 넓어지고 낮아지는 blur ellipse
- aura: 68% 크기의 radial gradient, `blur(1.6rem)`

## 4. 변형과 복원

오브제의 path 자체에는 CSS transition을 적용하지 않는다. `useSpringValue`가 매 animation frame마다 렌더링할 `smoothPressure`를 계산한다.

```text
displacement = target - current
velocity = (velocity + displacement × 0.085) × 0.78
current = current + velocity
```

- 압력이 올라갈 때와 내려갈 때 동일한 물리 계산을 사용한다.
- 입력이 줄면 남은 velocity를 유지하며 Rest 형태로 복원된다.
- 값은 최종적으로 `0–1`로 clamp한다.
- aura transform만 `120ms linear` transition을 사용한다.
- aura opacity는 `5.5s ease-in-out infinite`로 `0.72 ↔ 1` 사이를 호흡한다.

## 5. 그래프 스타일

- SVG viewBox: `0 0 720 120`
- 값의 Y 좌표: `110 - value × 94`
- 선: `--blue`, 2.5px, round cap/join
- Preview: `stroke-dasharray: 7 7`
- 실제 센서: 실선
- 면적: `--blue` opacity `0.18`에서 `0`으로 사라지는 gradient
- 배경 grid: 세 개의 dashed `--line` 가로선
- 화면 표시 높이: `9rem`

## 6. 반응형 레이아웃

### 961px 이상

- hero: `intro / object / controls` 3열
- 열 비율: `minmax(11rem, .72fr) minmax(30rem, 1.7fr) minmax(14rem, .8fr)`
- hero 최소 높이: `100svh - 5rem`
- 데이터와 상태 grid: 약 `1.8fr / .7fr`, gap `4rem`

### 681–960px

- hero를 단일 열로 변경한다.
- 오브제 최대 너비는 `38rem`.
- interaction 영역은 `1fr / 1.4fr` 2열이다.
- Preview control은 사용 가능한 전체 너비를 사용한다.

### 680px 이하

- header 최소 높이는 `4.5rem`.
- header의 connection copy와 last received를 숨기고 마커는 유지한다.
- hero, interaction, data grid, status grid를 단일 열로 쌓는다.
- 오브제는 `calc(100% + 3rem)`로 수평 여백 안에서 확장한다.
- stage scale은 가로 overflow를 허용하며 각 step은 최소 `4.5rem`이다.

## 7. 색상 적용 규칙

- 기본 텍스트: `--ink`
- 설명: `--ink-soft`
- caption/axis: `--ink-faint`
- 인터랙션과 활성 단계: `--blue`, `--navy`
- Preview: `--preview`, `--preview-bg`, `--preview-line`
- Live: `--live`, `--live-bg`, 연결 border `#b8ddcf`
- Error: `--error`
- 상태색은 텍스트와 마커 형태를 반드시 동반한다.

## 8. 접근성 모션

`prefers-reduced-motion: reduce`일 때:

- `useSpringValue`는 target을 즉시 state에 반영한다.
- 모든 animation과 transition duration은 `0.01ms`로 축소한다.
- 반복 횟수는 1회로 제한한다.
- 자동 smooth scroll은 사용하지 않는다.
