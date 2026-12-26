import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getMonthRangeKST } from '@/lib/date-utils';
import { parseMonthKey } from '@/lib/utils/asset-month';
import { compareMonths } from '../asset-compare.service';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { groupBy: jest.fn(async () => []) },
    assetSnapshot: { findMany: jest.fn(async () => []) },
    brokerageSnapshot: { groupBy: jest.fn(async () => []) },
  },
}));
jest.mock('../monthly-asset.service', () => ({
  getComparableSnapshot: jest.fn(async () => ({ month: '', totalAssetKrw: 0, cashKrw: 0, investmentKrw: 0, savingsKrw: 0, otherKrw: 0, stored: false })),
  getFlowBetween: jest.fn(async () => ({ income: 0, expense: 0, savings: 0 })),
}));

/** 두 달에서 지출을 센 마지막 시각 */
async function compareOn(now: string, from: string, to: string) {
  jest.useFakeTimers({ now: new Date(now) });
  const outcome = await compareMonths('user-1', parseMonthKey(from), parseMonthKey(to));
  const ends = (prisma.transaction.groupBy as jest.Mock).mock.calls
    .filter(([args]) => args.where.type === 'EXPENSE')
    .map(([args]) => args.where.date.lte);
  if (!outcome.ok) throw new Error('missing');
  return { throughDay: outcome.data.flows.throughDay, ends };
}

describe('compareMonths 진행 중인 달', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.useRealTimers());

  it('두 달 모두 오늘 날짜까지만 센다 — 한 달치와 맞대면 모든 지출이 줄었다고 나온다', async () => {
    expect(await compareOn('2026-06-10T03:00:00Z', '2026-05', '2026-06')).toEqual({
      throughDay: 10,
      ends: [getDayRangeKST(2026, 5, 10).endDate, getDayRangeKST(2026, 6, 10).endDate],
    });
  });

  it('말일에는 앞 달도 끝까지 세므로 며칠까지 셌다고 하지 않는다 — 1월 31일까지 세고 28일까지라고 했다', async () => {
    expect(await compareOn('2026-02-28T03:00:00Z', '2026-01', '2026-02')).toEqual({
      throughDay: null,
      ends: [getMonthRangeKST(2026, 1).endDate, getMonthRangeKST(2026, 2).endDate],
    });
  });

  it('끝난 달끼리는 한 달 전체를 센다', async () => {
    expect(await compareOn('2026-07-10T03:00:00Z', '2026-05', '2026-06')).toEqual({
      throughDay: null,
      ends: [getMonthRangeKST(2026, 5).endDate, getMonthRangeKST(2026, 6).endDate],
    });
  });
});
