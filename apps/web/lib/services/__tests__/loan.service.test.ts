import { prisma } from '@/lib/prisma';
import { extendLoan, getLoanBalanceAt, parseDateOnly } from '../loan.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    loan: { findFirst: jest.fn(), update: jest.fn(), aggregate: jest.fn() },
    loanExtension: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const existing = {
  id: 'loan-1',
  userId: 'user-1',
  balance: 100_000_000,
  interestRate: 3.5,
  maturityDate: new Date('2027-01-31T00:00:00.000Z'),
};

beforeEach(() => {
  jest.clearAllMocks();
  (prisma.loan.findFirst as jest.Mock).mockResolvedValue(existing);
  (prisma.$transaction as jest.Mock).mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops));
  (prisma.loanExtension.create as jest.Mock).mockResolvedValue({ id: 'ext-1' });
  (prisma.loan.update as jest.Mock).mockResolvedValue({ id: 'loan-1' });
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

describe('getLoanBalanceAt', () => {
  it('시작된 대출의 잔액 합을 돌려주고 없으면 0', async () => {
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: 70_000_000 } });
    expect(await getLoanBalanceAt('user-1', new Date())).toBe(70_000_000);
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: null } });
    expect(await getLoanBalanceAt('user-1', new Date())).toBe(0);
  });
});
