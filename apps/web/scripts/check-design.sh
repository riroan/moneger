#!/bin/sh
# DESIGN.md의 산문 규칙 중 기계로 확인 가능한 것만 검사한다.
# 위반이 있으면 위치를 찍고 1로 끝난다. scripts/health.sh가 호출한다.
cd "$(dirname "$0")/.." || exit 1
fail=0
report() { [ -n "$2" ] && { printf '✗ %s\n%s\n' "$1" "$2"; fail=1; }; }

# DESIGN.md:172 — 증감·부호 금액은 formatSignedCurrency(@moneger/shared), 직접 구현 금지.
# ponytail: 삼항 부호({x >= 0 ? '+' : '-'}₩) 형태는 아직 안 잡는다. 9곳 남아 있고, 정리한 뒤 패턴을 넓힐 것.
report "DESIGN.md:172 부호 금액은 formatSignedCurrency로 (직접 구현 금지)" \
  "$(grep -rEn '[+-]₩' components app --include='*.tsx')"

# DESIGN.md:100 — 하드코딩 hex 금지. PlanBadge는 자체 다크 배경 위 골드 그라디언트라 의도된 예외
# (DESIGN.md 2026-09-01 결정 로그).
report "DESIGN.md:100 하드코딩 hex 금지 (토큰만 사용)" \
  "$(grep -rEn '\[#[0-9a-fA-F]{3,8}\]' components app --include='*.tsx' | grep -v 'PlanBadge.tsx')"

# DESIGN.md:42 — 타입 스케일 밖 임의 크기 금지. 아이콘 크기는 타입이 아니라 spacing 스케일을 따르므로 예외.
report "DESIGN.md:42 타입 스케일 밖 임의 크기 금지 (아이콘은 예외)" \
  "$(grep -rEn 'text-\[[0-9]+px\]' components app --include='*.tsx' | grep -vE '<(Fa|Md|Io|Bs|Hi|Ri|Tb)[A-Z]')"

# DESIGN.md:42 — 차트 눈금도 12px 최솟값. recharts는 tick={{ fontSize: 11 }}처럼 숫자로 받아 위 클래스 검사에 안 걸린다.
report "DESIGN.md:42 차트 글자 12px 미만 금지 (recharts fontSize)" \
  "$(grep -rEn 'fontSize: ?([0-9]|1[01])\b' components app --include='*.tsx')"

# 세로 스크롤 컨테이너는 가로를 막는다. overflow-y:auto면 overflow-x도 auto가 돼, iOS Safari에서 1px만
# 넘쳐도(날짜 입력 등) 시트·모달·드롭다운이 옆으로 밀린다(2026-12 내역 입력 시트 사례).
report "세로 스크롤 컨테이너에 overflow-x-hidden 필요 (iOS 가로 밀림)" \
  "$(grep -rnE 'className=.*overflow-(y-)?auto' components app --include='*.tsx' | grep -v 'overflow-x-')"

# 초점은 파랑 하나 — 초록은 수입·늘어남의 뜻(DESIGN.md 2026-12-23 결정 로그)
report "초점 테두리는 accent-blue로 (accent-mint 금지)" \
  "$(grep -rnE 'focus(-visible)?:[a-z-]*accent-mint' components app --include='*.tsx')"

# DESIGN.md Border radius — 버튼·칩 8px(rounded-lg), 입력칸·주 버튼 12px. 그 사이 값이 섞여 같은 버튼이 화면마다 달랐다
report "모서리는 rounded-lg(8px) 또는 rounded-[12px] (10px 금지)" \
  "$(grep -rnE '(^|[^:])rounded-\[(8|10)px\]' components app --include='*.tsx')"

report "모서리는 숫자로 (rounded-xl·2xl·3xl 금지)" \
  "$(grep -rnE 'rounded-([2-4]?xl)' components app --include='*.tsx' --include='*.ts')"

# DESIGN.md Layout — 글자·여백·모서리는 1024px(lg:)에서만 바뀐다. 시트·확인 창과 로그인 전 화면만 640px(sm:)
report "글자·여백·모서리는 lg:에서만 (sm:·md: 금지, 시트·로그인 전 화면 예외)" \
  "$(grep -rnE '(^|[^-:a-z])(sm|md):(text|font|leading|rounded|p|px|py|pt|pb|pl|pr)-' components app --include='*.tsx' --include='*.ts' | grep -vE '^(components/(common/(Sheet|card)|modals/ModalOverlay|LandingPage|legal/)|app/login/)')"

# 주 버튼은 PRIMARY_BTN — 그라디언트 버튼을 따로 적으면 높이·모서리·글자 굵기가 갈린다. 예외: 탭 바의 +, 요금제 배지·테두리, 첫 화면 제목
report "그라디언트 버튼은 button-class.ts로" \
  "$(grep -rn 'from-accent-mint' components app --include='*.tsx' | grep -vE '^components/(layout/(BottomNav|ProfileMenu)|common/PlanBadge|LandingPage)\.tsx')"

exit $fail
