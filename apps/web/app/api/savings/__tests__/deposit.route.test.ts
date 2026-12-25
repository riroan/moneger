import { NextRequest } from 'next/server';
import { POST } from '../[id]/deposit/route';
import { prisma } from '@/lib/prisma';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/user-lock', () => ({ lockUser: jest.fn() }));

jest.mock('@/lib/session');

jest.mock('@/lib/entitlements-server', () => ({
  requireFeature: jest.fn(async () => null),
}));
import * as savingsService from '@/lib/services/savings.service';
import * as dailyBalanceService from '@/lib/services/daily-balance.service';

// Prisma mock
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn(),
  },
}));

// Mock services
jest.mock('@/lib/services/savings.service', () => ({
  findSavingsGoal: jest.fn(),
  depositToSavingsGoal: jest.fn(),
  FUTURE_SAVING: jest.requireActual('@/lib/services/savings.service').FUTURE_SAVING,
}));

jest.mock('@/lib/services/daily-balance.service', () => ({
  updateDailyBalanceInTransaction: jest.fn(),
}));

describe('POST /api/savings/[id]/deposit', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  const mockParams = Promise.resolve({ id: 'savings-1' });

  const mockSavingsGoal = {
    id: 'savings-1',
    name: '여행 자금',
    userId: 'user-1',
    currentAmount: 500000,
    targetAmount: 2000000,
  };

  it('저축 목표에 입금하고 거래 내역을 생성해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(mockSavingsGoal);

    const updatedGoal = { ...mockSavingsGoal, currentAmount: 600000 };
    const mockTransaction = { id: 'tx-1', amount: 100000, type: 'EXPENSE' };

    (prisma.$transaction as jest.Mock).mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
      const tx = {};
      (savingsService.depositToSavingsGoal as jest.Mock).mockResolvedValue({
        updatedGoal,
        transaction: mockTransaction,
      });
      return callback(tx);
    });

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
      }),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data.savingsGoal.currentAmount).toBe(600000);
    expect(data.data.transaction).toBeDefined();
  });

  it('날짜를 고르면 그 날의 저축으로 적고, 없는 날짜는 받지 않는다', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(mockSavingsGoal);
    (savingsService.depositToSavingsGoal as jest.Mock).mockResolvedValue({ updatedGoal: mockSavingsGoal, transaction: { id: 'tx-1' } });
    (prisma.$transaction as jest.Mock).mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({}));
    const send = (date: string) =>
      POST(
        new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', { method: 'POST', body: JSON.stringify({ amount: 1000, date }) }),
        { params: mockParams }
      );

    expect((await send('2024-12-20')).status).toBe(200);
    const day = new Date('2024-12-20T18:00:00+09:00');
    expect((savingsService.depositToSavingsGoal as jest.Mock).mock.calls[0][5]).toEqual(day);
    expect((dailyBalanceService.updateDailyBalanceInTransaction as jest.Mock).mock.calls[0][2]).toEqual(day);

    expect((await send('2024-02-31')).status).toBe(400);
  });

  it('앞날로는 저축하지 못한다 — 목표는 오늘 늘고 잔액은 그날 줄어 같은 돈이 두 번 잡힌다', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(mockSavingsGoal);
    const response = await POST(
      new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', { method: 'POST', body: JSON.stringify({ amount: 1000, date: new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10) }) }),
      { params: mockParams }
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('미래 날짜로는 저축을 기록할 수 없습니다');
    expect(savingsService.depositToSavingsGoal).not.toHaveBeenCalled();
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
      }),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('금액이 0 이하면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 0,
      }),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Amount must be greater than 0');
  });

  it('금액이 없으면 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Amount must be greater than 0');
  });

  it('음수 금액은 400 에러를 반환해야 함', async () => {
    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: -50000,
      }),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Amount must be greater than 0');
  });

  it('존재하지 않는 저축 목표는 404 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(null);

    const request = new NextRequest('http://localhost:3000/api/savings/invalid-id/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
      }),
    });

    const response = await POST(request, { params: Promise.resolve({ id: 'invalid-id' }) });
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toBe('Savings goal not found');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(mockSavingsGoal);
    (prisma.$transaction as jest.Mock).mockRejectedValue(new Error('Database error'));

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
      }),
    });

    const response = await POST(request, { params: mockParams });
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to deposit to savings goal');
  });

  it('트랜잭션 내에서 DailyBalance가 업데이트되어야 함', async () => {
    (savingsService.findSavingsGoal as jest.Mock).mockResolvedValue(mockSavingsGoal);

    (prisma.$transaction as jest.Mock).mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => {
      const tx = {};
      (savingsService.depositToSavingsGoal as jest.Mock).mockResolvedValue({
        updatedGoal: mockSavingsGoal,
        transaction: { id: 'tx-1' },
      });
      return callback(tx);
    });

    const request = new NextRequest('http://localhost:3000/api/savings/savings-1/deposit', {
      method: 'POST',
      body: JSON.stringify({
        amount: 100000,
      }),
    });

    await POST(request, { params: mockParams });

    expect(dailyBalanceService.updateDailyBalanceInTransaction).toHaveBeenCalled();
  });
});
