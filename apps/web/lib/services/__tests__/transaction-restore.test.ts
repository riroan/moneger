import { prisma } from '@/lib/prisma';
import { restoreTransaction, RESTORE_WINDOW_MS } from '../transaction.service';
import { updateDailyBalanceInTransaction } from '../daily-balance.service';

jest.mock('@/lib/user-lock', () => ({ lockUser: jest.fn() }));

jest.mock('../daily-balance.service', () => ({ updateDailyBalanceInTransaction: jest.fn() }));

const tx = {
  transaction: { updateMany: jest.fn() },
  savingsGoal: { update: jest.fn() },
};

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { findFirst: jest.fn() },
    $transaction: jest.fn((fn: (client: unknown) => unknown) => fn(tx)),
  },
}));

describe('restoreTransaction (삭제 되돌리기)', () => {
  const now = new Date('2026-12-19T03:00:00Z');
  beforeEach(() => jest.clearAllMocks());

  it('최근 삭제된 본인 거래만 찾는다(10분 창)', async () => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce(null);

    await expect(restoreTransaction('tx-1', 'user-1', now)).resolves.toBeNull();

    const { where } = (prisma.transaction.findFirst as jest.Mock).mock.calls[0][0];
    expect(where).toMatchObject({ id: 'tx-1', userId: 'user-1' });
    expect(where.deletedAt.not).toBeNull();
    expect(where.deletedAt.gte.getTime()).toBe(now.getTime() - RESTORE_WINDOW_MS);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('삭제 표시를 풀고 그날 잔액을 다시 계산한다', async () => {
    const date = new Date('2026-12-18T03:00:00Z');
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'tx-1', date, amount: 5000, savingsGoalId: null });
    tx.transaction.updateMany.mockResolvedValueOnce({ count: 1 });

    const restored = await restoreTransaction('tx-1', 'user-1', now);

    expect(restored).toEqual({ id: 'tx-1' });
    expect(tx.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: 'tx-1', userId: 'user-1', deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    expect(updateDailyBalanceInTransaction).toHaveBeenCalledWith(tx, 'user-1', date);
    expect(tx.savingsGoal.update).not.toHaveBeenCalled();
  });

  it('저축 거래면 목표 금액도 다시 더한다(삭제 때 뺀 만큼)', async () => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'tx-2', date: now, amount: 300000, savingsGoalId: 'g1' });
    tx.transaction.updateMany.mockResolvedValueOnce({ count: 1 });

    await restoreTransaction('tx-2', 'user-1', now);

    expect(tx.savingsGoal.update).toHaveBeenCalledWith({ where: { id: 'g1' }, data: { currentAmount: { increment: 300000 } } });
  });

  it('이미 되살아났으면(두 번 누름) 저축 목표 금액을 또 더하지 않는다', async () => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'tx-2', date: now, amount: 300000, savingsGoalId: 'g1' });
    tx.transaction.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(restoreTransaction('tx-2', 'user-1', now)).resolves.toBeNull();

    expect(tx.savingsGoal.update).not.toHaveBeenCalled();
    expect(updateDailyBalanceInTransaction).not.toHaveBeenCalled();
  });
});
