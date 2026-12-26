import { prisma } from '@/lib/prisma';
import {
  createRecurringExpense,
  updateRecurringExpense,
  deleteRecurringExpense,
  getRecurringExpenses,
  getRecurringSummary,
  getUpcomingAlerts,
  processRecurringExpenses,
} from '../recurring.service';
import { getCashBalanceAt } from '../account.service';

jest.mock('@/lib/user-lock', () => ({ lockUser: jest.fn() }));

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    recurringExpense: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    recurringExpenseHistory: {
      create: jest.fn(),
    },
    transaction: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
      count: jest.fn(),
    },
    dailyBalance: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock('@/lib/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

const mockPrisma = prisma as jest.Mocked<typeof prisma>;

/** 잠근 트랜잭션 안의 DB. expense는 잠근 뒤에 다시 읽은 고정비, processed는 그 달에 이미 적은 내역, sameId는 같은 번호의 내역 */
function lockedDb(expense: unknown, processed: unknown = null, sameId: unknown = null) {
  const create = jest.fn().mockResolvedValue({ id: 'tx-new', date: new Date() });
  const update = jest.fn();
  const findProcessed = jest.fn().mockResolvedValue(processed);
  (mockPrisma.$transaction as jest.Mock).mockImplementation(async (run) =>
    run({
      recurringExpense: { findFirst: jest.fn().mockResolvedValue(expense), update },
      transaction: {
        create, findFirst: findProcessed, findUnique: jest.fn().mockResolvedValue(sameId),
        groupBy: jest.fn().mockResolvedValue([]), aggregate: jest.fn().mockResolvedValue({ _sum: { amount: 0 } }), findMany: jest.fn().mockResolvedValue([]),
      },
      dailyBalance: { findFirst: jest.fn().mockResolvedValue(null), findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]), upsert: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    })
  );
  return { create, update, findProcessed };
}

