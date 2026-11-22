# AppShell

> 실제 코드: `App` 함수와 최상위 `.site-shell`. `AppShell`이라는 별도 React 컴포넌트는 현재 없다.

## 1. 컴포넌트 역할

페이지 전체 구조를 조합하고 Supabase, Web Serial, Preview 상태를 하나의 렌더링 흐름으로 연결한다.

## 2. 시각적 구성

`site-header` → hero 성격의 `experience-section` → `data-section` → footer 순서이다. 캔버스에는 상단 중앙의 옅은 radial glow가 있고 전체 overflow는 숨긴다.

## 3. 사용 토큰

`--canvas`, `--surface`, `--ink`, `--ink-faint`, `--line`, `--space-page`.

## 4. 크기 및 간격

- shell 최소 높이: `100vh`
- desktop header 최소 높이: `5rem`
- hero 최소 높이: `calc(100svh - 5rem)`
- data section 세로 padding: `5.5rem`
- footer 세로 padding: `1.5rem`

## 5. 상태 및 Variant

별도 prop variant는 없다. `hasSensorData`에 따라 sensor/live와 Preview 표현이 갈리고, `dataSource`는 `Web Serial`, `Supabase`, `Preview` 중 하나이다.

## 6. 인터랙션

App이 Serial connect/disconnect, Preview slider, Realtime subscription을 소유한다. shell 자체에는 클릭 동작이 없다.

## 7. 데이터 연결 관계

센서 state → 활성 소스 선택 → 정규화 → spring pressure → object/readout/stage, 그리고 active values → graph/statistics로 전달한다.

## 8. 반응형 규칙

- 960px 이하에서 hero가 1열이 된다.
- 680px 이하에서 데이터와 상태 grid도 1열이 된다.
- 페이지 여백은 모든 크기에서 `clamp(1.25rem, 4vw, 4.5rem)`이다.

## 9. Do / Don't

### Do

- 오브제 중심의 위계를 유지한다.
- data section과 footer를 얇은 구분선으로 나눈다.
- source selection은 현재 우선순위를 유지한다.

### Don't

- 페이지 전체를 카드 대시보드로 바꾸지 않는다.
- shell에 새로운 전역 상태 라이브러리가 이미 있는 것처럼 문서화하지 않는다.
- Preview와 센서 입력을 동시에 오브제에 합산하지 않는다.
