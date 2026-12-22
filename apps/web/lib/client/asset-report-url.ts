const REPORT_RANGE_MONTHS = 6;

/** 기기 시각 기준 이번 달 'YYYY-MM' */
export function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** 자산 현황이 쓰는 주소. 홈에서 미리 받을 때도 같은 주소여야 캐시가 맞는다 */
export const assetReportUrl = (month: string) => `/api/assets/monthly-report?month=${month}&range=${REPORT_RANGE_MONTHS}`;
