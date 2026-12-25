import { prisma } from '@/lib/prisma';
import { getYearReview } from '../year-review.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
  },
}));

const food = { name: '식비', color: '#EF4444' };
const salary = { name: '월급', color: '#10B981' };

function tx(partial: Record<string, unknown>) {
  return {
    description: null,
    categoryId: null,
    savingsGoalId: null,
    category: null,
    savingsGoal: null,
    ...partial,
  };
}

function mockPrev({ income = 0, expense = 0, savings = 0, count = 0, categories = [] as unknown[] } = {}) {
  (prisma.transaction.aggregate as jest.Mock)
    .mockResolvedValueOnce({ _sum: { amount: income || null }, _count: income ? count : 0 })
    .mockResolvedValueOnce({ _sum: { amount: expense || null }, _count: expense ? count : 0 })
    .mockResolvedValueOnce({ _sum: { amount: savings || null }, _count: savings ? count : 0 });
  (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce(categories);
}

describe('year-review.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // 전부터 적어 온 사람
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValue({ date: new Date('2020-01-01') });
  });

  // 2026-12-07 KST 정오
  const now = new Date('2026-12-07T03:00:00Z');

  it('수입·지출·저축을 분리하고 월은 KST 기준으로 나눈다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 3000000, type: 'INCOME', date: new Date('2026-01-24T15:30:00Z'), categoryId: 'c-sal', category: salary }),
      // UTC로는 1월 31일, KST로는 2월 1일
      tx({ amount: 50000, type: 'EXPENSE', date: new Date('2026-01-31T16:00:00Z'), categoryId: 'c-food', category: food }),
      tx({ amount: 20000, type: 'EXPENSE', date: new Date('2026-03-10T03:00:00Z') }),
      tx({
        amount: 500000,
        type: 'EXPENSE',
        date: new Date('2026-03-11T03:00:00Z'),
        savingsGoalId: 'g1',
        savingsGoal: { name: '비상금', icon: 'piggy' },
      }),
    ]);
    mockPrev();

    const result = await getYearReview('user-1', 2026, now);

    expect(result.endMonth).toBe(12);
    expect(result.isCurrentYear).toBe(true);
    expect(result.totals).toEqual({ income: 3000000, expense: 70000, savings: 500000, net: 2430000 });
    expect(result.months[0]).toMatchObject({ month: 1, income: 3000000, expense: 0 });
    expect(result.months[1]).toMatchObject({ month: 2, expense: 50000 });
    expect(result.months[2]).toMatchObject({ month: 3, expense: 20000, savings: 500000 });
    expect(result.savingsRate).toBeCloseTo(16.67, 1);
    expect(result.prevTotals).toBeNull();

    expect(result.expenseCategories.map((c) => [c.name, c.amount, c.prevAmount])).toEqual([
      ['식비', 50000, null],
      ['미분류', 20000, null],
    ]);
    expect(result.incomeCategories[0]).toMatchObject({ name: '월급', share: 100 });
    expect(result.savingsGoals).toEqual([{ id: 'g1', name: '비상금', icon: 'piggy', amount: 500000 }]);
  });

  it('하이라이트: 기록이 있는 달끼리만 비교하고 저축은 가장 큰 지출에서 뺀다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 100000, type: 'EXPENSE', date: new Date('2026-05-02T03:00:00Z'), description: '병원' }),
      tx({ amount: 30000, type: 'EXPENSE', date: new Date('2026-05-02T05:00:00Z') }),
      tx({ amount: 40000, type: 'EXPENSE', date: new Date('2026-07-15T03:00:00Z') }),
      tx({ amount: 900000, type: 'EXPENSE', date: new Date('2026-07-16T03:00:00Z'), savingsGoalId: 'g1' }),
    ]);
    mockPrev();

    const { highlights } = await getYearReview('user-1', 2026, now);

    expect(highlights.peakExpenseMonth).toEqual({ month: 5, amount: 130000 });
    // 1–4월처럼 기록이 없는 달이 "가장 아낀 달"이 되면 안 된다
    expect(highlights.lowestExpenseMonth).toEqual({ month: 7, amount: 40000 });
    expect(highlights.largestExpense).toMatchObject({ amount: 100000, description: '병원' });
    expect(highlights.transactionCount).toBe(4);
    expect(highlights.activeDays).toBe(3);
    // 1/1–12/7 = 341일
    expect(highlights.avgDailyExpense).toBe(Math.round(170000 / 341));
  });

  it('진행 중인 이번 달은 가장 아낀 달 후보에서 뺀다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 300000, type: 'EXPENSE', date: new Date('2026-10-05T03:00:00Z') }),
      tx({ amount: 200000, type: 'EXPENSE', date: new Date('2026-11-05T03:00:00Z') }),
      // 12월은 7일째라 적게 쓴 게 당연하다
      tx({ amount: 10000, type: 'EXPENSE', date: new Date('2026-12-03T03:00:00Z') }),
    ]);
    mockPrev();

    const { highlights } = await getYearReview('user-1', 2026, now);

    expect(highlights.lowestExpenseMonth).toEqual({ month: 11, amount: 200000 });
    expect(highlights.peakExpenseMonth).toEqual({ month: 10, amount: 300000 });
  });

  it('이번 달을 빼면 비교할 달이 하나뿐일 때는 가장 아낀 달을 보이지 않는다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 300000, type: 'EXPENSE', date: new Date('2026-11-05T03:00:00Z') }),
      tx({ amount: 10000, type: 'EXPENSE', date: new Date('2026-12-03T03:00:00Z') }),
    ]);
    mockPrev();

    const { highlights } = await getYearReview('user-1', 2026, now);

    expect(highlights.lowestExpenseMonth).toBeNull();
  });

  it('올해는 이번 달까지만 집계하고 작년도 같은 날까지와 비교한다', async () => {
    const july = new Date('2026-07-10T03:00:00Z');
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 60000, type: 'EXPENSE', date: new Date('2026-02-01T03:00:00Z'), categoryId: 'c-food', category: food }),
    ]);
    mockPrev({ income: 1000, expense: 40000, count: 2, categories: [{ categoryId: 'c-food', _sum: { amount: 40000 } }] });

    const result = await getYearReview('user-1', 2026, july);

    expect(result.endMonth).toBe(7);
    expect(result.months.filter((m) => m.isFuture).map((m) => m.month)).toEqual([8, 9, 10, 11, 12]);

    const findArgs = (prisma.transaction.findMany as jest.Mock).mock.calls[0][0];
    expect(findArgs.where.date.lte.toISOString()).toBe('2026-07-31T14:59:59.999Z');
    const prevArgs = (prisma.transaction.aggregate as jest.Mock).mock.calls[0][0];
    expect(prevArgs.where.date.gte.toISOString()).toBe('2024-12-31T15:00:00.000Z');
    expect(prevArgs.where.date.lte.toISOString()).toBe('2025-07-10T14:59:59.999Z');

    expect(result.prevTotals).toEqual({ income: 1000, expense: 40000, savings: 0, net: -39000 });
    expect(result.expenseCategories[0]).toMatchObject({ amount: 60000, prevAmount: 40000 });
  });

  it('지난 해는 12월까지 전부, 하루 평균은 그 해 일수로 나눈다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 365000, type: 'EXPENSE', date: new Date('2025-06-01T03:00:00Z') }),
    ]);
    mockPrev();

    const result = await getYearReview('user-1', 2025, now);

    expect(result.isCurrentYear).toBe(false);
    expect(result.endMonth).toBe(12);
    expect(result.months.some((m) => m.isFuture)).toBe(false);
    expect(result.highlights.avgDailyExpense).toBe(1000);
    // 기록이 한 달뿐이면 "가장 아낀 달"은 의미가 없다
    expect(result.highlights.lowestExpenseMonth).toBeNull();
  });

  it('이 해에 쓰기 시작했으면 첫 기록부터 센다', async () => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValue({ date: new Date('2026-11-27T15:30:00Z') });
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 60000, type: 'EXPENSE', date: new Date('2026-12-05T03:00:00Z') }),
      // UTC로는 11월 27일, KST로는 28일
      tx({ amount: 40000, type: 'EXPENSE', date: new Date('2026-11-27T15:30:00Z') }),
    ]);
    mockPrev();

    const result = await getYearReview('user-1', 2026, now);

    expect(result.startMonth).toBe(11);
    // 11월 28일–12월 7일, 열흘
    expect(result.highlights.avgDailyExpense).toBe(10000);
  });

  it('전부터 적어 왔으면 1월에 기록이 없어도 1월부터 센다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 341000, type: 'EXPENSE', date: new Date('2026-03-05T03:00:00Z') }),
    ]);
    mockPrev();

    const result = await getYearReview('user-1', 2026, now);

    expect(result.startMonth).toBe(1);
    expect(result.highlights.avgDailyExpense).toBe(1000);
  });

  it.each([
    ['7월에 시작했으면 견주지 않는다', '2025-07-01T03:00:00Z', null],
    ['1월 중순이면 견준다', '2025-01-20T03:00:00Z', 6000000],
  ])('작년 중간에 적기 시작한 사람: %s', async (_, first, expected) => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValue({ date: new Date(first) });
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 12000000, type: 'EXPENSE', date: new Date('2026-03-05T03:00:00Z'), categoryId: 'c-food', category: food }),
    ]);
    mockPrev({ expense: 6000000, count: 6, categories: [{ categoryId: 'c-food', _sum: { amount: 6000000 } }] });

    const result = await getYearReview('user-1', 2026, now);

    expect(result.prevTotals?.expense ?? null).toBe(expected);
    expect(result.expenseCategories[0].prevAmount).toBe(expected);
  });

  it('앞날로 미리 적은 지출은 합계에는 넣고, 하루 평균과 작년 비교에서는 뺀다', async () => {
    (prisma.transaction.findMany as jest.Mock).mockResolvedValueOnce([
      tx({ amount: 341000, type: 'EXPENSE', date: new Date('2026-12-07T03:00:00Z'), categoryId: 'c-food', category: food }),
      tx({ amount: 900000, type: 'EXPENSE', date: new Date('2026-12-25T03:00:00Z'), categoryId: 'c-food', category: food }),
    ]);
    mockPrev({ expense: 341000, count: 1 });

    const result = await getYearReview('user-1', 2026, now);

    expect(result.totals.expense).toBe(1241000);
    expect(result.totalsSoFar.expense).toBe(341000);
    expect(result.expenseCategories[0]).toMatchObject({ amount: 1241000, amountSoFar: 341000 });
    expect(result.highlights.avgDailyExpense).toBe(1000);
  });
});
