import { NextRequest } from 'next/server';
import { GET } from '../route';
import { prisma } from '@/lib/prisma';
import { getMonthlyFlows, upsertMonthlyAssetSnapshot } from '@/lib/services/monthly-asset.service';
import { listLoans } from '@/lib/services/loan.service';

jest.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn() }, monthlyAssetSnapshot: { findMany: jest.fn() } },
}));
jest.mock('@/lib/services/monthly-asset.service', () => ({ getMonthlyFlows: jest.fn(), upsertMonthlyAssetSnapshot: jest.fn() }));
jest.mock('@/lib/services/loan.service', () => ({ listLoans: jest.fn() }));

const findUser = prisma.user.findUnique as jest.Mock;

function call(sub: string | null, auth?: string) {
  const headers: Record<string, string> = auth ? { authorization: auth } : {};
  return GET(new NextRequest(`http://localhost:3000/api/internal/summary${sub ? `?sub=${sub}` : ''}`, { headers }));
}

describe('GET /api/internal/summary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.INTERNAL_API_TOKEN = 'secret-1';
  });

  it('비밀값이 없거나 틀리면 401 (사용자를 찾지 않는다)', async () => {
    expect((await call('g-1')).status).toBe(401);
    expect((await call('g-1', 'Bearer wrong')).status).toBe(401);
    expect((await call('g-1', 'Bearer secret-1x')).status).toBe(401);
    expect(findUser).not.toHaveBeenCalled();
  });

  it('서버에 비밀값이 설정되지 않았으면 누구도 못 부른다', async () => {
    delete process.env.INTERNAL_API_TOKEN;
    expect((await call('g-1', 'Bearer ')).status).toBe(401);
    expect((await call('g-1', 'Bearer undefined')).status).toBe(401);
  });

  it('Google 연결 계정이 없거나 탈퇴했으면 404', async () => {
    findUser.mockResolvedValueOnce(null);
    expect((await call('g-1', 'Bearer secret-1')).status).toBe(404);
    findUser.mockResolvedValueOnce({ id: 'u1', deletedAt: new Date() });
    expect((await call('g-1', 'Bearer secret-1')).status).toBe(404);
  });

  it('이번 달 자산(저장 안 함) + 끝난 달 평균 수입 + 대출', async () => {
    findUser.mockResolvedValue({ id: 'u1', deletedAt: null });
    (upsertMonthlyAssetSnapshot as jest.Mock).mockResolvedValue({ cashKrw: 100, savingsKrw: 200, investmentKrw: 300, otherKrw: 5 });
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([{ month: new Date('2026-11-01') }, { month: new Date('2026-10-01') }]);
    // 저장된 금액이 아니라 내역에서 다시 더한 값
    (getMonthlyFlows as jest.Mock).mockResolvedValue(new Map([['2026-10', { income: 4_000_000 }], ['2026-11', { income: 5_000_000 }]]));
    (listLoans as jest.Mock).mockResolvedValue([{ name: '전세대출', balance: 1e8, interestRate: 3.5 }]);

    const res = await call('g-1', 'Bearer secret-1');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      cashKrw: 100,
      savingsKrw: 200,
      investmentKrw: 300,
      otherKrw: 5,
      monthlyIncomeKrw: 4_500_000,
      incomeMonths: 2,
      loans: [{ name: '전세대출', balanceKrw: 1e8, interestRatePct: 3.5 }],
    });
    expect(upsertMonthlyAssetSnapshot).toHaveBeenCalledWith('u1', expect.any(Date), 'live', true);
    // 가장 이른 달부터 넘겨야 그 사이가 다 든다
    expect((getMonthlyFlows as jest.Mock).mock.calls[0][1]).toEqual([new Date('2026-10-01'), new Date('2026-11-01')]);
  });
});
