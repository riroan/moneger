import { prisma } from '@/lib/prisma';
import { extendLoan, getLoanBalanceAt, parseDateOnly, updateLoan } from '../loan.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    loan: { findFirst: jest.fn(), update: jest.fn(), aggregate: jest.fn() },
    loanExtension: { create: jest.fn(), updateMany: jest.fn(), deleteMany: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const existing = {
  id: 'loan-1',
  userId: 'user-1',
  balance: 100_000_000,
  interestRate: 3.5,
  startDate: new Date('2025-01-31T00:00:00.000Z'),
  maturityDate: new Date('2027-01-31T00:00:00.000Z'),
};

beforeEach(() => {
  jest.clearAllMocks();
  (prisma.loan.findFirst as jest.Mock).mockResolvedValue(existing);
  (prisma.$transaction as jest.Mock).mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops));
  (prisma.loanExtension.create as jest.Mock).mockResolvedValue({ id: 'ext-1' });
  (prisma.loan.update as jest.Mock).mockResolvedValue({ id: 'loan-1' });
  (prisma.loanExtension.findMany as jest.Mock).mockResolvedValue([]);
});

describe('parseDateOnly', () => {
  it('형식이 틀리거나 없는 날짜는 거부한다', () => {
    expect(() => parseDateOnly('2027-1-5', 'maturityDate')).toThrow('YYYY-MM-DD');
    expect(() => parseDateOnly('2027-02-30', 'maturityDate')).toThrow('valid date');
    expect(() => parseDateOnly('0202-12-23', 'maturityDate')).toThrow('연도');
    expect(parseDateOnly('2027-02-28', 'maturityDate').toISOString()).toBe('2027-02-28T00:00:00.000Z');
  });
});

describe('extendLoan', () => {
  it('새 만기가 현재 만기 이하면 거부하고 아무것도 쓰지 않는다', async () => {
    await expect(extendLoan('loan-1', 'user-1', { newMaturityDate: '2027-01-31' })).rejects.toThrow('after');
    await expect(extendLoan('loan-1', 'user-1', { newMaturityDate: '2026-12-01' })).rejects.toThrow('after');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('연장하면 이력(이전/새 만기·금리)을 남기고 대출을 갱신한다. 금리를 생략하면 그대로', async () => {
    await extendLoan('loan-1', 'user-1', { newMaturityDate: '2029-01-31', newRate: 4.1 });
    expect(prisma.loanExtension.create).toHaveBeenCalledWith({
      data: {
        loanId: 'loan-1',
        previousMaturityDate: existing.maturityDate,
        newMaturityDate: new Date('2029-01-31T00:00:00.000Z'),
        previousRate: 3.5,
        newRate: 4.1,
      },
    });
    expect((prisma.loan.update as jest.Mock).mock.calls[0][0].data).toMatchObject({
      interestRate: 4.1,
      extensionCount: { increment: 1 },
    });

    await extendLoan('loan-1', 'user-1', { newMaturityDate: '2029-01-31' });
    expect((prisma.loanExtension.create as jest.Mock).mock.calls[1][0].data.newRate).toBe(3.5);
  });

  it('없는 대출이면 not found', async () => {
    (prisma.loan.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(extendLoan('x', 'user-1', { newMaturityDate: '2030-01-01' })).rejects.toThrow('not found');
  });
});

describe('updateLoan', () => {
  it('잘못 적은 만기를 앞당겨 고치고, 그 만기로 남은 연장 이력도 바로잡는다', async () => {
    await updateLoan('loan-1', 'user-1', { maturityDate: '2026-06-30' });
    const next = new Date('2026-06-30T00:00:00.000Z');
    expect((prisma.loan.update as jest.Mock).mock.calls[0][0].data).toEqual({ maturityDate: next });
    expect(prisma.loanExtension.updateMany).toHaveBeenCalledWith({
      where: { loanId: 'loan-1', OR: [{ newMaturityDate: existing.maturityDate }, { newMaturityDate: { gt: next } }] },
      data: { newMaturityDate: next },
    });
  });

  it('연장하기 전 만기로 되돌리면 그 연장은 이력과 횟수에서 뺀다', async () => {
    (prisma.loanExtension.findMany as jest.Mock).mockResolvedValue([{ previousRate: 3.1, newRate: existing.interestRate }]);
    await updateLoan('loan-1', 'user-1', { maturityDate: '2026-01-31' });
    const next = new Date('2026-01-31T00:00:00.000Z');
    expect(prisma.loanExtension.deleteMany).toHaveBeenCalledWith({ where: { loanId: 'loan-1', previousMaturityDate: { gte: next } } });
    expect((prisma.loan.update as jest.Mock).mock.calls[0][0].data).toEqual({ maturityDate: next, interestRate: 3.1, extensionCount: { decrement: 1 } });
  });

  it('되돌리면서 금리도 따로 고쳤으면 고친 금리로 둔다', async () => {
    (prisma.loanExtension.findMany as jest.Mock).mockResolvedValue([{ previousRate: 3.1, newRate: existing.interestRate }]);
    const rateSent = async (interestRate: number) => {
      (prisma.loan.update as jest.Mock).mockClear();
      await updateLoan('loan-1', 'user-1', { maturityDate: '2026-01-31', interestRate });
      return (prisma.loan.update as jest.Mock).mock.calls[0][0].data.interestRate;
    };
    expect(await rateSent(3.9)).toBe(3.9);
    // 창은 바꾼 값만 보낸다. 연장할 때와 같은 금리로 적었어도 지금 적은 금리다
    expect(await rateSent(existing.interestRate)).toBe(existing.interestRate);
    // 연장한 뒤에 따로 고쳐 둔 금리다
    (prisma.loanExtension.findMany as jest.Mock).mockResolvedValue([{ previousRate: 3.1, newRate: 3.1 }]);
    await updateLoan('loan-1', 'user-1', { maturityDate: '2026-01-31' });
    expect((prisma.loan.update as jest.Mock).mock.calls.at(-1)[0].data.interestRate).toBeUndefined();
  });

  it('만기를 그대로 두고 저장하면 이력을 건드리지 않는다', async () => {
    await updateLoan('loan-1', 'user-1', { balance: 5, maturityDate: '2027-01-31' });
    expect(prisma.loanExtension.deleteMany).not.toHaveBeenCalled();
    expect(prisma.loanExtension.updateMany).not.toHaveBeenCalled();
  });

  it('다 갚은 대출은 잔액 0으로 고칠 수 있다', async () => {
    await updateLoan('loan-1', 'user-1', { balance: 0 });
    expect((prisma.loan.update as jest.Mock).mock.calls[0][0].data).toEqual({ balance: 0 });
  });

  it('만기가 시작일보다 늦지 않으면 거부한다', async () => {
    await expect(updateLoan('loan-1', 'user-1', { maturityDate: '2025-01-31' })).rejects.toThrow('after startDate');
    await expect(updateLoan('loan-1', 'user-1', { startDate: '2027-02-01' })).rejects.toThrow('after startDate');
    expect(prisma.loan.update).not.toHaveBeenCalled();
  });
});

describe('getLoanBalanceAt', () => {
  it('시작된 대출의 잔액 합을 돌려주고 없으면 0', async () => {
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: 70_000_000 } });
    expect(await getLoanBalanceAt('user-1', new Date())).toBe(70_000_000);
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: null } });
    expect(await getLoanBalanceAt('user-1', new Date())).toBe(0);
  });
});
