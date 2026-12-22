import { prisma } from '@/lib/prisma';
import { compareMonths, listComparableMonths } from '../asset-compare.service';
import { getMonthRangeKST } from '@/lib/date-utils';
import { kstMonthKey, parseMonthKey } from '@/lib/utils/asset-month';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    transaction: { aggregate: jest.fn(), groupBy: jest.fn() },
    category: { findMany: jest.fn() },
    savingsGoal: { findMany: jest.fn() },
    assetSnapshot: { findMany: jest.fn() },
    brokerageSnapshot: {
      findMany: jest.fn(),
      // 계좌별 최신 날짜. 어떤 행이 오는지는 각 테스트의 findMany가 정한다
      groupBy: jest.fn(async () => [{ accountId: 'acc-1', _max: { date: new Date('2026-01-31') } }]),
    },
    monthlyAssetSnapshot: { findUnique: jest.fn(), findMany: jest.fn() },
  },
}));

beforeEach(() => {
  (prisma.transaction.groupBy as jest.Mock).mockResolvedValue([]);
  (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
  (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);
});

const FROM = parseMonthKey('2026-01');
const TO = parseMonthKey('2026-06');

function storedRow(
  month: Date,
  values: { cash: number; investment: number; savings: number; other: number; pnl: number }
) {
  const totalAssetKrw = values.cash + values.investment + values.savings + values.other;
  return {
    month,
    totalAssetKrw,
    cashKrw: values.cash,
    investmentKrw: values.investment,
    savingsKrw: values.savings,
    otherKrw: values.other,
    cashRatio: 0,
    investmentRatio: 0,
    savingsRatio: 0,
    otherRatio: 0,
    monthlyIncomeKrw: 0,
    monthlyExpenseKrw: 0,
    monthlySavingsKrw: 0,
    // 누적 미실현손익. 원인 분해가 이 필드를 쓰면 잔차가 튄다(양끝 스냅샷 차이를 써야 한다).
    investmentPnlKrw: values.pnl,
    investmentChangeKrw: null,
    sourceStatus: 'cron',
  };
}

// 상관관계가 맞는 픽스처:
//   cash(to)    = cash(from) + 수입 − 소비 − 저축이체 = 10,000,000 + 15,000,000 − 9,000,000 − 3,000,000
//   savings(to) = savings(from) + 저축이체            = 2,000,000 + 3,000,000
const FROM_ROW = storedRow(FROM, {
  cash: 10_000_000,
  investment: 5_000_000,
  savings: 2_000_000,
  other: 1_000_000,
  pnl: 1_200_000,
});
const TO_ROW = storedRow(TO, {
  cash: 13_000_000,
  investment: 8_000_000,
  savings: 5_000_000,
  other: 1_500_000,
  pnl: 2_000_000,
});

function mockFlow({ income, expense, savings }: { income: number; expense: number; savings: number }) {
  (prisma.transaction.aggregate as jest.Mock)
    .mockReset()
    .mockResolvedValueOnce({ _sum: { amount: income } })
    .mockResolvedValueOnce({ _sum: { amount: expense } })
    .mockResolvedValueOnce({ _sum: { amount: savings } });
}

function mockStoredMonths() {
  (prisma.monthlyAssetSnapshot.findUnique as jest.Mock).mockImplementation(async ({ where }) => {
    const month = where.userId_month.month as Date;
    if (month.getTime() === FROM.getTime()) return FROM_ROW;
    if (month.getTime() === TO.getTime()) return TO_ROW;
    return null;
  });
}

async function compare() {
  const outcome = await compareMonths('user-1', FROM, TO);
  if (!outcome.ok) throw new Error(`unexpected missing months: ${outcome.missingMonths.join(',')}`);
  return outcome.data;
}

describe('compareMonths', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoredMonths();
    mockFlow({ income: 15_000_000, expense: 9_000_000, savings: 3_000_000 });
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);
  });

  // ★핵심★ 잔차 ≈ 0. 항등식이 아니라 상관관계가 맞는 데이터에서 0이 나오는지를 본다.
  // investmentPnlKrw(누적 손익, 차이 800,000)를 잘못 쓰면 잔차가 2,200,000으로 튀어 실패한다.
  it('상관관계가 맞는 데이터에서 "설명되지 않은 차이"가 0이다', async () => {
    const result = await compare();

    expect(result.totalDeltaKrw).toBe(9_500_000);
    expect(result.breakdown.investmentChangeKrw).toBe(3_000_000);
    expect(result.breakdown.otherAssetChangeKrw).toBe(500_000);
    expect(result.breakdown.recordedNetFlowKrw).toBe(6_000_000);
    expect(result.breakdown.unexplainedKrw).toBe(0);
  });

  it('가계부에 기록되지 않은 현금 변동은 잔차로 드러난다', async () => {
    mockFlow({ income: 14_000_000, expense: 9_000_000, savings: 3_000_000 }); // 수입 100만 누락

    const result = await compare();

    expect(result.breakdown.unexplainedKrw).toBe(1_000_000);
  });

  it('집계 구간은 from 다음 달 1일 ~ to월 말일이다 (from월 거래 중복 계상 방지)', async () => {
    await compare();

    const where = (prisma.transaction.aggregate as jest.Mock).mock.calls[0][0].where;
    expect(where.date.gte).toEqual(getMonthRangeKST(2026, 2).startDate);
    expect(where.date.lte).toEqual(getMonthRangeKST(2026, 6).endDate);

    // from월(1월) 마지막 순간은 제외, from 다음 달(2월) 첫 순간은 포함
    const janLastInstant = getMonthRangeKST(2026, 1).endDate;
    const febFirstInstant = getMonthRangeKST(2026, 2).startDate;
    expect(janLastInstant.getTime()).toBeLessThan(where.date.gte.getTime());
    expect(febFirstInstant.getTime()).toBeGreaterThanOrEqual(where.date.gte.getTime());
    expect(febFirstInstant.getTime()).toBeLessThanOrEqual(where.date.lte.getTime());
  });

  it('버킷별 증감을 부호 그대로 낸다', async () => {
    const result = await compare();

    expect(result.buckets.cash).toEqual({ fromKrw: 10_000_000, toKrw: 13_000_000, deltaKrw: 3_000_000 });
    expect(result.buckets.investment.deltaKrw).toBe(3_000_000);
    expect(result.buckets.savings.deltaKrw).toBe(3_000_000);
    expect(result.buckets.other.deltaKrw).toBe(500_000);
  });

  it('저장 안 된 달은 missingMonths로 거절한다 (즉석 재계산 폴백 금지)', async () => {
    (prisma.monthlyAssetSnapshot.findUnique as jest.Mock).mockResolvedValue(null);

    const outcome = await compareMonths('user-1', FROM, TO);

    expect(outcome).toEqual({ ok: false, missingMonths: ['2026-01', '2026-06'] });
  });
});

