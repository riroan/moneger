import { prisma } from '@/lib/prisma';
import { getTransactionTotals } from '../transaction.service';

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
});
