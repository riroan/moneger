import { prisma } from '@/lib/prisma';
import { latestSnapshotWhere } from '../brokerage-latest';

jest.mock('@/lib/prisma', () => ({ prisma: { brokerageSnapshot: { groupBy: jest.fn() } } }));
const groupBy = prisma.brokerageSnapshot.groupBy as unknown as jest.Mock;

describe('latestSnapshotWhere', () => {
  it('계좌마다 가장 최근 날짜 한 행만 고른다', async () => {
    const [a, b] = [new Date('2026-12-21'), new Date('2026-11-30')];
    groupBy.mockResolvedValue([
      { accountId: 'acc-1', _max: { date: a } },
      { accountId: 'acc-2', _max: { date: b } },
    ]);
    const where = { date: { lte: new Date('2026-12-31') } };

    expect(await latestSnapshotWhere(where)).toEqual({
      OR: [
        { accountId: 'acc-1', date: a },
        { accountId: 'acc-2', date: b },
      ],
    });
    expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ by: ['accountId'], where }));
  });

  it('스냅샷이 없으면 null — 빈 OR로 조회하지 않는다', async () => {
    groupBy.mockResolvedValue([]);
    expect(await latestSnapshotWhere({})).toBeNull();
  });
});