// 연도 경계: from이 12월이면 `getMonthRangeKST(year, month + 1)`에 month=13이 넘어간다.
// Date.UTC의 월 롤오버로 2027-01이 나오는데, 이 정확성이 JS Date semantics에 암묵적으로
// 의존하므로 테스트로 고정한다(누가 "13은 이상한데?" 하고 고치다 깨뜨릴 수 있다).
describe('compareMonths 연도 경계', () => {
  const DEC = parseMonthKey('2026-12');
  const MAR = parseMonthKey('2027-03');

  // 두 달 모두 '저장된 과거 달'이어야 한다. 시계를 고정하지 않으면 해당 월에 실시간 계산 경로를 탄다.
  beforeAll(() => jest.useFakeTimers({ now: new Date('2027-06-15T00:00:00Z') }));
  afterAll(() => jest.useRealTimers());

  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.monthlyAssetSnapshot.findUnique as jest.Mock).mockImplementation(async ({ where }) =>
      storedRow(where.userId_month.month as Date, {
        cash: 1_000_000,
        investment: 0,
        savings: 0,
        other: 0,
        pnl: 0,
      })
    );
    mockFlow({ income: 0, expense: 0, savings: 0 });
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);
  });

  it('12월 → 다음 해 3월 비교의 집계 구간은 2027-01-01 ~ 2027-03 말일이다', async () => {
    const outcome = await compareMonths('user-1', DEC, MAR);
    expect(outcome.ok).toBe(true);

    const where = (prisma.transaction.aggregate as jest.Mock).mock.calls[0][0].where;
    expect(where.date.gte).toEqual(getMonthRangeKST(2027, 1).startDate);
    expect(where.date.lte).toEqual(getMonthRangeKST(2027, 3).endDate);

    // from월(2026-12) 마지막 순간은 제외, 2027-01 첫 순간은 포함
    expect(getMonthRangeKST(2026, 12).endDate.getTime()).toBeLessThan(where.date.gte.getTime());
    expect(getMonthRangeKST(2027, 1).startDate.getTime()).toBeGreaterThanOrEqual(
      where.date.gte.getTime()
    );
  });
});

