import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getDaysInMonth, getKSTDateParts, getMonthRangeKST, getSameDayInKST } from '@/lib/date-utils';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { CATEGORY_WITH_BUDGET_SELECT } from '@/lib/prisma-selects';
import { amountInBudget, effectiveMonthlyBudget } from './budget-calculation';
import { getUpcomingFixed } from './recurring.service';
import { getAccountAdjustmentTotal, getLivingOffsetAt } from './account.service';
import { filledPercent } from '@/lib/utils/percent';
import { isMonthRecorded } from '@/lib/utils/recorded-month';
import { getOldestTransactionDate } from './transaction.service';

interface CategorySummary {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  count: number;
  total: number;
  budget?: number;
  budgetUsagePercent?: number;
  prevTotal?: number;
  changePercent?: number;
}

/**
 * 월별 DB 집계 데이터 조회
 */
async function fetchMonthlyAggregations(
  userId: string,
  startDate: Date,
  endDate: Date,
  prevMonthStart: Date,
  prevMonthEnd: Date,
  /** 진행 중인 달이면 지난달의 같은 날 끝. 아니면 null */
  prevSameDayEnd: Date | null,
  /** 진행 중인 달이면 오늘의 끝. 아니면 null */
  todayEnd: Date | null,
) {
  const whereClause = { userId, deletedAt: null, date: { gte: startDate, lte: endDate } };

  const [
    incomeAgg, expenseAgg, categoryStats, transactionCounts,
    activeSavingsData, monthlySavingsAgg,
    previousIncomeAgg, previousExpenseAgg, previousSavingsAgg,
    prevCategoryStats, prevSameDayStats, laterStats,
  ] = await Promise.all([
    prisma.transaction.aggregate({
      where: { ...whereClause, type: 'INCOME' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { ...whereClause, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { ...whereClause, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.groupBy({
      by: ['type'],
      where: {
        ...whereClause,
        OR: [
          { type: 'INCOME' },
          { type: 'EXPENSE', savingsGoalId: null },
        ],
      },
      _count: true,
    }),
    prisma.savingsGoal.findMany({
      // 기한이 지난 목표도 모은 돈은 그대로다 — 홈의 합계가 저축 화면과 같아야 한다
      where: { userId, deletedAt: null },
      select: {
        id: true, name: true, icon: true,
        currentAmount: true, targetAmount: true,
        targetYear: true, targetMonth: true, isPrimary: true,
      },
    }),
    prisma.transaction.aggregate({
      where: { ...whereClause, savingsGoalId: { not: null } },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { userId, date: { lt: startDate }, type: 'INCOME', savingsGoalId: null, deletedAt: null },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, date: { lt: startDate }, type: 'EXPENSE', savingsGoalId: null, deletedAt: null },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, date: { lt: startDate }, savingsGoalId: { not: null }, deletedAt: null },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        type: 'EXPENSE',
        savingsGoalId: null,
        date: { gte: prevMonthStart, lte: prevMonthEnd },
      },
      _sum: { amount: true },
    }),
    prevSameDayEnd &&
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          savingsGoalId: null,
          date: { gte: prevMonthStart, lte: prevSameDayEnd },
        },
        _sum: { amount: true },
      }),
    // 앞날로 미리 적어 둔 지출. 지난달 같은 날까지와 견줄 때 뺀다
    todayEnd &&
      prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, deletedAt: null, type: 'EXPENSE', savingsGoalId: null, date: { gt: todayEnd, lte: endDate } },
        _sum: { amount: true },
      }),
  ]);

  return {
    incomeAgg, expenseAgg, categoryStats, transactionCounts,
    activeSavingsData, monthlySavingsAgg,
    previousIncomeAgg, previousExpenseAgg, previousSavingsAgg,
    prevCategoryStats,
    // 견줄 값. 지난 달을 볼 때는 한 달 전체끼리
    prevCompareStats: prevSameDayStats ?? prevCategoryStats,
    laterStats: laterStats ?? [],
  };
}

/**
 * 카테고리별 지출 통계 + 예산 정보 조합
 */
