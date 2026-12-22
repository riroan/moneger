# Design System — Moneger

## Product Context

- **What this is:** 개인 가계부 앱. 수입/지출/저축을 기록하고, 월별 트렌드와 카테고리별 예산을 한눈에 파악한다.
- **Who it's for:** 본인의 재정 흐름을 직접 관리하는 개인 사용자 (한국어 우선)
- **Space/industry:** Personal finance / budgeting. 경쟁 제품: 뱅크샐러드, 토스 가계부, Notion finance templates
- **Project type:** Web app (dashboard + sub-pages)
- **Platform:** 웹 전용. **모바일은 PWA로만 지원한다** — 네이티브 앱(`apps/mobile`)은 동결 상태이며 작업 대상이 아니다.
  따라서 웹의 모바일 뷰포트(390×844 기준)가 곧 모바일 제품이다. 모든 화면은 모바일 우선으로 검증한다.

---

## Aesthetic Direction

- **Direction:** Industrial/Utilitarian with ambient depth
- **Decoration level:** Intentional — noise overlay + gradient orbs로 공간감을 만들되, 컴포넌트는 클린하게 유지
- **Mood:** 어두운 배경에 부드러운 발광 효과. 숫자가 주인공이고 UI는 조용히 물러난다. 열면 차분하고 집중된 느낌.
- **Dark-first:** 기본값은 다크 모드. 라이트 모드도 지원하지만 다크가 주인공.

---

## Typography

- **Body/UI:** `Noto Sans KR` — 한국어 우선 앱이라 필수. weights 300/400/500/600/700 모두 로드.
- **Numeric/Data:** `Noto Sans KR` + `tabular-nums` — 프로덕션 기준 금액/숫자 표시. 앱 본문 폰트와 통일하고 숫자 폭 정렬만 유지.
- **UI/Labels:** Noto Sans KR (body와 동일)
- **숫자·코드:** 같은 Noto Sans KR + `tabular-nums`. 별도 고정폭 글꼴은 내려받지 않는다. Noto Sans KR은 가변 글꼴 하나로 모든 굵기를 쓴다(굵기별로 따로 받지 않는다)
- **Loading:** Next.js `next/font/google` — `--font-noto-sans-kr`, `--font-space-mono` CSS 변수로 주입
- **Scale:** `12 / 14 / 16 / 18 / 20 / 24 / 30 / 36` — Refactoring UI 스케일.
  범위가 아니라 확정값이다. 사이값을 고르지 않는다.

  | px | Tailwind | 용도 |
  |----|----------|------|
  | 12 | `text-xs` | 뱃지, 보조 레이블. **텍스트 최솟값** |
  | 14 | `text-sm` | 본문·UI 기본 |
  | 16 | `text-base` | 입력 필드(iOS 줌 방지 필수), 강조 본문 |
  | 18 | `text-lg` | 섹션 제목 |
  | 20 / 24 | `text-xl` / `text-2xl` | 카드 히어로 숫자 |
  | 30 / 36 | `text-3xl` / `text-4xl` | FAB, 페이지 히어로 |

- **임의 값 금지:** `text-[11px]` 같은 스케일 밖 값을 쓰지 않는다. 스케일이 있어야
  "13이냐 14냐"를 고민하지 않는다.
- **아이콘은 예외:** 아이콘 크기는 타입이 아니라 spacing 스케일(`4 8 12 16 24`)을 따른다.
  `text-[8px]` 별 아이콘은 위반이 아니다.

---

## Color

- **Approach:** Balanced — 5개의 named accent + 시맨틱 역할 분리

### Dark Mode (default)

| Token | Hex | 역할 |
|-------|-----|------|
| `--bg-primary` | `#0a0a0f` | 페이지 배경 |
| `--bg-secondary` | `#12121a` | 입력 필드, 보조 배경 |
| `--bg-card` | `#1a1a24` | 카드 배경 |
| `--bg-card-hover` | `#22222e` | 카드 hover |
| `--accent-mint` | `#4ade80` | 수입, 긍정, 성공 |
| `--accent-coral` | `#ff6b6b` | 지출, 경고, 삭제 |
| `--accent-blue` | `#60a5fa` | 저축, 정보, 링크 |
| `--accent-purple` | `#a78bfa` | 분석, 순저축 라인 |
| `--accent-yellow` | `#fbbf24` | 예산 경고 (66–90%) |
| `--text-primary` | `#f8fafc` | 주요 텍스트 |
| `--text-secondary` | `#cbd5e1` | 보조 텍스트 |
| `--text-muted` | `#94a3b8` | 레이블, 힌트 |
| `--border` | `rgba(255,255,255,0.06)` | 카드 테두리 |