describe('recurring.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const mockRecurring = {
    id: 'rec-1',
    userId: 'user-1',
    amount: 500000,
    description: '월세',
    type: 'EXPENSE',
    categoryId: 'cat-1',
    dayOfMonth: 25,
    nextDueDate: new Date('2026-04-25'),
    skippedMonth: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    category: { id: 'cat-1', name: '주거비', type: 'EXPENSE', color: '#FF6B6B', icon: null },
  };

  describe('createRecurringExpense', () => {
    it('should create a recurring expense with nextDueDate', async () => {
      (mockPrisma.recurringExpense.create as jest.Mock).mockResolvedValue(mockRecurring);

      const result = await createRecurringExpense({
        userId: 'user-1',
        amount: 500000,
        description: '월세',
        categoryId: 'cat-1',
        dayOfMonth: 25,
      });

      expect(mockPrisma.recurringExpense.create).toHaveBeenCalledTimes(1);
      const callArgs = (mockPrisma.recurringExpense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.userId).toBe('user-1');
      expect(callArgs.data.amount).toBe(500000);
      expect(callArgs.data.dayOfMonth).toBe(25);
      expect(callArgs.data.type).toBe('EXPENSE');
      expect(callArgs.data.nextDueDate).toBeDefined();
      expect(result).toEqual(mockRecurring);
    });

    it('should default type to EXPENSE', async () => {
      (mockPrisma.recurringExpense.create as jest.Mock).mockResolvedValue(mockRecurring);

      await createRecurringExpense({
        userId: 'user-1',
        amount: 100000,
        description: 'Netflix',
        dayOfMonth: 15,
      });

      const callArgs = (mockPrisma.recurringExpense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.type).toBe('EXPENSE');
    });

    describe('결제일이 지난 뒤에 등록하면', () => {
      // 12월 23일 12:00 KST
      beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-23T03:00:00Z')));
      afterEach(() => jest.useRealTimers());

      const add = async (includeThisMonth: boolean) => {
        (mockPrisma.recurringExpense.create as jest.Mock).mockImplementation(async ({ data }) => ({ ...mockRecurring, ...data }));
        const created = await createRecurringExpense({ userId: 'user-1', amount: 1000, description: '월세', dayOfMonth: 1, includeThisMonth });
        return created.nextDueDate.toISOString().slice(0, 10);
      };

      it('다음 달부터 적는다', async () => {
        expect(await add(false)).toBe('2027-01-01');
        expect(mockPrisma.recurringExpense.update).not.toHaveBeenCalled();
      });

      it('이번 달 것을 손으로 적었으면 결제일이 오늘이어도 다음 달부터 적는다', async () => {
        (mockPrisma.recurringExpense.create as jest.Mock).mockImplementation(async ({ data }) => ({ ...mockRecurring, ...data }));
        const created = await createRecurringExpense({ userId: 'user-1', amount: 1000, description: '넷플릭스', dayOfMonth: 23, startNextMonth: true });
        expect(created!.nextDueDate).toEqual(new Date('2027-01-23T00:00:00Z'));
        // 결제일을 고치거나 멈췄다 재개해도 이번 달 것을 또 적지 않게
        expect(created!.skippedMonth).toEqual(new Date('2026-12-23T00:00:00Z'));
        expect(mockPrisma.recurringExpense.update).not.toHaveBeenCalled();
      });

      it('이번 달 것도 적기로 하면 지난 결제일로 바로 적고 다음 달로 넘긴다', async () => {
        const { create, update } = lockedDb({ ...mockRecurring, dayOfMonth: 1, nextDueDate: new Date('2026-12-01T00:00:00Z') });
        expect(await add(true)).toBe('2026-12-01');
        expect(create).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0][0].data.nextDueDate).toEqual(new Date('2027-01-01T00:00:00Z'));
      });
    });
  });

  describe('updateRecurringExpense', () => {
    it('should create history when amount changes', async () => {
      const txFn = jest.fn(async (cb) => cb({
        recurringExpense: {
          findFirst: jest.fn().mockResolvedValue(mockRecurring),
          update: jest.fn().mockResolvedValue({ ...mockRecurring, amount: 550000 }),
        },
        recurringExpenseHistory: {
          create: jest.fn(),
        },
      }));
      (mockPrisma.$transaction as jest.Mock).mockImplementation(txFn);

      await updateRecurringExpense('rec-1', 'user-1', { amount: 550000 });

      const txCallback = txFn.mock.calls[0][0];
      const mockTx = {
        recurringExpense: {
          findFirst: jest.fn().mockResolvedValue(mockRecurring),
          update: jest.fn().mockResolvedValue({ ...mockRecurring, amount: 550000 }),
        },
        recurringExpenseHistory: {
          create: jest.fn(),
        },
      };
      await txCallback(mockTx);

      expect(mockTx.recurringExpenseHistory.create).toHaveBeenCalledWith({
        data: {
          recurringExpenseId: 'rec-1',
          previousAmount: 500000,
          newAmount: 550000,
        },
      });
    });

    it('멈췄다 재개하면 지난 결제일을 버리고 다음 결제일부터 다시 시작한다', async () => {
      const update = jest.fn().mockResolvedValue(mockRecurring);
      // 석 달 전에 멈춰 결제일이 그대로 남아 있는 항목 — 그대로 켜면 자동 처리가 곧바로 지출을 만든다
      const stale = { ...mockRecurring, isActive: false, nextDueDate: new Date('2020-01-15T00:00:00Z') };
      (mockPrisma.$transaction as jest.Mock).mockImplementation(async (cb) =>
        cb({
          recurringExpense: { findFirst: jest.fn().mockResolvedValue(stale), update },
          recurringExpenseHistory: { create: jest.fn() },
          transaction: { findFirst: jest.fn().mockResolvedValue(null) },
        })
      );

      await updateRecurringExpense('rec-1', 'user-1', { isActive: true });

      const { data } = update.mock.calls[0][0];
      const todayKst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
      expect(data.nextDueDate.toISOString().slice(0, 10) >= todayKst).toBe(true);
    });

    describe('결제일 다시 잡기', () => {
      // 12월 23일 12:00 KST
      beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-23T03:00:00Z')));
      afterEach(() => jest.useRealTimers());

      const run = async (existing: object, input: object, processed: unknown) => {
        const update = jest.fn().mockResolvedValue(mockRecurring);
        const findTx = jest.fn().mockResolvedValue(processed);
        (mockPrisma.$transaction as jest.Mock).mockImplementation(async (cb) =>
          cb({
            recurringExpense: { findFirst: jest.fn().mockResolvedValue({ ...mockRecurring, ...existing }), update },
            recurringExpenseHistory: { create: jest.fn() },
            transaction: { findFirst: findTx },
          })
        );
        await updateRecurringExpense('rec-1', 'user-1', input);
        return { data: update.mock.calls[0][0].data, findTx };
      };

      it('수정 창이 결제일을 그대로 보내면 다음 결제일을 건드리지 않는다', async () => {
        const { data } = await run({ dayOfMonth: 25 }, { amount: 1000, dayOfMonth: 25 }, null);
        expect(data.nextDueDate).toBeUndefined();
      });

      it('이번 달 몫이 아직이면 이번 달 새 결제일로 옮긴다', async () => {
        const { data, findTx } = await run({ dayOfMonth: 25, nextDueDate: new Date('2026-12-25T00:00:00Z') }, { dayOfMonth: 28 }, null);
        expect(data.nextDueDate).toEqual(new Date('2026-12-28T00:00:00Z'));
        // 12월 1일 0시 ~ 31일 끝 (KST)
        expect(findTx.mock.calls[0][0].where.date.gte).toEqual(new Date('2026-11-30T15:00:00Z'));
      });

      it('아직 안 나간 이번 달 몫은 지난 날로 바꿔도 이번 달에 남는다', async () => {
        const { data } = await run({ dayOfMonth: 28, nextDueDate: new Date('2026-12-28T00:00:00Z') }, { dayOfMonth: 20 }, null);
        expect(data.nextDueDate).toEqual(new Date('2026-12-20T00:00:00Z'));
      });

      it('다음 달부터 시작하는 것은 이번 달로 당기지 않는다', async () => {
        const { data } = await run({ dayOfMonth: 22, nextDueDate: new Date('2027-01-22T00:00:00Z') }, { dayOfMonth: 20 }, null);
        expect(data.nextDueDate).toEqual(new Date('2027-01-20T00:00:00Z'));
      });

      it('이번 달 몫이 이미 나갔으면 다음 달로 잡는다 (31일은 1월 31일)', async () => {
        const { data } = await run({ dayOfMonth: 20, nextDueDate: new Date('2027-01-20T00:00:00Z') }, { dayOfMonth: 31 }, { id: 'tx' });
        expect(data.nextDueDate).toEqual(new Date('2027-01-31T00:00:00Z'));
      });

      it('건너뛴 달은 결제일을 고치거나 멈췄다 재개해도 다시 돌아오지 않는다', async () => {
        const skipped = { dayOfMonth: 25, nextDueDate: new Date('2027-01-25T00:00:00Z'), skippedMonth: new Date('2026-12-25T00:00:00Z') };
        expect((await run(skipped, { dayOfMonth: 28 }, null)).data.nextDueDate).toEqual(new Date('2027-01-28T00:00:00Z'));
        expect((await run({ ...skipped, isActive: false }, { isActive: true }, null)).data.nextDueDate).toEqual(new Date('2027-01-25T00:00:00Z'));
      });

      it('건너뛴 적 없이 다음 달부터인 것(지난 뒤 등록·재개)은 이번 달 새 결제일로 당긴다 — 한 달이 빠지지 않게', async () => {
        const late = { dayOfMonth: 20, nextDueDate: new Date('2027-01-20T00:00:00Z'), skippedMonth: new Date('2026-08-20T00:00:00Z') };
        expect((await run(late, { dayOfMonth: 28 }, null)).data.nextDueDate).toEqual(new Date('2026-12-28T00:00:00Z'));
      });
    });

    describe('이번 달 건너뛰기', () => {
      // 12월 23일 12:00 KST
      beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-23T03:00:00Z')));
      afterEach(() => jest.useRealTimers());

      const run = async (nextDueDate: string, skippedMonth: string | null, skipMonth: boolean, processed: unknown = null, seenDueDate?: string) => {
        const update = jest.fn().mockResolvedValue(mockRecurring);
        (mockPrisma.$transaction as jest.Mock).mockImplementation(async (cb) =>
          cb({
            recurringExpense: { findFirst: jest.fn().mockResolvedValue({ ...mockRecurring, dayOfMonth: 31, nextDueDate: new Date(nextDueDate), skippedMonth: skippedMonth && new Date(skippedMonth) }), update },
            transaction: { findFirst: jest.fn().mockResolvedValue(processed) },
          })
        );
        await updateRecurringExpense('rec-1', 'user-1', { skipMonth, seenDueDate });
        const { data } = update.mock.calls[0][0];
        const day = (date?: Date | null) => date?.toISOString().slice(0, 10);
        return data.nextDueDate && [day(data.nextDueDate), day(data.skippedMonth)];
      };

      it('다음 달 결제일로 넘기고, 두 번 눌러도 한 달만', async () => {
        expect(await run('2026-12-31', null, true)).toEqual(['2027-01-31', '2026-12-31']);
        expect(await run('2027-01-31', '2026-12-31', true)).toBeUndefined();
      });

      it('기록하지 못한 지난달 몫이 남아 있으면 그달만 건너뛰고, 되돌리면 그달로 돌아온다', async () => {
        jest.setSystemTime(new Date('2026-12-31T15:30:00Z')); // 1월 1일 0:30 KST
        expect(await run('2026-12-31', null, true)).toEqual(['2027-01-31', '2026-12-31']);
        expect(await run('2027-01-31', '2026-12-31', false)).toEqual(['2026-12-31', undefined]);
      });

      it('화면이 보던 달만 건너뛴다 — 밀린 달을 두 번 누르거나, 띄워 둔 사이 그 달이 적혔으면 다음 달까지 빠졌다', async () => {
        // 11월 것을 이미 건너뛴 뒤 같은 요청이 한 번 더
        expect(await run('2026-12-31', '2026-11-30', true, null, '2026-11-30')).toBeUndefined();
        expect(await run('2026-12-31', '2026-11-30', true, null, '2026-12-31')).toEqual(['2027-01-31', '2026-12-31']);
        await expect(run('2026-12-31', null, true, null, '2026-11-30')).rejects.toThrow('그사이 다음 결제일이 바뀌었습니다');
      });

      it('건너뛴 다음 달 것까지 나갔으면 되돌리지 않는다', async () => {
        expect(await run('2027-01-31', '2026-10-31', false)).toBeUndefined();
      });

      it('되돌리면 이번 달 결제일로. 이미 적힌 달은 되돌리지 않는다', async () => {
        expect(await run('2027-01-31', '2026-12-31', false)).toEqual(['2026-12-31', undefined]);
        expect(await run('2027-01-31', '2026-12-31', false, { id: 'tx' })).toBeUndefined();
        expect(await run('2026-12-31', null, false)).toBeUndefined();
      });
    });

    it('should return null when expense not found', async () => {
      (mockPrisma.$transaction as jest.Mock).mockImplementation(async (cb) => cb({
        recurringExpense: {
          findFirst: jest.fn().mockResolvedValue(null),
          update: jest.fn(),
        },
        recurringExpenseHistory: {
          create: jest.fn(),
        },
      }));

      const result = await updateRecurringExpense('rec-999', 'user-1', { amount: 100 });
      expect(result).toBeNull();
    });
  });

  describe('deleteRecurringExpense', () => {
    it('should soft delete', async () => {
      (mockPrisma.recurringExpense.findFirst as jest.Mock).mockResolvedValue(mockRecurring);
      (mockPrisma.recurringExpense.update as jest.Mock).mockResolvedValue({
        ...mockRecurring,
        deletedAt: new Date(),
        isActive: false,
      });

      const result = await deleteRecurringExpense('rec-1', 'user-1');

      expect(mockPrisma.recurringExpense.update).toHaveBeenCalledWith({
        where: { id: 'rec-1' },
        data: expect.objectContaining({ isActive: false }),
      });
      expect(result?.isActive).toBe(false);
    });

    it('should return null when not found', async () => {
      (mockPrisma.recurringExpense.findFirst as jest.Mock).mockResolvedValue(null);

      const result = await deleteRecurringExpense('rec-999', 'user-1');
      expect(result).toBeNull();
    });
  });

  describe('getRecurringExpenses', () => {
    it('should return active expenses', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([mockRecurring]);
      (mockPrisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
      (mockPrisma.transaction.groupBy as jest.Mock).mockResolvedValue([]);

      const result = await getRecurringExpenses('user-1');

      expect(mockPrisma.recurringExpense.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', deletedAt: null },
        })
      );
      expect(result).toHaveLength(1);
    });
  });

  describe('getRecurringSummary', () => {
    it('should calculate disposable amount', async () => {
      (getCashBalanceAt as jest.Mock).mockResolvedValueOnce(3000000);
      (mockPrisma.recurringExpense.findMany as jest.Mock)
        .mockResolvedValueOnce([{ amount: 500000 }, { amount: 100000 }]) // remaining
        .mockResolvedValueOnce([
          { ...mockRecurring, amount: 500000, categoryId: 'cat-1' },
          { ...mockRecurring, id: 'rec-2', amount: 100000, categoryId: 'cat-2', category: { id: 'cat-2', name: '구독', type: 'EXPENSE', color: '#4ECDC4', icon: null } },
        ]); // all active
      (mockPrisma.transaction.count as jest.Mock).mockResolvedValue(1);

      const result = await getRecurringSummary('user-1');

      expect(result.balance).toBe(3000000);
      expect(result.remainingTotal).toBe(600000);
      expect(result.disposableAmount).toBe(2400000);
      expect(result.categoryBreakdown).toHaveLength(2);
      expect(result.processedThisMonth).toBe(1);
      expect((mockPrisma.transaction.count as jest.Mock).mock.calls[0][0].where.recurringExpense).toEqual({ deletedAt: null });
      expect(result.remainingCount).toBe(2);
      // 오늘이 결제일인데 아직 처리 전인 것도 '남은 지출' — 하한(gt 오늘)이 없어야 한다
      const { where } = (mockPrisma.recurringExpense.findMany as jest.Mock).mock.calls[0][0];
      expect(where.nextDueDate).toEqual({ lte: expect.any(Date) });
    });

    it('should return 0 balance when nothing is recorded', async () => {
      (getCashBalanceAt as jest.Mock).mockResolvedValueOnce(0);
      (mockPrisma.recurringExpense.findMany as jest.Mock)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);
      (mockPrisma.transaction.count as jest.Mock).mockResolvedValue(0);

      const result = await getRecurringSummary('user-1');

      expect(result.balance).toBe(0);
      expect(result.disposableAmount).toBe(0);
      expect(result.processedThisMonth).toBe(0);
    });
  });

  describe('getUpcomingAlerts', () => {
    it('should return expenses due within 3 days', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([mockRecurring]);

      await getUpcomingAlerts('user-1');

      expect(mockPrisma.recurringExpense.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'user-1',
            isActive: true,
            deletedAt: null,
          }),
        })
      );
    });
  });

  describe('processRecurringExpenses', () => {
    const entitledRecurring = {
      ...mockRecurring,
      user: { plan: 'PRO' as const, planExpiresAt: null },
    };

    it('should skip already processed expenses (idempotency)', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([entitledRecurring]);
      const { create } = lockedDb(entitledRecurring, { id: 'tx-existing' });

      const result = await processRecurringExpenses();

      expect(result.processed).toBe(1);
      expect(result.failed).toBe(0);
      // Should NOT have created a new transaction
      expect(create).not.toHaveBeenCalled();
    });

    it('목록을 읽은 뒤에 건너뛰거나 멈췄으면 잠근 뒤에 읽은 값을 따른다', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-25T03:00:00Z'));
      try {
        const due = { ...entitledRecurring, dayOfMonth: 25, nextDueDate: new Date('2026-12-25T00:00:00Z') };
        (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([due]);
        const skipped = lockedDb({ ...due, nextDueDate: new Date('2027-01-25T00:00:00Z') });
        await processRecurringExpenses();
        expect(skipped.create).not.toHaveBeenCalled();
        expect(skipped.update.mock.calls[0][0].data.nextDueDate).toEqual(new Date('2027-01-25T00:00:00Z'));

        const paused = lockedDb(null);
        await processRecurringExpenses();
        expect(paused.create).not.toHaveBeenCalled();
        expect(paused.update).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it.each([
      ['다른 달로 옮겨 적은 것이면 다시 적지 않는다', null, 0],
      ['지운 것이면 새 번호로 적는다', new Date(), 1],
    ])('같은 번호의 내역이 있을 때: %s', async (_name, deletedAt, times) => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([entitledRecurring]);
      const { create } = lockedDb({ ...entitledRecurring, nextDueDate: new Date(Date.now() - 86_400_000) }, null, { deletedAt });
      await processRecurringExpenses();
      expect(create).toHaveBeenCalledTimes(times);
      if (times) expect(create.mock.calls[0][0].data.id).toBeUndefined();
    });

    it('should return empty result when no expenses due', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([]);

      const result = await processRecurringExpenses();

      expect(result.total).toBe(0);
      expect(result.processed).toBe(0);
      expect(result.failed).toBe(0);
    });

    it('should process only users entitled to RECURRING', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([
        { ...mockRecurring, id: 'free-rec', user: { plan: 'FREE', planExpiresAt: null } },
        {
          ...mockRecurring,
          id: 'expired-pro-rec',
          user: { plan: 'PRO', planExpiresAt: new Date(Date.now() - 1000) },
        },
        { ...mockRecurring, id: 'pro-rec', user: { plan: 'PRO', planExpiresAt: null } },
        { ...mockRecurring, id: 'ultimate-rec', user: { plan: 'ULTIMATE', planExpiresAt: null } },
      ]);
      const { create, update } = lockedDb(mockRecurring, { id: 'tx-existing' });

      const result = await processRecurringExpenses();

      expect(result.total).toBe(2);
      expect(result.processed).toBe(2);
      expect(update).toHaveBeenCalledTimes(2);
      expect(create).not.toHaveBeenCalled();
    });

    it('늦게 돌면 오늘이 아니라 결제일로 기록하고, 결제일이 속한 달로 중복을 가린다', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2027-01-01T03:00:00Z')); // 1월 1일 12:00 KST
      try {
        (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([
          { ...entitledRecurring, dayOfMonth: 30, nextDueDate: new Date('2026-12-30T00:00:00Z') },
        ]);
        const { create, findProcessed } = lockedDb({ ...entitledRecurring, dayOfMonth: 30, nextDueDate: new Date('2026-12-30T00:00:00Z') });

        await processRecurringExpenses();

        // 겹쳐 돌아도 같은 번호라 DB가 두 번째를 막는다
        expect(create.mock.calls[0][0].data.id).toBe(`${mockRecurring.id}-2026-12`);
        // 그날 0시(KST) — 아침 일찍 맞춘 계좌 잔액에서 이미 나간 돈을 또 빼지 않게
        expect(create.mock.calls[0][0].data.date).toEqual(new Date('2026-12-29T15:00:00Z'));
        const { date, createdAt } = findProcessed.mock.calls[0][0].where;
        // 지난달 몫을 이 달 날짜로 옮긴 내역은 이 달 몫으로 세지 않는다
        expect(createdAt.gte).toEqual(new Date('2026-11-30T15:00:00Z'));
        expect(date.gte).toEqual(new Date('2026-11-30T15:00:00Z'));
        expect(date.lte.getTime()).toBeLessThan(new Date('2026-12-31T15:00:00Z').getTime());
      } finally {
        jest.useRealTimers();
      }
    });

    it('하나를 적지 못해도 나머지는 적는다', async () => {
      (mockPrisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([entitledRecurring, { ...entitledRecurring, id: 'rec-2' }]);
      lockedDb(entitledRecurring);
      (mockPrisma.$transaction as jest.Mock).mockRejectedValueOnce(new Error('DB timeout'));

      expect(await processRecurringExpenses()).toMatchObject({ total: 2, processed: 1, failed: 1, errors: [{ id: 'rec-1' }] });
    });
  });
});
