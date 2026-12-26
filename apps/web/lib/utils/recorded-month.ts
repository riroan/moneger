import { getDayRangeKST, getKSTDateParts } from '@/lib/date-utils';

/** 첫 주 안에 적기 시작했으면 그 달은 한 달 치로 친다 */
const FULL_MONTH_START_DAY = 7;

/**
 * 그 달을 온전히 적었나. 평균을 내거나 견줄 때는 온전히 적은 달만 쓴다 —
 * 25일에 시작한 달을 넣으면 평균 지출이 절반이 되고, 다음 달은 '지난달보다 700% 많음'이 된다.
 * `throughDay`일까지만 견줄 때는 적지 않은 날이 넷에 하나를 넘으면 안 된다 — 5일에 시작한 달의 6일까지는 이틀 치다
 */
export function isMonthRecorded(firstDate: Date | null, { year, month }: { year: number; month: number }, throughDay = 31): boolean {
  if (firstDate === null || firstDate > getDayRangeKST(year, month, FULL_MONTH_START_DAY).endDate) return false;
  const first = getKSTDateParts(firstDate);
  const missedDays = first.year === year && first.month === month ? first.day - 1 : 0;
  return missedDays * 4 <= throughDay;
}

/** 그 달에서 적기 시작한 날. 첫 주 안이거나 그 전부터 적었으면 1 */
export function recordedFromDay(firstDate: Date | null, { year, month }: { year: number; month: number }): number {
  if (!firstDate || isMonthRecorded(firstDate, { year, month })) return 1;
  const first = getKSTDateParts(firstDate);
  return first.year === year && first.month === month ? first.day : 1;
}
