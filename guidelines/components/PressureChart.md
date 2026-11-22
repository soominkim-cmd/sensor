# PressureChart

> 실제 React 함수명: `PressureGraph({ values, isPreview })`. `PressureChart`라는 별도 함수는 현재 없다.

## 1. 컴포넌트 역할

활성 입력의 최근 정규화 압력 흐름을 낮은 위계의 line/area graph로 표시한다.

## 2. 시각적 구성

- 세 개의 dashed horizontal grid line
- `720 × 120` SVG
- blue gradient area
- round cap/join polyline
- 좌우 시간 label

## 3. 사용 토큰

`--blue`, `--line`, `--ink-faint`.

## 4. 크기 및 간격

- 화면 그래프 높이 `9rem`
- wrapper 상단 padding `0.75rem`
- labels 상단 margin `0.6rem`
- line width `2.5`
- Y 범위: `16–110` (`110 - value × 94`)

## 5. 상태 및 Variant

- 실제 센서: 실선, `1 hour ago / Now`
- Preview: `7 7` 점선, `Preview start / Now`
- 값이 0개 또는 1개이면 동일 값 두 개로 보정해 유효한 polyline을 만든다.

## 6. 인터랙션

hover, tooltip, zoom은 현재 없다. SVG는 `role="img"`와 `aria-label="최근 압력 변화"`를 사용한다.

## 7. 데이터 연결 관계

`activeValues`를 받는다. 실제 센서에서는 활성 측정값을 `value / 1023`으로 정규화한 배열이고, Preview에서는 `previewHistory`이다. 그래프 아래 통계는 동일한 `activeValues`로 min/average/max를 계산한다.

## 8. 반응형 규칙

`preserveAspectRatio="none"`으로 컨테이너 전체 너비를 채운다. 680px 이하에서 graph와 metric list는 data grid의 단일 열로 쌓인다.

## 9. Do / Don't

### Do

- Preview 여부를 선 스타일과 label로 함께 표시한다.
- 값은 그래프에 전달하기 전에 `0–1` 범위로 유지한다.
- 오브제보다 낮은 시각적 대비를 유지한다.

### Don't

- Preview 그래프를 실선으로 표시하지 않는다.
- 현재 없는 tooltip이나 1시간 단위 sampling이 구현된 것처럼 설명하지 않는다.
- Preview 값에 ADC 단위를 사용하지 않는다.
