# PressureControl

> 실제 코드: `App` 내부 `.preview-control`. `PressureControl`이라는 별도 React 컴포넌트는 현재 없다.

## 1. 컴포넌트 역할

유효한 센서 데이터가 없을 때 사용자가 SOFT MATTER의 변형과 데이터 표현을 시험하는 Preview 전용 입력이다.

## 2. 시각적 구성

- `Preview pressure` label
- 현재 퍼센트 output
- horizontal range input
- `Rest / Compressed` endpoint label
- Preview가 센서와 분리되었다는 안내 문구

## 3. 사용 토큰

`--blue`, `--navy`, `--line-strong`, `--surface-strong`, `--ink-faint`, `--preview`.

## 4. 크기 및 간격

- 최대 너비 `17rem`
- 상단 margin `1.5rem`
- 상단 padding `1.35rem`
- track `0.18rem`
- WebKit thumb `0.95rem`, white border `0.2rem`
- range hit area 높이 `1.25rem`

## 5. 상태 및 Variant

유일한 표시 variant는 Preview이다. `hasSensorData === false`일 때만 렌더링한다. 범위는 정수 `0–100`, 초기값은 `0`.

## 6. 인터랙션

slider change마다 `nextValue / 100`을 clamp하고:

1. `previewPressure`를 갱신한다.
2. 이전 이력의 마지막 31개에 새 값을 추가해 최대 32개를 유지한다.
3. CSS custom property `--range-progress`로 track 진행 영역을 갱신한다.

input은 `aria-describedby="preview-note"`로 안내문과 연결된다.

## 7. 데이터 연결 관계

센서 측정값이 없을 때 `previewPressure`가 `targetPressure`가 된다. `previewHistory`는 graph와 min/average/max의 입력이 되고 통계는 `%` 단위로 표시된다. Preview 값은 Supabase나 Serial로 전송하지 않는다.

## 8. 반응형 규칙

- 681–960px: interaction grid에서 전체 열 너비 사용, 상단 margin 제거
- 680px 이하: connection UI 아래 단일 열, 상단 padding `1rem`

## 9. Do / Don't

### Do

- 센서 데이터가 없을 때만 표시한다.
- 현재 값과 endpoint label을 함께 제공한다.
- `ADC —`와 Preview `%`를 분명히 구분한다.

### Don't

- Preview 입력을 실제 센서 calibration으로 설명하지 않는다.
- Preview 값을 데이터베이스에 저장하지 않는다.
- 센서 데이터가 들어온 뒤 slider를 계속 표시하지 않는다.
- 범위를 `0–1023` ADC slider로 바꾸지 않는다.
