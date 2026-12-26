import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getKSTDateParts, getMonthRangeKST, getSameDayInKST, toKST } from '@/lib/date-utils';
import { thisMonthTarget } from '@/lib/utils/savings-goal';
import { isMonthRecorded } from '@/lib/utils/recorded-month';
import { getOldestTransactionDate } from './transaction.service';

/** 카테고리 없이 만든 고정비 등. 상위 카테고리 선으로 그리지 않고 '기타'에 더한다 */
const UNCATEGORIZED = 'uncategorized';

export interface MonthlyAnalytics {
  year: number;
  month: number;
  income: number;
  expense: number;
  savingsDeposit: number;
  net: number;
}

export interface CategoryTrend {
  id: string;
  name: string;
  color: string | null;
}

export interface AnalyticsResult {
  months: MonthlyAnalytics[];
  averages: {
    income: number;
    expense: number;
    /** 지난 달들이 이맘때까지 쓴 돈의 평균. 온전히 적은 지난 달이 없으면 null */
    expenseByToday: number | null;
  };
  /** 이번 달 오늘까지 쓴 돈. 앞날로 미리 적어 둔 내역은 빠진다 */
  expenseSoFar: number;
  monthlyTarget: number | null;
  categoryTrends: {
    categories: CategoryTrend[];
    data: Record<string, number | string>[];
    /** '기타' 가운데 카테고리를 정하지 않은 지출 */
    uncategorized: number;
  };
  /** 고정비를 뺀 지출 */
  dowPattern: { day: string; amount: number }[];
}

/**
 * N개월치 수입/지출/저축 집계를 병렬로 조회
 */