### Light Mode

| Token | Hex | 변경점 |
|-------|-----|--------|
| `--bg-primary` | `#e2e8f0` | 따뜻한 슬레이트 배경 |
| `--bg-card` | `#ffffff` | 카드는 흰색 |
| `--accent-mint` | `#136e34` | 어둡게 — 흰 배경 대비 6.35:1 |
| `--accent-coral` | `#bd1010` | 어둡게 — 6.47:1 |
| `--accent-blue` | `#0a57d6` | 어둡게 — 6.27:1 |
| `--accent-purple` | `#6c31f4` | 어둡게 — 6.21:1 |
| `--accent-yellow` | `#855605` | 어둡게 — 6.31:1 |
| `--text-muted` | `#556575` | 어둡게 — 5.99:1 (다크 값 재사용 금지) |
| `--border` | `rgba(0,0,0,0.08)` | |

**라이트 모드 accent는 다크 값을 재사용할 수 없다.** accent는 텍스트·채우기 위 흰 글씨·
컨트롤 테두리를 모두 지므로 흰 배경에서 4.5:1이 필요한데, 다크 값은 2.15–4.23:1이다.
채도가 아니라 **명도**를 낮춰야 한다.

### 시맨틱 색상 규칙

- 수입/긍정: `accent-mint`
- 지출/부정: `accent-coral`
- 저축/정보: `accent-blue`
- 분석/트렌드: `accent-purple`
- 예산 경고 (66–90%): `accent-yellow`
- 예산 위험 (90%+): `accent-coral`
- 그룹(섹션 마커): `accent-purple`
- 대표/즐겨찾기 마커: `accent-yellow`

**하드코딩된 hex(`text-[#818CF8]` 등) 금지.** 위 토큰만 쓴다 — raw hex는 라이트 모드에서 함께 바뀌지 않는다.

---

## Spacing

- **Base unit:** 4px
- **Density:** Comfortable
- **Scale:** `p-1`(4px) `p-2`(8px) `p-3`(12px) `p-4`(16px) `p-6`(24px) `p-8`(32px)
- **Card padding:** `p-4` (16px)
- **Section gap:** `gap-4` (16px)

---

## Layout

- **Approach:** Grid-disciplined
- **Max content width:** `max-w-[1400px]` with `mx-auto p-4`
- **Desktop grid:** `lg:grid-cols-[330px_1fr_380px]` (대시보드 3-column)
- **Mobile:** 단일 컬럼, 순서는 `order-N`으로 제어
- **기준 폭 320px:** 아이폰 16 프로 '큰글씨'(화면 확대)는 320×693이다. 모든 화면이 320px에서 **글자 잘림 0**이어야 한다 —
  사용자가 쓴 이름은 `truncate`/`line-clamp` 대신 `[overflow-wrap:anywhere]`로 줄바꿈, 금액은 `whitespace-nowrap`(숫자 중간 줄바꿈 금지).
- **모바일 길 찾기:** 하단 탭 바(`BottomNav`: 홈 · 내역 · + · 자산 · 전체). 화면 목록은 `components/layout/nav.ts` 한 곳.
  헤더는 화면 제목(`text-2xl`)과 뒤로 가기. 탭 바는 1024px 미만까지 쓰고, 그보다 넓으면 머리글의 메뉴(`desktopNav`)와 '내역 추가' 버튼이 대신한다. 떠 있는 FAB은 두지 않는다.
- **Border radius:**
  - 작은 요소 (뱃지, 버튼): `rounded-lg` (8px)
  - 카드: `rounded-[16px] sm:rounded-[20px]`
  - 풀 라운드: `rounded-full`
- **Ambient effects:**
  - `.noise-overlay` — 전체 화면 SVG noise texture, opacity 3%
  - `.gradient-orb` — 가장자리가 투명해지는 원형 그라디언트 2개, 배경에 고정. `filter: blur`·`backdrop-blur`는 쓰지 않는다(휴대폰에서 스크롤·시트가 느려진다)

---

## Motion

