# TODOS

## ✅ 라이트 모드 손익 색상 대비 미달 (P2)

> **완료** — 라이트의 `accent-coral` #b50f0f(흰 바탕에서 6.9:1), `accent-blue` #0a53cd(6.7:1), `accent-mint` #136b33(6.6:1). 색 옅은 바탕 위에서도 4.5:1을 넘는다.

**What:** 라이트 모드에서 `accent-coral`(#ef4444, 3.78:1)과 `accent-blue`(#3b82f6, 3.68:1)가 흰 카드 위에서 WCAG AA 일반 텍스트 기준(4.5:1)에 미달. 두 토큰을 어둡게 조정.
**Why:** 손익 금액이 `text-sm`으로 찍히는 모든 화면(`/assets`, `/assets/year`, `InvestmentsTab`, 신규 비교 페이지)이 해당. 대형 텍스트(히어로 금액)만 통과한다.
**Pros:** 앱 전역이 한 번에 개선된다. 밝은 곳에서 폰을 볼 때 실제로 안 읽히는 문제다.
**Cons:** 출시된 색이 바뀌므로 다크 모드와의 균형을 다시 봐야 한다.
**Context:** 2026-08-30 designer가 신규 비교 페이지 설계 중 실측으로 발견. **그 페이지에서 국소 우회하지 않기로 결정** — 거기만 색을 바꾸면 앱이 갈라진다. `pnlMark` ▲▼와 부호를 병행하므로 WCAG 1.4.1(색 의존)은 위반이 아니고 1.4.3(대비)만 걸린다. DESIGN.md 토큰 조정 작업.
**Effort:** S (CC ~15분 + 눈으로 확인)
**Priority:** P2
**Depends on:** 없음

---

## ✅ AssetYearPage 손익 색상 컨벤션 불일치 (P3)

> **완료** — 총자산이 늘면 mint, 줄면 coral로 자산·연간 자산·월 비교가 같다. coral/blue(`pnlClass`)는 증권 손익에만 쓴다.

**What:** `AssetYearPage.tsx:181`이 기간 자산 델타에 `mint/coral`을 쓴다. 같은 의미(총자산 델타)에 `/assets`(`AssetsPage.tsx:993`)는 `coral/blue`를 쓴다. **같은 의미에 반대 색이 이미 출시돼 있다.**
**Why:** 한 앱 안에서 같은 숫자가 화면에 따라 다른 색으로 보인다. 사용자가 색으로 방향을 읽는 습관을 깨뜨린다.
**Pros:** 손익 색 컨벤션이 앱 전역에서 하나가 된다.
**Cons:** 어느 쪽으로 통일할지 결정 필요 — 기준은 `pnl.ts`의 `pnlClass`(수익=coral ▲ / 손실=blue ▼, 한국 증시 관습)이며 `/assets`가 이미 그걸 따른다. 즉 `AssetYearPage`를 고치는 방향.
**Context:** 2026-08-30 designer가 신규 비교 페이지 설계 중 발견. 신규 페이지는 지시대로 `pnlClass`를 따랐고, 기존 파일 교정은 범위 밖이라 손대지 않았다.
**Effort:** S (CC ~10분)
**Priority:** P3
**Depends on:** 없음

---

## 주간 순자산 요약 Discord 발행 (P2)

**What:** 매주 일요일 아침, 순자산 + 전주 대비 + 오래된(STALE) 항목 개수를 Discord 메시지 한 장으로 발행.
**Why:** 앱을 열지 않아도 "맡겨놓은 느낌"이 매주 도착한다. 자동 통합 순자산의 가치를 수동 확인 없이 체감하는 경로.
**Pros:** BeRich의 Discord webhook 노하우를 그대로 이식하면 되고, 순자산 슬라이스 위에 얇게 얹힌다.
**Cons:** 순자산 슬라이스가 없으면 내용이 비어 의미가 없다.
**Context:** 2026-08-30 CEO 리뷰에서 확장 후보로 제시 → 선행 의존 때문에 연기. 설계 문서의 "순자산 증명서"(디지털 트윈 비전)의 간략판에 해당. 전체 증명서(변동 원인 분해·미설명 차이 0원 검증)는 그 다음 단계.
**Effort:** S (CC ~30분)
**Priority:** P2
**Depends on:** `docs/designs/auto-net-worth-2026-08.md` A안 수직 슬라이스 완성

---

## 자산 화면 딜라이트 팩 6종 (P3)

**What:** ① 숫자 탭 시 출처·조회시각 팝오버 ② STALE 뱃지에 "지금 동기화" 버튼 ③ 순자산 헤더에 전주 대비 변동 1줄 ④ 확인 범위 % 링 게이지 ⑤ 대출 완제 카운트다운 ⑥ 월 비교 페이지 "작년 같은 달" 원탭 프리셋.
**Why:** 각각은 작지만 모이면 "도구"가 "제품"처럼 느껴지는 차이를 만든다. 특히 ①은 설계 문서의 "모든 숫자에 출처가 붙은 주장" 철학의 UI 구현체.
**Pros:** 해당 화면을 만들 때 함께 넣으면 한계비용이 거의 0.
**Cons:** 코어 화면이 없으면 얹을 자리가 없다.
**Context:** 2026-08-30 CEO 리뷰에서 확장 후보로 제시 → "코어 먼저" 판단으로 연기. ①②④는 P2 순자산 화면에, ⑥은 P1 비교 페이지에 각각 붙는다.
**Effort:** S (CC ~1시간, 전체)
**Priority:** P3
**Depends on:** 각 항목이 붙을 화면 완성

---

## ✅ 구글 로그인 (Google OAuth) — 웹 전용, 약 8h

> **완료** — `app/api/auth/google`. 설정 › 계정에서 연결하고 끊을 수도 있다.

**What:** 이메일/비밀번호 외에 구글 계정으로 로그인/가입.
**Why:** 30초 가입을 광고하는데 실제로는 이메일·비밀번호·닉네임·약관 2개를 입력해야 한다. 가입 마찰이 가장 큰 단일 지점.
**범위:** 웹만. 모바일은 PWA로만 가므로 `expo-auth-session` 경로는 없다(브라우저 플로우 그대로 동작).

**왜 싼가:** `lib/session.ts`의 `createSession(userId)`가 이미 provider-agnostic이다. 유저를 찾거나 만든 뒤 이 함수만 부르면 되고, 세션 구조(불투명 토큰 + SHA-256 해시 저장, TTL, revocation)는 손댈 게 없다.

**Key decisions (착수 전 확정):**
- **기존 비밀번호 계정과 같은 이메일로 구글 로그인 시 처리** ← 유일한 보안 함정. 검증 없이 이메일만 맞다고 연결하면 계정 탈취가 된다.
  권장: 구글이 `email_verified: true`를 준 경우에만 자동 연결(표준, 추가 공수 0).
  대안: 설정에서 명시적으로 연결(+3h, 연결/해제 UI 필요).
- 라이브러리: **next-auth/Auth.js는 쓰지 말 것.** Auth.js는 세션을 자기가 소유하려 들어서 지금 구현과 싸운다. `google-auth-library` 하나만 추가해 `verifyIdToken()`으로 ID 토큰 검증만 맡기고 나머지는 직접 짠다.
- 스키마: `googleId String? @unique`를 User에 직접 둘지, `OAuthAccount` 모델을 뺄지(다중 provider 대비).

**Implementation steps:**
1. `prisma/schema.prisma` — `password String` → `String?` + `googleId` 추가 + 마이그레이션
2. `app/api/auth/google/start/route.ts` — state + PKCE 생성, 구글 동의 화면으로 리다이렉트
3. `app/api/auth/google/callback/route.ts` — code 교환 → ID 토큰 검증 → 유저 조회/생성 → `createSession`
4. **null password 처리 3곳** (마이그레이션하면 반드시 깨지는 곳):
   - `app/api/auth/login/route.ts:20` — `verifyPassword(password, user.password)`
   - `app/api/auth/password/route.ts:25` — 구글 유저에겐 "비밀번호 변경"이 아니라 "비밀번호 설정"
   - `app/api/auth/delete/route.ts:21` — **계정 삭제를 비밀번호로 게이트한다. 구글 유저는 계정을 삭제할 수 없게 된다**
5. 로그인 화면 구글 버튼
6. 테스트

**직접 하셔야 하는 것:** Google Cloud Console에서 OAuth 클라이언트 발급 + redirect URI 등록 (~30분). 웹 도메인 하나만 등록하면 된다.

**Source:** 2026-08-18 견적 (코드 확인 후 산출).

---

## Phase 2: 알림 시스템 (Notification Infrastructure)

**What:** Web Push 기반 알림 시스템 구현
**Why:** 인사이트 엔진(Phase 1)이 완성되면, 알림이 없으면 사용자가 직접 앱을 열어야만 인사이트를 확인할 수 있습니다. 알림이 인사이트를 살아있게 만듭니다.
**Design doc:** `~/.gstack/projects/riroan-moneger/riroan-main-design-20260412-224908.md`

**Key decisions to make before starting:**
- VAPID 키 생성 (`npx web-push generate-vapid-keys`) → `.env`에 `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` 추가
- `PushSubscription` Prisma 모델 추가 (userId, endpoint, p256dh, auth, createdAt)
- iOS <17 대응: in-app 배너 fallback 구현 여부

**Implementation steps:**
1. `apps/web/public/sw.js` — Service Worker (push event + notificationclick)
2. `apps/web/prisma/schema.prisma` — PushSubscription model
3. `apps/web/app/api/notifications/subscribe/route.ts` — POST subscription save
4. `apps/web/app/api/notifications/send/route.ts` — POST VAPID send (called by cron)
5. `apps/web/app/api/cron/notifications/route.ts` — weekly summary + recurring reminders
6. Modify `apps/web/app/api/transactions/route.ts` POST handler — budget alert trigger
7. Notification settings UI (opt-in per notification type)

**Deep-link URL structure (from design):**
- `/analytics?type=budget_alert&categoryId={id}&month={YYYY-MM}`
- `/analytics?type=weekly_summary&week={YYYY-Www}`
- `/recurring?highlight={id}` (fixed expense reminder)

**Cron schedule (Asia/Seoul):**
- Weekly summary: Sunday 20:00 KST
- Recurring reminders: daily 09:00 KST (3-day-ahead check)

**Depends on:** Phase 1 (Insights Engine) — budget alert needs `/api/insights` to be live

---

## 증권 연동: AES 마스터 키 회전 자동화 (P3)

**What:** `BROKERAGE_ENC_KEY` 회전(교체) 시 기존 자격증명 재암호화 경로.
**Why:** 현재 설계는 단일 마스터 키. 키를 바꾸면 기존 `BrokerageConnection` 자격증명이 전부 복호 불가. 키 유출/주기적 회전 대응이 없음.
**현재 상태:** PR1a에서 `BrokerageConnection.keyVersion` 컬럼만 미리 둠(기본 1). 회전 로직은 미구현.
**Implementation (나중):**
1. env에 `BROKERAGE_ENC_KEY_V2` 추가, 복호화는 `keyVersion`으로 old/new 키 선택.
2. 마이그레이션 스크립트: 모든 connection을 old 키로 복호 → new 키로 재암호화 → `keyVersion` 증가.
3. 신규 저장은 항상 최신 키.
**Depends on:** 증권 연동 PR1a(`BrokerageConnection` + `keyVersion` 컬럼) 선행.
**Source:** /plan-eng-review 2026-06-24 (codex outside voice).

---

## 투자 이중계상: 과거 월 스냅샷 백필 (P3)

**What:** 증권 연동 시점 ~ 저축↔계좌 링크 기능 적용 전 사이에 cron이 freeze한 `MonthlyAssetSnapshot` 월이 있으면, 그 월들은 링크 제외 로직 이전 값이라 이중계상이 남아 있음. 해당 월만 재계산.
**Why:** /assets 추세 그래프 연속성. 링크 적용 후 현재 월만 실시간 재계산되므로 과거 freeze 월은 자동 보정 안 됨.
**현재 상태:** 미구현. **연동(2026-06-24)과 링크 적용이 같은 6월(현재 월=항상 실시간)이면 영향 freeze 월은 0개**일 가능성 큼.
**Implementation (나중):**
1. 배포 후 확인: `MonthlyAssetSnapshot` 중 `month >= 증권 첫 스냅샷 월` AND freeze된 행이 있는지 1줄 쿼리.
2. 있으면 그 월들에 `upsertMonthlyAssetSnapshot(userId, monthKey)` 재실행(링크 제외 반영).
3. 없으면 이 TODO 닫음.
**Depends on:** 투자 이중계상 링크 기능 머지 후.
**Source:** /plan-eng-review 2026-06-27 (codex outside voice — frozen-month 지적).

---

## 자동 저축 (P2)

**What:** 저축 목표에 "매월 N일 X원 자동 입금"을 설정하면 크론이 매달 입금 거래를 생성.
**Why:** 매달 손으로 입금 버튼을 누르는 게 유일한 저축 경로다. 고정비는 이미 자동인데 저축만 수동.
**Pros:** 신규 엔진 0개 — 기존 `RecurringExpense` 크론(`/api/cron/recurring`)에 얹으면 만기일 계산·이월·멱등성·3일 전 알림·PRO 게이트가 전부 재사용된다. 새 파일 없이 4개 파일 수정.
**Cons:** 실제 은행 이체가 아니라 기록만 생성한다(오픈뱅킹은 별건). 자동저축이 고정비 목록에 섞여 노출되고 `disposableAmount`에서도 빠지는데, 실제로 나가는 돈이니 의도된 동작으로 본다.
**Implementation:**
1. `schema.prisma` — `RecurringExpense.savingsGoalId String?` + `SavingsGoal` 관계(`onDelete: SetNull`). 새 모델 안 만듦.
2. `recurring.service.ts` `processRecurringExpenses` — `savingsGoalId`가 있으면 `createTransaction` 대신 `depositToSavingsGoal` + `updateDailyBalanceInTransaction`을 `$transaction`으로 호출(입금 라우트와 동일 흐름).
3. `savings.service.ts` `depositToSavingsGoal` — `recurringExpenseId` 옵셔널 인자 추가. **필수**: 없으면 기존 "이번 달 같은 `recurringExpenseId` 거래 존재?" 멱등성 체크가 안 걸려 크론 재실행 시 이중 입금.
4. `EditSavingsGoalModal` + `PATCH /api/savings/[id]` — 자동저축 금액·날짜 필드 2개, 저장 시 `RecurringExpense` upsert(금액 0/off면 `isActive: false`). 신규 모달 안 만듦.
5. 목표 삭제 시 연결 고정비 `isActive: false`.
**Verify:** `recurring.service.test.ts`에 케이스 1개 — 저축 연결 고정비 만기 → 목표 `currentAmount` 증가 + 거래 1건, 크론 재실행 후에도 1건.
**Effort:** M (CC ~1시간 + 마이그레이션)
**Priority:** P2
**Depends on:** 없음
**미결정:** 설정 위치를 저축 탭(위 4번, 추천)으로 할지 고정비 추가 모달에 "저축 목표" 드롭다운을 붙일지.
**Open:** 목표 달성 시 자동 중단 여부(기본은 계속 입금). 주/격주 주기, 자동 증액은 범위 밖.