describe('compareMonths 항목 순위', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoredMonths();
    mockFlow({ income: 15_000_000, expense: 9_000_000, savings: 3_000_000 });
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);
  });

  function assetRow(itemId: string, month: Date, amount: number, name: string, deletedAt: Date | null = null) {
    return { assetItemId: itemId, month, amount, assetItem: { name, deletedAt } };
  }

  it('삭제된 항목도 순위에 넣어 순위합 = 기타 버킷합을 유지한다', async () => {
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([
      assetRow('item-1', FROM, 700_000, '금 현물'),
      assetRow('item-1', TO, 900_000, '금 현물'),
      assetRow('item-2', FROM, 300_000, '해지한 적금', new Date('2026-04-01')),
      assetRow('item-2', TO, 600_000, '해지한 적금', new Date('2026-04-01')),
    ]);

    const result = await compare();
    const { otherItems } = result.rankings;

    expect(otherItems.map((row) => row.key)).toEqual(['item-2', 'item-1']); // 증감 절대값 순
    expect(otherItems.find((row) => row.key === 'item-2')).toMatchObject({
      name: '해지한 적금',
      deleted: true,
      deltaKrw: 300_000,
    });
    const rankingSum = otherItems.reduce((sum, row) => sum + row.deltaKrw, 0);
    expect(rankingSum).toBe(result.buckets.other.deltaKrw);
  });

  it('한쪽 달만 기록된 항목은 금액을 포함하되 중립 플래그를 단다', async () => {
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([
      assetRow('item-1', TO, 500_000, '새로 적은 자산'),
    ]);

    const result = await compare();

    expect(result.rankings.otherItems).toEqual([
      {
        key: 'item-1',
        name: '새로 적은 자산',
        fromKrw: null,
        toKrw: 500_000,
        deltaKrw: 500_000,
        deleted: false,
        oneSidedOnly: true,
      },
    ]);
  });
});

describe('compareMonths 계좌 순위', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStoredMonths();
    mockFlow({ income: 15_000_000, expense: 9_000_000, savings: 3_000_000 });
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
  });

  function brokerageRow(accountId: string, totalEquityKrw: number, name: string, deletedAt: Date | null = null) {
    return {
      accountId,
      totalEquityKrw,
      account: { displayName: name, connection: { deletedAt } },
    };
  }

  it('계좌별 최신 스냅샷으로 증감을 내고, 삭제된 연결도 표시해 포함한다', async () => {
    (prisma.brokerageSnapshot.findMany as jest.Mock)
      .mockResolvedValueOnce([
        brokerageRow('acc-1', 4_000_000, 'KIS 계좌'),
        brokerageRow('acc-2', 1_000_000, '해지 계좌', new Date('2026-05-01')),
      ])
      .mockResolvedValueOnce([brokerageRow('acc-1', 8_000_000, 'KIS 계좌')]);

    const result = await compare();
    const { investmentAccounts } = result.rankings;

    expect(investmentAccounts[0]).toMatchObject({ key: 'acc-1', deltaKrw: 4_000_000, oneSidedOnly: false });
    expect(investmentAccounts[1]).toMatchObject({
      key: 'acc-2',
      name: '해지 계좌',
      deleted: true,
      deltaKrw: -1_000_000,
      oneSidedOnly: true,
    });
  });

  it('월말 시점 기준으로 연결 삭제 여부를 본다 (freeze된 총액과 맞추기 위해)', async () => {
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);

    await compare();

    const [fromCall, toCall] = (prisma.brokerageSnapshot.groupBy as jest.Mock).mock.calls;
    expect(fromCall[0].where.account.connection.OR).toEqual([
      { deletedAt: null },
      { deletedAt: { gt: getMonthRangeKST(2026, 1).endDate } },
    ]);
    expect(toCall[0].where.account.connection.OR).toEqual([
      { deletedAt: null },
      { deletedAt: { gt: getMonthRangeKST(2026, 6).endDate } },
    ]);
  });
});

