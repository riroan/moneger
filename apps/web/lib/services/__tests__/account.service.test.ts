jest.unmock('@/lib/services/account.service');

import { prisma } from '@/lib/prisma';
import {
  accountBucket,
  createAccount,
  createTransfer,
  deleteTransfer,
  getAccountAdjustmentTotal,
  getCashBalanceAt,
  getLivingOffsetAt,
  getStorageBalanceAt,
  getStorageTotalsAt,
  assertGoalAccountHolds,
  keepGoalAccountPositive,
  linkGoalToAccount,
  recordBalance,
  recordBalances,
  AccountError,
} from '../account.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { aggregate: jest.fn(), findMany: jest.fn() },
    account: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn(), create: jest.fn() },
    accountBalance: { findFirst: jest.fn(), aggregate: jest.fn(), create: jest.fn(), createMany: jest.fn() },
    accountTransfer: { aggregate: jest.fn(), findMany: jest.fn(), create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    savingsGoal: { findFirst: jest.fn(), update: jest.fn() },
    brokerageAccount: { count: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  },
}));

const tx = prisma.transaction.aggregate as jest.Mock;
const transfers = prisma.accountTransfer.aggregate as jest.Mock;
const accountFind = prisma.account.findFirst as jest.Mock;
const balanceFind = prisma.accountBalance.findFirst as jest.Mock;

/** rawCashFlow의 세 집계(수입·지출·저축하기)를 순서대로 돌려준다 */
function raw(income: number, expense: number, savings = 0) {
  tx.mockResolvedValueOnce({ _sum: { amount: income } })
    .mockResolvedValueOnce({ _sum: { amount: expense } })
    .mockResolvedValueOnce({ _sum: { amount: savings } });
}
/** 언제의 잔액을 물어도 들어온 돈과 나간 돈이 같다 */
function moved(incoming: number, outgoing: number) {
  transfers.mockImplementation(async ({ where }) => ({ _sum: { amount: where.toAccountId ? incoming : outgoing } }));
}
function transfer(incoming: number, outgoing: number) {
  transfers.mockResolvedValueOnce({ _sum: { amount: incoming } }).mockResolvedValueOnce({ _sum: { amount: outgoing } });
}

const now = new Date('2026-12-21T03:00:00Z');
const living = { id: 'living', userId: 'u1', isLiving: true, kind: 'CHECKING', deletedAt: null };

