import { prisma } from '@/lib/prisma';
import { lockUser } from '@/lib/user-lock';
import {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  findTransaction,
  getTransactions,
  getRecentTransactions,
  getOldestTransactionDate,
  validateCategory,
} from '../transaction.service';

jest.mock('@/lib/user-lock', () => ({ lockUser: jest.fn() }));

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    category: {
      findFirst: jest.fn(),
    },
    savingsGoal: {
      update: jest.fn(),
    },
    dailyBalance: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

describe('transaction.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockTransaction = {
    id: 'tx-1',
    userId: 'user-1',
    type: 'EXPENSE',
    amount: 10000,
    description: '점심',
    categoryId: 'cat-1',
    date: new Date('2024-01-15'),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    savingsGoalId: null,
    category: { id: 'cat-1', name: '식비', type: 'EXPENSE', color: '#EF4444', icon: '🍽️' },
  };

  it('적고 고치고 지우기 전에 그 사람의 저장을 한 줄로 세운다', async () => {
    const order: string[] = [];
    (lockUser as jest.Mock).mockImplementation(async (_tx, userId) => order.push(`잠금 ${userId}`));
    const write = (name: string, result: unknown) => jest.fn(async () => (order.push(name), result));
    (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
      callback({
        transaction: {
          create: write('적기', mockTransaction),
          findFirst: write('읽기', mockTransaction),
          update: jest.fn(async ({ data }) => (order.push(data.deletedAt ? '지우기' : '고치기'), mockTransaction)),
          aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
        },
        dailyBalance: { findUnique: jest.fn(), findFirst: jest.fn(), upsert: jest.fn(), updateMany: jest.fn() },
      })
    );

    await createTransaction({ userId: 'user-1', type: 'EXPENSE', amount: 10000 });
    await updateTransaction('tx-1', 'user-1', { amount: 1 });
    await deleteTransaction('tx-1', 'user-1');
    expect(order).toEqual(['잠금 user-1', '적기', '잠금 user-1', '읽기', '고치기', '잠금 user-1', '읽기', '지우기']);
  });

  describe('createTransaction', () => {
    it('거래를 생성하고 DailyBalance를 업데이트해야 함', async () => {
      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            create: jest.fn().mockResolvedValue(mockTransaction),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 10000 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
        };
        return callback(tx);
      });

      const result = await createTransaction({
        userId: 'user-1',
        type: 'EXPENSE',
        amount: 10000,
        description: '점심',
        categoryId: 'cat-1',
      });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result).toEqual(mockTransaction);
    });

    it('날짜를 지정하여 거래를 생성할 수 있음', async () => {
      const customDate = new Date('2024-02-01');
      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            create: jest.fn().mockResolvedValue({ ...mockTransaction, date: customDate }),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
        };
        return callback(tx);
      });

      const result = await createTransaction({
        userId: 'user-1',
        type: 'EXPENSE',
        amount: 10000,
        date: customDate,
      });

      expect(result.date).toEqual(customDate);
    });
  });

  describe('updateTransaction', () => {
    it('거래를 수정하고 DailyBalance를 업데이트해야 함', async () => {
      const existingTransaction = {
        date: new Date('2024-01-15'),
        amount: 10000,
        savingsGoalId: null,
      };
      const updatedTransaction = { ...mockTransaction, amount: 20000 };
      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            findFirst: jest.fn().mockResolvedValue(existingTransaction),
            update: jest.fn().mockResolvedValue(updatedTransaction),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          savingsGoal: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      const result = await updateTransaction('tx-1', 'user-1', { amount: 20000 });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(result?.amount).toBe(20000);
    });

    it('먼저 읽은 뒤 다른 기기가 금액을 고쳤어도 지금 금액으로 셈한다 — 목표가 음수로 남았다', async () => {
      const goalUpdate = jest.fn().mockResolvedValue({ currentAmount: 0 });
      const now = { date: new Date('2024-01-15'), amount: 30000, savingsGoalId: 'goal-1' };
      const update = jest.fn().mockResolvedValue(mockTransaction);
      const findFirst = jest.fn().mockResolvedValueOnce(now).mockResolvedValueOnce(now).mockResolvedValue(null);
      (prisma.$transaction as jest.Mock).mockImplementation((callback) =>
        callback({
          transaction: { findFirst, update, aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }) },
          dailyBalance: { findUnique: jest.fn(), findFirst: jest.fn(), upsert: jest.fn(), updateMany: jest.fn() },
          savingsGoal: { update: goalUpdate, findFirst: jest.fn().mockResolvedValue(null) },
        })
      );
      const added = () => goalUpdate.mock.calls.map(([{ data }]) => data.currentAmount.increment);

      await updateTransaction('tx-1', 'user-1', { amount: 50000 });
      expect(await deleteTransaction('tx-1', 'user-1')).toBe(true);
      expect(added()).toEqual([20000, -30000]);
      // 그사이 지웠으면 아무것도 바꾸지 않는다
      expect(await updateTransaction('tx-1', 'user-1', { amount: 50000 })).toBeNull();
      expect(await deleteTransaction('tx-1', 'user-1')).toBe(false);
      expect(added()).toHaveLength(2);
      expect(update).toHaveBeenCalledTimes(2);
    });

    it('저축 내역은 수입으로 바꾸지 못한다 — 잔액만 두 번 늘고 목표는 그대로다', async () => {
      const update = jest.fn();
      const findFirst = jest.fn().mockResolvedValue({ date: new Date('2024-01-15'), amount: 30000, savingsGoalId: 'goal-1' });
      (prisma.$transaction as jest.Mock).mockImplementation((callback) => callback({ transaction: { findFirst, update } }));
      await expect(updateTransaction('tx-1', 'user-1', { type: 'INCOME' })).rejects.toThrow('저축 내역은 수입으로 바꿀 수 없습니다');
      expect(update).not.toHaveBeenCalled();
    });

    it('날짜가 변경되면 두 날짜 모두 DailyBalance를 업데이트해야 함', async () => {
      const existingTransaction = {
        date: new Date('2024-01-15'),
        amount: 10000,
        savingsGoalId: null,
      };
      const newDate = new Date('2024-01-20');
      const updatedTransaction = { ...mockTransaction, date: newDate };
      let dailyBalanceUpdateCount = 0;

      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            findFirst: jest.fn().mockResolvedValue(existingTransaction),
            update: jest.fn().mockResolvedValue(updatedTransaction),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockImplementation(() => {
              dailyBalanceUpdateCount++;
              return Promise.resolve({});
            }),
          },
          savingsGoal: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      await updateTransaction('tx-1', 'user-1', { date: newDate });

      // 기존 날짜 + 새 날짜 = 2회
      expect(dailyBalanceUpdateCount).toBe(2);
    });

    it('저축 거래 금액이 변경되면 저축 목표도 업데이트해야 함', async () => {
      const existingTransaction = {
        date: new Date('2024-01-15'),
        amount: 10000,
        savingsGoalId: 'savings-1',
      };
      let savingsGoalUpdated = false;

      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            findFirst: jest.fn().mockResolvedValue(existingTransaction),
            update: jest.fn().mockResolvedValue(mockTransaction),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          savingsGoal: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockImplementation(() => {
              savingsGoalUpdated = true;
              return Promise.resolve({});
            }),
          },
        };
        return callback(tx);
      });

      await updateTransaction('tx-1', 'user-1', { amount: 15000 });

      expect(savingsGoalUpdated).toBe(true);
    });
  });

  describe('deleteTransaction', () => {
    it('거래를 소프트 삭제하고 DailyBalance를 업데이트해야 함', async () => {
      const existingTransaction = {
        date: new Date('2024-01-15'),
        amount: 10000,
        savingsGoalId: null,
      };
      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            findFirst: jest.fn().mockResolvedValue(existingTransaction),
            update: jest.fn().mockResolvedValue({}),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          savingsGoal: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockResolvedValue({}),
          },
        };
        return callback(tx);
      });

      await deleteTransaction('tx-1', 'user-1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('저축 거래 삭제 시 저축 목표 금액을 차감해야 함', async () => {
      const existingTransaction = {
        date: new Date('2024-01-15'),
        amount: 50000,
        savingsGoalId: 'savings-1',
      };
      let savingsGoalDecremented = false;

      (prisma.$transaction as jest.Mock).mockImplementation(async (callback) => {
        const tx = {
          transaction: {
            findFirst: jest.fn().mockResolvedValue(existingTransaction),
            update: jest.fn().mockResolvedValue({}),
            aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }),
          },
          dailyBalance: {
            findUnique: jest.fn().mockResolvedValue(null),
            findFirst: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          savingsGoal: {
            findFirst: jest.fn().mockResolvedValue(null),
            update: jest.fn().mockImplementation((args) => {
              savingsGoalDecremented = args.data.currentAmount?.increment === -50000;
              return Promise.resolve({});
            }),
          },
        };
        return callback(tx);
      });

      await deleteTransaction('tx-1', 'user-1');

      expect(savingsGoalDecremented).toBe(true);
    });
  });

  describe('findTransaction', () => {
    it('거래를 찾아야 함', async () => {
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValue(mockTransaction);

      const result = await findTransaction('tx-1', 'user-1');

      expect(prisma.transaction.findFirst).toHaveBeenCalledWith({
        where: { id: 'tx-1', userId: 'user-1', deletedAt: null },
        select: expect.objectContaining({
          id: true,
          amount: true,
          type: true,
          savingsGoalId: true,
        }),
      });
      expect(result).toEqual(mockTransaction);
    });

    it('존재하지 않는 거래는 null을 반환해야 함', async () => {
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await findTransaction('invalid-id', 'user-1');

      expect(result).toBeNull();
    });
  });

  describe('getTransactions', () => {
    it('day를 주면 KST 하루로 좁힌다', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
      await getTransactions({ userId: 'u1', year: 2026, month: 12, day: 1 });
      expect((prisma.transaction.findMany as jest.Mock).mock.calls.at(-1)[0].where.date).toEqual({
        gte: new Date('2026-11-30T15:00:00.000Z'),
        lte: new Date('2026-12-01T14:59:59.999Z'),
      });
    });

    const mockTransactions = [mockTransaction];

    it('거래 목록을 조회해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue(mockTransactions);

      const result = await getTransactions({ userId: 'user-1' });

      expect(result.data).toEqual(mockTransactions);
      expect(result.hasMore).toBe(false);
    });

    it('연도/월로 필터링해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue(mockTransactions);

      await getTransactions({ userId: 'user-1', year: 2024, month: 1 });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            date: expect.objectContaining({
              gte: expect.any(Date),
              lte: expect.any(Date),
            }),
          }),
        })
      );
    });

    it('타입으로 필터링해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue(mockTransactions);

      await getTransactions({ userId: 'user-1', type: 'EXPENSE' });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            type: 'EXPENSE',
            savingsGoalId: null, // 지출 필터 시 저축 거래 제외
          }),
        })
      );
    });

    it('검색어로 필터링해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue(mockTransactions);

      await getTransactions({ userId: 'user-1', search: '점심' });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            AND: [{ AND: [{ OR: [{ description: { contains: '점심' } }, { category: { name: { contains: '점심' } } }, { group: { name: { contains: '점심' } } }] }] }],
          }),
        })
      );
    });

    it("금액처럼 생긴 검색어는 같은 금액의 내역도 찾는다", async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', search: '12,000원' });

      const { where } = (prisma.transaction.findMany as jest.Mock).mock.calls.at(-1)[0];
      expect(where.AND[0].AND[0].OR).toContainEqual({ amount: { in: [12000, -12000] } });
    });

    describe('띄어 쓴 검색어', () => {
      const conditionsFor = async (search: string) => {
        (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
        await getTransactions({ userId: 'user-1', search });
        return (prisma.transaction.findMany as jest.Mock).mock.calls.at(-1)[0].where.AND?.[0];
      };

      it('낱말마다 내용·카테고리·그룹·금액 어디든 맞으면 된다', async () => {
        const { AND } = await conditionsFor('  택시  3,800 ');
        expect(AND).toHaveLength(2);
        expect(AND[0].OR).toContainEqual({ description: { contains: '택시' } });
        expect(AND[0].OR).toContainEqual({ group: { name: { contains: '택시' } } });
        expect(AND[1].OR).toContainEqual({ amount: { in: [3800, -3800] } });
      });

      it("'미분류'로도 찾되 저축은 빼고, 한 글자로는 찾지 않는다", async () => {
        const uncategorized = { categoryId: null, savingsGoalId: null };
        expect((await conditionsFor('미분류 택시')).AND[0].OR).toContainEqual(uncategorized);
        expect((await conditionsFor('미')).AND[0].OR).not.toContainEqual(uncategorized);
      });

      it('띄어 쓴 금액은 한 금액으로도 본다', async () => {
        expect((await conditionsFor('12 000원')).OR).toContainEqual({ amount: { in: [12000, -12000] } });
      });

      it('치는 중간의 낱자는 빼고, 낱자만 있으면 그대로 찾는다', async () => {
        const { AND } = await conditionsFor('마트 장ㅂ');
        expect(AND[1].OR).toContainEqual({ description: { contains: '장' } });
        expect((await conditionsFor('ㅋㅋ')).AND[0].OR).toContainEqual({ description: { contains: 'ㅋ' } });
      });

      it('찾을 때만 그룹 이름을 함께 준다', async () => {
        await conditionsFor('제주도');
        const include = () => (prisma.transaction.findMany as jest.Mock).mock.calls.at(-1)[0].include;
        expect(include().group).toEqual({ select: { name: true } });
        await conditionsFor('');
        expect(include().group).toBeUndefined();
      });

      it('빈칸만 치면 거르지 않고, 붙여 넣은 긴 글은 앞쪽 낱말만 본다', async () => {
        expect(await conditionsFor('   ')).toBeUndefined();
        expect((await conditionsFor('가 나 다 라 마 바 사 아')).AND).toHaveLength(6);
      });
    });

    it('페이지네이션이 작동해야 함', async () => {
      const manyTransactions = Array.from({ length: 21 }, (_, i) => ({
        ...mockTransaction,
        id: `tx-${i}`,
      }));
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue(manyTransactions);

      const result = await getTransactions({ userId: 'user-1', limit: 20 });

      expect(result.data).toHaveLength(20);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toBe('tx-19');
    });

    it('저축 거래만 필터링해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', savingsOnly: true });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            savingsGoalId: { not: null },
          }),
        })
      );
    });

    it('특정 목표 입금만 필터링해야 함 (savingsGoalId + type=EXPENSE)', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', savingsGoalId: 'goal-1' });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            savingsGoalId: 'goal-1',
            type: 'EXPENSE',
          }),
        })
      );
    });

    it('savingsGoalId가 savingsOnly보다 우선한다', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', savingsGoalId: 'goal-1', savingsOnly: true });

      const call = (prisma.transaction.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.savingsGoalId).toBe('goal-1'); // { not: null }이 아니라 특정 id
    });

    it('savingsGoalId 미지정 시 기본은 저축 제외(savingsGoalId=null) 유지 (회귀)', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1' });

      const call = (prisma.transaction.findMany as jest.Mock).mock.calls[0][0];
      expect(call.where.savingsGoalId).toBeNull();
    });

    it('금액 범위로 필터링해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', minAmount: 5000, maxAmount: 50000 });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            // 저축에서 꺼낸 돈은 음수로 적혀 있다
            AND: [{ OR: [{ amount: { gte: 5000, lte: 50000 } }, { amount: { gte: -50000, lte: -5000 } }] }],
          }),
        })
      );
    });

    it('정렬 옵션이 작동해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);

      await getTransactions({ userId: 'user-1', sort: 'expensive' });

      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          // 같은 금액끼리도 순서가 정해져야 커서 페이지가 겹치거나 빠지지 않는다
          orderBy: [{ amount: 'desc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        })
      );
    });
  });

  describe('getRecentTransactions', () => {
    it('최근 거래를 조회해야 함', async () => {
      (prisma.transaction.findMany as jest.Mock).mockResolvedValue([mockTransaction]);

      const result = await getRecentTransactions('user-1', 5);

      expect(prisma.transaction.findMany).toHaveBeenCalledWith({
        // 앞날로 미리 적어 둔 내역은 '최근'이 아니다
        where: { userId: 'user-1', deletedAt: null, date: { lte: expect.any(Date) } },
        include: { category: { select: expect.any(Object) } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
      });
      expect(result).toEqual([mockTransaction]);
    });
  });

  describe('getOldestTransactionDate', () => {
    it('가장 오래된 거래 날짜를 반환해야 함', async () => {
      const oldDate = new Date('2023-01-01');
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValue({ date: oldDate });

      const result = await getOldestTransactionDate('user-1');

      expect(prisma.transaction.findFirst).toHaveBeenCalledWith({
        where: { userId: 'user-1', deletedAt: null },
        orderBy: { date: 'asc' },
        select: { date: true },
      });
      expect(result).toEqual(oldDate);
    });

    it('거래가 없으면 null을 반환해야 함', async () => {
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await getOldestTransactionDate('user-1');

      expect(result).toBeNull();
    });
  });

  describe('validateCategory', () => {
    it('유효한 카테고리를 반환해야 함', async () => {
      const mockCategory = { id: 'cat-1', name: '식비', type: 'EXPENSE', userId: 'user-1' };
      (prisma.category.findFirst as jest.Mock).mockResolvedValue(mockCategory);

      const result = await validateCategory('cat-1', 'user-1', 'EXPENSE');

      expect(prisma.category.findFirst).toHaveBeenCalledWith({
        where: { id: 'cat-1', userId: 'user-1', type: 'EXPENSE', deletedAt: null },
      });
      expect(result).toEqual(mockCategory);
    });

    it('유효하지 않은 카테고리는 null을 반환해야 함', async () => {
      (prisma.category.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await validateCategory('invalid', 'user-1', 'EXPENSE');

      expect(result).toBeNull();
    });
  });
});
