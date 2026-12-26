import { prisma } from '@/lib/prisma';
import { getRecurringSummary } from '../recurring.service';
import {
  getWishlist,
  getWishlistStats,
  createWishlistItem,
  updateWishlistItem,
  deleteWishlistItem,
  resolveWishlistItem,
  reopenWishlistItem,
} from '../wishlist.service';

// Prisma mock. transaction·dailyBalance의 쓰기 메서드를 일부러 넣어둔다 —
// 위시리스트가 원장에 쓰지 않는다는 것을 "호출되지 않았다"로 고정하기 위한 덫이다.
jest.mock('@/lib/prisma', () => ({
  prisma: {
    wishlistItem: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      groupBy: jest.fn(),
    },
    dailyBalance: {
      findFirst: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    transaction: {
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock('../recurring.service', () => ({
  getRecurringSummary: jest.fn(),
}));

const mockPrisma = prisma as jest.Mocked<typeof prisma>;
const mockGetRecurringSummary = getRecurringSummary as jest.MockedFunction<typeof getRecurringSummary>;

/** 원장(Transaction·DailyBalance)에 쓰는 호출이 하나도 없었는지 확인한다. */
function expectNoLedgerWrites() {
  expect(mockPrisma.transaction.create).not.toHaveBeenCalled();
  expect(mockPrisma.transaction.update).not.toHaveBeenCalled();
  expect(mockPrisma.transaction.updateMany).not.toHaveBeenCalled();
  expect(mockPrisma.transaction.delete).not.toHaveBeenCalled();
  expect(mockPrisma.dailyBalance.upsert).not.toHaveBeenCalled();
  expect(mockPrisma.dailyBalance.update).not.toHaveBeenCalled();
  expect(mockPrisma.dailyBalance.delete).not.toHaveBeenCalled();
  expect(mockPrisma.$transaction).not.toHaveBeenCalled();
}

describe('wishlist.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const openItem = {
    id: 'wish-1',
    name: '소니 WH-1000XM6 헤드폰',
    amount: 529000,
    note: null,
    readyAt: new Date('2026-09-28T15:00:00.000Z'),
    resolvedAs: null,
    resolvedAt: null,
    userId: 'user-1',
    createdAt: new Date('2026-09-21T01:00:00.000Z'),
    updatedAt: new Date('2026-09-21T01:00:00.000Z'),
    deletedAt: null,
  };

  it('방금 닫은 본인 항목만 다시 연다', async () => {
    (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    expect(await reopenWishlistItem('wish-1', 'user-1')).toBe(true);
    const { where, data } = (mockPrisma.wishlistItem.updateMany as jest.Mock).mock.calls[0][0];
    expect(where).toMatchObject({ id: 'wish-1', userId: 'user-1', deletedAt: null });
    const [recent, open] = where.OR;
    expect(Date.now() - recent.resolvedAt.gte.getTime()).toBeLessThan(10 * 60 * 1000 + 1000);
    expect(open).toEqual({ resolvedAt: null }); // 답만 끊겨 다시 눌러도 된 것이다
    expect(data).toEqual({ resolvedAs: null, resolvedAt: null });
    expect(await reopenWishlistItem('wish-1', 'user-1')).toBe(false);
  });

  describe('resolveWishlistItem', () => {
    it('열린 항목을 닫으면 조건부 updateMany 한 번으로 상태만 바꾼다', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (mockPrisma.wishlistItem.findFirst as jest.Mock).mockResolvedValue({
        ...openItem,
        resolvedAs: 'BOUGHT',
        resolvedAt: new Date(),
      });

      const result = await resolveWishlistItem('wish-1', 'user-1', 'BOUGHT');

      expect(result?.resolvedAs).toBe('BOUGHT');
      expect(mockPrisma.wishlistItem.updateMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.wishlistItem.updateMany).toHaveBeenCalledWith({
        where: { id: 'wish-1', userId: 'user-1', deletedAt: null, resolvedAs: null },
        data: { resolvedAs: 'BOUGHT', resolvedAt: expect.any(Date) },
      });
    });

    // ① resolve 멱등 — 이미 닫힌 항목은 count === 0이라 null(라우트가 409)
    it('이미 닫힌 항목을 다시 닫으면 null을 반환한다 (resolvedAt 덮어쓰기 없음)', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      const result = await resolveWishlistItem('wish-1', 'user-1', 'SKIPPED');

      expect(result).toBeNull();
      expect(mockPrisma.wishlistItem.findFirst).not.toHaveBeenCalled();
    });

    it('타유저 id로는 닫히지 않는다 (where에 userId가 포함된다)', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      const result = await resolveWishlistItem('wish-1', 'other-user', 'BOUGHT');

      expect(result).toBeNull();
      expect(mockPrisma.wishlistItem.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ userId: 'other-user' }) })
      );
    });

    // ①-b resolve 전후로 Transaction·DailyBalance가 움직이지 않는다
    it.each(['BOUGHT', 'SKIPPED'] as const)(
      '%s로 닫아도 Transaction·DailyBalance에 쓰지 않는다',
      async (as) => {
        (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
        (mockPrisma.wishlistItem.findFirst as jest.Mock).mockResolvedValue({
          ...openItem,
          resolvedAs: as,
        });

        await resolveWishlistItem('wish-1', 'user-1', as);

        expectNoLedgerWrites();
      }
    );
  });

  // ③ 해결된 항목 PATCH·DELETE 거부
  describe('해결된 항목은 수정·삭제되지 않는다', () => {
    it('updateWishlistItem은 열린 항목 조건이 안 맞으면 null', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      expect(await updateWishlistItem('wish-1', 'user-1', { amount: 2000000 })).toBeNull();
      expect(mockPrisma.wishlistItem.updateMany).toHaveBeenCalledWith({
        where: { id: 'wish-1', userId: 'user-1', deletedAt: null, resolvedAs: null },
        data: { amount: 2000000, updatedAt: expect.any(Date) },
      });
    });

    it('deleteWishlistItem은 열린 항목 조건이 안 맞으면 false', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      expect(await deleteWishlistItem('wish-1', 'user-1')).toBe(false);
      expect(mockPrisma.wishlistItem.updateMany).toHaveBeenCalledWith({
        where: { id: 'wish-1', userId: 'user-1', deletedAt: null, resolvedAs: null },
        data: { deletedAt: expect.any(Date) },
      });
    });

    it('열린 항목은 soft delete된다', async () => {
      (mockPrisma.wishlistItem.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

      expect(await deleteWishlistItem('wish-1', 'user-1')).toBe(true);
      expectNoLedgerWrites();
    });
  });

  // ④ MAX_COUNT 초과 생성 거부
  describe('createWishlistItem', () => {
    it('열린 항목이 30개면 생성을 거부한다', async () => {
      (mockPrisma.wishlistItem.count as jest.Mock).mockResolvedValue(30);

      const result = await createWishlistItem('user-1', { name: '등산화', amount: 189000, note: null });

      expect(result).toBeNull();
      expect(mockPrisma.wishlistItem.create).not.toHaveBeenCalled();
    });

    it('29개면 생성하고 readyAt을 KST 자정 + 7일로 저장한다', async () => {
      (mockPrisma.wishlistItem.count as jest.Mock).mockResolvedValue(29);
      (mockPrisma.wishlistItem.create as jest.Mock).mockResolvedValue(openItem);
      // KST 2026-09-21 10:00 (UTC 01:00)
      jest.useFakeTimers().setSystemTime(new Date('2026-09-21T01:00:00.000Z'));

      await createWishlistItem('user-1', { name: '등산화', amount: 189000, note: null });

      const arg = (mockPrisma.wishlistItem.create as jest.Mock).mock.calls[0][0];
      // KST 2026-09-28 00:00 = UTC 2026-09-27 15:00
      expect(arg.data.readyAt.toISOString()).toBe('2026-09-27T15:00:00.000Z');
      expectNoLedgerWrites();

      jest.useRealTimers();
    });

    it('열린 항목 수만 센다 (해결된 항목은 상한에 들어가지 않는다)', async () => {
      (mockPrisma.wishlistItem.count as jest.Mock).mockResolvedValue(0);
      (mockPrisma.wishlistItem.create as jest.Mock).mockResolvedValue(openItem);

      await createWishlistItem('user-1', { name: '등산화', amount: 189000, note: null });

      expect(mockPrisma.wishlistItem.count).toHaveBeenCalledWith({
        where: { userId: 'user-1', deletedAt: null, resolvedAs: null },
      });
    });
  });

  // ② 구매율 0건 처리
  describe('getWishlistStats', () => {
    it('해결된 항목이 없으면 buyRate는 null이다', async () => {
      (mockPrisma.wishlistItem.groupBy as jest.Mock).mockResolvedValue([]);

      expect(await getWishlistStats('user-1')).toEqual({
        skippedTotal: 0,
        boughtTotal: 0,
        buyRate: null,
      });
    });

    it('금액 기준 구매율을 계산한다', async () => {
      (mockPrisma.wishlistItem.groupBy as jest.Mock).mockResolvedValue([
        { resolvedAs: 'SKIPPED', _sum: { amount: 1240000 } },
        { resolvedAs: 'BOUGHT', _sum: { amount: 370000 } },
      ]);

      const stats = await getWishlistStats('user-1');

      expect(stats.skippedTotal).toBe(1240000);
      expect(stats.boughtTotal).toBe(370000);
      expect(stats.buyRate).toBeCloseTo(370000 / 1610000);
      // 두 숫자로 해결된 총액이 복원된다
      expect(stats.skippedTotal / (1 - stats.buyRate!)).toBeCloseTo(1610000);
    });

    it('한쪽만 있으면 buyRate가 0 또는 1이다', async () => {
      (mockPrisma.wishlistItem.groupBy as jest.Mock).mockResolvedValue([
        { resolvedAs: 'SKIPPED', _sum: { amount: 500000 } },
      ]);

      expect((await getWishlistStats('user-1')).buyRate).toBe(0);
    });
  });

  describe('getWishlist', () => {
    const summary = {
      balance: 2180000,
      remainingTotal: 320000,
      disposableAmount: 1860000,
    };

    beforeEach(() => {
      (mockPrisma.wishlistItem.findMany as jest.Mock).mockResolvedValue([openItem]);
      (mockPrisma.wishlistItem.groupBy as jest.Mock).mockResolvedValue([]);
      mockGetRecurringSummary.mockResolvedValue(summary as Awaited<ReturnType<typeof getRecurringSummary>>);
    });

    it('열린 항목만 싣고 기준선은 getRecurringSummary를 그대로 쓴다', async () => {
      (mockPrisma.dailyBalance.findFirst as jest.Mock).mockResolvedValue({ id: 'db-1' });

      const result = await getWishlist('user-1');

      expect(result.items).toHaveLength(1);
      expect(mockPrisma.wishlistItem.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', deletedAt: null, resolvedAs: null },
        orderBy: { createdAt: 'desc' },
      });
      expect(result.baseline).toEqual({ ...summary, hasDailyBalance: true });
      expectNoLedgerWrites();
    });

    it('DailyBalance가 없으면 hasDailyBalance가 false다 (가짜 적자 방지용)', async () => {
      (mockPrisma.dailyBalance.findFirst as jest.Mock).mockResolvedValue(null);

      expect((await getWishlist('user-1')).baseline.hasDailyBalance).toBe(false);
    });
  });
});
