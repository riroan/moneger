import { NextRequest } from 'next/server';
import { GET } from '../route';
import * as dailyBalanceService from '@/lib/services/daily-balance.service';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');

// Mock daily-balance service
jest.mock('@/lib/services/daily-balance.service', () => ({
  getRecentDailyBalances: jest.fn(),
  getMonthlyDailyBalances: jest.fn(),
}));

describe('GET /api/daily-balance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
  });

  it('일별 잔액 목록을 성공적으로 반환해야 함', async () => {
    const mockBalances = [
      { id: 'db-1', userId: 'user-1', date: new Date('2024-01-14'), balance: 80000, income: 100000, expense: 20000 },
      { id: 'db-2', userId: 'user-1', date: new Date('2024-01-15'), balance: 100000, income: 50000, expense: 30000 },
    ];

    (dailyBalanceService.getRecentDailyBalances as jest.Mock).mockResolvedValue(mockBalances);

    const url = new URL('http://localhost:3000/api/daily-balance');
    url.searchParams.set('days', '5');

    const request = new NextRequest(url);
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data).toHaveLength(2);
  });

  it('세션이 없으면 401 에러를 반환해야 함', async () => {
    __setMockSessionUserId(null);

    const url = new URL('http://localhost:3000/api/daily-balance');
    url.searchParams.set('days', '5');

    const request = new NextRequest(url);
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toBe('Unauthorized');
  });

  it('데이터베이스 에러 시 500 에러를 반환해야 함', async () => {
    (dailyBalanceService.getRecentDailyBalances as jest.Mock).mockRejectedValue(new Error('Database error'));

    const url = new URL('http://localhost:3000/api/daily-balance');

    const request = new NextRequest(url);
    const response = await GET(request);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('Failed to fetch daily balance');
  });
});
