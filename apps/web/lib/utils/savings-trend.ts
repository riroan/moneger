export interface SavingsTrendPoint {
  month: string;
  amount: number;
  cumulative: number;
}

const nextMonth = (key: string): string => {
  const [y, m] = key.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/**
 * 넣거나 꺼낸 달만 담긴 목록을 이번 달까지 이어 붙인다. 쉰 달을 빼면 그래프에서 8월 옆에 바로 11월이 와
 * 꾸준히 모은 것처럼 보인다. 누적은 처음부터 쌓고 최근 `limit`달만 돌려준다.
 */
export function buildSavingsTrend(
  rows: { month: string; amount: number }[],
  currentMonth: string,
  limit = 5
): SavingsTrendPoint[] {
  if (rows.length === 0) return [];
  const byMonth = new Map(rows.map((row) => [row.month, row.amount]));
  const lastRecorded = rows[rows.length - 1].month;
  // 앞날로 적어 둔 저축이 있으면 그달까지
  const end = lastRecorded > currentMonth ? lastRecorded : currentMonth;

  const points: SavingsTrendPoint[] = [];
  let cumulative = 0;
  for (let month = rows[0].month; month <= end; month = nextMonth(month)) {
    const amount = byMonth.get(month) ?? 0;
    cumulative += amount;
    points.push({ month, amount, cumulative });
  }
  return points.slice(-limit);
}