/** 다시 확인한 잔액도, 그 뒤에 나간 돈도 없다 */
function reset() {
  jest.resetAllMocks();
  (prisma.$transaction as jest.Mock).mockImplementation((run: (db: typeof prisma) => unknown) => run(prisma));
  (prisma.accountBalance.aggregate as jest.Mock).mockResolvedValue({ _min: { date: null } });
  (prisma.accountTransfer.findMany as jest.Mock).mockResolvedValue([]);
  (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
}

beforeEach(() => {
  reset();
  transfers.mockResolvedValue({ _sum: { amount: 0 } });
});

describe('생활 계좌 잔액 (getLivingOffsetAt / getCashBalanceAt)', () => {
  it('생활 계좌가 없으면 offset 0 — 지금까지처럼 기록만으로 계산', async () => {
    accountFind.mockResolvedValueOnce(null);
    await expect(getLivingOffsetAt('u1', now)).resolves.toBe(0);
  });

  it('지운 생활 계좌에서 적금으로 옮긴 돈은 현금에서 빠진 채로 둔다 — 적금 잔액과 두 번 세지 않게', async () => {
    accountFind.mockResolvedValueOnce(null);
    transfer(50_000, 300_000);
    await expect(getLivingOffsetAt('u1', now)).resolves.toBe(-250_000);
    expect(transfers.mock.calls[1][0].where).toMatchObject({
      fromAccount: { isLiving: true },
      toAccount: { isLiving: false, deletedAt: null },
    });
  });

  it('맞춘 기준점이 있으면: 실제 잔액 − 그때까지 기록 잔액 + 이후 이체', async () => {
    accountFind.mockResolvedValueOnce(living);
    balanceFind.mockResolvedValueOnce({ amount: 1_200_000, date: new Date('2026-12-01T00:00:00Z') });
    raw(5_000_000, 3_700_000); // 기준점까지 기록 잔액 1,300,000
    transfer(0, 200_000); // 이후 적금으로 20만 이체
    await expect(getLivingOffsetAt('u1', now)).resolves.toBe(1_200_000 - 1_300_000 - 200_000);
  });

  it('잔액 = 실제 기준 + 기준 이후 기록 (기준 이전 날짜로 빠뜨린 내역은 두 번 빠지지 않는다)', async () => {
    // 전체 기록 잔액 1,250,000 (기준점 이전 1,300,000 + 이후 −50,000)
    raw(5_100_000, 3_850_000);
    accountFind.mockResolvedValueOnce(living);
    balanceFind.mockResolvedValueOnce({ amount: 1_200_000, date: new Date('2026-12-01T00:00:00Z') });
    raw(5_000_000, 3_700_000);
    transfer(0, 0);
    // 1,200,000(실제) + (1,250,000 − 1,300,000) = 1,150,000
    await expect(getCashBalanceAt('u1', now)).resolves.toBe(1_150_000);
  });

  it('새 생활 계좌를 등록하기 전 시점에는 지운 생활 계좌에서 옮긴 돈도 빠져 있다', async () => {
    accountFind.mockResolvedValueOnce(living);
    balanceFind.mockResolvedValueOnce(null);
    transfer(0, 0); // 새 생활 계좌의 이체
    transfer(0, 300_000); // 지운 생활 계좌 → 적금
    await expect(getLivingOffsetAt('u1', now)).resolves.toBe(-300_000);
    expect(transfers.mock.calls[3][0].where.fromAccount).toEqual({ isLiving: true, deletedAt: { not: null } });
  });

  it('생활 계좌는 있는데 아직 맞춘 적 없으면 이체만 반영', async () => {
    accountFind.mockResolvedValueOnce(living);
    balanceFind.mockResolvedValueOnce(null);
    transfer(100_000, 300_000);
    await expect(getLivingOffsetAt('u1', now)).resolves.toBe(-200_000);
  });
});

describe('보관 계좌 잔액', () => {
  it('확인한 잔액 + 이후 이체 + 연결된 저축 목표 저축하기', async () => {
    balanceFind.mockResolvedValueOnce({ amount: 3_000_000, date: new Date('2026-11-01T00:00:00Z') });
    transfer(500_000, 0);
    tx.mockResolvedValueOnce({ _sum: { amount: 100_000 } });
    await expect(getStorageBalanceAt('acc1', now)).resolves.toBe(3_600_000);
  });

  it('처음 확인한 잔액보다 앞 시점이면 null(없던 계좌)', async () => {
    balanceFind.mockResolvedValueOnce(null);
    await expect(getStorageBalanceAt('acc1', new Date('2025-01-01'))).resolves.toBeNull();
  });

  it('구성비 칸: 입출금·파킹 = 현금, 예금·적금 = 저축, 기타 = 기타', () => {
    expect(accountBucket('CHECKING')).toBe('cash');
    expect(accountBucket('PARKING')).toBe('cash');
    expect(accountBucket('DEPOSIT')).toBe('savings');
    expect(accountBucket('INSTALLMENT')).toBe('savings');
    expect(accountBucket('OTHER')).toBe('other');
  });

  it('저장해 둔 달을 다시 셀 때는 지금의 연결 대신 그때의 목표로 저축을 더한다', async () => {
    (prisma.account.findMany as jest.Mock).mockResolvedValue([{ id: 'a', kind: 'INSTALLMENT', savingsGoals: [{ id: 'g2' }] }]);
    balanceFind.mockResolvedValue({ amount: 0, date: new Date('2026-10-01') });
    tx.mockImplementation(async ({ where }) => ({ _sum: { amount: where.savingsGoal.id?.in.includes('g1') ? 300_000 : 0 } }));
    expect(await getStorageTotalsAt('u1', now, new Map([['g1', 'a']]))).toMatchObject({ savings: 300_000 });
    expect(await getStorageTotalsAt('u1', now)).toMatchObject({ savings: 0 });
  });

  it('getStorageTotalsAt: 칸별 합계와 연결 목표 id(그때 있던 계좌만)', async () => {
    (prisma.account.findMany as jest.Mock).mockResolvedValueOnce([
      { id: 'a', kind: 'INSTALLMENT', savingsGoals: [{ id: 'g1' }] },
      { id: 'b', kind: 'PARKING', savingsGoals: [] },
      { id: 'c', kind: 'DEPOSIT', savingsGoals: [{ id: 'g2' }] },
    ]);
    // a: 확인 잔액 1,000,000 / b: 500,000 / c: 아직 없던 계좌
    balanceFind
      .mockResolvedValueOnce({ amount: 1_000_000, date: new Date('2026-10-01') })
      .mockResolvedValueOnce({ amount: 500_000, date: new Date('2026-10-01') })
      .mockResolvedValueOnce(null);
    transfers.mockResolvedValue({ _sum: { amount: 0 } });
    tx.mockResolvedValue({ _sum: { amount: 0 } });
    const totals = await getStorageTotalsAt('u1', now);
    expect(totals).toMatchObject({ cash: 500_000, savings: 1_000_000, other: 0 });
    expect([...totals.linkedGoals]).toEqual([['g1', 'a']]);
  });
});

describe('getAccountAdjustmentTotal', () => {
  const [start, end] = [new Date('2026-11-30T15:00:00Z'), new Date('2026-12-31T14:59:59.999Z')];
  /** 12월 10일에 잔액을 1,000,000으로 맞춘 달. entries는 그달에 적은 [날짜, 금액] */
  function reconciledMonth(entries: [string, number][]) {
    accountFind.mockResolvedValue(living);
    (prisma.account.findMany as jest.Mock).mockResolvedValue([]);
    balanceFind.mockImplementation(async ({ where }) =>
      where.date.lte >= new Date('2026-12-10T00:00:00Z') ? { amount: 1_000_000, date: new Date('2026-12-10T00:00:00Z') } : null
    );
    tx.mockImplementation(async ({ where }) => {
      if (where.type !== 'INCOME') return { _sum: { amount: 0 } };
      const inRange = entries.filter(([d]) => new Date(d) <= where.date.lte && (!where.date.gt || new Date(d) > where.date.gt));
      return { _sum: { amount: inRange.reduce((sum, [, amount]) => sum + amount, 0) } };
    });
  }

  it('계좌를 쓴 적이 없으면 0', async () => {
    accountFind.mockResolvedValue(null);
    await expect(getAccountAdjustmentTotal('u1', start, end)).resolves.toBe(0);
    expect(tx).not.toHaveBeenCalled();
  });

  it('맞춘 잔액에서 기록한 움직임을 뺀 만큼', async () => {
    reconciledMonth([['2026-12-05T00:00:00Z', 700_000]]);
    await expect(getAccountAdjustmentTotal('u1', start, end)).resolves.toBe(300_000);
  });

  it('맞춘 뒤에 빠뜨린 내역을 앞 날짜로 적으면 맞춤이 그만큼 준다', async () => {
    reconciledMonth([['2026-12-05T00:00:00Z', 700_000], ['2026-12-07T00:00:00Z', 250_000]]);
    await expect(getAccountAdjustmentTotal('u1', start, end)).resolves.toBe(50_000);
  });
});

describe('쓰기', () => {
  it('생활 계좌로 추가하면 그때 Moneger 계산 잔액을 같이 남긴다(첫 맞추기)', async () => {
    (prisma.account.count as jest.Mock).mockResolvedValueOnce(0);
    raw(1_000_000, 400_000); // getCashBalanceAt raw
    accountFind.mockResolvedValue(null); // 생활 계좌 아직 없음
    (prisma.account.create as jest.Mock).mockImplementation(async ({ data }) => data);
    const created = await createAccount('u1', { name: '월급통장', kind: 'CHECKING', isLiving: true, balance: 580_000 }, now);
    expect((created as unknown as { balances: { create: object } }).balances.create).toMatchObject({ amount: 580_000, computedAmount: 600_000 });
  });

  it('생활 계좌는 하나만', async () => {
    (prisma.account.count as jest.Mock).mockResolvedValueOnce(1);
    accountFind.mockResolvedValue(living);
    raw(0, 0);
    await expect(
      createAccount('u1', { name: '두번째', kind: 'CHECKING', isLiving: true, balance: 0 }, now)
    ).rejects.toThrow('생활 계좌는 하나만');
  });

  it('보관 계좌는 음수 잔액 불가, 이름 필수', async () => {
    await expect(createAccount('u1', { name: '적금', kind: 'INSTALLMENT', balance: -1 })).rejects.toBeInstanceOf(AccountError);
    await expect(createAccount('u1', { name: ' ', kind: 'INSTALLMENT', balance: 1 })).rejects.toThrow('이름');
  });

  it('잔액 맞추기: 보정액 = 실제 − Moneger 계산', async () => {
    accountFind.mockResolvedValueOnce(living); // ownedAccount
    raw(1_000_000, 0);
    accountFind.mockResolvedValueOnce(null); // offset: 생활 계좌 조회(단순화)
    (prisma.accountBalance.create as jest.Mock).mockImplementation(async ({ data }) => data);
    const result = await recordBalance('u1', 'living', { amount: 968_000 }, now);
    expect(result).toMatchObject({ amount: 968_000, computedAmount: 1_000_000, adjustment: -32_000 });
  });

  it('이체: 같은 계좌·0원·미래 날짜 막기', async () => {
    await expect(createTransfer('u1', { fromAccountId: 'a', toAccountId: 'a', amount: 1 })).rejects.toThrow('서로 다른');
    await expect(createTransfer('u1', { fromAccountId: 'a', toAccountId: 'b', amount: 0 })).rejects.toThrow('0보다');
    accountFind.mockResolvedValueOnce({ id: 'a', isLiving: true }).mockResolvedValueOnce({ id: 'b' });
    await expect(
      createTransfer('u1', { fromAccountId: 'a', toAccountId: 'b', amount: 1000, date: '2099-01-01' }, undefined, now)
    ).rejects.toThrow('미래 날짜');
  });

  it('이체: 보관 계좌 잔액보다 많이 보낼 수 없다(생활 계좌는 허용)', async () => {
    accountFind.mockResolvedValueOnce({ id: 'park', name: '파킹', isLiving: false }).mockResolvedValueOnce({ id: 'b' });
    balanceFind.mockResolvedValue({ amount: 750_000, date: new Date('2026-12-01') });
    transfers.mockResolvedValue({ _sum: { amount: 0 } });
    tx.mockResolvedValue({ _sum: { amount: 0 } });
    await expect(
      createTransfer('u1', { fromAccountId: 'park', toAccountId: 'b', amount: 5_000_000 }, undefined, now)
    ).rejects.toThrow('파킹 잔액(₩750,000)보다');

    reset();
    accountFind.mockResolvedValueOnce({ id: 'living', isLiving: true }).mockResolvedValueOnce({ id: 'b' });
    (prisma.accountTransfer.create as jest.Mock).mockImplementation(async ({ data }) => data);
    await expect(
      createTransfer('u1', { fromAccountId: 'living', toAccountId: 'b', amount: 5_000_000 }, undefined, now)
    ).resolves.toMatchObject({ amount: 5_000_000 });
  });

  describe('지난 날짜로 적는 보관 계좌 이체', () => {
    /** 12월 1일에 100만 원을 확인했고 10일에 100만 원이 나간 파킹 */
    const send = (date: string, amount: number) => {
      accountFind.mockResolvedValueOnce({ id: 'park', name: '파킹', isLiving: false }).mockResolvedValueOnce({ id: 'b' });
      balanceFind.mockImplementation(async ({ where }) => (where.date.lte >= new Date('2026-12-01') ? { amount: 1_000_000, date: new Date('2026-12-01') } : null));
      transfers.mockImplementation(async ({ where }) => ({ _sum: { amount: where.fromAccountId && where.date.lte >= new Date('2026-12-10') ? 1_000_000 : 0 } }));
      tx.mockResolvedValue({ _sum: { amount: 0 } });
      (prisma.accountTransfer.create as jest.Mock).mockImplementation(async ({ data }) => data);
      return createTransfer('u1', { fromAccountId: 'park', toAccountId: 'b', amount, date }, undefined, new Date('2026-12-20T03:00:00Z'));
    };

    it('그 뒤에 나간 돈까지 치면 모자라는 이체는 막는다', async () => {
      await expect(send('2026-12-05', 500_000)).rejects.toThrow('파킹 잔액(₩0)보다');
    });

    it('잔액을 처음 확인하기 전 날짜는 막지 않는다 — 확인한 잔액에 이미 들어 있다', async () => {
      (prisma.accountBalance.aggregate as jest.Mock).mockResolvedValue({ _min: { date: new Date('2026-12-01') } });
      await expect(send('2026-11-20', 500_000)).resolves.toMatchObject({ amount: 500_000 });
    });
  });

  it('잔액 입력: 빈 값·null은 0원이 아니라 오류', async () => {
    for (const amount of ['', '  ', null, undefined, true]) {
      accountFind.mockResolvedValueOnce(living);
      await expect(recordBalance('u1', 'living', { amount }, now)).rejects.toThrow('금액을 확인');
    }
  });

  describe('여러 계좌 잔액을 한 번에', () => {
    const owned = (...ids: string[]) => {
      accountFind.mockImplementation(async ({ where }) => (ids.includes(where.id) ? { id: where.id, isLiving: false } : null));
      balanceFind.mockResolvedValue(null);
    };
    const createMany = () => prisma.accountBalance.createMany as jest.Mock;

    it('적은 계좌를 모두 그 시각의 잔액으로 남긴다', async () => {
      owned('a', 'b');
      await expect(recordBalances('u1', [{ accountId: 'a', amount: 100 }, { accountId: 'b', amount: 0 }], now)).resolves.toEqual({ count: 2 });
      expect(createMany().mock.calls[0][0].data).toEqual([
        expect.objectContaining({ userId: 'u1', accountId: 'a', amount: 100, date: now }),
        expect.objectContaining({ userId: 'u1', accountId: 'b', amount: 0, date: now }),
      ]);
    });

    it('하나라도 틀리면 아무것도 적지 않는다', async () => {
      owned('a');
      for (const input of [
        undefined,
        [],
        [null],
        [{ accountId: 'a', amount: 1 }, { accountId: 'a', amount: 2 }],
        [{ accountId: 'a', amount: 1 }, { accountId: '남의 것', amount: 1 }],
        [{ accountId: 'a', amount: '' }],
        [{ accountId: 'a', amount: -1 }],
      ]) {
        await expect(recordBalances('u1', input, now)).rejects.toBeInstanceOf(AccountError);
      }
      accountFind.mockResolvedValue({ id: 'a', name: '적금', isLiving: false });
      await expect(recordBalances('u1', [{ accountId: 'a', amount: -1 }], now)).rejects.toThrow('적금 금액은 0 이상이어야 합니다');
      expect(createMany()).not.toHaveBeenCalled();
    });
  });

  it('저축 목표는 생활 계좌에 연결할 수 없다', async () => {
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'g1' });
    accountFind.mockResolvedValueOnce(living);
    await expect(linkGoalToAccount('u1', 'g1', 'living')).rejects.toThrow('생활 계좌에는');
  });

  it('목표를 연결해 계좌 잔액이 달라지면 얼마에서 얼마가 됐는지 알려 준다', async () => {
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'g1', accountId: null });
    accountFind.mockResolvedValueOnce({ id: 'park', isLiving: false });
    (prisma.account.findMany as jest.Mock).mockResolvedValue([{ id: 'park', name: '파킹', savingsGoals: [] }]);
    balanceFind.mockResolvedValue({ amount: 1_000_000, date: new Date('2026-12-01') });
    // 잔액을 확인한 뒤 이 목표에 저축한 20만 원이 연결하는 순간 이 계좌의 돈이 된다
    tx.mockImplementation(async ({ where }) => ({ _sum: { amount: where.savingsGoal.id?.in.includes('g1') ? 200_000 : 0 } }));
    (prisma.savingsGoal.update as jest.Mock).mockResolvedValue({ id: 'g1', accountId: 'park' });
    await expect(linkGoalToAccount('u1', 'g1', 'park')).resolves.toEqual({
      id: 'g1',
      accountId: 'park',
      movedAccounts: [{ name: '파킹', before: 1_000_000, after: 1_200_000 }],
    });
  });

  it('증권 계좌에 연결한 목표는 보관 계좌에 또 연결하지 않는다 — 저축이 두 번 잡힌다', async () => {
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'g1', accountId: null });
    accountFind.mockResolvedValueOnce({ id: 'park', isLiving: false });
    (prisma.brokerageAccount.count as jest.Mock).mockResolvedValueOnce(1);
    await expect(linkGoalToAccount('u1', 'g1', 'park')).rejects.toThrow('증권 계좌에 연결한 목표입니다');
    expect(prisma.savingsGoal.update).not.toHaveBeenCalled();
  });

  it('저축한 돈을 이미 다른 데로 옮겼으면 연결을 풀지 못한다 — 계좌가 마이너스가 된다', async () => {
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValue({ id: 'g1', accountId: 'park' });
    (prisma.account.findMany as jest.Mock).mockResolvedValue([{ id: 'park', name: '적금', savingsGoals: [{ id: 'g1' }] }]);
    balanceFind.mockResolvedValue({ amount: 0, date: new Date('2026-12-01') });
    // 이 계좌의 저축은 모두 g1의 것이라, 풀면 남는 저축이 없다
    tx.mockImplementation(async ({ where }) => ({ _sum: { amount: where.savingsGoal.id ? 0 : 500_000 } }));
    (prisma.accountTransfer.findMany as jest.Mock).mockResolvedValue([{ date: new Date('2026-12-10') }]);
    moved(0, 300_000);
    const refused = () => expect(linkGoalToAccount('u1', 'g1', null)).rejects.toThrow('연결을 바꾸면 적금 잔액이 모자랍니다. 잔액을 먼저 갱신해주세요');
    await refused();
    // 그 뒤에 다른 돈이 들어와 지금은 모자라지 않아도, 옮긴 날부터는 마이너스였다
    transfers.mockImplementation(async ({ where }) => ({ _sum: { amount: where.fromAccountId ? 300_000 : where.date.lte >= now ? 900_000 : 0 } }));
    await refused();
    expect(prisma.savingsGoal.update).not.toHaveBeenCalled();
  });

  it('연결한 계좌에 있는 돈보다 많이 꺼내지 못한다 — 잔액이 마이너스가 되면 갱신도 막혔다', async () => {
    accountFind.mockResolvedValue({ id: 'park', name: '파킹' });
    balanceFind.mockResolvedValue({ amount: 100_000, date: new Date('2026-12-01') });
    tx.mockResolvedValue({ _sum: { amount: 0 } });
    await expect(assertGoalAccountHolds(prisma, 'u1', { accountId: 'park' }, 150_000, now, now)).rejects.toThrow('파킹 잔액(₩100,000)보다 많이 꺼낼 수 없습니다');
    await expect(assertGoalAccountHolds(prisma, 'u1', { accountId: 'park' }, 100_000, now, now)).resolves.toBeUndefined();
    await expect(assertGoalAccountHolds(prisma, 'u1', { accountId: null }, 150_000, now, now)).resolves.toBeUndefined();
  });
});

