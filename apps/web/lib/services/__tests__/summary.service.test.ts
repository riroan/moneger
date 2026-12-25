import { prisma } from '@/lib/prisma';
import { getTransactionSummary } from '../summary.service';

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: {
      findFirst: jest.fn(async () => ({ date: new Date('2020-01-01') })),
      aggregate: jest.fn(),
      groupBy: jest.fn(),
    },
    category: {
      findMany: jest.fn(),
    },
    budget: {
      findMany: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    savingsGoal: {
      findMany: jest.fn(),
    },
    recurringExpense: {
      findMany: jest.fn(async () => []),
    },
  },
}));

// Mock prisma-selects
jest.mock('@/lib/prisma-selects', () => ({
  CATEGORY_WITH_BUDGET_SELECT: {
    id: true,
    name: true,
    icon: true,
    color: true,
    defaultBudget: true,
  },
}));

describe('summary.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: null });
  });

  describe('getTransactionSummary', () => {
    const userId = 'user-1';
    const year = 2024;
    const month = 1;

    // fetchMonthlyAggregations runs 10 parallel queries:
    // 1. aggregate: incomeAgg
    // 2. aggregate: expenseAgg
    // 3. groupBy: categoryStats (by categoryId)
    // 4. groupBy: transactionCounts (by type, excluding savings from EXPENSE)
    // 5. savingsGoal.findMany: activeSavingsData
    // 6. aggregate: monthlySavingsAgg
    // 7. aggregate: previousIncomeAgg
    // 8. aggregate: previousExpenseAgg
    // 9. aggregate: previousSavingsAgg
    // 10. groupBy: prevCategoryStats (이전 달 카테고리별 지출)
    //
    // Then buildCategoryStats runs 2 parallel queries:
    // 1. category.findMany
    // 2. budget.findMany (for categories)
    //
    // Then category.findMany + budget.findMany (for overall effective budget)

    const setupDefaultMocks = () => {
      // aggregate calls: income, expense, monthlySavings, previousIncome, previousExpense, previousSavings
      (prisma.transaction.aggregate as jest.Mock)
        .mockResolvedValueOnce({ _sum: { amount: 3000000 } }) // incomeAgg
        .mockResolvedValueOnce({ _sum: { amount: 1500000 } }) // expenseAgg
        .mockResolvedValueOnce({ _sum: { amount: 100000 }, _count: 2 }) // monthlySavingsAgg
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousIncomeAgg
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousExpenseAgg
        .mockResolvedValueOnce({ _sum: { amount: 0 } }); // previousSavingsAgg

      // groupBy calls: categoryStats, transactionCounts, prevCategoryStats
      (prisma.transaction.groupBy as jest.Mock)
        .mockResolvedValueOnce([ // categoryStats
          { categoryId: 'cat-1', _sum: { amount: 500000 }, _count: 15 },
          { categoryId: 'cat-2', _sum: { amount: 300000 }, _count: 8 },
        ])
        .mockResolvedValueOnce([ // transactionCounts
          { type: 'INCOME', _count: 2 },
          { type: 'EXPENSE', _count: 23 },
        ])
        .mockResolvedValueOnce([ // prevCategoryStats
          { categoryId: 'cat-1', _sum: { amount: 400000 } },
        ]);

      // savingsGoal
      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'savings-1',
          name: '여행 자금',
          icon: '✈️',
          currentAmount: 500000,
          targetAmount: 2000000,
          targetYear: 2099,
          targetMonth: 12,
          isPrimary: true,
        },
      ]);

      // category.findMany (called by buildCategoryStats)
      (prisma.category.findMany as jest.Mock).mockResolvedValue([
        { id: 'cat-1', name: '식비', icon: '🍽️', color: '#EF4444', defaultBudget: 600000 },
        { id: 'cat-2', name: '교통비', icon: '🚗', color: '#3B82F6', defaultBudget: 200000 },
      ]);

      // budget.findMany (called by buildCategoryStats for category budgets + overall budget)
      (prisma.budget.findMany as jest.Mock).mockImplementation(async ({ where }) =>
        where.OR
          ? [ // category budgets
              { id: 'budget-1', categoryId: 'cat-1', amount: 500000 },
              { id: 'budget-overall', categoryId: null, amount: 2000000 },
            ]
          : [{ id: 'budget-overall', categoryId: null, amount: 2000000 }] // overall budget
      );
    };

    it('월별 거래 요약을 반환해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      expect(result.period).toEqual({ year: 2024, month: 1 });
      expect(result.summary.totalIncome).toBe(3000000);
      expect(result.summary.totalExpense).toBe(1500000);
      expect(result.summary.totalSavings).toBe(100000);
      expect(result.summary.netAmount).toBe(1500000); // 3000000 - 1500000
      expect(result.summary.balance).toBe(1400000); // carryOver(0) + 3000000 - 1500000 - 100000
    });

    it('예산 정보를 포함해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      expect(result.budget.amount).toBe(2000000);
      expect(result.budget.used).toBe(1500000);
      expect(result.budget.remaining).toBe(500000);
      expect(result.budget.usagePercent).toBe(75);
    });

    it('카테고리별 통계를 포함해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      expect(result.categories).toHaveLength(2);
      expect(result.categories[0]).toMatchObject({
        id: 'cat-1',
        name: '식비',
        count: 15,
        total: 500000,
        budget: 500000, // 월별 예산이 있으면 해당 값 사용
        budgetUsagePercent: 100, // 500000 / 500000 * 100
      });
    });

    it('카테고리별 전월 대비 변화를 포함해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      const cat1 = result.categories.find((c) => c.id === 'cat-1');
      // cat-1: 이번 달 500000, 전월 400000 → +25%
      expect(cat1?.prevTotal).toBe(400000);
      expect(cat1?.changePercent).toBe(25);

      const cat2 = result.categories.find((c) => c.id === 'cat-2');
      // cat-2: 전월 데이터 없음 → 신규
      expect(cat2?.prevTotal).toBeUndefined();
      expect(cat2?.changePercent).toBeUndefined();
    });

    describe('진행 중인 달', () => {
      beforeEach(() => jest.useFakeTimers({ now: new Date('2024-01-03T03:00:00Z') }));
      afterEach(() => jest.useRealTimers());

      it('지난달 전체가 아니라 같은 날까지와 견준다', async () => {
        setupDefaultMocks();
        // 지난달 1~3일에 쓴 돈
        (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce([{ categoryId: 'cat-1', _sum: { amount: 250000 } }]);
        const result = await getTransactionSummary(userId, year, month);

        expect(result.compareDay).toBe(3);
        const { date } = (prisma.transaction.groupBy as jest.Mock).mock.calls[3][0].where;
        expect(date.gte.toISOString()).toBe('2023-11-30T15:00:00.000Z');
        expect(date.lte.toISOString()).toBe('2023-12-03T14:59:59.999Z');
        // 이번 달 500000, 지난달 이맘때 250000 → +100%. 지난달에 쓴 적은 있으므로 prevTotal은 남는다
        expect(result.categories[0]).toMatchObject({ prevTotal: 400000, changePercent: 100 });
      });

      it('앞날로 미리 적은 지출은 합계에는 넣고 비교에서는 뺀다', async () => {
        setupDefaultMocks();
        (prisma.transaction.groupBy as jest.Mock)
          .mockResolvedValueOnce([{ categoryId: 'cat-1', _sum: { amount: 100000 } }]) // 지난달 이맘때
          .mockResolvedValueOnce([{ categoryId: 'cat-1', _sum: { amount: 400000 } }]); // 오늘 뒤로 적어 둔 것
        const result = await getTransactionSummary(userId, year, month);
        const { date } = (prisma.transaction.groupBy as jest.Mock).mock.calls[4][0].where;
        expect(date.gt.toISOString()).toBe('2024-01-03T14:59:59.999Z');
        expect(result.categories[0]).toMatchObject({ total: 500000, changePercent: 0 });
      });

      it('지난달엔 썼지만 이맘때는 아직이면 견주지 않는다', async () => {
        setupDefaultMocks();
        (prisma.transaction.groupBy as jest.Mock).mockResolvedValueOnce([]);
        const result = await getTransactionSummary(userId, year, month);
        expect(result.categories[0].prevTotal).toBe(400000);
        expect(result.categories[0].changePercent).toBeUndefined();
      });

      it('지난달 중간부터 적기 시작했으면 견주지 않는다', async () => {
        setupDefaultMocks();
        (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ date: new Date('2023-12-25T03:00:00Z') });
        const result = await getTransactionSummary(userId, year, month);
        expect(result.isPrevRecorded).toBe(false);
        expect(result.compareDay).toBeNull();
        expect(result.categories.every((c) => c.changePercent === undefined)).toBe(true);
      });

      it('이번 달에 아직 나갈 고정비를 함께 준다', async () => {
        setupDefaultMocks();
        (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValueOnce([
          { categoryId: 'cat-1', amount: 69000, user: { plan: 'PRO', planExpiresAt: null } },
          { categoryId: null, amount: 128000, user: { plan: 'PRO', planExpiresAt: null } },
        ]);
        const result = await getTransactionSummary(userId, year, month);
        const { nextDueDate } = (prisma.recurringExpense.findMany as jest.Mock).mock.calls[0][0].where;
        expect(nextDueDate.lte.toISOString()).toBe('2024-01-31T00:00:00.000Z');
        // 전체 예산이 있으면 카테고리와 상관없이 모두 예산에서 나간다
        expect(result.budget.upcomingFixed).toBe(197000);
      });

      it('요금제가 끊겨 저절로 적히지 않는 고정비는 빼지 않는다', async () => {
        setupDefaultMocks();
        (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValueOnce([
          { categoryId: null, amount: 500000, user: { plan: 'PRO', planExpiresAt: new Date('2023-12-01') } },
        ]);
        const result = await getTransactionSummary(userId, year, month);
        expect(result.budget.upcomingFixed).toBe(0);
      });

      it('말일이면 한 달 전체끼리', async () => {
        jest.setSystemTime(new Date('2024-01-31T03:00:00Z'));
        setupDefaultMocks();
        const result = await getTransactionSummary(userId, year, month);
        expect(result.compareDay).toBeNull();
        expect(result.categories[0].changePercent).toBe(25);
      });
    });

    it('카테고리에 월별 예산이 없으면 기본 예산을 사용해야 함', async () => {
      setupDefaultMocks();
      // cat-2에는 월별 예산이 없음
      const result = await getTransactionSummary(userId, year, month);

      const cat2 = result.categories.find((c) => c.id === 'cat-2');
      expect(cat2?.budget).toBe(200000); // defaultBudget 사용
      expect(cat2?.budgetUsagePercent).toBe(150); // 300000 / 200000 * 100
    });

    it('지운 카테고리에는 예산을 붙이지 않는다', async () => {
      setupDefaultMocks();
      const rows = await (prisma.category.findMany as jest.Mock)({});
      (prisma.category.findMany as jest.Mock).mockResolvedValue(
        rows.map((row: { id: string }) => (row.id === 'cat-2' ? { ...row, deletedAt: new Date() } : row))
      );

      const result = await getTransactionSummary(userId, year, month);

      const cat2 = result.categories.find((c) => c.id === 'cat-2');
      expect(cat2?.total).toBe(300000);
      expect(cat2?.budget).toBeUndefined();
      expect(cat2?.budgetUsagePercent).toBeUndefined();
    });

    it('거래 건수를 포함해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      expect(result.transactionCount).toEqual({
        income: 2,
        expense: 23,
        total: 25,
      });
    });

    it('저축 정보를 포함해야 함', async () => {
      setupDefaultMocks();
      const result = await getTransactionSummary(userId, year, month);

      expect(result.savings.totalAmount).toBe(100000);
      expect(result.savings.targetAmount).toBe(2000000);
      expect(result.savings.count).toBe(2);
      expect(result.savings.primaryGoal).toMatchObject({
        id: 'savings-1',
        name: '여행 자금',
        currentAmount: 500000,
        targetAmount: 2000000,
        progressPercent: 25,
      });
    });

    it('기한이 지난 대표 목표도 홈에 남기되, 목표 합계에는 넣지 않는다', async () => {
      setupDefaultMocks();
      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
        { id: 'old', name: '지난 목표', icon: 'home', currentAmount: 500, targetAmount: 1000, targetYear: 2024, targetMonth: 3, isPrimary: true },
      ]);

      const { savings } = await getTransactionSummary(userId, year, month);

      expect(savings.targetAmount).toBe(0);
      expect(savings.primaryGoal).toMatchObject({ id: 'old', targetDate: '2024년 3월 목표', isExpired: true });
    });

    it('대표가 없으면: 목표가 하나면 그것을, 여럿이면 전체 합을 준다', async () => {
      const goal = (id: string, currentAmount: number, targetAmount: number) =>
        ({ id, name: id, icon: 'home', currentAmount, targetAmount, targetYear: 2030, targetMonth: 1, isPrimary: false });
      setupDefaultMocks();
      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([goal('하나', 500, 1000)]);
      expect((await getTransactionSummary(userId, year, month)).savings.primaryGoal).toMatchObject({ id: '하나' });

      setupDefaultMocks();
      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([goal('여행', 500, 1000), goal('집', 700, 9000)]);
      const { savings } = await getTransactionSummary(userId, year, month);
      expect(savings.primaryGoal).toBeNull();
      expect(savings.goals).toEqual({ count: 2, currentAmount: 1200, targetAmount: 10000 });
    });

    it('일반 지출/카테고리/예산 집계에서 저축 거래를 제외해야 함', async () => {
      setupDefaultMocks();

      const result = await getTransactionSummary(userId, year, month);

      expect(result.summary.totalExpense).toBe(1500000);
      expect(result.summary.totalSavings).toBe(100000);
      expect(result.budget.used).toBe(1500000);
      expect(result.summary.balance).toBe(1400000);

      const aggregateCalls = (prisma.transaction.aggregate as jest.Mock).mock.calls;
      expect(aggregateCalls[1][0]).toEqual(
        expect.objectContaining({
          where: expect.objectContaining({
            type: 'EXPENSE',
            savingsGoalId: null,
          }),
        })
      );
      expect(aggregateCalls[2][0]).toEqual(
        expect.objectContaining({
          where: expect.objectContaining({
            savingsGoalId: { not: null },
          }),
        })
      );

      const groupByCalls = (prisma.transaction.groupBy as jest.Mock).mock.calls;
      expect(groupByCalls[0][0]).toEqual(
        expect.objectContaining({
          where: expect.objectContaining({
            type: 'EXPENSE',
            savingsGoalId: null,
          }),
        })
      );
      expect(groupByCalls[1][0]).toEqual(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { type: 'INCOME' },
              { type: 'EXPENSE', savingsGoalId: null },
            ],
          }),
        })
      );
    });

    it('저축 목표가 없으면 primaryGoal이 null이어야 함', async () => {
      jest.clearAllMocks();
      (prisma.transaction.aggregate as jest.Mock)
        .mockResolvedValueOnce({ _sum: { amount: 3000000 } }) // income
        .mockResolvedValueOnce({ _sum: { amount: 1500000 } }) // expense
        .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }) // monthlySavings
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousIncome
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousExpense
        .mockResolvedValueOnce({ _sum: { amount: 0 } }); // previousSavings

      (prisma.transaction.groupBy as jest.Mock)
        .mockResolvedValueOnce([]) // categoryStats
        .mockResolvedValueOnce([]) // transactionCounts
        .mockResolvedValueOnce([]); // prevCategoryStats

      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.budget.findMany as jest.Mock)
        .mockResolvedValueOnce([]) // category budgets
        .mockResolvedValueOnce([]); // overall budget

      const result = await getTransactionSummary(userId, year, month);

      expect(result.savings.primaryGoal).toBeNull();
      expect(result.savings.targetAmount).toBe(0);
    });

    it('거래가 없으면 0으로 반환해야 함', async () => {
      jest.clearAllMocks();
      (prisma.transaction.aggregate as jest.Mock)
        .mockResolvedValueOnce({ _sum: { amount: null } }) // income
        .mockResolvedValueOnce({ _sum: { amount: null } }) // expense
        .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }) // monthlySavings
        .mockResolvedValueOnce({ _sum: { amount: null } }) // previousIncome
        .mockResolvedValueOnce({ _sum: { amount: null } }) // previousExpense
        .mockResolvedValueOnce({ _sum: { amount: null } }); // previousSavings

      (prisma.transaction.groupBy as jest.Mock)
        .mockResolvedValueOnce([]) // categoryStats
        .mockResolvedValueOnce([]) // transactionCounts
        .mockResolvedValueOnce([]); // prevCategoryStats

      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.budget.findMany as jest.Mock)
        .mockResolvedValueOnce([]) // category budgets
        .mockResolvedValueOnce([]); // overall budget

      const result = await getTransactionSummary(userId, year, month);

      expect(result.summary.totalIncome).toBe(0);
      expect(result.summary.totalExpense).toBe(0);
      expect(result.categories).toHaveLength(0);
    });

    it('전체 예산이 없으면 카테고리별 예산과 기본 예산을 합산해야 함', async () => {
      jest.clearAllMocks();
      (prisma.transaction.aggregate as jest.Mock)
        .mockResolvedValueOnce({ _sum: { amount: 3000000 } }) // income
        .mockResolvedValueOnce({ _sum: { amount: 1500000 } }) // expense
        .mockResolvedValueOnce({ _sum: { amount: 100000 }, _count: 2 }) // monthlySavings
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousIncome
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousExpense
        .mockResolvedValueOnce({ _sum: { amount: 0 } }); // previousSavings

      (prisma.transaction.groupBy as jest.Mock)
        .mockResolvedValueOnce([ // categoryStats
          { categoryId: 'cat-1', _sum: { amount: 500000 }, _count: 15 },
          { categoryId: 'cat-2', _sum: { amount: 300000 }, _count: 8 },
        ])
        .mockResolvedValueOnce([ // transactionCounts
          { type: 'INCOME', _count: 2 },
          { type: 'EXPENSE', _count: 23 },
        ])
        .mockResolvedValueOnce([]); // prevCategoryStats

      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
        {
          id: 'savings-1',
          name: '여행 자금',
          icon: '✈️',
          currentAmount: 500000,
          targetAmount: 2000000,
          targetYear: 2024,
          targetMonth: 12,
          isPrimary: true,
        },
      ]);

      (prisma.category.findMany as jest.Mock).mockResolvedValue([
        { id: 'cat-1', name: '식비', icon: '🍽️', color: '#EF4444', defaultBudget: 600000 },
        { id: 'cat-2', name: '교통비', icon: '🚗', color: '#3B82F6', defaultBudget: 200000 },
      ]);

      (prisma.budget.findMany as jest.Mock)
        .mockResolvedValueOnce([ // category budgets (only cat-1 specific budget, no overall)
          { id: 'budget-1', categoryId: 'cat-1', amount: 500000 },
        ])
        .mockResolvedValueOnce([ // effective overall budget uses the same category override, but no total row
          { id: 'budget-1', categoryId: 'cat-1', amount: 500000 },
        ]);

      const result = await getTransactionSummary(userId, year, month);

      expect(result.budget.amount).toBe(700000);
      expect(result.budget.remaining).toBe(0);
      expect(result.budget.usagePercent).toBe(100);
    });

    it('전체 예산이 없고 기본 소비예산이 있으면 기본 소비예산을 사용해야 함', async () => {
      jest.clearAllMocks();
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: 1200000 });
      (prisma.transaction.aggregate as jest.Mock)
        .mockResolvedValueOnce({ _sum: { amount: 3000000 } }) // income
        .mockResolvedValueOnce({ _sum: { amount: 1500000 } }) // expense
        .mockResolvedValueOnce({ _sum: { amount: 100000 }, _count: 2 }) // monthlySavings
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousIncome
        .mockResolvedValueOnce({ _sum: { amount: 0 } }) // previousExpense
        .mockResolvedValueOnce({ _sum: { amount: 0 } }); // previousSavings

      (prisma.transaction.groupBy as jest.Mock)
        .mockResolvedValueOnce([
          { categoryId: 'cat-1', _sum: { amount: 500000 }, _count: 15 },
          { categoryId: 'cat-2', _sum: { amount: 300000 }, _count: 8 },
        ])
        .mockResolvedValueOnce([
          { type: 'INCOME', _count: 2 },
          { type: 'EXPENSE', _count: 23 },
        ])
        .mockResolvedValueOnce([]);

      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.category.findMany as jest.Mock).mockResolvedValue([
        { id: 'cat-1', name: '식비', icon: '🍽️', color: '#EF4444', defaultBudget: 600000 },
        { id: 'cat-2', name: '교통비', icon: '🚗', color: '#3B82F6', defaultBudget: 200000 },
      ]);
      (prisma.budget.findMany as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await getTransactionSummary(userId, year, month);

      expect(result.budget.amount).toBe(1200000);
      expect(result.budget.remaining).toBe(0);
      expect(result.budget.usagePercent).toBe(100);
    });
  });
});
