import { prisma } from '@/lib/prisma';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { CATEGORY_WITH_BUDGET_SELECT } from '@/lib/prisma-selects';
import { getMonthRangeKST, getLastNDaysRange, getDateKey } from '@/lib/date-utils';
import { amountInBudget, effectiveMonthlyBudget } from './budget-calculation';
import { filledPercent } from '@/lib/utils/percent';

interface CategoryStat {
  categoryId: string;
  categoryName: string;
  color: string | null;
  icon: string | null;
  count: number;
  total: number;
}

/**
 * 월별 통계 조회 - DB 집계로 최적화
 */
export async function getMonthlyStats(userId: string, year: number, month: number) {
  // 날짜 범위 설정
  const { startDate, endDate } = getMonthRangeKST(year, month);

  // 병렬로 DB 집계 쿼리 실행
  const [
    incomeAgg,
    expenseAgg,
    incomeCount,
    expenseCount,
    categoryGrouped,
    categories,
    budgets,
    userBudgetSetting,
  ] = await Promise.all([
    // 총 수입
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'INCOME' },
      _sum: { amount: true },
    }),
    // 총 지출
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
    }),
    // 수입 건수
    prisma.transaction.count({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'INCOME' },
    }),
    // 지출 건수
    prisma.transaction.count({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'EXPENSE', savingsGoalId: null },
    }),
    // 카테고리별 지출 집계
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        type: 'EXPENSE',
        savingsGoalId: null,
      },
      _sum: { amount: true },
      _count: true,
    }),
    // 카테고리 정보 (한 번만 조회)
    prisma.category.findMany({
      // 지운 카테고리도 이름이 필요하다. 예산 합계에서는 아래에서 뺀다
      where: { userId, type: 'EXPENSE' },
      select: { ...CATEGORY_WITH_BUDGET_SELECT, deletedAt: true },
    }),
    prisma.budget.findMany({
      where: {
        userId,
        deletedAt: null,
        month: { gte: startDate, lt: new Date(endDate.getTime() + 1) },
      },
      select: { categoryId: true, amount: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { defaultExpenseBudget: true },
    }),
  ]);

  const totalIncome = incomeAgg._sum.amount || 0;
  const totalExpense = expenseAgg._sum.amount || 0;
  const balance = totalIncome - totalExpense;

  // 카테고리 맵 생성
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  // 카테고리별 지출 통계 생성
  const categoryBreakdown: CategoryStat[] = categoryGrouped
    .map((group) => {
      const cat = group.categoryId === null
        ? { name: '미분류', color: null, icon: null }
        : categoryMap.get(group.categoryId);
      if (!cat) return null;
      return {
        categoryId: group.categoryId ?? UNCATEGORIZED_ID,
        categoryName: cat.name,
        color: cat.color,
        icon: cat.icon,
        count: group._count,
        total: group._sum.amount || 0,
      };
    })
    .filter((item): item is CategoryStat => item !== null)
    .sort((a, b) => b.total - a.total);

  const budget = effectiveMonthlyBudget(categories.filter((c) => !c.deletedAt), budgets, userBudgetSetting?.defaultExpenseBudget);
  const budgetAmount = budget.amount;
  const budgetUsed = budget.categoryIds
    ? amountInBudget(budget, categoryGrouped.map((group) => ({ categoryId: group.categoryId, amount: group._sum.amount ?? 0 })))
    : totalExpense;
  const budgetRemaining = Math.max(0, budgetAmount - budgetUsed);
  const budgetUsagePercent = Math.min(100, filledPercent(budgetUsed, budgetAmount));

  // 일별 지출 통계 (최근 7일) - DB 집계 사용
  const last7Days = await getLast7DaysExpensesFromDB(userId);

  return {
    summary: {
      totalIncome,
      totalExpense,
      balance,
      incomeCount,
      expenseCount,
      transactionCount: incomeCount + expenseCount,
    },
    budget: {
      amount: budgetAmount,
      used: budgetUsed,
      remaining: budgetRemaining,
      usagePercent: budgetUsagePercent,
    },
    categoryBreakdown,
    last7Days,
  };
}

/**
 * 최근 7일 일별 지출 계산 - DB 집계 사용
 */
async function getLast7DaysExpensesFromDB(userId: string) {
  const { startDate, endDate } = getLastNDaysRange(7);

  // DB에서 일별 지출 집계
  const dailyExpenses = await prisma.transaction.groupBy({
    by: ['date'],
    where: {
      userId,
      deletedAt: null,
      type: 'EXPENSE',
      savingsGoalId: null,
      date: { gte: startDate, lte: endDate },
    },
    _sum: { amount: true },
  });

  // 날짜별 맵 생성
  const expenseMap = new Map<string, number>();
  dailyExpenses.forEach((item) => {
    const key = getDateKey(new Date(item.date));
    expenseMap.set(key, (expenseMap.get(key) || 0) + (item._sum.amount || 0));
  });

  // 최근 7일 결과 생성
  const last7Days: { date: string; amount: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date(endDate);
    date.setDate(date.getDate() - i);
    const key = getDateKey(date);
    last7Days.push({
      date: key,
      amount: expenseMap.get(key) || 0,
    });
  }

  return last7Days;
}