export async function getAnalytics(userId: string, months: number): Promise<AnalyticsResult> {
  const now = new Date();
  // 서버 시간대(UTC)로 보면 매월 1일 0~9시에 '이번 달'이 지난달이 된다
  const { year: currentYear, month: currentMonth } = getKSTDateParts(now);

  // 최근 N개월의 year/month 배열 생성 (오래된 순)
  const monthList: { year: number; month: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    let m = currentMonth - i;
    let y = currentYear;
    while (m <= 0) {
      m += 12;
      y -= 1;
    }
    monthList.push({ year: y, month: m });
  }

  const { startDate: periodStart } = getMonthRangeKST(monthList[0].year, monthList[0].month);
  const { endDate: periodEnd } = getMonthRangeKST(currentYear, currentMonth);

  const expenseWhereBase = {
    userId, deletedAt: null,
    type: 'EXPENSE' as const,
    savingsGoalId: null,
  };

  // 월마다 합계를 따로 물으면 12개월에 48번을 오간다 → 기간 내역을 두 번에 받아 여기서 달별로 나눈다
  const [allExpenses, incomeAndSavings, primaryGoal, firstDate] = await Promise.all([
    // 1. 전체 기간 지출 (월별 합계·카테고리 + 요일 패턴)
    prisma.transaction.findMany({
      where: { ...expenseWhereBase, date: { gte: periodStart, lte: periodEnd } },
      select: { amount: true, date: true, categoryId: true, recurringExpenseId: true },
    }),

    // 2. 전체 기간 수입·저축 (저축은 거래 유형과 무관하게 목표가 있는 것 전부)
    prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        date: { gte: periodStart, lte: periodEnd },
        OR: [{ type: 'INCOME' }, { savingsGoalId: { not: null } }],
      },
      select: { amount: true, date: true, type: true, savingsGoalId: true },
    }),

    // 3. primary 저축 목표
    prisma.savingsGoal.findFirst({
      where: { userId, isPrimary: true, deletedAt: null },
      select: { id: true, targetAmount: true, currentAmount: true, targetYear: true, targetMonth: true },
    }),
    getOldestTransactionDate(userId),
  ]);

  const byMonth = new Map(
    monthList.map(({ year, month }) => [
      `${year}-${month}`,
      { income: 0, expense: 0, savingsDeposit: 0, byCategory: new Map<string, number>() },
    ])
  );
  const bucketOf = (date: Date) => {
    const { year, month } = getKSTDateParts(date);
    return byMonth.get(`${year}-${month}`);
  };
  for (const tx of allExpenses) {
    const bucket = bucketOf(tx.date);
    if (!bucket) continue;
    bucket.expense += tx.amount;
    const key = tx.categoryId ?? UNCATEGORIZED;
    bucket.byCategory.set(key, (bucket.byCategory.get(key) ?? 0) + tx.amount);
  }
  for (const tx of incomeAndSavings) {
    const bucket = bucketOf(tx.date);
    if (!bucket) continue;
    if (tx.type === 'INCOME') bucket.income += tx.amount;
    if (tx.savingsGoalId) bucket.savingsDeposit += tx.amount;
  }
  const monthlyResults = monthList.map(({ year, month }) => {
    const { income, expense, savingsDeposit } = byMonth.get(`${year}-${month}`)!;
    return { year, month, income, expense, savingsDeposit, net: income - expense - savingsDeposit };
  });
  const categoryRows = monthList.map(({ year, month }) => byMonth.get(`${year}-${month}`)!.byCategory);

  // 평균 계산
  const nonEmptyMonths = monthlyResults.filter((r) => r.income > 0 || r.expense > 0);
  const count = nonEmptyMonths.length || 1;
  const avgIncome = Math.round(nonEmptyMonths.reduce((sum, r) => sum + r.income, 0) / count);
  const avgExpense = Math.round(nonEmptyMonths.reduce((sum, r) => sum + r.expense, 0) / count);

  // 이번 달은 아직 덜 쓴 게 당연하다 — 지난 달들도 같은 날까지만 더해 견준다
  const pastMonths = monthList.slice(0, -1).filter((ym, i) => monthlyResults[i].expense > 0 && isMonthRecorded(firstDate, ym, getSameDayInKST(ym.year, ym.month, now)));
  const sameDayOf = new Map(pastMonths.map(({ year, month }) => [`${year}-${month}`, getSameDayInKST(year, month, now)]));
  const spentByToday = allExpenses.reduce((sum, tx) => {
    const { year, month, day } = getKSTDateParts(tx.date);
    return day <= (sameDayOf.get(`${year}-${month}`) ?? 0) ? sum + tx.amount : sum;
  }, 0);
  const { year, month, day } = getKSTDateParts(now);
  const { endDate: todayEnd } = getDayRangeKST(year, month, day);
  const laterExpense = allExpenses.reduce((sum, tx) => (tx.date > todayEnd ? sum + tx.amount : sum), 0);
  const expenseSoFar = monthlyResults[monthlyResults.length - 1].expense - laterExpense;
  const expenseByToday = pastMonths.length > 0 ? Math.round(spentByToday / pastMonths.length) : null;

  // 대표 목표의 이번 달 몫(저축 화면과 같은 계산). 다 모았거나 날짜가 지난 목표에는 기준선을 긋지 않는다
  let monthlyTarget: number | null = null;
  if (primaryGoal) {
    const { startDate: monthStart } = getMonthRangeKST(currentYear, currentMonth);
    const savedThisMonth = incomeAndSavings.reduce(
      (sum, tx) => (tx.savingsGoalId === primaryGoal.id && tx.date >= monthStart ? sum + tx.amount : sum),
      0
    );
    monthlyTarget = thisMonthTarget(primaryGoal, savedThisMonth, { year: currentYear, month: currentMonth }) || null;
  }

  // 카테고리 트렌드
  const totalByCategory = new Map<string, number>();
  categoryRows.forEach((monthRows) => {
    monthRows.forEach((amount, id) => {
      totalByCategory.set(id, (totalByCategory.get(id) ?? 0) + amount);
    });
  });

  const top5Ids = [...totalByCategory.entries()]
    .filter(([id]) => id !== UNCATEGORIZED)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id]) => id);

  const categoryMeta = top5Ids.length > 0
    ? await prisma.category.findMany({ where: { id: { in: top5Ids } }, select: { id: true, name: true, color: true } })
    : [];

  const orderedCategories = top5Ids
    .map((id) => categoryMeta.find((c) => c.id === id))
    .filter((c): c is CategoryTrend => c !== undefined);

  const categoryTrendData: Record<string, number | string>[] = monthList.map(({ year, month }, i) => {
    const label = `${year}년 ${month}월`;
    const rowMap = categoryRows[i];
    const entry: Record<string, number | string> = { label };
    // 이름이 아니라 id로 담는다 — '기타'라는 카테고리가 있으면 나머지 합계가 그 값을 덮어썼다
    orderedCategories.forEach((cat) => {
      entry[cat.id] = rowMap.get(cat.id) ?? 0;
    });
    const othersTotal = [...rowMap.entries()]
      .filter(([id]) => !top5Ids.includes(id))
      .reduce((sum, [, v]) => sum + v, 0);
    if (othersTotal > 0) entry.others = othersTotal;
    return entry;
  });

  // 요일별 지출 패턴 (0=일, 1=월, ..., 6=토)
  const DOW_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
  const dowSums = new Array(7).fill(0);
  allExpenses.forEach((tx) => {
    // 결제일이 정해진 고정비는 습관이 아니다 — 25일 월세 하나로 '지출의 58%를 금요일에 썼습니다'가 됐다
    if (tx.recurringExpenseId) return;
    // 서버 시간대(UTC)로 요일을 보면 오전 9시 전에 쓴 돈이 전날로 잡힌다
    const dow = toKST(tx.date).getUTCDay();
    dowSums[dow] += tx.amount;
  });
  // 일~토 순으로 정렬
  const dowPattern = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
    day: DOW_LABELS[i],
    amount: Math.round(dowSums[i]),
  }));

  return {
    months: monthlyResults,
    averages: { income: avgIncome, expense: avgExpense, expenseByToday },
    expenseSoFar,
    monthlyTarget,
    categoryTrends: { categories: orderedCategories, data: categoryTrendData, uncategorized: totalByCategory.get(UNCATEGORIZED) ?? 0 },
    dowPattern,
  };
}