- **Approach:** Intentional — 의미 있는 전환만. 숫자가 핵심이라 화려한 애니메이션은 없다.
- **Theme transition:** `background-color 0.3s ease`, `color 0.2s ease`
- **Page entry:** `animate-[fadeIn_0.2s_ease-out]` 하나. 지연(delay)·순차 등장·떠오르기는 쓰지 않는다 — 데이터가 이미 있는데 애니메이션이 숫자를 가린다
- **차트:** 그리기 400ms. `prefers-reduced-motion`이면 모든 움직임을 끈다
- **Easing:** enter `ease-out`, exit `ease-in`, move `ease-in-out`
- **Duration:** micro 50–100ms / short 150–250ms / medium 300ms / long 500ms

---

## Component Patterns

### Cards
```
bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4
```

### 화면 요약 (SummaryHero)
화면 맨 위에는 **주인공 숫자 하나** + 나머지는 '라벨 왼쪽 · 값 오른쪽' 줄. 같은 크기 카드를 2×2로 늘어놓지 않는다
(무엇이 중요한지 안 보이고, 좁은 칸에서 금액이 잘린다). `components/common/SummaryHero`, 모바일 홈은 `HomeHero`.

같은 무게의 숫자 서너 개는 `StatRows`(모바일은 줄, sm 이상은 칸) — 상자로 감싸지 않는다.

### 하나 고르기 (Segmented)
둘~넷 중 하나를 고르는 자리는 모두 `components/common/Segmented`. 고른 것은 옅은 accent-blue + 굵기, 지출·수입처럼 색에 뜻이 있을 때만 `tone`.
그라디언트는 **저장 같은 주 버튼에만**(mint → blue 하나). coral은 삭제·위험에만 써서 '수정' 옆 '삭제'와 헷갈리지 않게 한다.

### 확인 창
`ConfirmModal` 하나를 쓴다(브라우저 `confirm()` 금지). 제목은 질문('여행' 목표를 삭제할까요?), 본문은 그 결과 한두 문장, 버튼은 취소/삭제. '을(를)' 대신 뒤에 명사를 붙인다('여행' 목표를 삭제할까요?).

### 배경 위의 글자·버튼
배경 그라디언트 위에 반투명 색을 바로 올리지 않는다(라이트에서 탁해진다). 컨트롤·알림도 `bg-bg-card` 바탕에 테두리로 구분한다.

### 불러오는 중·실패
- '로딩 중...' 글자 대신 내용과 **같은 높이**의 뼈대: `PageSkeleton` / `ListSkeleton` / `Skeleton`(`components/common`). 내용이 들어올 때 화면이 밀리면 안 된다
- 다시 온 화면은 지난 데이터를 바로 보여 주고 뒤에서 갱신한다(`useApi`). 달·기간을 바꾸는 동안은 앞 내용을 흐리게(`opacity-50~60` + `aria-busy`) 둔다
- 못 불러온 것을 `₩0`이나 빈 목록으로 보이지 않는다 → `LoadError`(이유 + '다시 시도')
- 저장·삭제에 실패하면 시트를 닫지 않고 입력을 남긴 채 알림으로 이유를 말한다(`useMutate`)
- 도넛은 `components/common/Donut`(SVG), 축이 있는 차트는 `components/charts`에 모은다. 화면에서 recharts를 직접 import하지 않는다

### 목록 (모바일)
카드 안에 카드를 겹치지 않는다. 항목은 구분선으로 나눈 납작한 줄 — 내역은 `TransactionItem` + `divide-y`,
데스크톱에서 카드인 목록은 `.flat-list` / `.flat-row`(globals.css)로 모바일에서만 편다.

### Muted action buttons
```
text-sm text-text-muted hover:text-text-secondary bg-bg-secondary hover:bg-bg-card-hover rounded-lg transition-colors min-h-11 px-3.5
```
- **터치 영역 44px 이상**(KRDS·WCAG 2.5.5). 이전 패턴(`text-xs py-1.5`, 약 28px)은 손가락으로 누르기 어려웠다.
- 보이는 크기를 키울 수 없는 글자 버튼·작은 화살표는 `tap-target`(globals.css) — 겉모습은 그대로, 누르는 영역만 44×44.

### Section headings
```
text-base sm:text-lg font-semibold flex items-center gap-2
```

### Active badge (선택 상태)
```
bg-accent-blue/20 text-accent-blue font-medium rounded-lg px-2.5 py-1
```

### 금액 표기 (고정 규칙)