describe('compareMonths 한 달치 흐름 (수입·지출·저축)', () => {
  type Pair = [[string, number][], [string, number][]];

  beforeEach(() => {
    jest.clearAllMocks();
    mockStoredMonths();
    mockFlow({ income: 15_000_000, expense: 9_000_000, savings: 3_000_000 });
    (prisma.assetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([
      { id: 'cat-1', name: '식비' },
      { id: 'cat-2', name: '교통' },
      { id: 'cat-pay', name: '급여' },
    ]);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([{ id: 'goal-1', name: '전세자금' }]);
  });

  // 호출 순서가 아니라 인자로 분기한다. 순서에 기대면 섹션을 하나 추가하는 순간 조용히 어긋난다.
  function mockFlowGroups(groups: { income?: Pair; expense?: Pair; savings?: Pair }) {
    const toGroup = (rows: [string, number][], key: 'categoryId' | 'savingsGoalId') =>
      rows.map(([id, amount]) => ({ [key]: id, _sum: { amount } }));

    (prisma.transaction.groupBy as jest.Mock).mockImplementation(async (args) => {
      const isFrom = args.where.date.gte.getTime() === getMonthRangeKST(2026, 1).startDate.getTime();
      if (args.by[0] === 'savingsGoalId') {
        const pair = groups.savings ?? [[], []];
        return toGroup(isFrom ? pair[0] : pair[1], 'savingsGoalId');
      }
      const pair = (args.where.type === 'INCOME' ? groups.income : groups.expense) ?? [[], []];
      return toGroup(isFrom ? pair[0] : pair[1], 'categoryId');
    });
  }

  it('한쪽 달만 지출이 있으면 반대쪽은 0으로 본다 (자산과 달리 "기록 없음" = 안 썼음)', async () => {
    mockFlowGroups({
      expense: [
        [['cat-1', 500_000]],
        [
          ['cat-1', 800_000],
          ['cat-2', 120_000],
        ],
      ],
    });

    const result = await compare();

    expect(result.flows.expense).toEqual([
      { key: 'cat-1', name: '식비', fromKrw: 500_000, toKrw: 800_000, deltaKrw: 300_000 },
      { key: 'cat-2', name: '교통', fromKrw: 0, toKrw: 120_000, deltaKrw: 120_000 },
    ]);
  });

  // ★ 수입·지출이 한 통에 섞이면 차액 부호가 뒤집혀 읽힌다. type으로 갈라져야 한다.
  it('수입과 지출을 각자 섹션으로 가른다', async () => {
    mockFlowGroups({
      income: [[['cat-pay', 3_000_000]], [['cat-pay', 3_500_000]]],
      expense: [[['cat-1', 500_000]], [['cat-1', 800_000]]],
    });

    const result = await compare();

    expect(result.flows.income).toEqual([
      { key: 'cat-pay', name: '급여', fromKrw: 3_000_000, toKrw: 3_500_000, deltaKrw: 500_000 },
    ]);
    expect(result.flows.expense).toEqual([
      { key: 'cat-1', name: '식비', fromKrw: 500_000, toKrw: 800_000, deltaKrw: 300_000 },
    ]);
  });

  it('저축은 카테고리가 아니라 목표별로 집계한다', async () => {
    mockFlowGroups({ savings: [[['goal-1', 400_000]], [['goal-1', 700_000]]] });

    const result = await compare();

    expect(result.flows.savings).toEqual([
      { key: 'goal-1', name: '전세자금', fromKrw: 400_000, toKrw: 700_000, deltaKrw: 300_000 },
    ]);
  });

  // 자산 분해는 from 다음 달부터 세지만(중복 계상 방지), 흐름 비교는 두 달을 맞대는 값이라
  // from월 자체를 봐야 한다. 여기가 어긋나면 "1월 대비"라 써놓고 2월을 보여주게 된다.
  it('집계 창은 from월 한 달과 to월 한 달이다', async () => {
    mockFlowGroups({});

    await compare();

    const calls = (prisma.transaction.groupBy as jest.Mock).mock.calls.map((call) => call[0]);
    const expenseCalls = calls.filter((args) => args.where.type === 'EXPENSE');
    expect(expenseCalls).toHaveLength(2);
    expect(expenseCalls[0].where.date).toEqual({
      gte: getMonthRangeKST(2026, 1).startDate,
      lte: getMonthRangeKST(2026, 1).endDate,
    });
    expect(expenseCalls[1].where.date).toEqual({
      gte: getMonthRangeKST(2026, 6).startDate,
      lte: getMonthRangeKST(2026, 6).endDate,
    });
    // 저축 이체는 소비가 아니라 자산 이동이라 지출 집계에서 빠져야 한다
    expect(expenseCalls[0].where.savingsGoalId).toBeNull();
  });

  it('삭제된 카테고리·목표의 금액도 빠뜨리지 않는다', async () => {
    mockFlowGroups({
      expense: [[['cat-gone', 200_000]], []],
      savings: [[['goal-gone', 50_000]], []],
    });
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);

    const result = await compare();

    expect(result.flows.expense).toEqual([
      { key: 'cat-gone', name: '삭제된 카테고리', fromKrw: 200_000, toKrw: 0, deltaKrw: -200_000 },
    ]);
    expect(result.flows.savings).toEqual([
      { key: 'goal-gone', name: '삭제된 목표', fromKrw: 50_000, toKrw: 0, deltaKrw: -50_000 },
    ]);
  });
});

describe('listComparableMonths', () => {
  beforeEach(() => jest.clearAllMocks());

  it('저장된 달 + 진행 중인 이번 달을 오름차순으로 준다', async () => {
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([
      { month: FROM },
      { month: TO },
    ]);

    const months = await listComparableMonths('user-1');

    expect(months.slice(0, 2)).toEqual(['2026-01', '2026-06']);
    expect(months.at(-1)).toBe(
      `${kstMonthKey(new Date()).getUTCFullYear()}-${String(kstMonthKey(new Date()).getUTCMonth() + 1).padStart(2, '0')}`
    );
  });
});
