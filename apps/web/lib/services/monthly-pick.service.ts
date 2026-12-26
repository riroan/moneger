import { getKSTDateParts, getMonthRangeKST, getDaysInMonth } from '@/lib/date-utils';
import { prisma } from '@/lib/prisma';

export interface MonthlyPick {
  description: string;
  /** 가장 최근에 적은 금액 */
  amount: number;
  categoryId: string;
  categoryColor: string | null;
  dayOfMonth: number;
  /** 이번 달 것을 이미 손으로 적었는가. 그러면 다음 달부터 자동으로 적어야 두 번 적히지 않는다 */
  isPaidThisMonth: boolean;
}

const MONTHS_BACK = 3;
const PICK_LIMIT = 6;
/** 결제일이 주말이면 며칠 밀린다 */
const DAY_SPREAD = 4;
/** 통신비·전기료는 달마다 금액이 다르다. 이보다 크게 다르면 매달 같은 것이 아니다 */
const AMOUNT_SPREAD = 2;

const squash = (name: string) => name.replace(/\s/g, '').toLowerCase();

/**
 * '고정비 추가'에서 눌러 채울 후보: 달마다 한 번씩, 비슷한 날에 손으로 적어 온 지출.
 * 두 달뿐이면 우연일 수 있어 금액까지 같아야 하고, 세 달부터는 금액이 조금 달라도 된다.
 */
export async function getMonthlyPicks(userId: string, now: Date = new Date()): Promise<MonthlyPick[]> {
  const today = getKSTDateParts(now);
  const thisMonth = today.year * 12 + today.month - 1;
  const first = thisMonth - MONTHS_BACK;
  const { startDate } = getMonthRangeKST(Math.floor(first / 12), (first % 12) + 1);
  // 이번 달 안의 예정 내역도 '이번 달 것을 적었다'로 센다
  const { endDate } = getMonthRangeKST(today.year, today.month);

  const [transactions, registered] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        savingsGoalId: null,
        recurringExpenseId: null,
        description: { not: null },
        category: { deletedAt: null },
      },
      select: { amount: true, description: true, date: true, categoryId: true, category: { select: { color: true } } },
      orderBy: { date: 'desc' },
    }),
    prisma.recurringExpense.findMany({ where: { userId, deletedAt: null }, select: { description: true } }),
  ]);
  const taken = new Set(registered.map((expense) => squash(expense.description)));

  const groups = new Map<string, typeof transactions>();
  for (const tx of transactions) {
    const name = tx.description?.trim();
    if (!name || !tx.categoryId || taken.has(squash(name))) continue;
    const key = `${tx.categoryId}\u0000${name}`;
    groups.set(key, [...(groups.get(key) ?? []), tx]);
  }

  const picks: (MonthlyPick & { months: number })[] = [];
  for (const group of groups.values()) {
    const paid = group.map((tx) => {
      const { year, month, day } = getKSTDateParts(tx.date);
      // 말일은 달마다 28~31일로 다르지만 같은 날로 본다
      return { month: year * 12 + month - 1, day: day === getDaysInMonth(year, month) ? 31 : day, amount: tx.amount };
    });
    const latest = paid[0].month;
    // 최신순이라 한 달에 하나씩 빠짐없이 이어지면 앞에서부터 한 달씩 줄어든다
    if (paid.length < 2 || latest < thisMonth - 1 || paid.some((one, i) => one.month !== latest - i)) continue;

    const days = paid.map((one) => one.day);
    const amounts = paid.map((one) => one.amount);
    const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
    if (Math.max(...days) - Math.min(...days) > DAY_SPREAD || high > low * (paid.length === 2 ? 1 : AMOUNT_SPREAD)) continue;

    picks.push({
      description: group[0].description!.trim(),
      amount: group[0].amount,
      categoryId: group[0].categoryId!,
      categoryColor: group[0].category?.color ?? null,
      // 주말이면 뒤로 밀리므로 가장 이른 날이 본래 결제일이다
      dayOfMonth: Math.min(...days),
      isPaidThisMonth: latest === thisMonth,
      months: paid.length,
    });
  }

  return picks
    .sort((a, b) => b.months - a.months || b.amount - a.amount)
    .slice(0, PICK_LIMIT)
    .map(({ months: _months, ...pick }) => pick);
}