describe('이체 기록 삭제', () => {
  const parking = { id: 'park', userId: 'u1', name: '파킹', isLiving: false, kind: 'PARKING', deletedAt: null };
  const savings = { id: 'acc1', userId: 'u1', name: '적금', isLiving: false, kind: 'INSTALLMENT', deletedAt: null };
  const record = { id: 't1', userId: 'u1', amount: 500_000, fromAccountId: 'park', toAccountId: 'acc1', date: new Date('2026-12-10T03:00:00Z'), createdAt: new Date('2026-12-10T03:00:00Z') };
  const at = (day: string) => ({ amount: 0, date: new Date(`${day}T00:00:00Z`), createdAt: new Date(`${day}T00:00:00Z`) });
  const before = at('2026-12-01');
  const after = at('2026-12-15');

  /** 계좌와 마지막으로 확인한 잔액을 id로 찾아 준다 */
  function given(accounts: { id: string; isLiving: boolean; deletedAt: Date | null }[], anchors: Record<string, typeof before>) {
    (prisma.accountTransfer.findFirst as jest.Mock).mockResolvedValue({
      ...record,
      fromAccountId: accounts[0].id,
      toAccountId: accounts[1].id,
    });
    accountFind.mockImplementation(async ({ where }) =>
      accounts.find(
        (a) =>
          (where.id === undefined || a.id === where.id) &&
          (where.isLiving === undefined || a.isLiving === where.isLiving) &&
          (where.deletedAt === undefined || a.deletedAt === where.deletedAt)
      ) ?? null
    );
    balanceFind.mockImplementation(async ({ where }) => anchors[where.accountId] ?? null);
    tx.mockResolvedValue({ _sum: { amount: 0 } });
  }
  const expectDeleted = () =>
    expect(prisma.accountTransfer.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { deletedAt: now } });

  it('두 계좌가 함께 되돌아가면 지운다', async () => {
    given([parking, savings], { park: before, acc1: before });
    moved(500_000, 0);
    await deleteTransfer('u1', 't1', now);
    expectDeleted();
  });

  it('받은 계좌에서 이미 옮긴 돈이면 막는다 — 보관 계좌가 마이너스가 된다', async () => {
    given([parking, savings], { park: before, acc1: before });
    moved(500_000, 300_000); // 받은 50만 중 30만을 다시 옮김
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('이미 옮긴 돈이라');
    expect(prisma.accountTransfer.update).not.toHaveBeenCalled();
  });

  it('두 계좌 모두 이체 뒤에 잔액을 확인했으면 잔액에 영향이 없어 지울 수 있다', async () => {
    given([parking, savings], { park: after, acc1: after });
    await deleteTransfer('u1', 't1', now);
    expectDeleted();
  });

  it('한쪽만 이체 뒤에 확인했으면 막는다 — 지우면 총자산이 옮긴 금액만큼 어긋난다', async () => {
    given([parking, savings], { park: before, acc1: after });
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('이체한 뒤에 적금 잔액을 직접 확인해서');
    given([parking, savings], { park: after, acc1: before });
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('이체한 뒤에 파킹 잔액을 직접 확인해서');
    expect(prisma.accountTransfer.update).not.toHaveBeenCalled();
  });

  it('잔액을 확인한 뒤에 지난 날짜로 적은 이체는 지울 수 있다 — 적기 전으로 돌아갈 뿐이다', async () => {
    given([parking, savings], { park: after, acc1: before });
    (prisma.accountTransfer.findFirst as jest.Mock).mockResolvedValue({ ...record, createdAt: new Date('2026-12-20T00:00:00Z') });
    moved(500_000, 0);
    await deleteTransfer('u1', 't1', now);
    expectDeleted();
  });

  it('지운 보관 계좌와의 이체는 남은 계좌만 보고 지운다', async () => {
    given([{ ...parking, deletedAt: new Date() }, savings], { acc1: before });
    moved(500_000, 0);
    await deleteTransfer('u1', 't1', now);
    expectDeleted();
  });

  it('지운 생활 계좌에서 온 이체도 받은 계좌를 확인한 뒤면 막는다', async () => {
    given([{ ...living, name: '월급통장', deletedAt: new Date() } as never, savings], { acc1: after });
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('적금 잔액을 직접 확인해서');
  });

  it('새 생활 계좌 잔액을 확인했으면 지운 생활 계좌에서 온 이체는 막는다 — 받은 쪽만 줄어든다', async () => {
    given([{ ...living, name: '월급통장', deletedAt: new Date() } as never, savings], { acc1: before, living2: after });
    const lookup = (prisma.account.findFirst as jest.Mock).getMockImplementation()!;
    (prisma.account.findFirst as jest.Mock).mockImplementation((args) =>
      args.where.isLiving === true ? Promise.resolve({ ...living, id: 'living2', name: '새 통장' }) : lookup(args)
    );
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('새 통장 잔액을 직접 확인해서');
  });

  it('돌려받고 지운 적금이라도 첫 이체만 지울 수는 없다 — 돌려받은 돈이 두 번 잡힌다', async () => {
    given([parking, { ...savings, deletedAt: new Date() }], { park: before, acc1: before });
    moved(500_000, 500_000);
    await expect(deleteTransfer('u1', 't1', now)).rejects.toThrow('이미 옮긴 돈이라');
  });
});

