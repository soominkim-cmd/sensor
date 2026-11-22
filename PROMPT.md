# SOFT MATTER Reproduction Prompt

다음 프롬프트는 현재 구현된 SOFT MATTER 압력 센서 웹사이트를 같은 컨셉과 기능 범위로 재현하기 위한 기준이다.

---

React 19, TypeScript, Vite 8, Tailwind CSS v4 기반의 단일 페이지 웹사이트를 만든다. 프로젝트 이름은 **SOFT MATTER**이며 FSR402 압력 센서의 `0–1023` 값을 눈에 보이는 디지털 물성으로 번역하는 전시형 인터페이스다.

## 디자인 컨셉

- 숫자 중심의 산업용 대시보드가 아니라 하나의 크고 부드러운 SVG 오브제를 화면 중심에 둔다.
- 배경은 검정이 아닌 쿨 오프화이트 `#f4f7f9`이며, 오브제는 페일 블루 계열의 반투명 실리콘 질감으로 표현한다.
- 큰 여백, 얇은 구분선, 작은 uppercase caption, 절제된 딥 네이비 타이포그래피를 사용한다.
- 카드 UI와 과도한 장식을 피하고 object, 상태, 그래프의 정보 위계를 명확히 한다.
- 실제 센서는 green, Preview Mode는 amber, 오류는 muted red로 구분하되 색상만 사용하지 말고 텍스트와 상태 마커를 함께 제공한다.

## 메인 오브제

- SVG viewBox는 `0 0 600 410`이다.
- 정규화 압력 `p`는 `0–1`이다.
- 오브제 바닥 `y=326`은 고정한다.
- 반너비는 `130 + p × 82`, 반높이는 `130 - p × 76`으로 계산한다.
- `deformation = clamp((p - 0.42) / 0.58)`을 사용해 높은 압력에서 상단 dent와 측면 ripple을 각각 최대 12만큼 추가한다.
- 닫힌 cubic Bézier path, 4단계 blue gradient, radial highlight, 미세한 edge stroke, clipped surface line, drop shadow, 바닥 ellipse shadow를 사용한다.
- 단순한 원 scale 애니메이션으로 대체하지 않는다.
- pressure target은 `requestAnimationFrame` 기반 spring으로 보간한다. 매 프레임 `velocity = (velocity + displacement × 0.085) × 0.78`을 적용한다.
- 압력이 줄면 같은 spring으로 원래 구형에 가깝게 복원한다.
- 후광은 압력에 따라 X 방향으로 최대 1.12배, Y 방향으로 0.82배까지 눌리고 5.5초 주기로 약하게 호흡한다.

## 센서와 데이터

- Supabase 환경 변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 사용한다.
- `readings` 테이블에서 `value`, `created_at`을 최근 100개 조회하고 `INSERT`를 Realtime으로 구독한다.
- Web Serial API는 사용자 버튼으로 연결하며 baud rate는 `115200`이다.
- Serial stream은 줄바꿈 단위의 숫자만 허용하고 `0–1023` 범위를 검증한다.
- 데이터 우선순위는 유효값이 있는 Web Serial, Supabase, Preview 순서다.
- Web Serial 포트가 열렸지만 유효한 첫 값이 없으면 `Waiting for data`를 표시한다.
- 유효한 센서 데이터가 없을 때만 `0–100%` Preview slider를 표시한다.
- Preview 값은 데이터베이스에 저장하지 않고 실제 ADC 값처럼 표시하지 않는다.

## 정보 구조

1. Header: SOFT MATTER brand, 설명, Sensor status, 원형 상태 마커, last received time
2. Hero: eyebrow, “Make pressure visible.” headline, 메인 material object, pressure `%`, ADC 또는 `ADC —`, 현재 단계
3. Interaction: FSR402 connect/disconnect button, Supabase 상태, 오류, 조건부 Preview slider
4. Data section: pressure graph, Minimum/Average/Maximum, sensor state, 4단계 response scale
5. Footer: SOFT MATTER copyright, FSR402 material interface

압력 단계:

- Rest: `0–11%`
- Soft: `12–44%`
- Pressed: `45–77%`
- Compressed: `78–100%`

그래프:

- 최근 정규화 값을 `720 × 120` SVG에 표시한다.
- 실제 센서는 blue 실선, Preview는 `7 7` 점선이다.
- 실제 통계는 ADC, Preview 통계는 `%` 단위다.

## 반응형과 접근성

- 960px 초과에서는 hero를 intro/object/control의 3열로 구성한다.
- 960px 이하에서는 hero를 1열로 바꾸고 interaction을 2열로 구성한다.
- 680px 이하에서는 모든 주요 grid를 1열로 쌓고 header의 상세 상태 문구는 숨기되 상태 마커는 유지한다.
- range input과 button에 명확한 focus-visible outline을 제공한다.
- `prefers-reduced-motion: reduce`에서는 spring을 즉시 반영하고 반복 애니메이션과 transition을 사실상 제거한다.
- 현재 구현 범위에 없는 로그인, 저장 버튼, calibration flow, tooltip, 다크 테마, 달 이미지, LED 스위치는 추가하지 않는다.

## 구현 기준

- 전역 색상과 핵심 간격은 `src/index.css`의 CSS custom properties로 관리한다.
- UI와 런타임은 현재처럼 `src/App.tsx` 중심으로 구현할 수 있다.
- 실제 데이터 소스와 Preview를 문구, 단위, 선 스타일, 상태색으로 일관되게 구분한다.
- 오브제가 항상 가장 높은 시각적 위계를 갖게 한다.

---

세부 값과 컴포넌트별 규칙은 `guidelines/` 문서를 기준으로 검증한다.
