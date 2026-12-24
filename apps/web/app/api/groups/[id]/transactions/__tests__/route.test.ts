import { NextRequest } from 'next/server';
import { POST } from '../route';
import { prisma } from '@/lib/prisma';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');
jest.mock('@/lib/entitlements-server', () => ({ requireFeature: jest.fn(async () => null) }));
jest.mock('@/lib/prisma', () => ({
  prisma: { transactionGroup: { findFirst: jest.fn() }, transaction: { updateMany: jest.fn() } },
}));

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/groups/g1/transactions', { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: 'g1' }),
  });

describe('POST /api/groups/[id]/transactions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
    (prisma.transactionGroup.findFirst as jest.Mock).mockResolvedValue({ id: 'g1' });
    (prisma.transaction.updateMany as jest.Mock).mockResolvedValue({ count: 2 });
  });

  it('내 것이고 아직 그룹이 없는 내역만 넣는다', async () => {
    const res = await post({ transactionIds: ['t1', 't2'] });
    expect((await res.json()).data).toEqual({ count: 2 });
    expect(prisma.transaction.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['t1', 't2'] }, userId: 'user-1', deletedAt: null, groupId: null, savingsGoalId: null },
      data: { groupId: 'g1' },
    });
  });

  it('남의 그룹이거나 고른 것이 없으면 바꾸지 않는다', async () => {
    expect((await post({ transactionIds: [] })).status).toBe(400);
    expect((await post({ transactionIds: [{ not: null }] })).status).toBe(400);
    (prisma.transactionGroup.findFirst as jest.Mock).mockResolvedValue(null);
    expect((await post({ transactionIds: ['t1'] })).status).toBe(404);
    expect(prisma.transaction.updateMany).not.toHaveBeenCalled();
  });
});
