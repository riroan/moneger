import { prisma } from '@/lib/prisma';
import { getKSTDateParts, getMonthRangeKST } from '@/lib/date-utils';

/**
 * 그 날짜가 속한 달에 이 카테고리 예산이 얼마 남았는지(넘겼으면 음수). 예산이 없으면 null.
 * 내역을 막 적은 직후 알림에만 쓴다 — 계산하지 못해도 저장은 이미 끝났으므로 null로 넘어간다.
 */
export async function getCategoryBudgetLeft(userId: string, categoryId: string, date: Date): Promise<number | null> {
  const { year, month } = getKSTDateParts(date);
  const { startDate, endDate } = getMonthRangeKST(year, month);
  const range = { gte: startDate, lte: endDate };

  try {
    const [category, monthly, spent] = await Promise.all([
      prisma.category.findFirst({ where: { id: categoryId, userId, deletedAt: null }, select: { defaultBudget: true } }),
      prisma.budget.findFirst({ where: { userId, categoryId, month: range, deletedAt: null }, select: { amount: true } }),
      prisma.transaction.aggregate({
        where: { userId, categoryId, type: 'EXPENSE', savingsGoalId: null, deletedAt: null, date: range },
        _sum: { amount: true },
      }),
    ]);
    const budget = monthly?.amount ?? (category?.defaultBudget || null);
    return budget != null ? budget - (spent._sum.amount ?? 0) : null;
  } catch {
    return null;
  }
}