async function buildCategoryStats(
  userId: string,
  startDate: Date,
  endDate: Date,
  categoryStats: { categoryId: string | null; _sum: { amount: number | null }; _count: number }[],
  prevCategoryStats: { categoryId: string | null; _sum: { amount: number | null } }[],
  prevCompareStats: { categoryId: string | null; _sum: { amount: number | null } }[],
  laterStats: { categoryId: string | null; _sum: { amount: number | null } }[],
): Promise<CategorySummary[]> {
  const categoryIds = categoryStats.map((s) => s.categoryId).filter((id) => id !== null);
  const prevMap = new Map(prevCategoryStats.map((p) => [p.categoryId, p._sum.amount ?? 0]));
  const laterMap = new Map(laterStats.map((p) => [p.categoryId, p._sum.amount ?? 0]));
  const compareMap = new Map(prevCompareStats.map((p) => [p.categoryId, p._sum.amount ?? 0]));

  const [categories, allBudgets] = await Promise.all([
    categoryIds.length > 0
      ? prisma.category.findMany({ where: { id: { in: categoryIds } }, select: { ...CATEGORY_WITH_BUDGET_SELECT, deletedAt: true } })
      : [],
    prisma.budget.findMany({
      where: {
        userId,
        month: { gte: startDate, lt: new Date(endDate.getTime() + 1) },
        deletedAt: null,
        OR: [{ categoryId: { in: categoryIds } }, { categoryId: null }],
      },
    }),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const budgetMap = new Map<string | null, number>();
  allBudgets.forEach((b) => {
    budgetMap.set(b.categoryId, b.amount);
  });

  return categoryStats
    .map((stat): CategorySummary | null => {
      // 카테고리 없이 만든 고정비 등. 빼면 목록 합계가 총 지출보다 적게 나온다
      const category = stat.categoryId === null
        ? { id: UNCATEGORIZED_ID, name: '미분류', icon: null, color: null, defaultBudget: null, deletedAt: null }
        : categoryMap.get(stat.categoryId);
      if (!category) return null;

      // categoryId가 null인 예산은 '전체 예산'이라 미분류에 붙이지 않는다
      const hasMonthlyBudget = stat.categoryId !== null && budgetMap.has(stat.categoryId);
      const monthlyBudget = budgetMap.get(stat.categoryId);
      // 지운 카테고리의 예산은 전체 예산에서도 빠진다 — 쓴 돈만 남긴다
      const effectiveBudget = category.deletedAt
        ? undefined
        : hasMonthlyBudget ? monthlyBudget : (category.defaultBudget ?? undefined);
      const spent = stat._sum.amount || 0;

      const prevTotal = prevMap.has(stat.categoryId) ? prevMap.get(stat.categoryId)! : undefined;
      const compareTotal = compareMap.get(stat.categoryId) ?? 0;
      const spentSoFar = spent - (laterMap.get(stat.categoryId) ?? 0);
      const changePercent = compareTotal > 0 && spentSoFar > 0
        ? Math.round(((spentSoFar - compareTotal) / compareTotal) * 100)
        : undefined;

      return {
        id: category.id,
        name: category.name,
        icon: category.icon,
        color: category.color,
        count: stat._count,
        total: spent,
        budget: effectiveBudget,
        budgetUsagePercent: effectiveBudget && effectiveBudget > 0
          ? filledPercent(spent, effectiveBudget)
          : undefined,
        prevTotal,
        changePercent,
      };
    })
    .filter((c): c is CategorySummary => c !== null)
    .sort((a, b) => b.total - a.total);
}

/**
 * 월별 거래 요약 조회 - DB 레벨 집계로 최적화
 */
export async function getTransactionSummary(userId: string, year: number, month: number) {
  const { startDate, endDate } = getMonthRangeKST(year, month);
  const now = new Date();
  // 서버 시간대(UTC)로 보면 매월 1일 0~9시에 '이번 달'이 지난달이 된다
  const { year: currentYear, month: currentMonth } = getKSTDateParts(now);

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const { startDate: prevMonthStart, endDate: prevMonthEnd } = getMonthRangeKST(prevYear, prevMonth);

  const isCurrentMonth = year === currentYear && month === currentMonth;
  const sameDay = isCurrentMonth ? getSameDayInKST(prevYear, prevMonth, now) : null;
  const compareDay = sameDay && sameDay < getDaysInMonth(prevYear, prevMonth) ? sameDay : null;
  const prevSameDayEnd = compareDay ? getDayRangeKST(prevYear, prevMonth, compareDay).endDate : null;

  const todayEnd = isCurrentMonth ? getDayRangeKST(year, month, getKSTDateParts(now).day).endDate : null;

  // 서로 기다릴 이유가 없는 조회는 한꺼번에 — 홈을 열고 내역을 저장할 때마다 부르는 곳이라 왕복 한 번이 그대로 보인다
  const aggPromise = fetchMonthlyAggregations(userId, startDate, endDate, prevMonthStart, prevMonthEnd, prevSameDayEnd, todayEnd);
  const [
    agg,
    categoryList,
    offsetAtStart,
    offsetAtEnd,
    balanceAdjustment,
    expenseCategories,
    budgets,
    userBudgetSetting,
    firstDate,
    upcomingFixed,
  ] = await Promise.all([
    aggPromise,
    // 카테고리 통계 + 예산 조합 (이 달에 쓴 카테고리를 알아야 한다)
    aggPromise.then((rows) => buildCategoryStats(userId, startDate, endDate, rows.categoryStats, rows.prevCategoryStats, rows.prevCompareStats, rows.laterStats)),
    // 생활 계좌 잔액을 맞춘 적이 있으면 그 기준점만큼 옮긴다(월초 이월분·월말 잔액 각각 그 시점 기준)
    getLivingOffsetAt(userId, new Date(startDate.getTime() - 1)),
    getLivingOffsetAt(userId, endDate),
    getAccountAdjustmentTotal(userId, startDate, endDate, { livingOnly: true }),
    prisma.category.findMany({
      where: { userId, deletedAt: null, type: 'EXPENSE' },
      select: { id: true, defaultBudget: true },
    }),
    prisma.budget.findMany({
      where: {
        userId,
        month: { gte: startDate, lt: new Date(endDate.getTime() + 1) },
        deletedAt: null,
      },
      select: { categoryId: true, amount: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { defaultExpenseBudget: true },
    }),
    getOldestTransactionDate(userId),
    isCurrentMonth ? getUpcomingFixed(userId, year, month) : [],
  ]);
  // 지난달을 온전히 적지 않았으면 견주지 않는다
  const isPrevRecorded = isMonthRecorded(firstDate, { year: prevYear, month: prevMonth });

  // 1. 기본 금액 계산
  const carryOverBalance =
    (agg.previousIncomeAgg._sum.amount || 0) -
    (agg.previousExpenseAgg._sum.amount || 0) -
    (agg.previousSavingsAgg._sum.amount || 0) +
    offsetAtStart;

  const totalIncome = agg.incomeAgg._sum.amount || 0;
  const totalExpense = agg.expenseAgg._sum.amount || 0;
  const monthlySavingsAmount = agg.monthlySavingsAgg._sum.amount || 0;
  const monthlySavingsCount = agg.monthlySavingsAgg._count || 0;

  // 2. 예산 계산
  const budget = effectiveMonthlyBudget(expenseCategories, budgets, userBudgetSetting?.defaultExpenseBudget);
  const monthlyBudget = budget.amount;
  const budgetUsed = budget.categoryIds
    ? amountInBudget(budget, agg.categoryStats.map((stat) => ({ categoryId: stat.categoryId, amount: stat._sum.amount ?? 0 })))
    : totalExpense;
  const budgetRemaining = Math.max(0, monthlyBudget - budgetUsed);
  const budgetUsagePercent = Math.min(100, filledPercent(budgetUsed, monthlyBudget));

  // 3. 거래 건수
  const incomeCount = agg.transactionCounts.find((t) => t.type === 'INCOME')?._count || 0;
  const expenseCount = agg.transactionCounts.find((t) => t.type === 'EXPENSE')?._count || 0;

  // 4. 저축 목표 요약
  const isExpiredGoal = (goal: { targetYear: number; targetMonth: number }) =>
    goal.targetYear < currentYear || (goal.targetYear === currentYear && goal.targetMonth < currentMonth);
  const totalSavingsTarget = agg.activeSavingsData
    .filter((goal) => !isExpiredGoal(goal))
    .reduce((sum, goal) => sum + goal.targetAmount, 0);
  // 목표가 하나뿐이면 대표로 정하지 않았어도 그것이 대표다
  const goals = agg.activeSavingsData;
  const primaryGoal = goals.find((goal) => goal.isPrimary) ?? (goals.length === 1 ? goals[0] : undefined);

  return {
    period: { year, month },
    summary: {
      totalIncome,
      totalExpense,
      totalSavings: monthlySavingsAmount,
      netAmount: totalIncome - totalExpense,
      balance: carryOverBalance - offsetAtStart + totalIncome - totalExpense - monthlySavingsAmount + offsetAtEnd,
      carryOverBalance,
      // 이 달 '잔액 맞추기'로 바뀐 몫. 번 돈·쓴 돈이 아니므로 '지난달 대비'에서 뺀다
      balanceAdjustment,
    },
    budget: {
      amount: monthlyBudget,
      used: budgetUsed,
      remaining: budgetRemaining,
      usagePercent: budgetUsagePercent,
      /** 이번 달에 아직 나갈 고정비. '하루 쓸 돈'은 이것을 뺀 나머지다 */
      upcomingFixed: amountInBudget(budget, upcomingFixed),
    },
    categories: isPrevRecorded ? categoryList : categoryList.map((category) => ({ ...category, changePercent: undefined })),
    /** 카테고리를 지난달 1일부터 며칠까지와 견줬는지. 한 달 전체끼리면 null */
    compareDay: isPrevRecorded ? compareDay : null,
    isPrevRecorded,
    transactionCount: {
      income: incomeCount,
      expense: expenseCount,
      total: incomeCount + expenseCount,
    },
    savings: {
      totalAmount: monthlySavingsAmount,
      targetAmount: totalSavingsTarget,
      count: monthlySavingsCount,
      /** 목표 전체의 합. 대표를 정하지 않은 사람에게 홈이 보여 준다 */
      goals: {
        count: goals.length,
        currentAmount: goals.reduce((sum, goal) => sum + goal.currentAmount, 0),
        targetAmount: goals.reduce((sum, goal) => sum + goal.targetAmount, 0),
      },
      primaryGoal: primaryGoal
        ? {
            id: primaryGoal.id,
            name: primaryGoal.name,
            icon: primaryGoal.icon,
            currentAmount: primaryGoal.currentAmount,
            targetAmount: primaryGoal.targetAmount,
            targetDate: `${primaryGoal.targetYear}년 ${primaryGoal.targetMonth}월 목표`,
            isExpired: isExpiredGoal(primaryGoal),
            progressPercent: filledPercent(primaryGoal.currentAmount, primaryGoal.targetAmount),
          }
        : null,
    },
  };
}
