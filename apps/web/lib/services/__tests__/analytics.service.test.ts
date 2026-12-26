import { prisma } from '@/lib/prisma';
import { getAnalytics } from '../analytics.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: {
      aggregate: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(async () => ({ date: new Date('2020-01-01') })),
    },
    savingsGoal: {
      findFirst: jest.fn(),
    },
    category: {
      findMany: jest.fn(),
    },
  },
}));

describe('analytics.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2024-03-15T12:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('getAnalytics', () => {
    const byQuery = (expenses: unknown[], incomeAndSavings: unknown[]) =>
      (prisma.transaction.findMany as jest.Mock).mockImplementation(async ({ where }) =>
        where.type === 'EXPENSE' ? expenses : incomeAndSavings
      );

    it('이번 달 지출은 지난 달들이 같은 날까지 쓴 돈의 평균과 견준다', async () => {
      const spent = (amount: number, date: string) => ({ id: date, amount, description: '', date: new Date(date), categoryId: null, category: null });
      byQuery(
        [
          spent(50000, '2024-03-10T00:00:00Z'),
          // 2월: 15일까지 100000, 그 뒤 900000
          spent(100000, '2024-02-15T10:00:00Z'),
          spent(900000, '2024-02-20T00:00:00Z'),
          // 1월: KST로는 16일이라 빠진다
          spent(700000, '2024-01-15T15:30:00Z'),
        ],
        []
      );
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      const result = await getAnalytics('user-1', 6);
      // 지출이 있는 지난 달은 1월·2월 두 달
      expect(result.averages.expenseByToday).toBe(50000);
    });

    it('첫 주를 넘겨 적기 시작한 달은 이맘때 평균에서 뺀다', async () => {
      const spent = (amount: number, date: string) => ({ id: date, amount, description: '', date: new Date(date), categoryId: null, category: null });
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ date: new Date('2024-01-20T03:00:00Z') });
      byQuery([spent(300000, '2024-03-10T03:00:00Z'), spent(300000, '2024-02-10T03:00:00Z'), spent(80000, '2024-01-20T03:00:00Z')], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      expect((await getAnalytics('user-1', 6)).averages.expenseByToday).toBe(300000);
    });

    it('적기 시작한 날보다 앞선 날에는 첫 달을 이맘때 평균에서 뺀다 — 0원으로 세어 이번 달이 두 배로 보였다', async () => {
      jest.setSystemTime(new Date('2024-03-04T03:00:00Z'));
      const spent = (amount: number, date: string) => ({ id: date, amount, description: '', date: new Date(date), categoryId: null, category: null });
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ date: new Date('2024-01-05T03:00:00Z') });
      byQuery([spent(50000, '2024-03-02T03:00:00Z'), spent(60000, '2024-02-03T03:00:00Z'), spent(80000, '2024-01-05T03:00:00Z')], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      expect((await getAnalytics('user-1', 6)).averages.expenseByToday).toBe(60000);
    });

    it('앞날로 미리 적은 지출은 이번 달 합계에만 든다', async () => {
      const spent = (amount: number, date: string) => ({ id: date, amount, description: '', date: new Date(date), categoryId: null, category: null });
      byQuery([spent(300000, '2024-03-15T14:59:00Z'), spent(900000, '2024-03-15T15:00:00Z')], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      const result = await getAnalytics('user-1', 3);
      expect(result.months[2].expense).toBe(1200000);
      expect(result.expenseSoFar).toBe(300000);
    });

    it('요일별 지출에는 고정비를 넣지 않는다', async () => {
      const spent = (amount: number, recurringExpenseId: string | null) => ({ amount, date: new Date('2024-03-04T03:00:00Z'), categoryId: null, recurringExpenseId });
      byQuery([spent(700000, 'rent'), spent(12000, null)], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      const result = await getAnalytics('user-1', 1);
      expect(result.dowPattern.find((d) => d.amount > 0)).toEqual({ day: '월', amount: 12000 });
      expect(result.months[0].expense).toBe(712000);
      expect(result.categoryTrends.uncategorized).toBe(712000);
    });

    it('지난 달 기록이 없으면 견줄 평균도 없다', async () => {
      byQuery([], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      expect((await getAnalytics('user-1', 6)).averages.expenseByToday).toBeNull();
    });

    it('월별 분석/카테고리 추이/요일 패턴에서 저축 거래를 일반 지출과 분리해야 함', async () => {
      byQuery(
        [
          {
            id: 'tx-expense-1',
            amount: 300000,
            description: '식비',
            date: new Date('2024-03-02T00:00:00Z'),
            categoryId: 'cat-food',
            category: { name: '식비', color: '#EF4444' },
          },
        ],
        [
          { amount: 1000000, date: new Date('2024-03-01T00:00:00Z'), type: 'INCOME', savingsGoalId: null },
          { amount: 200000, date: new Date('2024-03-05T00:00:00Z'), type: 'EXPENSE', savingsGoalId: 'goal-1' },
        ]
      );
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 'cat-food', name: '식비', color: '#EF4444' },
      ]);

      const result = await getAnalytics('user-1', 1);

      expect(result.months).toEqual([
        {
          year: 2024,
          month: 3,
          income: 1000000,
          expense: 300000,
          savingsDeposit: 200000,
          net: 500000,
        },
      ]);
      expect(result.averages.expense).toBe(300000);
      expect(result.categoryTrends.categories).toEqual([
        { id: 'cat-food', name: '식비', color: '#EF4444' },
      ]);

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: 'EXPENSE',
            savingsGoalId: null,
          }),
        })
      );
      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ OR: [{ type: 'INCOME' }, { savingsGoalId: { not: null } }] }),
        })
      );
    });

    it('달은 한국 시간으로 나눈다 — 매월 1일 0~9시 내역이 지난달로 가지 않는다', async () => {
      const at = (date: string, amount: number) => ({
        id: date,
        amount,
        description: null,
        date: new Date(date),
        categoryId: null,
        category: null,
      });
      byQuery([at('2024-02-29T14:59:59Z', 1000), at('2024-02-29T15:00:00Z', 2000)], []);
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);

      const result = await getAnalytics('user-1', 2);

      expect(result.months.map(({ month, expense }) => [month, expense])).toEqual([[2, 1000], [3, 2000]]);
    });

    it("요일은 한국 시간으로 세고, '기타' 카테고리와 나머지 합계를 섞지 않는다", async () => {
      const cats = ['기타', '식비', '교통', '쇼핑', '의료', '통신'].map((name, i) => ({ id: `c${i}`, name, color: null }));
      byQuery(
        [
          // 3월 4일(월) 08:30 KST = 3월 3일(일) 23:30 UTC
          ...cats.map((c, i) => ({ id: c.id, amount: 600 - i * 100, description: 'x', date: new Date('2024-03-03T23:30:00Z'), categoryId: c.id, category: c })),
          { id: 'n', amount: 50, description: '고정비', date: new Date('2024-03-03T23:30:00Z'), categoryId: null, category: null },
        ],
        []
      );
      (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce(null);
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce(cats.slice(0, 5));

      const result = await getAnalytics('user-1', 1);

      expect(result.dowPattern.find((d) => d.day === '월')!.amount).toBe(2150);
      expect(result.dowPattern.find((d) => d.day === '일')!.amount).toBe(0);
      expect(result.categoryTrends.data[0]).toEqual({ label: '2024년 3월', c0: 600, c1: 500, c2: 400, c3: 300, c4: 200, others: 150 });
    });
  });
});
