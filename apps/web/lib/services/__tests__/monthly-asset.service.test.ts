import { prisma } from '@/lib/prisma';
import { getCashBalanceAt, getStorageTotalsAt } from '../account.service';
import { getMonthlyAssetReport } from '../monthly-asset.service';
import { buildMonthWindow, formatMonthKey, kstMonthKey } from '@/lib/utils/asset-month';

// 그달에 끊은 연결을 찾는 질의에는 없다고 답한다
const mockLatestDates = async ({ where }: { where: { account?: { connection?: { deletedAt?: unknown } } } }) =>
  where.account?.connection?.deletedAt ? [] : [{ accountId: 'acc-1', _max: { date: new Date('2026-01-31') } }];

jest.mock('@/lib/prisma', () => ({
  prisma: {
    // 저장된 달의 수입·지출·저축(달마다 묶은 합)
    $queryRaw: jest.fn(async () => []),
    transaction: {
      aggregate: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(async () => ({ date: new Date('2020-01-01') })),
      groupBy: jest.fn(),
    },
    savingsGoal: { findMany: jest.fn() },
    account: { count: jest.fn(async () => 0) },
    assetSnapshot: { aggregate: jest.fn() },
    loan: { aggregate: jest.fn() },
    brokerageSnapshot: {
      findMany: jest.fn(),
      // 계좌별 최신 날짜. 어떤 행이 오는지는 각 테스트의 findMany가 정한다
      groupBy: jest.fn((args) => mockLatestDates(args)),
    },
    brokerageAccount: { findMany: jest.fn(async () => []) },
    category: { findMany: jest.fn() },
    budget: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
    monthlyAssetSnapshot: { findMany: jest.fn() },
    recurringExpense: { findMany: jest.fn() },
  },
}));

function storedRow(month: Date, savingsKrw: number) {
  return {
    month,
    totalAssetKrw: savingsKrw,
    cashKrw: 0,
    investmentKrw: 0,
    savingsKrw,
    otherKrw: 0,
    cashRatio: 0,
    investmentRatio: 0,
    savingsRatio: 100,
    otherRatio: 0,
    monthlyIncomeKrw: 0,
    monthlyExpenseKrw: 0,
    monthlySavingsKrw: 0,
    investmentPnlKrw: 0,
    investmentChangeKrw: 0,
    sourceStatus: 'manual',
  };
}

