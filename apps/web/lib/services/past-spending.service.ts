import { prisma } from '@/lib/prisma';
import { getKSTDateParts, getMonthRangeKST } from '@/lib/date-utils';
import { isMonthRecorded } from '@/lib/utils/recorded-month';
import { moveMonth } from '@/lib/utils/month-key';
import type { PastSpending } from '@/lib/utils/past-spending';
import { getOldestTransactionDate } from './transaction.service';

const MONTHS = 3;

/** 끝난 달 셋의 카테고리별 지출. 저축은 지출이 아니다(홈의 지출과 같은 기준). 25일에 쓰기 시작한 달의 며칠 치를 한 달 지출로 권하지 않는다 */
export async function getPastSpending(userId: string, now: Date = new Date()): Promise<PastSpending> {
  const { year, month } = getKSTDateParts(now);
  const thisMonth = `${year}-${String(month).padStart(2, '0')}`;
  const firstDate = await getOldestTransactionDate(userId);
  const months = Array.from({ length: MONTHS }, (_, i) => moveMonth(thisMonth, -1 - i)).filter((key) =>
    isMonthRecorded(firstDate, { year: Number(key.slice(0, 4)), month: Number(key.slice(5)) })
  );

  const rows = await Promise.all(
    months.map((key) => {
      const [y, m] = key.split('-').map(Number);
      const { startDate, endDate } = getMonthRangeKST(y, m);
      return prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, deletedAt: null, type: 'EXPENSE', savingsGoalId: null, date: { gte: startDate, lte: endDate } },
        _sum: { amount: true },
      });
    })
  );

  const total = rows.map((stats) => stats.reduce((sum, row) => sum + (row._sum.amount ?? 0), 0));
  // 수입만 적던 달까지 나누면 평균이 실제보다 작아진다
  const count = total.findLastIndex((amount) => amount > 0) + 1;

  const categories: Record<string, number[]> = {};
  rows.slice(0, count).forEach((stats, i) => {
    for (const { categoryId, _sum } of stats) {
      if (categoryId) (categories[categoryId] ??= Array(count).fill(0))[i] = _sum.amount ?? 0;
    }
  });
  return { months: months.slice(0, count), total: total.slice(0, count), categories };
}
