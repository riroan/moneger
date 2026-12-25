import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getKSTDateParts, getMonthRangeKST, getSameDayInKST } from '@/lib/date-utils';
import { getOldestTransactionDate } from './transaction.service';

export interface YearReviewMonth {
  month: number;
  income: number;
  expense: number;
  savings: number;
  net: number;
  /** 올해 결산에서 아직 오지 않은 달. 0원과 구분하려고 둔다. */
  isFuture: boolean;
}

export interface YearReviewCategory {
  id: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  amount: number;
  /** 같은 범주(지출/수입) 합계 대비 비율, 0–100 */
  share: number;
  /** 작년 같은 기간 금액. 수입 카테고리는 비교하지 않는다. */
  prevAmount: number | null;
  /** 작년과 견줄 금액. 앞날로 미리 적어 둔 내역은 빠진다 */
  amountSoFar: number;
}

export interface YearReviewTotals {
  income: number;
  expense: number;
  savings: number;
  net: number;
}

export interface YearReviewResult {
  year: number;
  /** 집계에 포함된 마지막 월. 올해면 이번 달, 지난 해면 12. */
  endMonth: number;
  isCurrentYear: boolean;
  /** 기록을 시작한 달. 전부터 적어 왔으면 1 */
  startMonth: number;
  totals: YearReviewTotals;
  /** 작년과 견줄 합계. 앞날로 미리 적어 둔 내역은 빠진다 */
  totalsSoFar: YearReviewTotals;
  /** 작년 같은 기간. 작년 거래가 없거나 그 기간을 다 적지 않았으면 null. */
  prevTotals: YearReviewTotals | null;
  /** 저축 ÷ 수입 × 100. 수입이 없으면 null. */
  savingsRate: number | null;
  months: YearReviewMonth[];
  expenseCategories: YearReviewCategory[];
  incomeCategories: YearReviewCategory[];
  savingsGoals: { id: string; name: string; icon: string; amount: number }[];
  highlights: {
    peakExpenseMonth: { month: number; amount: number } | null;
    lowestExpenseMonth: { month: number; amount: number } | null;
    largestExpense: { amount: number; description: string | null; date: string; categoryName: string | null } | null;
    transactionCount: number;
    activeDays: number;
    avgDailyExpense: number;
  };
}

const UNCATEGORIZED = '미분류';

/** 1월 1일부터 그날까지의 일수(그날 포함). */
function elapsedDaysKST(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
}

interface CategoryTotal {
  name: string;
  icon: string | null;
  color: string | null;
  amount: number;
  /** 앞날로 미리 적어 둔 몫 */
  later: number;
}

/** 작년에 이만큼 넘게 빠져 있으면 견주지 않는다 */
const MAX_MISSING_SHARE = 0.1;