describe('저축 내역을 고치거나 지울 때 연결한 계좌 (keepGoalAccountPositive)', () => {
  /** 확인한 잔액 0원 뒤로 목표에 넣은 돈이 before → after로 바뀐다. 그 돈 가운데 out만큼은 이미 다른 계좌로 옮겼다 */
  const change = (before: number, after: number, out: number) => {
    let deposits = before;
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValue({ account: { id: 'dep', name: '예금' } });
    balanceFind.mockResolvedValue({ amount: 0, date: new Date('2026-12-01') });
    transfers.mockImplementation(async ({ where }) => ({ _sum: { amount: where.fromAccountId ? out : 0 } }));
    tx.mockImplementation(async () => ({ _sum: { amount: deposits } }));
    return keepGoalAccountPositive(prisma, 'u1', 'g1', [new Date('2026-12-10')], async () => (deposits = after), now);
  };

  it('이미 옮긴 돈을 지우거나 줄여 마이너스가 되면 던진다', async () => {
    await expect(change(100_000, 0, 100_000)).rejects.toThrow('이렇게 바꾸면 예금 잔액이 모자랍니다');
    await expect(change(100_000, 0, 0)).resolves.toBe(0);
  });

  it('그날과 지금은 괜찮아도 그 사이에 마이너스가 되면 던진다', async () => {
    // 11월 20일에 넣고 25일에 옮긴 뒤 12월 10일에 다시 넣었다. 첫 저축을 지우면 11월 말이 마이너스다
    let first = 100_000;
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValue({ account: { id: 'dep', name: '예금' } });
    balanceFind.mockResolvedValue({ amount: 0, date: new Date('2026-11-01') });
    (prisma.accountTransfer.findMany as jest.Mock).mockResolvedValue([{ date: new Date('2026-11-25') }]);
    transfers.mockImplementation(async ({ where }) => ({ _sum: { amount: where.fromAccountId && where.date.lte >= new Date('2026-11-25') ? 100_000 : 0 } }));
    tx.mockImplementation(async ({ where }) => ({ _sum: { amount: first + (where.date.lte >= new Date('2026-12-10') ? 100_000 : 0) } }));
    await expect(keepGoalAccountPositive(prisma, 'u1', 'g1', [new Date('2026-11-20')], async () => (first = 0), now)).rejects.toThrow('예금 잔액이 모자랍니다');
  });

  it('그 뒤에 잔액을 다시 확인했으면 그 사이의 모자람은 막지 않는다 — 이체도 못 지우고 갱신해도 안 풀렸다', async () => {
    // 이자 5만 원을 저축으로 잘못 보태 적었다. 모두 옮긴 뒤 0원으로 확인해 두었다
    (prisma.accountBalance.aggregate as jest.Mock).mockResolvedValue({ _min: { date: new Date('2026-12-20') } });
    (prisma.accountTransfer.findMany as jest.Mock).mockResolvedValue([{ date: new Date('2026-12-15') }]);
    await expect(change(300_000, 250_000, 0)).resolves.toBe(250_000);
    expect(prisma.accountTransfer.findMany).not.toHaveBeenCalled();
  });

  it('이미 마이너스인 계좌를 나아지게 하는 것은 막지 않는다', async () => {
    await expect(change(50_000, 80_000, 100_000)).resolves.toBe(80_000);
  });

  it('계좌에 연결하지 않은 목표면 잔액을 셈하지 않는다', async () => {
    (prisma.savingsGoal.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(keepGoalAccountPositive(prisma, 'u1', 'g1', [now], async () => 'ok', now)).resolves.toBe('ok');
    expect(balanceFind).not.toHaveBeenCalled();
  });
});
