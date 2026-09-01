#!/bin/sh
# 턴/서브에이전트 종료 게이트. CLAUDE.md 헬스 스택 + DESIGN.md 기계 검사.
# 통과하면 조용히 0, 실패하면 전체 출력을 stderr로 내보내고 2로 끝난다(2 = Claude에게 되먹임).
# lint은 뺐다: 지금 에러 0(경고 17)이라 체인을 막을 수 없는데 11초를 매 턴 낸다.
# 에러급 규칙(rules-of-hooks 등)까지 게이트하고 싶으면 tsc 줄 아래에 pnpm --filter web lint && 를 추가.
# ponytail: stop_hook_active 가드 없음 — 검사가 결정적이라 고치면 통과한다. 루프가 실제로 생기면 그때 가드.
cd "$(dirname "$0")/.." || exit 1
out=$(
  {
    pnpm --filter web exec tsc --noEmit &&
    pnpm --filter web test -- --silent --ci &&
    pnpm --filter @moneger/shared test -- --silent --ci &&
    apps/web/scripts/check-design.sh
  } 2>&1
) || { printf '%s\n' "$out" >&2; exit 2; }
