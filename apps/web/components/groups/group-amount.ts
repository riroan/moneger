import { formatCurrency, formatSignedCurrency } from '@moneger/shared';

/**
 * 그룹의 대표 금액. 그룹은 거의 지출뿐이라 색 없이 쓴 돈을, 번 돈만 있으면 + 초록으로.
 * 목록만 수입을 뺀 합계라 같은 그룹이 홈에서는 ₩12,800, 목록에서는 ₩800이었다 — 수입과 합계는 펼친 자리에 있다
 */
export function groupAmount({ totalIncome, totalExpense }: { totalIncome: number; totalExpense: number }): { text: string; tone: string } {
  return totalExpense === 0 && totalIncome > 0
    ? { text: formatSignedCurrency(totalIncome), tone: 'text-accent-mint' }
    : { text: formatCurrency(totalExpense), tone: '' };
}
