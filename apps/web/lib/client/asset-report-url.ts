import { seoulTime } from '@moneger/shared';

const REPORT_RANGE_MONTHS = 6;

/** 한국 달력의 이번 달 'YYYY-MM' */
export function currentMonthKey(): string {
  const now = seoulTime();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** 자산 현황이 쓰는 주소. 홈에서 미리 받을 때도 같은 주소여야 캐시가 맞는다 */
export const assetReportUrl = (month: string) => `/api/assets/monthly-report?month=${month}&range=${REPORT_RANGE_MONTHS}`;
