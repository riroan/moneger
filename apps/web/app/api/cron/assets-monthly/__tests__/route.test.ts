import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { upsertMonthlyAssetSnapshot } from '@/lib/services/monthly-asset.service';
import { POST } from '../route';

jest.mock('@/lib/prisma', () => ({ prisma: { user: { findMany: jest.fn() } } }));
jest.mock('@/lib/services/monthly-asset.service', () => ({ upsertMonthlyAssetSnapshot: jest.fn() }));

const run = async (now: string, query = '') => {
  jest.setSystemTime(new Date(now));
  const response = await POST(new NextRequest(`http://localhost/api/cron/assets-monthly${query}`, { method: 'POST', headers: { authorization: 'Bearer s3cret' } }));
  return response.json();
};
const savedMonths = () => (upsertMonthlyAssetSnapshot as jest.Mock).mock.calls.map(([userId, month]) => `${userId} ${month.toISOString().slice(0, 7)}`);

describe('POST /api/cron/assets-monthly', () => {
  beforeAll(() => {
    process.env.CRON_SECRET = 's3cret';
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask', 'setTimeout'] });
  });
  afterAll(() => {
    delete process.env.CRON_SECRET;
    jest.useRealTimers();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    // u2만 11월 기록이 빠져 있다
    (prisma.user.findMany as jest.Mock).mockImplementation(async ({ where }) => (where.monthlyAssetSnapshots ? [{ id: 'u2' }] : [{ id: 'u1' }, { id: 'u2' }]));
  });

  it('말일(KST)에는 모두의 이번 달을 저장한다', async () => {
    // 한국은 12월 31일 23시 50분
    await run('2026-12-31T14:50:00Z');
    expect(savedMonths()).toEqual(['u1 2026-12', 'u2 2026-12']);
  });

  it('말일 실행을 놓쳤으면 다음 실행이 빠진 사람의 지난달만 채운다', async () => {
    // 한국은 1월 1일 0시 10분
    await run('2026-12-31T15:10:00Z');
    expect(savedMonths()).toEqual(['u2 2026-12']);
    const { where } = (prisma.user.findMany as jest.Mock).mock.calls[0][0];
    expect(where).toMatchObject({ deletedAt: null, createdAt: { lte: new Date('2026-12-31T14:59:59.999Z') }, monthlyAssetSnapshots: { none: { month: new Date('2026-12-01') } } });
  });

  it('빠진 기록이 없으면 아무것도 하지 않는다', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([]);
    expect(await run('2026-12-10T14:50:00Z')).toMatchObject({ success: true, skipped: true });
    expect(savedMonths()).toEqual([]);
  });

  it('달을 정해 부르면 그 달을 모두 저장한다', async () => {
    await run('2026-12-10T14:50:00Z', '?month=2026-09');
    expect(savedMonths()).toEqual(['u1 2026-09', 'u2 2026-09']);
  });
});
