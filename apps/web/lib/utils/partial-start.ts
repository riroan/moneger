import { getKSTDateParts } from '@moneger/shared';

/** 첫 주 안에 적기 시작했으면 그 달은 한 달 치로 친다 */
const FULL_MONTH_START_DAY = 7;

/**
 * 중간부터 적기 시작한 달. 한 달 치가 아니라서 '한 달 평균'이나 '이맘때'에 넣으면
 * 25일에 시작한 사람의 평균 지출이 실제의 절반으로 나온다. 없으면 null
 */
export function partialStartMonth(firstDate: Date | null): { year: number; month: number } | null {
  if (!firstDate) return null;
  const { year, month, day } = getKSTDateParts(firstDate);
  return day > FULL_MONTH_START_DAY ? { year, month } : null;
}
