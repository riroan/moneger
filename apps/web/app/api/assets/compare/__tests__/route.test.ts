import { NextRequest } from 'next/server';
import { GET } from '../route';
import { GET as GET_MONTHS } from '../months/route';
import { prisma } from '@/lib/prisma';
import { compareMonths, listComparableMonths } from '@/lib/services/asset-compare.service';
import { __setMockSessionUserId } from '@/lib/session';

jest.mock('@/lib/session');

jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() } },
}));

jest.mock('@/lib/services/asset-compare.service', () => ({
  compareMonths: jest.fn(),
  listComparableMonths: jest.fn(),
}));

const mockUserFindUnique = prisma.user.findUnique as jest.Mock;
const mockCompareMonths = compareMonths as jest.Mock;
const mockListMonths = listComparableMonths as jest.Mock;

function makeRequest(params: Record<string, string> = {}) {
  const url = new URL('http://localhost:3000/api/assets/compare');
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return new NextRequest(url);
}

describe('GET /api/assets/compare', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
    mockUserFindUnique.mockResolvedValue({ plan: 'ULTIMATE', planExpiresAt: null });
    mockCompareMonths.mockResolvedValue({ ok: true, data: { totalDeltaKrw: 100 } });
  });

  it('세션이 없으면 401', async () => {
    __setMockSessionUserId(null);

    const response = await GET(makeRequest({ from: '2026-01', to: '2026-06' }));

    expect(response.status).toBe(401);
    expect(mockCompareMonths).not.toHaveBeenCalled();
  });

  it('ASSETS 권한이 없으면 403', async () => {
    mockUserFindUnique.mockResolvedValue({ plan: 'FREE', planExpiresAt: null });

    const response = await GET(makeRequest({ from: '2026-01', to: '2026-06' }));

    expect(response.status).toBe(403);
    expect(mockCompareMonths).not.toHaveBeenCalled();
  });

  it('형식 오류는 INVALID_MONTH_FORMAT 400', async () => {
    const response = await GET(makeRequest({ from: '2026-1', to: '2026-06' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('INVALID_MONTH_FORMAT');
    expect(mockCompareMonths).not.toHaveBeenCalled();
  });

  it('파라미터가 없으면 INVALID_MONTH_FORMAT 400', async () => {
    const response = await GET(makeRequest());
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('INVALID_MONTH_FORMAT');
  });

  it('같은 달은 SAME_MONTH 400', async () => {
    const response = await GET(makeRequest({ from: '2026-06', to: '2026-06' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.code).toBe('SAME_MONTH');
    expect(mockCompareMonths).not.toHaveBeenCalled();
  });

  it('역순 선택은 자동 스왑한다', async () => {
    const response = await GET(makeRequest({ from: '2026-06', to: '2026-01' }));

    expect(response.status).toBe(200);
    const [, fromMonthKey, toMonthKey] = mockCompareMonths.mock.calls[0];
    expect(fromMonthKey).toEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(toMonthKey).toEqual(new Date(Date.UTC(2026, 5, 1)));
  });

  it('저장 안 된 달은 MONTH_NOT_STORED 400 + missingMonths', async () => {
    mockCompareMonths.mockResolvedValue({ ok: false, missingMonths: ['2026-01'] });

    const response = await GET(makeRequest({ from: '2026-01', to: '2026-06' }));
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.success).toBe(false);
    expect(data.code).toBe('MONTH_NOT_STORED');
    expect(data.missingMonths).toEqual(['2026-01']);
  });

  it('정상 요청은 비교 결과를 반환한다', async () => {
    const response = await GET(makeRequest({ from: '2026-01', to: '2026-06' }));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data).toEqual({ totalDeltaKrw: 100 });
    expect(mockCompareMonths.mock.calls[0][0]).toBe('user-1');
  });
});

describe('GET /api/assets/compare/months', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockSessionUserId('user-1');
    mockUserFindUnique.mockResolvedValue({ plan: 'ULTIMATE', planExpiresAt: null });
    mockListMonths.mockResolvedValue(['2026-01', '2026-06']);
  });

  it('저장된 달 목록을 반환한다', async () => {
    const response = await GET_MONTHS(
      new NextRequest(new URL('http://localhost:3000/api/assets/compare/months'))
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.data.months).toEqual(['2026-01', '2026-06']);
    expect(mockListMonths).toHaveBeenCalledWith('user-1');
  });

  it('세션이 없으면 401', async () => {
    __setMockSessionUserId(null);

    const response = await GET_MONTHS(
      new NextRequest(new URL('http://localhost:3000/api/assets/compare/months'))
    );

    expect(response.status).toBe(401);
    expect(mockListMonths).not.toHaveBeenCalled();
  });
});