describe('getMonthlyAssetReport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 }, _count: 0 });
    (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.transaction.groupBy as jest.Mock).mockResolvedValue([]);
    (prisma.assetSnapshot.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 } });
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: 0 } });
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.budget.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: null });
    (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([]);
    // /savings 총 저축액과 동일: 목표들의 currentAmount 합
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '목표', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, brokerageAccounts: [] },
    ]);
  });

  it('진행 중인 이번 달은 저장 스냅샷이 있어도 무시하고 실시간 저축액(currentAmount 합)을 쓴다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [prevMonth, currentMonth] = buildMonthWindow(endMonthKey, 2);
    // 이번 달에 옛 값(999)으로 저장된 스냅샷이 남아 있어도 무시되어야 한다
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([
      storedRow(currentMonth, 999),
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 2);

    expect(report.current.month).toBe(formatMonthKey(currentMonth));
    expect(report.current.savingsKrw).toBe(33000);
    expect(report.current.stored).toBe(false);
    void prevMonth;
  });

  it('대출 잔액은 기타 자산·총자산에 섞이지 않고 liabilityKrw로 따로 집계된다', async () => {
    (prisma.assetSnapshot.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 500000 } });
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: 300000 } });
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);

    const report = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 1);

    expect(report.current.otherKrw).toBe(500000);
    expect(report.current.liabilityKrw).toBe(300000);
    // 총자산 = 현금 0 + 저축 33000 + 기타 500000 (대출은 차감하지 않는다)
    expect(report.current.totalAssetKrw).toBe(533000);
  });

  it('완료된 과거 달은 저장된 스냅샷 값을 그대로 freeze 한다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [prevMonth] = buildMonthWindow(endMonthKey, 2);
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([
      storedRow(prevMonth, 5000),
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 2);

    const prev = report.snapshots[0];
    expect(prev.month).toBe(formatMonthKey(prevMonth));
    expect(prev.savingsKrw).toBe(5000);
    expect(prev.stored).toBe(true);
  });

  it('진행 중인 달의 소비는 지난달 같은 날까지와 견주고, 한 달 평균에서 이번 달을 뺀다', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-03T03:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    // 지난달: 3일까지 100,000 · 한 달 전체 3,000,000 / 이번 달: 150,000
    (prisma.transaction.aggregate as jest.Mock).mockImplementation(async ({ where }) => {
      if (where.type !== 'EXPENSE' || where.savingsGoalId !== null || !where.date?.gte) return { _sum: { amount: 0 }, _count: 0 };
      const end = where.date.lte.toISOString();
      if (end === '2026-11-03T14:59:59.999Z') return { _sum: { amount: 100000 } };
      if (end === '2026-12-03T14:59:59.999Z') return { _sum: { amount: 150000 } };
      if (end === '2026-12-31T14:59:59.999Z') return { _sum: { amount: 1050000 } };
      if (end === '2026-11-30T14:59:59.999Z') return { _sum: { amount: 3000000 } };
      return { _sum: { amount: 0 } };
    });
    // 150,000 가운데 3일까지 쓴 것은 150,000, 25일로 미리 적어 둔 900,000은 비교에서 빠진다
    (prisma.transaction.findMany as jest.Mock).mockResolvedValue([
      { id: 't1', date: new Date('2026-12-02T03:00:00Z'), amount: 150000, description: null, category: null },
      { id: 't2', date: new Date('2026-12-25T03:00:00Z'), amount: 900000, description: null, category: null },
    ]);
    try {
      const { report, current } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(current.monthlyExpenseKrw).toBe(1050000);
      expect(report.previousFlow?.expenseKrw).toBe(100000);
      expect(report.flowSoFar.expenseKrw).toBe(150000);
      expect(report.expenseMomPercent).toBe(50);
      expect(report.emergencyMonths).toBe(Number((current.cashKrw / 3000000).toFixed(1)));
    } finally {
      jest.useRealTimers();
    }
  });

  it('소비 카테고리는 상위 3개로 자르지 않고 모두 반환한다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([
      { id: 'cat-food', name: '식비', color: '#ef4444', defaultBudget: 500000 },
      { id: 'cat-traffic', name: '교통', color: '#f59e0b', defaultBudget: 200000 },
      { id: 'cat-life', name: '생활', color: '#10b981', defaultBudget: 300000 },
      { id: 'cat-culture', name: '문화', color: '#6366f1', defaultBudget: 150000 },
    ]);
    (prisma.transaction.groupBy as jest.Mock).mockImplementation(async ({ by }) =>
      by[0] === 'categoryId'
        ? [
            { categoryId: 'cat-food', _sum: { amount: 400000 } },
            { categoryId: 'cat-traffic', _sum: { amount: 120000 } },
            { categoryId: 'cat-life', _sum: { amount: 250000 } },
            { categoryId: 'cat-culture', _sum: { amount: 90000 } },
          ]
        : []
    );

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    expect(report.report.expenseCategories).toHaveLength(4);
    expect(report.report.expenseCategories.map((category) => category.name)).toEqual([
      '식비',
      '생활',
      '교통',
      '문화',
    ]);
  });

  // SavingsGoal에는 월별 이력이 없어 과거 달에 오늘의 currentAmount가 박히던 버그(P0-2).
  // monthEnd 이후의 저축 이체를 되돌려 그 시점 잔액을 역산한다.
  it('과거 달 저축액은 그 달 이후 이체를 되돌려 역산한다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [prevMonth] = buildMonthWindow(endMonthKey, 2);
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]); // 저장 행 없음 → 실시간 계산
    // 이번 달 계산에는 이후 이체가 없고(미래), 지난 달 계산에는 8,000이 잡힌다
    (prisma.transaction.groupBy as jest.Mock).mockImplementation(async ({ where }) =>
      where.savingsGoalId?.not === null && where.date?.gt?.getTime() < Date.now()
        ? [{ savingsGoalId: 'g1', _sum: { amount: 8000 } }]
        : []
    );

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 2);

    expect(report.snapshots[0].month).toBe(formatMonthKey(prevMonth));
    expect(report.snapshots[0].savingsKrw).toBe(25000); // 33,000 − 8,000
    expect(report.current.savingsKrw).toBe(33000); // 이번 달은 currentAmount 그대로
  });

  it('목표를 만들기 전 달에는 처음 적은 저축액을 세지 않고, 만든 달의 변화로 따로 낸다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '새 목표', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, createdAt: new Date(), accountId: null, brokerageAccounts: [] },
    ]);
    // 이번 달에 8,000을 저축했다: 지난달 말 이후 합계에도, 전체 합계에도 잡힌다
    (prisma.transaction.groupBy as jest.Mock).mockImplementation(async ({ where }) => {
      if (where.savingsGoalId?.not !== null) return [];
      if (where.date?.gt?.getTime() > Date.now() || where.date?.lte?.getTime() < Date.now()) return [];
      return [{ savingsGoalId: 'g1', _sum: { amount: 8000 } }];
    });

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 2);

    expect(report.snapshots[0].savingsKrw).toBe(0);
    expect(report.current.savingsKrw).toBe(33000);
    expect(report.report.newGoalKrw).toBe(25000);
  });

  it('이달에 지운 목표는 지난달 자산에 남고, 빠진 돈으로 따로 낸다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    const goal = { id: 'g1', name: '지운 목표', currentAmount: 33000, createdAt: new Date('2020-01-01'), deletedAt: new Date(), accountId: null, brokerageAccounts: [] };
    (prisma.savingsGoal.findMany as jest.Mock).mockImplementation(async ({ where }) => {
      const since = where.OR ? where.OR[1].deletedAt.gt : where.deletedAt?.gte;
      return since && goal.deletedAt >= since ? [goal] : [];
    });

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 2);

    expect(report.snapshots[0].savingsKrw).toBe(33000);
    expect(report.current.savingsKrw).toBe(0);
    expect(report.report.deletedGoalKrw).toBe(-33000);
  });

  it('저장된 달도 수입·지출·저축은 내역에서 다시 더한다', async () => {
    const [prevMonth] = buildMonthWindow(kstMonthKey(new Date()), 2);
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([{ ...storedRow(prevMonth, 5000), monthlyExpenseKrw: 1000000 }]);
    // 마감 뒤에 100,000을 더 적었다
    (prisma.$queryRaw as jest.Mock).mockResolvedValueOnce([{ month: formatMonthKey(prevMonth), income: '0', expense: '1100000', savings: '0' }]);

    const report = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);

    expect(report.snapshots[0]).toMatchObject({ savingsKrw: 5000, monthlyExpenseKrw: 1100000 });
  });

  describe('이달에 등록한 계좌로 옮겨 적은 목표', () => {
    const none = { cash: 0, savings: 0, other: 0, linkedGoals: new Map<string, string>() };
    beforeEach(() => {
      (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
      // 지난달 말에는 없던 계좌다
      (getStorageTotalsAt as jest.Mock).mockImplementation(async (_: string, at: Date) => (at.getTime() < Date.now() ? none : { ...none, linkedGoals: new Map([['g1', 'a1']]) }));
    });
    afterEach(() => (getStorageTotalsAt as jest.Mock).mockResolvedValue(none));

    it('맞춤에서 지난달 몫을 뺀다', async () => {
      const { report } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(report).toMatchObject({ accountAdjustmentKrw: -33000, newGoalKrw: 0 });
    });

    it('그 뒤에 지웠어도 같다 — 서로 지우는 두 줄이 나왔다', async () => {
      const goal = { id: 'g1', name: '적금', currentAmount: 33000, createdAt: new Date('2020-01-01'), deletedAt: new Date(), brokerageAccounts: [] };
      (prisma.savingsGoal.findMany as jest.Mock).mockImplementation(async ({ where }) => {
        const since = where.OR ? where.OR[1].deletedAt.gt : where.deletedAt?.gte;
        return since && goal.deletedAt >= since ? [goal] : [];
      });
      const { report } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(report).toMatchObject({ accountAdjustmentKrw: -33000, deletedGoalKrw: 0 });
    });
  });

  describe('월말을 저장한 뒤에 바뀐 돈', () => {
    const [prevMonth] = buildMonthWindow(kstMonthKey(new Date()), 2);
    // 저장할 때 33,000이던 그달 말이 다시 세면 20,000이다
    const saved = () => (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([storedRow(prevMonth, 33000)]);
    beforeEach(() => {
      (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([]);
      (getCashBalanceAt as jest.Mock).mockResolvedValue(20000);
    });
    afterEach(() => (getCashBalanceAt as jest.Mock).mockResolvedValue(0));

    it('이번 달 증감에는 그 차이가 들어 있고, 저장된 그달의 증감에서는 뺀다', async () => {
      saved();
      expect((await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2)).report).toMatchObject({ lateEntryKrw: -13000, isLateThisMonth: false });
      expect((await getMonthlyAssetReport('user-1', prevMonth, 1)).report).toMatchObject({ lateEntryKrw: 13000, isLateThisMonth: true });
    });

    it('그사이 계좌를 지웠으면 계좌 쪽 변화다', async () => {
      saved();
      (prisma.account.count as jest.Mock).mockResolvedValueOnce(1);
      const { report } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(report).toMatchObject({ lateEntryKrw: 0, accountAdjustmentKrw: -13000 });
    });
  });

  it('연결을 적어 두지 않은 달 뒤에 적금 계좌에 이은 목표 — 넣은 돈이 계좌에서 다시 저축으로 잡혀도 알아본다', async () => {
    const [prevMonth] = buildMonthWindow(kstMonthKey(new Date()), 2);
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([storedRow(prevMonth, 33000)]);
    // 33,000 가운데 8,000은 계좌 잔액을 확인한 뒤에 넣은 돈이다
    (getStorageTotalsAt as jest.Mock).mockImplementation(async (_user: string, _at: Date, linkedThen?: Map<string, string>) => {
      const linkedGoals = linkedThen ?? new Map([['g1', 'a1']]);
      return { cash: 0, savings: linkedGoals.has('g1') ? 8000 : 0, other: 0, linkedGoals };
    });
    const { report } = await getMonthlyAssetReport('user-1', prevMonth, 1);
    expect(report).toMatchObject({ lateEntryKrw: 0, accountAdjustmentKrw: 0 });
    (getStorageTotalsAt as jest.Mock).mockResolvedValue({ cash: 0, savings: 0, other: 0, linkedGoals: new Map() });
  });

  it('앞날로 적어 둔 지출만 있으면 지난달과 견주지 않는다', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-03T03:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    (prisma.transaction.aggregate as jest.Mock).mockImplementation(async ({ where }) => {
      if (where.type !== 'EXPENSE' || where.savingsGoalId !== null || !where.date?.gte) return { _sum: { amount: 0 }, _count: 0 };
      const end = where.date.lte.toISOString();
      if (end === '2026-11-03T14:59:59.999Z') return { _sum: { amount: 100000 } };
      if (end === '2026-12-31T14:59:59.999Z') return { _sum: { amount: 900000 } };
      return { _sum: { amount: 0 } };
    });
    try {
      const { report, current } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(current.monthlyExpenseKrw).toBe(900000);
      expect(report.previousFlow?.expenseKrw).toBe(100000);
      expect(report.expenseMomPercent).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('지난 달 리포트의 저축 목표는 그달 말 잔액이다', async () => {
    const [prevMonth] = buildMonthWindow(kstMonthKey(new Date()), 2);
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.transaction.groupBy as jest.Mock).mockImplementation(async ({ where }) =>
      where.savingsGoalId?.not === null && where.date?.gt ? [{ savingsGoalId: 'g1', _sum: { amount: 8000 } }] : []
    );

    const { report, current } = await getMonthlyAssetReport('user-1', prevMonth, 1);

    expect(current.savingsKrw).toBe(25000);
    expect(report.savingsGoals[0].currentAmount).toBe(25000);
  });

  it('비상금은 온전히 적은 달로만 잰다 — 25일에 시작한 달을 넣으면 두 배로 넉넉해 보인다', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-10T03:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    const byMonthEnd: Record<string, number> = { '2026-10-31': 100000, '2026-11-30': 1000000, '2026-12-31': 50000 };
    (prisma.transaction.aggregate as jest.Mock).mockImplementation(async ({ where }) => ({
      _sum: { amount: where.type === 'EXPENSE' && where.date?.gte ? byMonthEnd[where.date.lte.toISOString().slice(0, 10)] ?? 0 : where.type === 'INCOME' && !where.date?.gte ? 5000000 : 0 },
    }));
    try {
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ date: new Date('2026-10-25T03:00:00Z') });
      const { report, current } = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(report.previousFlow?.expenseKrw).toBe(0);
      expect(report.emergencyMonths).toBe(Number((current.cashKrw / 1000000).toFixed(1)));
      // 온전히 적은 달이 아직 없으면 말하지 않는다
      (prisma.transaction.findFirst as jest.Mock).mockResolvedValueOnce({ date: new Date('2026-11-25T03:00:00Z') });
      byMonthEnd['2026-10-31'] = 0;
      const second = await getMonthlyAssetReport('user-1', kstMonthKey(new Date()), 2);
      expect(second.report.emergencyMonths).toBeNull();
      expect(second.report.previousFlow).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('하루 못 받아온 증권 계좌는 직전 잔고를 이어 쓴다', async () => {
    const row = (accountId: string, date: string, totalEquityKrw: number) => ({
      accountId, date: new Date(date), asOf: new Date(date), cashKrw: 0, positionsValueKrw: 0, totalEquityKrw, positions: [],
      account: { displayName: accountId, nickname: null, savingsGoalId: null, connection: { broker: accountId } },
    });
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      row('KIS', '2026-05-29', 5000000),
      row('TOSS', '2026-06-01', 10000000),
      row('KIS', '2026-06-02', 5100000),
      row('TOSS', '2026-06-02', 10100000),
      row('TOSS', '2026-06-03', 10200000),
    ]);

    const { report } = await getMonthlyAssetReport('user-1', new Date(Date.UTC(2026, 5, 1)), 1);

    const total = (date: string) => report.investment.dailyBalances.filter((b) => b.date === date).reduce((sum, b) => sum + b.totalEquityKrw, 0);
    expect([total('2026-06-01'), total('2026-06-02'), total('2026-06-03')]).toEqual([15000000, 15200000, 15300000]);
    expect(report.investment.dailyBalances.some((b) => b.date < '2026-06-01')).toBe(false);
    // 이 달에 처음 나타난 계좌에 들어 있던 돈은 번 돈이 아니다
    expect(report.investment.connectedKrw).toBe(10000000);
  });

  it('이 달에 끊은 증권 계좌의 돈은 투자로 잃은 돈이 아니다', async () => {
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([{ ...storedRow(new Date(Date.UTC(2026, 4, 1)), 0), investmentKrw: 5000000, totalAssetKrw: 5000000 }]);
    const isDisconnected = ({ where }: { where: { account?: { connection?: { deletedAt?: unknown } } } }) => !!where.account?.connection?.deletedAt;
    (prisma.brokerageSnapshot.groupBy as jest.Mock).mockImplementation(async (args) => (isDisconnected(args) ? [{ accountId: 'gone', _max: { date: new Date('2026-05-29') } }] : []));
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockImplementation(async ({ where }) => (where.OR?.[0]?.accountId === 'gone' ? [{ totalEquityKrw: 5000000 }] : []));

    const { report } = await getMonthlyAssetReport('user-1', new Date(Date.UTC(2026, 5, 1)), 2);

    expect(report.investment.gainKrw).toBe(0);
    expect(report.investment.connectedKrw).toBe(-5000000);
    (prisma.brokerageSnapshot.groupBy as jest.Mock).mockImplementation(mockLatestDates);
  });

  describe('증권 계좌에 연결한 저축 목표', () => {
    type Row = [date: string, equity: number, account?: string];
    /** 증권 계좌에 3,000,000이 있을 때 저장한 달 */
    const saved = (month: number, savingsKrw: number, linkedGoals: object | null) =>
      ({ ...storedRow(new Date(Date.UTC(2026, month - 1, 1)), savingsKrw), investmentKrw: 3000000, totalAssetKrw: savingsKrw + 3000000, linkedGoals });
    /** 5월 말 목표에 3,000,000이 있고, 6월 10일에 500,000을 넣었다. goneAt에 증권 계좌를 끊었다 */
    const june = async (rows: Row[], { goneAt = null as Date | null, stored = [] as object[], createdAt = new Date('2026-01-01') } = {}) => {
      const row = ([date, totalEquityKrw, accountId = 'b1']: Row) => ({
        accountId, date: new Date(date), asOf: new Date(date), cashKrw: 0, positionsValueKrw: 0, totalEquityKrw, positions: [],
        account: { displayName: accountId, nickname: null, savingsGoalId: 'g1', connection: { broker: accountId } },
      });
      const found = rows.map(row);
      const isAfter = (date: Date, { gte, lte, lt }: { gte?: Date; lte?: Date; lt?: Date }) => (!gte || date >= gte) && (!lte || date <= lte) && (!lt || date < lt);
      (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue(stored);
      (prisma.brokerageSnapshot.groupBy as jest.Mock).mockImplementation(async ({ where }) => {
        const { OR, deletedAt } = where.account.connection;
        const isHeld = deletedAt ? goneAt && isAfter(goneAt, deletedAt) : !goneAt || goneAt > OR[1].deletedAt.gt;
        const latest = new Map<string, Date>();
        if (isHeld) found.filter(({ date }) => isAfter(date, where.date)).forEach(({ accountId, date }) => latest.set(accountId, date));
        return [...latest].map(([accountId, date]) => ({ accountId, _max: { date } }));
      });
      (prisma.brokerageSnapshot.findMany as jest.Mock).mockImplementation(async ({ where }) => {
        const matches = (cond: { OR?: never[]; accountId?: string; date: Date & { gte?: Date } }, one: (typeof found)[number]): boolean =>
          cond.OR ? cond.OR.some((sub) => matches(sub, one)) : cond.accountId ? one.accountId === cond.accountId && +one.date === +cond.date : !goneAt && isAfter(one.date, cond.date);
        return found.filter((one) => matches(where, one));
      });
      (prisma.savingsGoal.findMany as jest.Mock).mockImplementation(async ({ where }) => (where.deletedAt ? [] : [
        { id: 'g1', name: '노후', currentAmount: 3500000, targetAmount: 9000000, targetYear: 2030, targetMonth: 1, isPrimary: true, createdAt, brokerageAccounts: [{ id: 'b1' }] },
      ]));
      const depositDay = new Date('2026-06-10T03:00:00Z');
      (prisma.transaction.groupBy as jest.Mock).mockImplementation(async ({ by, where }) =>
        by[0] === 'savingsGoalId' && !(where.date?.gt >= depositDay) && !(where.date?.lte < depositDay) ? [{ savingsGoalId: 'g1', _sum: { amount: 500000 } }] : []
      );
      (prisma.transaction.aggregate as jest.Mock).mockImplementation(async ({ where }) => ({ _sum: { amount: where.savingsGoalId === 'g1' && where.date.lte >= depositDay ? 500000 : 0 } }));
      const { report } = await getMonthlyAssetReport('user-1', new Date(Date.UTC(2026, 5, 1)), 2);
      return { ...report.investment, lateEntryKrw: report.lateEntryKrw, newGoalKrw: report.newGoalKrw };
    };
    afterEach(() => (prisma.brokerageSnapshot.groupBy as jest.Mock).mockImplementation(mockLatestDates));

    it('넣은 저축은 투자로 번 돈이 아니다', async () => {
      const investment = await june([['2026-05-29', 3000000], ['2026-06-20', 3500000]]);
      expect(investment).toMatchObject({ gainKrw: 0, connectedKrw: 0, accounts: [{ savedKrw: 500000 }] });
    });

    it('두 증권사에 연결했으면 잔고가 는 쪽에 넣은 것으로 본다 — 한쪽은 잃고 한쪽은 번 것으로 보였다', async () => {
      const { accounts } = await june([['2026-05-29', 2000000, 'KIS'], ['2026-05-29', 1000000, 'TOSS'], ['2026-06-20', 2010000, 'KIS'], ['2026-06-20', 1500000, 'TOSS']]);
      expect(accounts.map(({ broker, savedKrw }) => [broker, savedKrw])).toEqual([['KIS', 0], ['TOSS', 500000]]);
    });

    it('이 달에 연결하면 저축으로 세던 돈은 빼고, 첫 잔고보다 뒤에 넣은 저축만 투자에서 뺀다', async () => {
      const early = await june([['2026-06-05', 3200000], ['2026-06-20', 3700000]]);
      expect(early).toMatchObject({ gainKrw: 0, connectedKrw: 200000, connectedGoalKrw: 3000000, accounts: [{ savedKrw: 500000 }] });
      const late = await june([['2026-06-20', 3700000]]);
      expect(late).toMatchObject({ gainKrw: 0, connectedKrw: 200000, connectedGoalKrw: 3500000, accounts: [{ savedKrw: 0 }] });
    });

    it('이 달에 만든 목표의 처음 저축액은 번 돈이 아니라 연결한 계좌에 있던 돈이다', async () => {
      const investment = await june([['2026-06-20', 3500000]], { createdAt: new Date('2026-06-03') });
      expect(investment).toMatchObject({ gainKrw: 0, connectedKrw: 3000000, newGoalKrw: 0 });
    });

    it('이 달에 끊으면 다시 저축으로 세는 돈을 더한다', async () => {
      const investment = await june([['2026-05-29', 3100000]], { goneAt: new Date('2026-06-15') });
      expect(investment).toMatchObject({ gainKrw: 0, connectedKrw: -100000, connectedGoalKrw: -3000000 });
    });

    it('지난달을 저장한 뒤 연결하거나 풀어도 뒤늦게 적은 내역이 아니다', async () => {
      const held: Row[] = [['2026-05-29', 3000000], ['2026-06-20', 3500000]];
      const linked = { gainKrw: 0, connectedKrw: -3000000, connectedGoalKrw: 3000000, lateEntryKrw: 0 };
      expect(await june(held, { stored: [saved(5, 3000000, {})] })).toMatchObject(linked);
      // 그때의 연결을 적어 두지 않은 달은 줄어든 저축이 목표에 모인 돈과 꼭 맞을 때만 안다
      expect(await june(held, { stored: [saved(5, 3000000, null)] })).toMatchObject(linked);
      expect(await june(held, { stored: [saved(5, 0, { g1: { brokerage: ['b1'] } })] })).toMatchObject({ gainKrw: 0, connectedKrw: 0, lateEntryKrw: 0 });
    });

    it('연결하기 전에 넣은 저축은 투자로 잃은 돈이 아니다 — 잔고는 그대로다', async () => {
      const investment = await june([['2026-05-29', 3000000], ['2026-06-20', 3000000]], { stored: [saved(5, 3000000, {})] });
      expect(investment).toMatchObject({ gainKrw: 0, connectedKrw: -3500000, accounts: [{ savedKrw: 0 }] });
    });

    it('지난달에 연결돼 있다 풀린 목표에 이 달에 넣은 저축도 번 돈이 아니다. 잔고가 는 만큼만', async () => {
      // 지금은 연결된 증권 계좌가 없다
      const unlinked = async (equity: number) => {
        const stored = [saved(5, 0, { g1: { brokerage: ['b1'] } }), saved(6, 3500000, {})];
        return june([['2026-05-29', 3000000], ['2026-06-20', equity]], { stored });
      };
      expect(await unlinked(3500000)).toMatchObject({ connectedKrw: 3500000, accounts: [{ savedKrw: 500000 }] });
      // 푼 뒤에 다른 데 저축했다
      expect(await unlinked(3000000)).toMatchObject({ connectedKrw: 3000000, accounts: [{ savedKrw: 0 }] });
    });

    it('저장해 둔 달은 그 뒤에 연결을 바꿔도 그대로다', async () => {
      const held: Row[] = [['2026-05-29', 3000000], ['2026-06-20', 3000000]];
      const stored = [saved(5, 3000000, {}), saved(6, 3500000, {})];
      expect(await june(held, { stored })).toMatchObject({ gainKrw: 0, connectedKrw: 0, accounts: [{ savedKrw: 0 }] });
    });
  });

  it('뒤에 끊은 증권 계좌도 그달에는 있던 돈이다', async () => {
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    await getMonthlyAssetReport('user-1', new Date(Date.UTC(2026, 5, 1)), 1);
    const juneEnd = new Date('2026-06-30T14:59:59.999Z');
    const connections = (prisma.brokerageSnapshot.groupBy as jest.Mock).mock.calls.map(([args]) => args.where.account.connection);
    // 월말 잔고와 하루하루의 잔고. 나머지 하나는 그달에 끊은 계좌를 센다
    expect(connections.filter((c) => c.OR)).toEqual([0, 1].map(() => ({ userId: 'user-1', OR: [{ deletedAt: null }, { deletedAt: { gt: juneEnd } }] })));
    expect(connections.filter((c) => c.deletedAt)).toEqual([{ userId: 'user-1', deletedAt: { gte: new Date('2026-05-31T15:00:00.000Z'), lte: juneEnd } }]);
  });

  it('고정비만으로 예산을 넘어도 예산보다의 기준은 예산이다', async () => {
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: 500000 });
    (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([{ amount: 800000, dayOfMonth: 10, createdAt: new Date('2026-01-01') }]);
    const { report } = await getMonthlyAssetReport('user-1', new Date(Date.UTC(2026, 5, 1)), 1);
    expect(report.dailyExpenses[29].budgetPaceKrw).toBe(500000);
  });

  it('소비 예산 페이스는 예정 고정비를 해당 결제일에 반영한다', async () => {
    const endMonthKey = new Date(Date.UTC(2026, 5, 1));
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: 300000 });
    (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([
      { amount: 90000, dayOfMonth: 10, createdAt: new Date('2026-01-01T00:00:00.000Z') },
      { amount: 30000, dayOfMonth: 31, createdAt: new Date('2026-01-01T00:00:00.000Z') },
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    expect(report.report.dailyExpenses[0].budgetPaceKrw).toBe(6000);
    expect(report.report.dailyExpenses[9].budgetPaceKrw).toBe(150000);
    expect(report.report.dailyExpenses[29].budgetPaceKrw).toBe(300000);
  });
});

