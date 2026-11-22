# ProductHeader

> 실제 코드: `App` 내부 `<header className="site-header">`. `ProductHeader`라는 별도 React 컴포넌트는 현재 없다.

## 1. 컴포넌트 역할

브랜드 정체성, 현재 입력 상태, 마지막 데이터 수신 시각을 페이지 상단에서 요약한다.

## 2. 시각적 구성

- 좌측: `SOFT MATTER` brand와 `Pressure-responsive digital material`
- 우측: Sensor status label/value, `ConnectionMark`, Last data label/value
- 하단: 1px 반투명 divider

## 3. 사용 토큰

`--ink`, `--ink-faint`, `--line`, `--preview`, `--preview-bg`, `--preview-line`, `--live`, `--live-bg`, `--space-page`.

## 4. 크기 및 간격

- 최소 높이 `5rem`, mobile `4.5rem`
- padding `1.25rem var(--space-page)`
- brand gap `1rem`
- status group gap `0.85rem`
- ConnectionMark `1.75rem × 1.75rem`
- last received 최소 너비 `6.8rem`

## 5. 상태 및 Variant

- 유효 데이터 있음: `{Web Serial|Supabase} active`, connected mark
- Serial 연결됐지만 데이터 없음: `Waiting for data`
- 센서 데이터 없음: `Preview mode`
- 마지막 데이터 없음: `No sensor data`

## 6. 인터랙션

직접 조작 요소는 없다. 연결 마커는 `aria-hidden`이며 상태 의미는 인접 텍스트가 제공한다.

## 7. 데이터 연결 관계

`hasSensorData`, `dataSource`, `serialConnected`, `latestMeasurement.time`을 사용한다. connected 여부는 포트 연결 자체가 아니라 유효한 활성 센서 데이터 존재 여부이다.

## 8. 반응형 규칙

680px 이하에서는 brand를 2행으로 배치하고 `.connection-copy`와 `.last-received`를 숨긴다. `ConnectionMark`는 유지한다.

## 9. Do / Don't

### Do

- 브랜드와 상태를 짧게 유지한다.
- 상태 텍스트와 마커를 함께 제공한다.
- 데이터가 실제로 있을 때만 green connected mark를 사용한다.

### Don't

- header에 Preview slider나 그래프를 넣지 않는다.
- Serial port가 열렸다는 이유만으로 센서 데이터를 수신 중이라고 표시하지 않는다.
- 모바일에서 상태 마커까지 제거하지 않는다.