**부호는 항상 원화 기호 앞에 온다.** 0에는 부호를 붙이지 않는다.

| 값 | 표기 | 비고 |
|---|---|---|
| 1000 | `+₩1,000` | |
| -207773 | `-₩207,773` | `₩-207,773` 아님 |
| 0 | `₩0` | `+₩0` / `-₩0` 아님 |

- 증감·변화량: `formatSignedCurrency(value)` (`@moneger/shared`) — **직접 구현 금지**
- 절대 금액: `formatCurrency(value)`
- 둘 다 음수는 `-₩1,000`(부호가 기호 앞)이다. 차이는 양수뿐 — `formatSignedCurrency`만 `+`를 붙인다.
  따라서 증감 표시에 `formatCurrency`를 쓰면 상승분에 `+`가 빠진다
- 숫자가 세로로 정렬되는 곳(표·카드 그리드)은 `tabular-nums` 필수

### 월별 변화 뱃지
- 신규: `bg-blue-500/15 text-blue-400`
- 증가 ≥ 3%: `bg-red-500/15 text-red-400` + `%↗`
- 감소 ≤ -3%: `bg-emerald-500/15 text-emerald-400` + `%↘`
- 변화 없음: `text-text-muted` + `→`

---

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-04-11 | Dark-first, near-black background | 숫자 대시보드는 다크 배경이 눈의 피로를 줄이고 수치를 더 선명하게 만든다 |
| 2026-04-11 | Noto Sans KR as primary font | 한국어 우선 앱. 시스템 폰트는 일관성이 없다. |
| 2026-04-11 | Space Mono for currency display (2026-12-22 폐지: 글꼴은 내려받지 않고 tabular-nums만) | tabular-nums 필수. 금액 컬럼이 정렬되어야 스캔하기 쉽다. |
| 2026-06-24 | Noto Sans KR for production amount display | 실제 프로덕션 UI와 맞춰 금액도 본문 폰트와 통일. 숫자 정렬은 tabular-nums로 유지. |
| 2026-04-11 | 5-accent color system (mint/coral/blue/purple/yellow) | 수입/지출/저축/분석/경고를 색으로 즉시 구분. 혼동 없이 의미를 전달한다. |
| 2026-04-11 | Gradient orbs + noise overlay | 완전한 플랫 배경은 단조롭다. 저비용으로 공간감을 만드는 방법. |
| 2026-04-11 | DESIGN.md created | /design-consultation 기반, 기존 코드베이스에서 추출 |
| 2026-04-12 | 입력 필드(input/select/textarea)만 text-base(16px) 예외 적용 | iOS Safari는 font-size < 16px 입력 필드 탭 시 페이지 자동 zoom. 일반 UI 텍스트는 text-sm 유지. |
| 2026-04-12 | 차트 YAxis tick font-size 최솟값 12px 적용 | DESIGN.md xs 최솟값(12px) 준수. recharts tick={{ fontSize: 11 }} → {{ fontSize: 12 }}. |
| 2026-08-20 | 대시보드 카드 미니멀화 (고정비·저축·그룹) | 카드 안에 `bg-bg-secondary` 카드를 또 두는 중첩 구조 + 40px 아이콘 타일이 높이를 두 배로 만들었다. 중첩 박스·타일·breakpoint별 중복 마크업을 걷어내고 `히어로 숫자 → 서브라인 → 구분선 → 라벨/값 행` 골격으로 통일. 그룹은 총합 없이 목록만. |
| 2026-08-20 | 그룹 = `accent-purple`, 대표 마커 = `accent-yellow` 배정 | 두 곳이 토큰에 없는 raw hex(`#818CF8`, `#06B6D4`, `#6366F1`, `amber-400`)를 쓰고 있었다. raw hex는 라이트 모드 재정의를 못 받아 흰 배경에서 대비가 깨진다. 저축은 기존 규칙대로 `accent-blue`로 교정. |
| 2026-08-18 | 부호 우선 금액 표기 고정 + `formatSignedCurrency`로 단일화 | `formatCurrency(-1000)`이 `₩-1,000`을 반환해 양수(`+₩1,000`)와 부호 위치가 어긋났다. 구현이 4곳에 흩어져 있어 `@moneger/shared` 한 곳으로 합치고 `lib/utils/pnl.ts`는 재수출만 한다. |
| 2026-09-01 | 라이트 모드 accent·text-muted 명도 교정 | `--text-muted`가 다크 값(`#94a3b8`)을 그대로 써서 흰 카드 위 2.56:1이었고, accent 5개도 2.15–4.23:1로 전부 4.5:1 미달이었다. 금액 숫자가 accent 색이라 라이트 모드에서 본문이 안 읽혔다. accent 토큰 자체를 어둡게 해서 텍스트·솔리드 채우기 위 흰 글씨·테두리를 한 번에 통과시켰다(호출부 199곳 무변경). |
| 2026-09-01 | 타입 스케일을 확정값으로 고정 | 스케일이 `13–14px` 같은 **범위**로 적혀 있어 고를 때 도움이 안 됐고, `xs: 10px`가 결정 로그의 "최솟값 12px"과 모순이었다. Refactoring UI 스케일(12/14/16/18/20/24/30/36)로 고정하고 코드의 스케일 밖 101곳(8·10·11·13·15px)을 교정. |
| 2026-09-01 | `font-light`(300) 제거 | UI에 400 미만 두께를 쓰지 않는다(약화는 색이나 크기로 한다). FAB 한 곳뿐이라 `next/font` weight 300 로드도 같이 뺐다 — 폰트 파일 하나 절약. |
| 2026-09-01 | raw hex 20곳 토큰 회수 | 2026-08-20에 한 번 고쳤던 것이 회귀했다. `SummaryCards`가 카드당 색 채널 4개(iconBg/barColor/badgeBg/badgeText)를 raw로 들고 있어 인라인 style을 className으로 바꿔 토큰이 먹게 했다. 저축 카드는 cyan → `accent-blue`로 시맨틱 교정. `PlanBadge`는 제외 — 자체 다크 배경 위 골드 그라디언트라 테마에 안 따르는 게 의도다. |
| 2026-12-19 | 터치 영역 44px 기준 | 모바일 점검에서 '전체보기·추가'(16px), 월 이동 화살표(14px), 고정비·저축 아이콘 버튼(28px), 기간 선택(24px)이 손가락으로 누르기 어려웠다. 공간이 있으면 실제 크기를 44px로, 없으면 `tap-target`으로 누르는 영역만 넓힌다. Muted action 패턴도 44px로 갱신. |
| 2026-12-19 | 내역 입력 빠른 선택 | 날짜는 대부분 오늘·어제라 라벨 줄에 `오늘`/`어제` 알약 버튼(선택 시 최근 기록 칩과 같은 accent-blue 테두리), 금액 칸 아래에 `+1천 +1만 +5만 +10만` 4칸 버튼(min-h-11, 누를 때마다 더함). 숫자 키패드·달력 휠을 열지 않고 흔한 입력을 끝낸다. |
| 2026-12-21 | 계좌 (생활·보관) | `/accounts`. 생활 계좌(1개)는 Moneger 잔액 그 자체 — '잔액 맞추기'로 실제 통장 잔액을 기준점으로 찍고 이후 내역으로 움직인다. 차이는 '보정'으로만 남고 수입·지출 통계에 안 잡힌다. 보관 계좌(예금·적금·파킹)는 입력한 잔액 + 계좌 이체 + 연결 저축 목표의 저축하기. 맞춘 지 30일 넘으면 accent-yellow 문구와 점선 버튼으로 유도. 시트는 공용 `components/accounts/Sheet`. |
| 2026-12-22 | 말투는 '~합니다' | 안내·상태·오류·토스트 문구는 '~합니다/~했습니다', 요청은 '~해주세요'. 계좌·월 비교 화면이 '~해요'라 화면마다 달랐다. |
| 2026-12-22 | 증감 색은 의미로 | 자산·수입이 늘면 mint, 줄면 coral. 지출은 반대(늘면 coral, 줄면 mint). 구성비처럼 좋고 나쁨이 없는 값은 무채색. 한 화면에서 같은 증가가 빨강·초록으로 섞여 나왔다. |
| 2026-12-22 | 카테고리 색은 점으로만 | 사용자가 고른 카테고리 색을 글자색으로 쓰지 않는다 — 라이트 모드에서 노랑·민트가 읽히지 않는다. 6px 점 + `text-text-secondary`. |
| 2026-12-22 | 기록이 없으면 평가하지 않는다 | 데이터가 0건일 때 '목표 달성!'·'상승 중'·'흑자'·'모두 처리!' 대신 `-`와 '기록 없음'. 확인창은 `ConfirmModal`, 시트가 열리면 FAB는 숨긴다(`body:has([aria-modal='true']) .fab`) — 새 시트·확인창에는 반드시 `aria-modal`을 단다. |
| 2026-12-22 | 모바일 하단 탭 바 | 모든 화면이 아바타 메뉴 안에 있었고 내역·저축·고정비·그룹은 거기에도 없었다. 떠 있던 +는 늘 목록의 금액을 가렸다. 탭 바로 옮기고 + 를 가운데 두었다. |
| 2026-12-22 | 모바일 내역 검색·종류를 밖으로 | 검색과 종류는 화면 위에 바로, 기간·금액·정렬·카테고리는 필터 시트에서. 걸린 조건은 칩으로 보이고 하나씩 뺀다. |
| 2026-12-22 | 뼈대부터, 숫자는 뒤에 | 세션·요금제를 확인할 때까지 빈 화면이었다. 머리글·탭 바·뼈대를 첫 HTML에 넣고, 본 화면은 지난 데이터로 바로 연다. 4G 휴대폰 기준 첫 표시 3.3초 → 1.3초, 재방문 1.2초 → 0.4초대. |
| 2026-12-22 | 등장 애니메이션 200ms로 통일 | 0.5~0.7초에 지연까지 겹쳐, 데이터가 와 있는데도 1초 가까이 흐리게 보였다. |
| 2026-12-22 | 실패는 실패라고 말한다 | 불러오기에 실패하면 빈 목록이, 저장에 실패하면 그냥 닫힌 시트가 보여 '기록이 없다'·'저장됐다'로 읽혔다. `LoadError`와 `useMutate`로 통일. |
| 2026-12-22 | 결제 예정 알림은 닫으면 닫힌 채로 | 홈에 돌아올 때마다 되살아났다. 같은 결제일 동안은 다시 띄우지 않는다. |
| 2026-12-22 | 내역 입력 순서: 종류 → 금액 → 카테고리 → 내용 → 날짜 | 320px 첫 화면에 날짜·내용만 보이고 카테고리는 스크롤해야 했다. 날짜는 대부분 오늘이라 뒤로 보내고, 가장 먼저 떠오르는 금액을 앞으로. |
| 2026-12-22 | 자산 화면 압축 | 구성비·구성비 변화 카드를 한 줄씩으로 합치고, 리포트는 모바일에서 고르기 → 한 장. 현금 mint·저축 blue·투자 purple·지출 coral로 차트와 색을 통일. |
| 2026-12-22 | 선택·주 버튼·확인 창 통일 | 화면마다 칩·그라디언트·테두리로 달랐던 선택을 `Segmented`로, 저장 버튼은 mint → blue로, 삭제 확인은 `ConfirmModal`로 맞췄다. |
| 2026-12-22 | 증권 화면은 이름 있는 숫자만 | 손익·월 변동이 이름표 없이 색만 다른 두 줄이었고 '스냅샷 730'은 쓸 데가 없었다. `SummaryHero`에 평가손익·전일 대비·이번 달을 이름과 함께. 모바일 종목은 코드가 아닌 이름을 앞에, 상자 대신 구분선. 같은 종목은 계좌가 달라도 비중에서 하나로. 증권사 이름은 `brokerName()`으로만(KIS·TOSS 코드 노출 금지). |
| 2026-12-22 | 랜딩도 앱 토큰으로 | 전용 글꼴(Outfit)·청록 색·항상 다크 테마를 걷어내고 앱과 같은 토큰·`data-theme`를 쓴다. 로그인한 홈의 첫 HTML에서도 외부 CSS를 기다리던 비용이 사라졌다. 겹친 카드 대신 실제 화면과 같은 순서의 예시, 약관 링크 추가. |
| 2026-12-22 | 설정 목록은 `SettingsRow` | 이름 … 값 › 한 줄. 카테고리마다 두 줄 상자에 '설정 →'를 되풀이해 예산 화면이 두 배로 길었다. |
| 2026-12-22 | 같은 종류만 모인 목록은 금액을 무채색으로 | 고정비 목록은 전부 지출이라 빨강이 알려 주는 게 없었다. 색은 '지남·오늘 예정' 배지에만. 수입·지출이 섞이는 목록은 그대로 색을 쓴다. |
| 2026-12-22 | Esc는 맨 위 한 겹만 | 시트 위 확인창에서 Esc를 누르면 둘 다 닫혀 입력이 사라졌다. `useEscapeKey`가 열린 순서를 기억한다. 화면 안에 펼치던 삭제 확인(그룹·대출·계좌)과 브라우저 `confirm()`은 모두 `ConfirmModal`로. |
| 2026-12-22 | 데스크톱 머리글에 메뉴와 '내역 추가' | 넓은 화면은 길이 프로필 메뉴뿐이라 화면을 옮길 때마다 두 번 눌러야 했고, 떠 있는 +가 목록의 금액을 가렸다. 자주 쓰는 일곱 화면을 머리글에 두고 FAB을 없앴다. 태블릿은 모바일과 같은 하단 탭 바. |
| 2026-12-22 | 설정·그룹도 못 받아 왔으면 말한다 | 설정은 카테고리·예산 요청이 실패하면 '카테고리 없음'·'미설정'으로 보였다. 두 화면을 `useApi`로 옮겨 실패와 '다시 시도'를 보이고, 카테고리를 바꾸면 내역 추가 시트에도 바로 나온다. |
| 2026-12-22 | 홈 달력은 고른 날 하루를 받는다 | 한 달치를 100건까지만 받아 많이 쓴 달의 앞쪽 날짜와 저축한 날이 '내역 없음'으로 보였다. 날짜 칸은 버튼(읽기 이름에 금액), 저축 색은 `accent-blue`, 100만 원부터는 `shortMoney`. |
| 2026-12-22 | 누른 것은 바로 칠한다 | `Segmented`와 달 이동은 고른 상태를 먼저 그리고 차트·목록은 뒤이어 그린다(`useOptimistic` + `startTransition`). 새 고르기 컨트롤도 같은 방식으로. |
| 2026-12-22 | 약관 화면도 토큰으로 | 흰 상자와 emerald·amber 색이 박혀 있어 다크에서 표를 읽을 수 없었다. 두 화면의 틀을 `components/legal/LegalPage`로 모았다(문구는 그대로). 대출·위시리스트·그룹 시트의 파란 단색 주 버튼도 mint → blue로. |
| 2026-12-22 | 색 고르기는 `ColorSwatches` | 고른 색을 흰 테두리로만 표시해 라이트에서 안 보였다. 본문색 테두리 + 체크, 색 이름을 읽어 준다. 그룹 만들기·수정은 `GroupFormSheet` 하나로(공용 `Sheet`). '편집'은 모두 '수정'으로. |
| 2026-12-22 | 총자산 추이에 총자산 선과 범례 | 색의 뜻을 눌러 봐야 알았고, 현금이 마이너스인 달엔 칸들이 0 아래로 끌려가 겹쳤다. 마이너스는 0 아래에 따로 쌓고(`stackOffset="sign"`) 합계는 선으로 그린다. |
| 2026-12-22 | 실패 문구는 `errorText()`로 | 'Failed to fetch', 'Group not found' 같은 영어 원문이 화면에 떴다. 우리말 이유만 그대로 보이고 나머지는 화면이 정한 문장으로, 연결이 끊기면 '인터넷 연결을 확인해주세요'. 연결 문제는 입력 칸 아래가 아니라 알림으로. |
| 2026-12-22 | 없는 주소·화면 오류는 `StatusPage` | 영어만 있는 흰 화면이었다. 무엇이 일어났는지 한 줄과 돌아갈 버튼을 둔다. |
| 2026-12-22 | 시트·그래프는 `lazyClient`로 따로 받기 | `next/dynamic`은 Suspense를 거쳐 처음 여는 시트가 0.3초 늦게 떴다(330→28ms). 화면이 뜬 뒤 `usePreload`로 그 화면의 시트를 받아 둔다. |
| 2026-12-22 | 시트가 열린 뒤 내용이 밀리지 않게 | '최근 기록' 칩이 0.15초 뒤 끼어들어 금액 칸이 96px 내려갔다. 미리 받아 두고, 아직이면 같은 높이의 자리를 잡는다. |
| 2026-12-22 | 시트의 취소·저장 줄은 모두 `.sheet-footer` | 저축 목표·대출·이체처럼 긴 시트는 저장 버튼이 화면 아래로 숨었다(데스크톱 내역 추가도). 늘 바닥에 고정하고, 저장 실패 이유는 그 줄 위에 보여 준다. 안쪽 여백이 p-8인 모달은 `sheet-footer-lg`를 함께. |
