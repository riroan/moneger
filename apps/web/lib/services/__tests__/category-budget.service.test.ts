import { prisma } from '@/lib/prisma';
import { getCategoryBudgetLeft } from '../category-budget.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    category: { findFirst: jest.fn() },
    budget: { findFirst: jest.fn() },
    transaction: { aggregate: jest.fn() },
  },
}));

const given = (defaultBudget: number | null, monthly: number | null, spent: number | null) => {
  (prisma.category.findFirst as jest.Mock).mockResolvedValue({ defaultBudget });
  (prisma.budget.findFirst as jest.Mock).mockResolvedValue(monthly === null ? null : { amount: monthly });
  (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: spent } });
};
// 한국 시각으로 12월 1일 새벽 — UTC로는 아직 11월이다
const date = new Date('2026-11-30T16:00:00Z');
const left = () => getCategoryBudgetLeft('user-1', 'c-food', date);

describe('getCategoryBudgetLeft', () => {
  it('기본 예산에서 이 달에 쓴 돈을 뺀다', async () => {
    given(300000, null, 188000);
    expect(await left()).toBe(112000);
    const { date: range } = (prisma.transaction.aggregate as jest.Mock).mock.calls[0][0].where;
    expect(range.gte.toISOString()).toBe('2026-11-30T15:00:00.000Z');
  });

  it('이 달만 따로 정한 예산이 먼저이고, 넘기면 음수', async () => {
    given(300000, 100000, 112000);
    expect(await left()).toBe(-12000);
  });

  it('이 달을 0원으로 정했으면 쓴 만큼이 넘긴 돈이다', async () => {
    given(300000, 0, 5000);
    expect(await left()).toBe(-5000);
  });

  it('예산이 없거나 계산하지 못하면 null — 저장은 이미 끝났다', async () => {
    given(null, null, 5000);
    expect(await left()).toBeNull();
    (prisma.budget.findFirst as jest.Mock).mockRejectedValue(new Error('db'));
    expect(await left()).toBeNull();
  });
});
