# ConnectionControl

> 실제 코드: `App`의 `.interaction-copy` 내부 Serial button, Supabase status, error text와 재사용 함수 `ConnectionMark`. `ConnectionControl`이라는 별도 React 컴포넌트는 현재 없다.

## 1. 컴포넌트 역할

사용자가 FSR402 Web Serial 연결을 시작하거나 해제하고, Supabase 연결 상태 및 오류를 확인하게 한다.

## 2. 시각적 구성

- 안내 문구: `Apply pressure to transform the material.`
- 점이 포함된 secondary-style Serial button
- `Supabase · {status}` microcopy
- Serial 또는 Supabase 오류 text

## 3. 사용 토큰

`--ink`, `--ink-soft`, `--ink-faint`, `--line-strong`, `--blue`, `--surface-strong`, `--navy`, `--live`, `--error`, `--radius-small`.

## 4. 크기 및 간격

- button 최소 높이 `2.3rem`
- padding `0.55rem 0.8rem`
- 내부 gap `0.55rem`
- 안내문 최대 너비 `14rem`
- error 최대 너비 `17rem`
- button 상태 dot `0.4rem`

## 5. 상태 및 Variant

- disconnected: `Connect FSR402`, neutral dot
- connected: `Disconnect FSR402`, live green dot
- Supabase: `Connecting`, `Connected`, `Not configured`, `Error`, `Disconnected`
- error: `serialError || supabaseError` 중 Serial 오류가 우선 표시

## 6. 인터랙션

- disconnected click → port chooser → `115200` baud open → read loop
- connected click → reader cancel → task 종료 대기 → port close
- hover → blue border, white surface, `translateY(-1px)`
- focus-visible → 2px navy outline, 3px offset

## 7. 데이터 연결 관계

버튼은 `serialConnected`에 따라 `connectSerial` 또는 `disconnectSerial`을 실행한다. 연결 상태와 실제 데이터 수신 상태는 다르며, 페이지의 live 상태는 `hasSensorData`를 기준으로 한다.

## 8. 반응형 규칙

- desktop: hero 우측 하단
- 681–960px: Preview control과 함께 `1fr / 1.4fr` 2열 interaction 영역
- 680px 이하: 단일 열, 안내문 최대 너비 해제

## 9. Do / Don't

### Do

- 연결과 데이터 수신을 구분한다.
- 오류는 `role="alert"`로 전달한다.
- Web Serial의 secure context 요구사항을 오류로 설명한다.

### Don't

- Supabase 상태를 Serial button 상태와 합치지 않는다.
- 연결 동작을 자동 실행하지 않는다.
- 별도 LED switch가 있는 것처럼 디자인하거나 문서화하지 않는다.
- 포트 선택 취소를 사용자 오류로 표시하지 않는다.
