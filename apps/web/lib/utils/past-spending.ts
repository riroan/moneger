/** 끝난 달들의 지출. 최근 달부터, 기록을 시작하기 전의 달은 없다 */
export interface PastSpending {
  /** YYYY-MM */
  months: string[];
  total: number[];
  categories: Record<string, number[]>;
}

export interface SpendingHint {
  label: string;
  amount: number;
}

const ROUND_TO = 1000;

/** 예산을 정할 때 견줄 숫자: 지난달 지출과 몇 달 평균. categoryId가 없으면 전체 지출 */
export function spendingHints(past: PastSpending | undefined, categoryId?: string): SpendingHint[] {
  if (!past || past.months.length === 0) return [];
  const amounts = categoryId ? past.categories[categoryId] : past.total;
  if (!amounts) return [];

  const last = { label: `${Number(past.months[0].slice(5))}월 지출`, amount: amounts[0] };
  // 평균은 그대로 예산이 될 숫자라 천 원 단위로 맞춘다
  const average = {
    label: `${amounts.length}개월 평균 약`,
    amount: Math.round(amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length / ROUND_TO) * ROUND_TO,
  };
  return [last, ...(amounts.length > 1 ? [average] : [])].filter((hint) => hint.amount > 0);
}
