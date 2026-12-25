import { prisma } from '@/lib/prisma';
import { getTransactionTotals } from '../transaction.service';
import { UNCATEGORIZED_ID } from '@/lib/constants';

jest.mock('@/lib/prisma', () => ({
  prisma: { transaction: { aggregate: jest.fn() } },
}));

describe('getTransactionTotals (전체 내역 요약)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('수입·지출(저축 제외)·저축·잔액과 전체 건수', async () => {
    (prisma.transaction.aggregate as jest.Mock)
      .mockResolvedValueOnce({ _sum: { amount: 3_000_000 }, _count: 2 }) // 수입
      .mockResolvedValueOnce({ _sum: { amount: 900_000 }, _count: 15 }) // 지출 전체(저축 포함)
      .mockResolvedValueOnce({ _sum: { amount: 200_000 } }); // 그중 저축

    await expect(getTransactionTotals({ userId: 'u1' })).resolves.toEqual({
      count: 17,
      totalIncome: 3_000_000,
      totalExpense: 700_000,
      totalSavings: 200_000,
      balance: 2_100_000,
    });
  });

  it('필터 조건을 세 집계 모두에 그대로 건다', async () => {
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: null }, _count: 0 });
    await getTransactionTotals({ userId: 'u1', search: '커피' });
    for (const [args] of (prisma.transaction.aggregate as jest.Mock).mock.calls) {
      expect(args.where.AND[0]).toMatchObject({ userId: 'u1', deletedAt: null });
    }
  });

  it('내역이 없으면 0', async () => {
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: null }, _count: 0 });
    const t = await getTransactionTotals({ userId: 'u1' });
    expect(t).toEqual({ count: 0, totalIncome: 0, totalExpense: 0, totalSavings: 0, balance: 0 });
  });

  it("저축은 저축 목표에 넣은 돈만 — '저축' 카테고리는 지출(홈·연말 결산과 같은 기준)", async () => {
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 }, _count: 0 });
    await getTransactionTotals({ userId: 'u1', includeSavings: true });
    const calls = (prisma.transaction.aggregate as jest.Mock).mock.calls;
    expect(calls[0][0].where.AND[0]).not.toHaveProperty('savingsGoalId'); // '전체'는 저축하기까지 센다
    expect(calls[2][0].where.AND[2]).toEqual({ savingsGoalId: { not: null } });
  });

  it('카테고리로 거르면 저축하기를 섞지 않는다 — 카테고리가 없어 미분류에 딸려 나왔다', async () => {
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: null }, _count: 0 });
    await getTransactionTotals({ userId: 'u1', includeSavings: true, categoryIds: [UNCATEGORIZED_ID] });
    for (const [args] of (prisma.transaction.aggregate as jest.Mock).mock.calls) {
      expect(args.where.AND[0]).toMatchObject({ categoryId: null, savingsGoalId: null });
    }
  });

  it('지출만 볼 때는 includeSavings여도 저축하기를 섞지 않는다', async () => {
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 }, _count: 0 });
    await getTransactionTotals({ userId: 'u1', type: 'EXPENSE', includeSavings: true });
    expect((prisma.transaction.aggregate as jest.Mock).mock.calls[0][0].where.AND[0]).toMatchObject({ savingsGoalId: null });
  });
});
