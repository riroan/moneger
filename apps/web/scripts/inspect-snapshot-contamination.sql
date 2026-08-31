-- 과거 월간 스냅샷 오염 점검 (MySQL, 읽기 전용)
--
-- 실행:
--   mysql --defaults-file=... <DB> < apps/web/scripts/inspect-snapshot-contamination.sql
--   (또는 DATABASE_URL의 접속 정보로 mysql 클라이언트에 붙여 넣기)
--
-- SELECT만 있다. 아래 4개 쿼리는 "비교 기능이 '기록된 사실'로 믿어도 되는 달"과
-- "믿으면 안 되는 달"을 구분하기 위한 것이다. 결과를 보고 판단하는 것은 사람 몫이다.
--
-- 배경:
--  ① getSavingsTotalAt(monthly-asset.service.ts)에 월 파라미터가 없다. 어느 달을 계산하든
--     SavingsGoal.currentAmount(현재값)를 읽는다. 월말에 cron이 freeze한 달은 정확하지만,
--     POST /api/assets/monthly-snapshot으로 과거 달을 수동 생성하면 저축액이 오늘 값으로 박힌다.
--  ② KIS 해외 조회 부분 실패로 국내분만 담긴 증권 스냅샷이 월말에 굳었을 수 있다.
--     P0-1 수정은 앞으로의 오염만 막고, 이미 굳은 과거는 그대로 남는다.

-- [1] 수동 생성 의심 행: sourceStatus='manual'이거나, 저장 시각(createdAt)이 그 달의
--     월말보다 늦은 행. 둘 다 저축액이 '그때 값'이 아니라 '저장한 날의 값'일 수 있다.
SELECT
  s.userId,
  DATE_FORMAT(s.month, '%Y-%m')            AS month,
  s.sourceStatus,
  s.createdAt,
  s.updatedAt,
  s.savingsKrw,
  s.investmentKrw,
  s.totalAssetKrw,
  LAST_DAY(s.month)                        AS month_end,
  CASE
    WHEN s.sourceStatus <> 'cron' THEN 'manual_source'
    WHEN DATE(s.createdAt) > LAST_DAY(s.month) THEN 'created_after_month_end'
    ELSE 'ok'
  END                                      AS suspicion
FROM MonthlyAssetSnapshot s
WHERE s.sourceStatus <> 'cron'
   OR DATE(s.createdAt) > LAST_DAY(s.month)
ORDER BY s.userId, s.month;

-- [2] 저축액이 모든 달에 동일한 사용자: 과거 달들이 오늘의 currentAmount로 박힌 전형적 패턴.
--     저축액이 실제로 변하지 않은 사용자도 여기 걸리므로 [1]과 교차해서 본다.
SELECT
  userId,
  COUNT(*)                  AS month_rows,
  COUNT(DISTINCT savingsKrw) AS distinct_savings_values,
  MIN(savingsKrw)           AS savings_value
FROM MonthlyAssetSnapshot
GROUP BY userId
HAVING COUNT(*) > 1 AND COUNT(DISTINCT savingsKrw) = 1;

-- [3] 부분 저장 의심 증권 스냅샷: 그 계좌가 다른 날에는 해외(비원화) 종목을 들고 있었는데
--     이 날짜의 스냅샷에는 해외 종목이 하나도 없는 경우 = 해외 조회 실패로 국내분만 저장된 날.
SELECT
  c.userId,
  bs.accountId,
  bs.date,
  bs.totalEquityKrw
FROM BrokerageSnapshot bs
JOIN BrokerageAccount ba ON ba.id = bs.accountId
JOIN BrokerageConnection c ON c.id = ba.connectionId
WHERE NOT EXISTS (
        SELECT 1 FROM BrokeragePosition p
        WHERE p.snapshotId = bs.id AND p.currency <> 'KRW'
      )
  AND EXISTS (
        SELECT 1
        FROM BrokerageSnapshot other
        JOIN BrokeragePosition op ON op.snapshotId = other.id
        WHERE other.accountId = bs.accountId AND op.currency <> 'KRW'
      )
ORDER BY c.userId, bs.accountId, bs.date;

-- [4] [3]의 부분 저장이 월말 스냅샷으로 굳었는지: 그 달의 MonthlyAssetSnapshot이
--     참조하는 "월말 이전 최신 증권 스냅샷"이 부분 저장 행인 달.
--     여기 나오는 (userId, month)가 비교 기능에서 가짜 하락으로 보이는 달이다.
SELECT
  c.userId,
  DATE_FORMAT(mas.month, '%Y-%m') AS month,
  bs.accountId,
  bs.date                          AS frozen_snapshot_date,
  mas.investmentKrw
FROM MonthlyAssetSnapshot mas
JOIN BrokerageConnection c ON c.userId = mas.userId
JOIN BrokerageAccount ba ON ba.connectionId = c.id
JOIN BrokerageSnapshot bs
  ON bs.accountId = ba.id
 AND bs.date = (
       SELECT MAX(x.date) FROM BrokerageSnapshot x
       WHERE x.accountId = ba.id AND x.date <= LAST_DAY(mas.month)
     )
WHERE NOT EXISTS (
        SELECT 1 FROM BrokeragePosition p
        WHERE p.snapshotId = bs.id AND p.currency <> 'KRW'
      )
  AND EXISTS (
        SELECT 1
        FROM BrokerageSnapshot other
        JOIN BrokeragePosition op ON op.snapshotId = other.id
        WHERE other.accountId = ba.id AND op.currency <> 'KRW'
      )
ORDER BY c.userId, mas.month;


-- ============================================================================
-- 조치안 (아직 실행하지 말 것 — 팀장 판단 후)
-- ============================================================================
-- 재생성(recompute)으로는 고칠 수 없다. 확인한 이유:
--   · 저축: SavingsGoal에 월별 이력이 없다. upsertMonthlyAssetSnapshot을 다시 돌리면
--     getSavingsTotalAt이 또 '오늘의 currentAmount'를 넣어 같은 오염을 다시 쓴다.
--   · 증권: 부분 저장된 그날의 BrokerageSnapshot 자체에 해외분이 없다. 과거 시점의
--     해외 잔고를 되살릴 원본이 어디에도 없다(KIS는 과거 잔고 조회를 주지 않는다).
-- 그래서 선택지는 "오염된 달 행을 지워 비교에서 400(MONTH_NOT_STORED)으로 거절되게 하기"
-- 뿐이다. 지우면 그 달은 픽커에서 사라지고 UI가 이유를 안내한다.
--
-- 아래는 그 삭제문이다. 주석을 풀기 전에 [1]~[4] 결과로 대상 (userId, month)를 확정할 것.
--
-- DELETE FROM MonthlyAssetSnapshot
-- WHERE userId = '<USER_ID>'
--   AND month IN ('2026-03-01', '2026-04-01');   -- [1]/[4]에서 확인된 달만
