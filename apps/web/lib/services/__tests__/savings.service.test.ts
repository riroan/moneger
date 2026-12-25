import { prisma } from '@/lib/prisma';
import { getActiveSavingsGoalsWithProgress } from '../savings.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    savingsGoal: { findMany: jest.fn() },
    transaction: { groupBy: jest.fn(), findMany: jest.fn() },
  },
}));

const goal = (over: object) => ({
  id: 'g1', name: '여행', icon: 'travel', accountId: null, isPrimary: false,
  targetAmount: 1_300_000, currentAmount: 0, startYear: null, startMonth: null,
  targetYear: 2027, targetMonth: 12, createdAt: new Date('2026-12-01T00:00:00Z'),
  ...over,
});

describe('getActiveSavingsGoalsWithProgress', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-24T00:00:00Z'));
    (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
  });
  afterEach(() => jest.useRealTimers());

  it('매달 몫과 이번 달에 더 필요한 금액을 숫자로 준다. 지난 목표는 0', async () => {
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      // 이번 달에 넣은 30,000원은 잔액에도 들어 있다
      goal({ currentAmount: 30_000 }),
      goal({ id: 'old', targetYear: 2026, targetMonth: 11 }),
    ]);
    (prisma.transaction.groupBy as jest.Mock)
      .mockResolvedValueOnce([{ savingsGoalId: 'g1', _sum: { amount: 30_000 } }])
      .mockResolvedValueOnce([{ savingsGoalId: 'g1', _count: { _all: 1 } }])
      .mockResolvedValueOnce([]);

    const [active, expired] = await getActiveSavingsGoalsWithProgress('u1');

    expect(active).toMatchObject({ id: 'g1', monthlyTarget: 100_000, thisMonthSavings: 30_000, monthlyRequired: 70_000, isExpired: false });
    expect(expired).toMatchObject({ id: 'old', monthlyTarget: 0, monthlyRequired: 0, isExpired: true });
  });
});
