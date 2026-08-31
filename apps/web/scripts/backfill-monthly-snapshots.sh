#!/usr/bin/env bash
# 과거 월간 자산 스냅샷 백필 (2026-03 ~ 2026-07)
#
# 월말 freeze 크론이 한 번도 돈 적이 없어 MonthlyAssetSnapshot에 2026-06(manual) 한 행만 있다.
# 이 스크립트는 각 달에 대해 /api/cron/assets-monthly?month=YYYY-MM 을 호출한다.
# 계산 경로는 크론과 완전히 동일하다(upsertMonthlyAssetSnapshot).
#
# 2026-08은 현재 월이라 제외한다 — 진행 중인 달은 리포트가 항상 실시간 계산한다.
#
# 사용법:
#   1) 앱을 띄운다:  pnpm --filter web dev
#   2) 미리보기(기본, 저장 안 함):
#        apps/web/scripts/backfill-monthly-snapshots.sh
#   3) 실제 저장(팀장 승인 후에만):
#        apps/web/scripts/backfill-monthly-snapshots.sh --apply
#
# 환경변수: CRON_SECRET(없으면 .env에서 읽음), BASE_URL(기본 http://localhost:3000)
#
# 실패하면 즉시 비정상 종료한다(exit 1). 인증 실패·서버 오류가 "완료" 메시지에 묻히면
# 안 된다 — 조용한 실패는 이 프로젝트가 가장 경계하는 것이다.
#
# 알고 있는 한계 (실행 전 확인할 것):
#  · BrokerageSnapshot이 2026-06-24~06-26에만 있다 → 2026-01~05의 investmentKrw는 0,
#    2026-06/07은 6/26 값이 그대로 들어간다(getInvestmentAt은 "월말 이전 최신"을 쓴다).
#  · 저축액은 거래 이력으로 역산한다. currentAmount를 사후에 수동 편집했다면 어긋난다.
#  · 기초 현금 잔액 개념이 없어 거래 시작(2026-01) 이전 현금은 계산에 잡히지 않는다.
#    → 이 때문에 2026-01·02는 현금이 음수(-534만)로 나와 백필 대상에서 제외했다(팀장 결정
#      2026-08-31). 3월 이후는 누적 거래가 쌓여 음수가 아니지만, 3월 현금 0원도 엄밀히는
#      저평가된 값이다. 기초 잔액 개념을 도입하면 그때 1~2월을 포함해 다시 돌릴 수 있다.
#  · 기존 2026-06 'manual' 행은 덮어써진다(오염 해소). sourceStatus는 'backfill'로 남는다.

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
MONTHS=(2026-03 2026-04 2026-05 2026-06 2026-07)

DRY_RUN=true
[[ "${1:-}" == "--apply" ]] && DRY_RUN=false

# KEY="value" / KEY='value' / KEY=value 어느 형태든 값만 뽑는다.
# 따옴표를 남기면 Bearer "…" 로 나가 전 월 401이 된다.
read_cron_secret() {
  local file="$1" raw
  [[ -f "$file" ]] || return 1
  raw="$(grep -E '^CRON_SECRET=' "$file" | head -1 | cut -d= -f2-)" || return 1
  raw="${raw%$'\r'}"
  raw="${raw#[\"\']}"
  raw="${raw%[\"\']}"
  [[ -n "$raw" ]] || return 1
  printf '%s' "$raw"
}

# dev 서버(next)가 로드하는 apps/web/.env를 먼저 본다. 없으면 저장소 루트로 폴백.
# (지금은 apps/web/.env가 루트 .env 심볼릭 링크라 같은 값이지만, 갈라지면 조용히 401이 된다.)
WEB_DIR="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -z "${CRON_SECRET:-}" ]]; then
  for env_file in "$WEB_DIR/.env" "$WEB_DIR/../../.env"; do
    if CRON_SECRET="$(read_cron_secret "$env_file")"; then
      echo "CRON_SECRET 출처: $env_file"
      break
    fi
  done
fi
if [[ -z "${CRON_SECRET:-}" ]]; then
  echo "CRON_SECRET을 찾을 수 없습니다 (apps/web/.env 또는 저장소 루트 .env)" >&2
  exit 1
fi

if $DRY_RUN; then
  echo "=== DRY RUN — 저장하지 않습니다. 실제 저장은 --apply ==="
else
  echo "=== APPLY — MonthlyAssetSnapshot에 씁니다 ==="
  read -rp "정말 진행합니까? (yes 입력) " confirm
  [[ "$confirm" == "yes" ]] || { echo "중단했습니다."; exit 1; }
fi

body="$(mktemp)"
trap 'rm -f "$body"' EXIT

for month in "${MONTHS[@]}"; do
  echo "--- $month ---"
  status="$(curl -sS -o "$body" -w '%{http_code}' -X POST \
    -H "authorization: Bearer ${CRON_SECRET}" \
    "${BASE_URL}/api/cron/assets-monthly?month=${month}&dryRun=${DRY_RUN}")"

  if [[ "$status" != "200" ]]; then
    echo "  실패: HTTP $status — $(head -c 300 "$body")" >&2
    echo "  (401이면 CRON_SECRET 불일치, 000이면 서버 미기동)" >&2
    exit 1
  fi

  # success가 없거나 사용자별 결과에 ok:false가 있으면 여기서 비정상 종료한다.
  node -e '
    let raw = "";
    process.stdin.on("data", (c) => (raw += c));
    process.stdin.on("end", () => {
      let res;
      try { res = JSON.parse(raw); } catch { console.error("  실패: JSON 아님 — " + raw.slice(0, 300)); process.exit(1); }
      if (!res.success) { console.error("  실패: " + JSON.stringify(res).slice(0, 300)); process.exit(1); }
      const failed = (res.results ?? []).filter((r) => !r.ok);
      for (const r of failed) console.error(`  ${r.userId}  ERROR ${r.error}`);
      for (const r of (res.results ?? []).filter((r) => r.ok)) {
        const s = r.snapshot;
        const won = (n) => n.toLocaleString("ko-KR").padStart(16);
        console.log(
          `  총자산${won(s.totalAssetKrw)} | 현금${won(s.cashKrw)} | 투자${won(s.investmentKrw)}` +
          ` | 저축${won(s.savingsKrw)} | 기타${won(s.otherKrw)}`
        );
      }
      if (failed.length > 0) process.exit(1);
    });
  ' < "$body"
done

if $DRY_RUN; then
  echo "=== DRY RUN 완료 — 아무것도 저장하지 않았습니다 ==="
else
  echo "=== APPLY 완료 — ${#MONTHS[@]}개 월 저장됨 ==="
fi