// 투자 이중계상 제거: 저축 목표 ↔ 증권 계좌 링크
//   연결 목표는 유효 스냅샷(totalEquityKrw>0)이 있을 때만 savingsKrw에서 제외되고,
//   그 평가액은 investmentKrw로 카운트된다. 유효 스냅샷이 없으면 원금(currentAmount) fallback.
describe('investment dedup (savingsGoal ↔ brokerage link)', () => {
  function brokerageSnapshotRow(opts: {
    accountId?: string;
    savingsGoalId?: string | null;
    totalEquityKrw: number;
    date: Date;
  }) {
    const { accountId = 'acc-1', savingsGoalId = null, totalEquityKrw, date } = opts;
    return {
      accountId,
      date,
      asOf: date,
      cashKrw: 0,
      totalEquityKrw,
      positionsValueKrw: totalEquityKrw,
      account: {
        displayName: '연동 계좌',
        savingsGoalId,
        connection: { broker: 'KIS' },
      },
      positions: [],
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.transaction.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 }, _count: 0 });
    (prisma.transaction.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.transaction.groupBy as jest.Mock).mockResolvedValue([]);
    (prisma.assetSnapshot.aggregate as jest.Mock).mockResolvedValue({ _sum: { amount: 0 } });
    (prisma.loan.aggregate as jest.Mock).mockResolvedValue({ _sum: { balance: 0 } });
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.budget.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ defaultExpenseBudget: null });
    (prisma.monthlyAssetSnapshot.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.recurringExpense.findMany as jest.Mock).mockResolvedValue([]);
  });

  it('연결 목표 + 유효 스냅샷: savingsKrw에서 제외, 평가액은 investmentKrw로 1회만 카운트', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [currentMonth] = buildMonthWindow(endMonthKey, 1);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '주식', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, brokerageAccounts: [{ id: 'acc-1' }] },
    ]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      brokerageSnapshotRow({ savingsGoalId: 'g1', totalEquityKrw: 50000, date: currentMonth }),
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    // 이중계상이라면 savings 33000 + investment 50000 = 83000. 제외 후:
    expect(report.current.savingsKrw).toBe(0);
    expect(report.current.investmentKrw).toBe(50000);
    expect(report.current.totalAssetKrw).toBe(50000);
    // 원금/평가액/손익 페어링
    const goal = report.report.savingsGoals[0];
    expect(goal.currentAmount).toBe(33000);
    expect(goal.marketValueKrw).toBe(50000);
    expect(goal.pnlKrw).toBe(17000);
    expect(goal.linkedAccountIds).toEqual(['acc-1']);
  });

  it('연결 목표인데 스냅샷 없음: 원금(currentAmount) fallback — 돈이 사라지지 않는다', async () => {
    const endMonthKey = kstMonthKey(new Date());
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '주식', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, brokerageAccounts: [{ id: 'acc-1' }] },
    ]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([]); // 아직 sync 전

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    expect(report.current.savingsKrw).toBe(33000); // fallback
    expect(report.current.investmentKrw).toBe(0);
    const goal = report.report.savingsGoals[0];
    expect(goal.linkedAccountIds).toEqual(['acc-1']); // 연결은 됨(동기화 중)
    expect(goal.marketValueKrw).toBeNull();
    expect(goal.pnlKrw).toBeNull();
  });

  it('연결 계좌 스냅샷이 0원(실패): 제외 트리거 안 함 — 원금 fallback', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [currentMonth] = buildMonthWindow(endMonthKey, 1);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '주식', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, brokerageAccounts: [{ id: 'acc-1' }] },
    ]);
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      brokerageSnapshotRow({ savingsGoalId: 'g1', totalEquityKrw: 0, date: currentMonth }),
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    expect(report.current.savingsKrw).toBe(33000); // 유효성 기준 미달 → fallback
    expect(report.report.savingsGoals[0].marketValueKrw).toBeNull();
  });

  it('비연결 목표는 변경 후에도 savingsKrw에 그대로 합산된다 (회귀 방지)', async () => {
    const endMonthKey = kstMonthKey(new Date());
    const [currentMonth] = buildMonthWindow(endMonthKey, 1);
    (prisma.savingsGoal.findMany as jest.Mock).mockResolvedValue([
      { id: 'g1', name: '비상금', currentAmount: 33000, targetAmount: 100000, targetYear: 2030, targetMonth: 1, isPrimary: true, brokerageAccounts: [] },
    ]);
    // 다른 사용자/미연결 계좌 스냅샷이 있어도 g1과 무관
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      brokerageSnapshotRow({ accountId: 'acc-x', savingsGoalId: null, totalEquityKrw: 50000, date: currentMonth }),
    ]);

    const report = await getMonthlyAssetReport('user-1', endMonthKey, 1);

    expect(report.current.savingsKrw).toBe(33000);
    expect(report.current.investmentKrw).toBe(50000);
    expect(report.report.savingsGoals[0].marketValueKrw).toBeNull();
    expect(report.report.savingsGoals[0].linkedAccountIds).toEqual([]);
  });
});
