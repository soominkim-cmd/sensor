# Project Setup and Data Architecture

이 문서는 현재 저장소의 실제 파일과 `src/App.tsx`의 런타임 흐름을 설명한다.

## 1. 프로젝트 구조

```text
.
├── .figma/
│   └── make/                 # Figma Make 개발·배포 지원 파일
├── .github/
│   └── workflows/
│       └── deploy.yml        # main push 시 GitHub Pages 배포
├── guidelines/
│   ├── Guidelines.md
│   ├── setup.md
│   ├── styles.md
│   ├── tokens.md
│   └── components/
├── public/
│   └── favicon.svg
├── src/
│   ├── App.tsx               # UI, 센서 연결, 상태, 계산
│   ├── index.css             # Tailwind import, 토큰, 전체 스타일
│   ├── main.tsx              # React StrictMode 마운트
│   └── vite-env.d.ts
├── index.html
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
└── vite.config.ts
```

현재 UI 컴포넌트와 센서 런타임은 별도 폴더로 분리되지 않고 `src/App.tsx` 한 파일에 구현되어 있다.

## 2. 실제 기술 스택

- React `19`
- React DOM `19`
- TypeScript `5.7`, strict mode
- Vite `8`
- Tailwind CSS `4`와 `@tailwindcss/vite`
- Supabase JavaScript client `2.118`
- 브라우저 Web Serial API
- CSS custom properties, SVG, `requestAnimationFrame`
- pnpm lockfile 및 GitHub Actions/GitHub Pages

Tailwind는 `src/index.css`의 `@import "tailwindcss";`로 로드되지만 현재 화면 스타일은 주로 의미 있는 class name과 일반 CSS로 작성되어 있다. Tailwind config와 PostCSS config는 사용하지 않는다.

## 3. 센서 데이터 입력

### Supabase Realtime

환경 변수:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

- 둘 다 있을 때만 Supabase client를 생성한다.
- `readings` 테이블에서 `value, created_at`을 시간 역순으로 최대 100개 조회한 뒤 다시 시간순으로 정렬한다.
- `public.readings`의 `INSERT`를 `readings-insert-feed` 채널로 구독한다.
- `value`는 유한한 `0–1023` 범위만 허용한다.
- `created_at`은 timestamp로 변환 가능해야 한다.
- Realtime으로 들어온 값도 시간순 정렬 후 최근 100개만 유지한다.

### Web Serial

- 사용자가 버튼을 눌러 `navigator.serial.requestPort()`를 실행한다.
- 포트는 `115200` baud로 연다.
- UTF-8 stream을 줄바꿈 단위로 분리한다.
- 각 줄은 `/^\d+$/`에 맞는 정수이며 `0–1023` 범위일 때만 측정값으로 저장한다.
- 최근 100개만 `serialMeasurements`에 유지한다.
- Chrome 계열 브라우저의 localhost 또는 secure HTTPS 환경이 필요하다.

## 4. 데이터 선택 우선순위

```text
Web Serial 연결됨 + Serial 측정값 존재
  → serialMeasurements
그 외 Supabase 측정값 존재
  → supabaseMeasurements
둘 다 없음
  → Preview Mode
```

Web Serial 포트가 열려 있어도 아직 유효한 값이 없으면 Supabase 데이터가 존재할 경우 Supabase가 활성 소스가 된다. 활성 측정값이 하나도 없을 때만 Preview가 오브제와 그래프를 제어한다.

## 5. 실제 센서와 Preview Mode

| 구분 | 실제 센서 | Preview Mode |
| --- | --- | --- |
| 입력 | Serial 또는 Supabase `0–1023` | 슬라이더 `0–100` |
| 정규화 | `value / 1023` | `value / 100` |
| 이력 | 활성 센서 최근 최대 100개 | 초기 `[0]`, 변경 시 최근 32개 |
| 그래프 | 실선 | `7 7` 점선 |
| 통계 단위 | ADC | `%` |
| 현재 ADC | 실제 최신값 | `ADC —` |
| 상태색 | green | amber |
| 슬라이더 | 숨김 | 표시 |

Preview는 시각 검증용 로컬 상태이며 Supabase에 기록하거나 실제 센서 측정값으로 변환하지 않는다.

## 6. 상태 관리와 처리 흐름

모든 상태는 `App`의 React state/ref로 관리하며 외부 상태 관리 라이브러리는 사용하지 않는다.

주요 state:

- `serialMeasurements`, `supabaseMeasurements`
- `supabaseStatus`, `supabaseError`
- `serialConnected`, `serialError`
- `previewPressure`, `previewHistory`

주요 ref:

- `portRef`: 현재 Serial port
- `readerRef`: stream reader
- `readTaskRef`: 비동기 read loop
- `disconnectRequestedRef`: 의도된 종료와 오류 종료 구분

처리 순서:

```text
입력 수신
→ 범위와 형식 검증
→ activeMeasurements 선택
→ 0–1 정규화
→ targetPressure 결정
→ useSpringValue로 smoothPressure 계산
→ MaterialObject, 퍼센트, 단계 표시
→ activeValues로 그래프와 min/average/max 계산
```

Supabase 연결은 mount 시 한 번 시작하고 unmount 시 channel을 제거한다. Serial 연결과 해제는 사용자 버튼으로만 실행한다.

## 7. 빌드와 배포

- 개발 서버는 Figma Make 환경에서 이미 실행되며 기본 포트는 `8443`이다.
- 빌드 명령: `pnpm run build`
- 형식화 명령: `pnpm run format`
- GitHub Actions는 `main` push 또는 수동 실행 시 Node 22, pnpm 10.8.1로 빌드한다.
- GitHub Actions에서 Supabase 환경 변수는 repository secrets로 주입한다.
- `vite.config.ts`는 GitHub Actions 빌드에서 base path를 `/sensor/`로 사용한다.
