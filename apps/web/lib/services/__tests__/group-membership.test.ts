import { prisma } from '@/lib/prisma';
import { addTransactionsToGroup, removeTransactionsFromGroup } from '../group.service';

jest.mock('@/lib/prisma', () => ({ prisma: { transaction: { updateMany: jest.fn() } } }));

const updateMany = prisma.transaction.updateMany as jest.Mock;

describe('적은 내역을 그룹에 넣고 되돌리기', () => {
  beforeEach(() => updateMany.mockReset().mockResolvedValue({ count: 2 }));

  it('내 내역 중 아직 그룹이 없는 것만 넣는다 — 저축은 뺀다', async () => {
    await expect(addTransactionsToGroup('g1', 'user-1', ['a', 'b'])).resolves.toBe(2);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b'] }, userId: 'user-1', deletedAt: null, groupId: null, savingsGoalId: null },
      data: { groupId: 'g1' },
    });
  });

  it('되돌릴 때는 아직 이 그룹에 있는 것만 뺀다 — 그사이 다른 그룹으로 옮긴 것은 그대로', async () => {
    await removeTransactionsFromGroup('g1', 'user-1', ['a', 'b']);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'b'] }, userId: 'user-1', deletedAt: null, groupId: 'g1' },
      data: { groupId: null },
    });
  });
});
