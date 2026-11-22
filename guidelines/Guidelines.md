# SOFT MATTER Design System

SOFT MATTER는 FSR402 압력값을 숫자 중심 대시보드가 아니라 **형태가 눌리고 다시 복원되는 디지털 물질**로 번역하는 인터랙티브 웹 경험이다. 이 문서는 현재 구현인 `src/App.tsx`와 `src/index.css`를 기준으로 하며, 별도 명시가 없는 한 문서의 이름보다 실제 코드의 이름과 동작을 우선한다.

## 1. 핵심 철학

1. **Pressure becomes form**: 압력은 먼저 오브제의 폭, 높이, 곡률, 그림자 변화로 읽혀야 한다.
2. **Material, not dashboard**: 메인 경험은 카드나 수치 묶음이 아니라 하나의 큰 물성 오브제를 중심으로 구성한다.
3. **Quiet precision**: 정보는 작고 정교하게 배치하고, 그래프와 상태 UI는 오브제와 경쟁하지 않는다.
4. **Source honesty**: 실제 센서와 Preview 입력을 색상, 문구, 그래프 선 스타일, 단위로 구분한다.
5. **Responsive tactility**: 입력은 즉시 목표값을 바꾸되 스프링 보간으로 탄성과 복원감을 만든다.

## 2. 시각적 디자인 원칙

- 쿨 그레이 캔버스 위에 페일 블루 오브제를 배치한다.
- 화면의 가장 높은 시각적 위계는 `MaterialObject`와 압력 퍼센트이다.
- 큰 여백, 얇은 선, 작은 캡션으로 전시형 인터페이스의 정숙함을 유지한다.
- 오브제는 단색 원이 아니라 4단계 몸체 그라디언트, 방사형 하이라이트, 외곽선, 내부 표면선, 확산 그림자로 표현한다.
- 상태는 색만으로 전달하지 않고 텍스트와 원형 마커를 함께 사용한다.
- 불필요한 카드 컨테이너나 장식적 스위치를 추가하지 않는다.

## 3. 사용자 인터랙션 규칙

- 실제 센서 데이터가 없을 때만 Preview pressure 슬라이더를 표시한다.
- Web Serial 버튼은 연결 전 `Connect FSR402`, 연결 후 `Disconnect FSR402`로 동작한다.
- Web Serial 포트 선택 취소는 오류로 표시하지 않는다.
- 센서가 연결되어도 유효한 첫 측정값이 오기 전에는 Preview Mode를 유지하고 `Waiting for data`를 표시한다.
- 키보드 포커스는 `--navy` 2px 아웃라인으로 보장한다.
- `prefers-reduced-motion: reduce`에서는 스프링값을 즉시 적용하고 반복 애니메이션과 전환을 사실상 중지한다.

## 4. 압력에 따른 오브제 변형

입력은 `0–1023 ADC` 또는 Preview `0–100%`를 `0–1` 범위로 정규화한 값 `p`로 처리한다.

| 속성 | 현재 계산 |
| --- | --- |
| 반너비 | `130 + p × 82` |
| 반높이 | `130 - p × 76` |
| 바닥 기준선 | SVG `y = 326` 고정 |
| 추가 변형량 | `clamp((p - 0.42) / 0.58)` |
| 측면 ripple | `deformation × 12` |
| 상단 dent | `deformation × 12` |
| 바닥 그림자 `rx` | `92 + p × 82` |
| 바닥 그림자 `ry` | `12 - p × 3` |
| 후광 scale | X `1 + p × 0.12`, Y `1 - p × 0.18` |

- 낮은 압력에서는 구형에 가까운 실루엣을 유지한다.
- `p > 0.42`부터 상단 눌림과 측면 ripple이 증가한다.
- 압력이 증가할수록 오브제는 넓어지고 낮아지며 바닥은 같은 위치에 고정된다.
- 표면의 밝은 선과 어두운 선은 압력에 따라 opacity와 곡률이 증가한다.
- 목표값은 프레임마다 `velocity = (velocity + displacement × 0.085) × 0.78`로 보간한다.
- displacement와 velocity가 모두 `0.0005` 미만이면 목표값에 정착한다.

### 응답 단계

| 단계 | 정규화 범위 |
| --- | --- |
| Rest | `0 ≤ p < 0.12` |
| Soft | `0.12 ≤ p < 0.45` |
| Pressed | `0.45 ≤ p < 0.78` |
| Compressed | `0.78 ≤ p ≤ 1` |

## 5. 컴포넌트 사용 규칙

현재 별도 React 함수로 존재하는 UI는 `App`, `ConnectionMark`, `MaterialObject`, `PressureGraph`, `StageScale`이다. 문서 폴더의 `ProductHeader`, `ConnectionControl`, `PressureControl`은 현재 `App` 내부의 마크업 영역을 설명하는 문서명이며, 별도 export 컴포넌트가 아니다.

- `App`: 데이터 연결, 상태, 계산, 페이지 조합을 담당한다.
- `MaterialObject`: 정규화 압력만 받아 순수하게 SVG 물성을 렌더링한다.
- `PressureGraph`: 정규화된 최근 값과 Preview 여부를 받는다.
- `ConnectionMark`: 유효 센서 데이터 유무를 원형 상태로 표현한다.
- `StageScale`: 현재 물성 단계 하나를 활성화한다.

## 6. Do / Don't

### Do

- 오브제를 화면의 시각적 중심으로 유지한다.
- 실제 센서와 Preview 소스를 모든 정보 영역에서 일관되게 구분한다.
- Preview 통계는 `%`, 실제 센서 통계는 `ADC`로 표시한다.
- 압력을 너비, 높이, 곡률, 광원, 그림자의 복합 변화로 표현한다.
- 색상과 간격은 `src/index.css`의 CSS custom properties와 기존 수치를 재사용한다.
- 반응형과 reduced-motion 동작을 함께 유지한다.

### Don't

- Preview 값을 실제 ADC 측정값처럼 표시하지 않는다.
- 데이터가 없는데 `Live sensor data`, `Receiving data`, connected green 상태를 표시하지 않는다.
- 오브제를 단순한 CSS scale 원으로 대체하지 않는다.
- 과도한 bounce, 고속 회전, 강한 깜빡임을 추가하지 않는다.
- 그래프나 수치가 메인 오브제보다 강한 대비와 위계를 갖게 하지 않는다.
- 현재 구현에 없는 달, 검은 배경, LED 스위치, 다크 테마를 디자인 시스템 요소로 추가하지 않는다.

## 7. 관련 문서

- [프로젝트 및 데이터 설정](./setup.md)
- [스타일과 모션](./styles.md)
- [디자인 토큰](./tokens.md)
- [App shell](./components/AppShell.md)
- [Header](./components/ProductHeader.md)
- [Material object](./components/SoftMatterObject.md)
- [Pressure graph](./components/PressureChart.md)
- [Connection controls](./components/ConnectionControl.md)
- [Preview pressure control](./components/PressureControl.md)
