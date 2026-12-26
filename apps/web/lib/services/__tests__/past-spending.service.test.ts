import { prisma } from '@/lib/prisma';
import { getPastSpending } from '../past-spending.service';

jest.mock('@/lib/prisma', () => ({ prisma: { transaction: { groupBy: jest.fn(), findFirst: jest.fn() } } }));

it('예산을 정할 때 견줄 달은 온전히 적은 달만 — 25일에 시작한 달의 며칠 치를 한 달 지출로 권했다', async () => {
  const now = new Date('2026-12-26T03:00:00Z');
  (prisma.transaction.groupBy as jest.Mock).mockResolvedValue([{ categoryId: 'food', _sum: { amount: 300_000 } }]);
  const months = async (first: string | null) => {
    (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce(first && { date: new Date(first) });
    return (await getPastSpending('u1', now)).months;
  };
  await expect(months('2026-10-25T03:00:00Z')).resolves.toEqual(['2026-11']);
  await expect(months('2026-10-05T03:00:00Z')).resolves.toEqual(['2026-11', '2026-10']);
  await expect(months('2026-12-03T03:00:00Z')).resolves.toEqual([]);
  await expect(months(null)).resolves.toEqual([]);
});