function rankCategories(
  totals: Map<string | null, CategoryTotal>,
  prev: Map<string | null, number> | null
): YearReviewCategory[] {
  const sum = [...totals.values()].reduce((s, c) => s + c.amount, 0);
  return [...totals.entries()]
    .map(([id, c]) => ({
      id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      amount: c.amount,
      amountSoFar: c.amount - c.later,
      share: sum > 0 ? (c.amount / sum) * 100 : 0,
      prevAmount: prev ? prev.get(id) ?? 0 : null,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * 연말 결산: KST 기준 한 해(올해면 이번 달까지)의 수입·지출·저축을 거래 원장에서 직접 집계한다.
 *
 * 수입/지출/저축 구분은 소비 분석(getAnalytics)과 같다 — 저축 목표에 연결된 거래는 지출이 아니라 저축.
 * 작년 비교는 같은 기간(올해면 작년 같은 날까지)끼리 한다. 12월 초에 작년 12월 전체와 비교하면 항상 덜 쓴 것처럼 보인다.
 */
export async function getYearReview(userId: string, year: number, now: Date = new Date()): Promise<YearReviewResult> {
  const today = getKSTDateParts(now);
  const isCurrentYear = year === today.year;
  const endMonth = isCurrentYear ? today.month : 12;

  const { startDate } = getMonthRangeKST(year, 1);
  const { endDate } = getMonthRangeKST(year, endMonth);
  const { startDate: prevStart } = getMonthRangeKST(year - 1, 1);
  const { endDate: prevEnd } = isCurrentYear
    ? getDayRangeKST(year - 1, endMonth, getSameDayInKST(year - 1, endMonth, now))
    : getMonthRangeKST(year - 1, endMonth);

  const prevWhere = { userId, deletedAt: null, date: { gte: prevStart, lte: prevEnd } };

  const [transactions, prevIncome, prevExpense, prevSavings, prevCategoryRows, first] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate } },
      select: {
        amount: true,
        type: true,
        date: true,
        description: true,
        categoryId: true,
        savingsGoalId: true,
        category: { select: { name: true, icon: true, color: true } },
        savingsGoal: { select: { name: true, icon: true } },
      },
    }),
    prisma.transaction.aggregate({ where: { ...prevWhere, type: 'INCOME' }, _sum: { amount: true }, _count: true }),
    prisma.transaction.aggregate({
      where: { ...prevWhere, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({ where: { ...prevWhere, savingsGoalId: { not: null } }, _sum: { amount: true }, _count: true }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { ...prevWhere, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
    }),
    getOldestTransactionDate(userId),
  ]);

  // 이 해에 쓰기 시작했으면 첫 기록부터 센다 — 1월부터 나누면 7월에 시작한 사람의 하루 평균이 절반으로 나왔다
  const start = first && first >= startDate && first <= endDate ? getKSTDateParts(first) : { month: 1, day: 1 };
  const todayEnd = isCurrentYear ? getDayRangeKST(year, today.month, today.day).endDate : endDate;

  const months: YearReviewMonth[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    income: 0,
    expense: 0,
    savings: 0,
    net: 0,
    isFuture: i + 1 > endMonth,
  }));

  const later: YearReviewTotals = { income: 0, expense: 0, savings: 0, net: 0 };
  const expenseByCategory = new Map<string | null, CategoryTotal>();
  const incomeByCategory = new Map<string | null, CategoryTotal>();
  const savingsByGoal = new Map<string, { id: string; name: string; icon: string; amount: number }>();
  const activeDays = new Set<string>();
  let largest: (typeof transactions)[number] | null = null;
  let transactionCount = 0;

  for (const tx of transactions) {
    const { month, day } = getKSTDateParts(tx.date);
    const bucket = months[month - 1];
    activeDays.add(`${month}-${day}`);
    transactionCount += 1;
    const isLater = tx.date > todayEnd;
    if (isLater) later[tx.savingsGoalId ? 'savings' : tx.type === 'INCOME' ? 'income' : 'expense'] += tx.amount;

    if (tx.savingsGoalId) {
      bucket.savings += tx.amount;
      const goal = savingsByGoal.get(tx.savingsGoalId) ?? {
        id: tx.savingsGoalId,
        name: tx.savingsGoal?.name ?? '저축',
        icon: tx.savingsGoal?.icon ?? '',
        amount: 0,
      };
      goal.amount += tx.amount;
      savingsByGoal.set(tx.savingsGoalId, goal);
      continue;
    }

    const target = tx.type === 'INCOME' ? incomeByCategory : expenseByCategory;
    const entry = target.get(tx.categoryId) ?? {
      name: tx.category?.name ?? UNCATEGORIZED,
      icon: tx.category?.icon ?? null,
      color: tx.category?.color ?? null,
      amount: 0,
      later: 0,
    };
    entry.amount += tx.amount;
    if (isLater) entry.later += tx.amount;
    target.set(tx.categoryId, entry);

    if (tx.type === 'INCOME') {
      bucket.income += tx.amount;
    } else {
      bucket.expense += tx.amount;
      if (!largest || tx.amount > largest.amount) largest = tx;
    }
  }

  for (const m of months) m.net = m.income - m.expense - m.savings;

  const totals: YearReviewTotals = months.reduce(
    (t, m) => ({
      income: t.income + m.income,
      expense: t.expense + m.expense,
      savings: t.savings + m.savings,
      net: t.net + m.net,
    }),
    { income: 0, expense: 0, savings: 0, net: 0 }
  );

  const totalsSoFar: YearReviewTotals = {
    income: totals.income - later.income,
    expense: totals.expense - later.expense,
    savings: totals.savings - later.savings,
    net: totals.net - (later.income - later.expense - later.savings),
  };

  // 작년 중간에 적기 시작했으면 견주지 않는다 — 한 해를 반년과 견줘 늘 '100% 많음'이 된다
  const firstDay = first ? getKSTDateParts(first) : null;
  const missingDays = firstDay?.year === year - 1 ? elapsedDaysKST(year - 1, firstDay.month, firstDay.day) - 1 : 0;
  const prevDay = getKSTDateParts(prevEnd);
  const isPrevPartial = missingDays / elapsedDaysKST(year - 1, prevDay.month, prevDay.day) > MAX_MISSING_SHARE;
  const hasPrev = !isPrevPartial && prevIncome._count + prevExpense._count + prevSavings._count > 0;
  const prevTotals: YearReviewTotals | null = hasPrev
    ? (() => {
        const income = prevIncome._sum.amount ?? 0;
        const expense = prevExpense._sum.amount ?? 0;
        const savings = prevSavings._sum.amount ?? 0;
        return { income, expense, savings, net: income - expense - savings };
      })()
    : null;

  const prevByCategory = hasPrev
    ? new Map(prevCategoryRows.map((r) => [r.categoryId, r._sum.amount ?? 0] as const))
    : null;

  // 기록이 있는 달끼리만 비교한다. 거래가 없는 달(가입 전)을 "가장 아낀 달"로 뽑으면 안 된다.
  const recorded = months.filter((m) => !m.isFuture && (m.income > 0 || m.expense > 0));
  const peak = recorded.reduce<YearReviewMonth | null>((a, m) => (!a || m.expense > a.expense ? m : a), null);
  // 진행 중인 이번 달은 아직 덜 쓴 게 당연하므로 "가장 아낀 달" 후보에서 뺀다. 안 빼면 거의 항상 이번 달이 뽑힌다.
  const closed = isCurrentYear ? recorded.filter((m) => m.month !== endMonth) : recorded;
  const lowest = closed.reduce<YearReviewMonth | null>((a, m) => (!a || m.expense < a.expense ? m : a), null);

  const lastDay = isCurrentYear ? today : { month: 12, day: 31 };
  const daysInPeriod = Math.max(1, elapsedDaysKST(year, lastDay.month, lastDay.day) - elapsedDaysKST(year, start.month, start.day) + 1);

  return {
    year,
    endMonth,
    isCurrentYear,
    startMonth: start.month,
    totals,
    totalsSoFar,
    prevTotals,
    savingsRate: totals.income > 0 ? (totals.savings / totals.income) * 100 : null,
    months,
    expenseCategories: rankCategories(expenseByCategory, prevByCategory),
    incomeCategories: rankCategories(incomeByCategory, null),
    savingsGoals: [...savingsByGoal.values()].sort((a, b) => b.amount - a.amount),
    highlights: {
      peakExpenseMonth: peak && peak.expense > 0 ? { month: peak.month, amount: peak.expense } : null,
      // 비교할 달이 한 달뿐이면 "가장 아낀"이 성립하지 않는다.
      lowestExpenseMonth: lowest && closed.length > 1 ? { month: lowest.month, amount: lowest.expense } : null,
      largestExpense: largest
        ? {
            amount: largest.amount,
            description: largest.description,
            date: largest.date.toISOString(),
            categoryName: largest.category?.name ?? null,
          }
        : null,
      transactionCount,
      activeDays: activeDays.size,
      avgDailyExpense: Math.round(totalsSoFar.expense / daysInPeriod),
    },
  };
}
