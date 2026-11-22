# SoftMatterObject

> 실제 React 함수명: `MaterialObject({ pressure })`. 문서 파일명은 요청 구조를 따르지만 구현에서는 `SoftMatterObject`라는 함수가 없다.

## 1. 컴포넌트 역할

정규화된 압력을 촉각적인 SVG 형태, 광원, 그림자, 후광으로 변환하는 메인 시각화이다.

## 2. 시각적 구성

- `.material-stage` 비율 컨테이너
- 압력에 따라 눌리는 `.material-aura`
- `600 × 410` SVG
- 몸체 path, clipped highlights와 surface lines
- blur 처리된 바닥 ellipse shadow

## 3. 사용 토큰

`--matter-highlight`, `--matter-mid`, `--matter-base`, `--matter-shadow`, `--shadow-blue`, `--navy`.

## 4. 크기 및 간격

- stage 너비: `min(100%, 42rem)`
- aspect ratio: `600 / 410`
- 960px 이하 최대 `38rem`
- 680px 이하 `calc(100% + 3rem)`, 좌우 margin `-1.5rem`
- aura: stage의 `68% × 68%`

## 5. 상태 및 Variant

별도 variant prop은 없으며 `pressure` 하나로 연속 변형한다. 표시 단계는 상위 App의 `getStage`가 Rest, Soft, Pressed, Compressed로 계산한다.

## 6. 인터랙션

오브제 자체는 조작하지 않는다. 센서 또는 Preview 입력의 결과를 표시한다. `aria-hidden="true"`로 장식적 시각화로 취급하고 실제 수치는 인접 pressure readout이 전달한다.

## 7. 데이터 연결 관계

`targetPressure`가 `useSpringValue`를 거쳐 `smoothPressure`가 되고, `MaterialObject pressure={smoothPressure}`로 전달된다. 입력 범위는 내부에서 다시 `0–1`로 clamp한다.

핵심 계산:

- `halfWidth = 130 + p × 82`
- `halfHeight = 130 - p × 76`
- `deformation = clamp((p - .42) / .58)`
- `sideRipple = deformation × 12`
- `topDent = deformation × 12`

## 8. 반응형 규칙

SVG viewBox와 aspect ratio는 유지하고 컨테이너 너비만 바꾼다. 작은 화면에서 더 넓게 보이도록 페이지 content width보다 3rem 크게 확장한다.

## 9. Do / Don't

### Do

- 바닥 기준선을 고정해 눌리는 인상을 유지한다.
- path, highlight, shadow를 같은 pressure에서 계산한다.
- reduced-motion에서 즉시 목표 형태로 전환한다.

### Don't

- 단순 원형 `scaleX/scaleY`만으로 대체하지 않는다.
- 오브제를 클릭 가능 컨트롤처럼 표현하지 않는다.
- 검은 배경이나 강한 네온 효과를 추가하지 않는다.
- 임의의 ADC 값을 컴포넌트 내부에서 직접 읽지 않는다.
