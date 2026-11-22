# Design Tokens

이 문서의 값은 현재 `src/index.css`와 SVG 속성에 실제로 사용된 값이다.

## 1. Color

### CSS custom properties

| Token | Value | 용도 |
| --- | --- | --- |
| `--canvas` | `#f4f7f9` | 전체 캔버스 |
| `--surface` | `#fbfcfd` | 기본 표면 |
| `--surface-strong` | `#ffffff` | 고대비 표면, slider thumb border |
| `--ink` | `#10233c` | 기본 텍스트 |
| `--ink-soft` | `#52657a` | 설명, 보조 텍스트 |
| `--ink-faint` | `#8c9baa` | caption, eyebrow, axis |
| `--line` | `#dce5eb` | 기본 구분선 |
| `--line-strong` | `#cbd8e1` | 강조 구분선 |
| `--blue` | `#729fea` | 그래프, 활성 상태, 인터랙션 |
| `--blue-soft` | `#d9e9fb` | 현재 정의된 보조 블루 |
| `--blue-pale` | `#edf5fd` | 현재 정의된 페일 블루 |
| `--navy` | `#102f56` | 포커스, slider thumb, 활성 텍스트 |
| `--preview` | `#9a6a21` | Preview text/marker |
| `--preview-bg` | `#fbf4e7` | Preview surface |
| `--preview-line` | `#e8d7b5` | Preview border |
| `--live` | `#24755a` | Live text/marker |
| `--live-bg` | `#eaf6f1` | Live surface |
| `--error` | `#a43f3f` | 연결 오류 |
| `--matter-highlight` | `#edf8ff` | 오브제 밝은 면 |
| `--matter-mid` | `#c5dcf5` | 오브제 중간 면 |
| `--matter-base` | `#8fb6e6` | 오브제 기본 면 |
| `--matter-shadow` | `#587fbd` | 오브제 어두운 면 |
| `--shadow-blue` | `#355b91` | drop/base shadow |

### 추가 실사용 색상

| Value | 용도 |
| --- | --- |
| `#b8ddcf` | connected/live border |
| `rgb(36 117 90 / 10%)` | live marker ring |
| `rgb(114 159 234 / 13%)` | active stage ring |
| `rgb(16 47 86 / 12%)` | slider thumb outline |
| `rgb(16 47 86 / 18%)` | slider thumb shadow |
| `rgb(203 216 225 / 70%)` | header divider |
| `rgb(255 255 255 / 52%)` | serial button surface |
| `rgb(251 244 231 / 82%)` | Preview badge surface |
| `rgb(251 252 253 / 72%)` | data section surface |
| `rgb(195 220 246 / 48%)` | aura center |
| `rgb(224 238 250 / 8%)` | aura falloff |
| `rgb(220 235 249 / 48%)` | page background glow |

## 2. Typography

### Font family

```css
Inter, Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
```

Inter와 Pretendard는 외부 font file로 직접 wire되어 있지 않으므로 설치 환경에 없으면 시스템 fallback을 사용한다.

### Scale

| 역할 | 크기 | 굵기 | 기타 |
| --- | --- | --- | --- |
| Brand | `0.85rem` | browser `strong` | `0.15em` tracking |
| Hero H1 | `clamp(2.35rem, 4vw, 4.8rem)` | `500` | `-0.06em`, line-height `.96` |
| Mobile H1 | `2.8rem` | `500` | 680px 이하 |
| Pressure value | `clamp(2.9rem, 5vw, 4.8rem)` | `450` | `-0.075em`, line-height `1` |
| Section H2 | `clamp(1.5rem, 2.4vw, 2.35rem)` | `520` | `-0.045em` |
| Eyebrow | `0.62rem` | `700` | uppercase, `0.14em` |
| Body/interaction | `0.8rem` | 기본 | line-height `1.6` |
| Metric value | `0.82rem` | `650` |  |
| Status title | `0.85rem` | strong |  |
| Small labels | `0.68rem` | 맥락별 `650–700` |  |
| Micro labels | `0.54–0.62rem` | 맥락별 | axis, footer, status |

## 3. Spacing and Grid

### Root token

| Token | Value |
| --- | --- |
| `--space-page` | `clamp(1.25rem, 4vw, 4.5rem)` |

### 주요 실사용 간격

- Header padding: `1.25rem var(--space-page)`
- Hero padding: `3rem var(--space-page) 4rem`
- Data section padding: `5.5rem var(--space-page)`
- Footer padding: `1.5rem var(--space-page)`
- Desktop grid gap: `4rem`
- Tablet interaction gap: `2rem`
- Mobile stacked grid gap: `2.25rem`
- 작은 내부 간격: `0.15–1.5rem`

### Grid

- Desktop hero: `.72fr / 1.7fr / .8fr` with minimum column widths
- Data: `1.8fr / .7fr`
- Status: `.7fr / 1.8fr`
- Stage scale: 4 equal columns

## 4. Radius

| Token/Value | 용도 |
| --- | --- |
| `--radius-small: 0.75rem` | Serial button |
| `--radius-medium: 1.25rem` | 정의되어 있으나 현재 직접 사용하지 않음 |
| `--radius-large: 2rem` | 정의되어 있으나 현재 직접 사용하지 않음 |
| `999px` | badge, status marker, track |
| `50%` | aura, dots, slider thumb |

## 5. Shadow and Blur

- Material SVG drop shadow: pressure 기반 `dy 12→8`, blur `15→10`, opacity `0.2→0.3`
- Base shadow blur: SVG Gaussian blur `7`
- Aura blur: `1.6rem`
- Preview badge backdrop blur: `0.75rem`
- Slider thumb: 1px ring + `0 0.3rem 0.8rem rgb(16 47 86 / 18%)`
- Live marker ring: `0 0 0 0.25rem rgb(36 117 90 / 10%)`
- Active stage ring: `0 0 0 0.3rem rgb(114 159 234 / 13%)`

## 6. Motion

| Token/규칙 | Value | 사용 |
| --- | --- | --- |
| `--ease-material` | `cubic-bezier(0.22, 1, 0.36, 1)` | 정의됨, 현재 직접 참조하지 않음 |
| Aura transform | `120ms linear` | 압력 변화 |
| Button transitions | `180ms ease` | border/background/transform |
| Aura breathe | `5.5s ease-in-out infinite` | opacity `.72 ↔ 1` |
| Spring acceleration | `0.085` | displacement 반영 |
| Spring damping | `0.78` | velocity 감쇠 |
| Spring stop threshold | `0.0005` | displacement와 velocity |
| Reduced motion | `0.01ms`, 1 iteration | 전체 animation/transition |

## 7. 상태별 컬러

| 상태 | Text/marker | Surface | Border/line |
| --- | --- | --- | --- |
| Preview | `--preview` | `--preview-bg` | `--preview-line` |
| Live/connected | `--live` | `--live-bg` | `#b8ddcf` |
| Error | `--error` | 별도 surface 없음 | 별도 border 없음 |
| Active interaction | `--blue` 또는 `--navy` | `--surface-strong` | `--blue` |
| Neutral/disconnected dot | `--ink-faint` 또는 `--preview` | Preview 맥락에 따름 | `--line-strong`/`--preview-line` |
