import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getKSTDateParts, getKSTDayEndUTC, getMonthRangeKST, getSameDayInKST } from '@/lib/date-utils';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { accountName } from '@/lib/utils/account-name';
import { amountInBudget, effectiveMonthlyBudget, isInBudget, type EffectiveBudget } from './budget-calculation';
import { getUpcomingFixed } from './recurring.service';
import { getLoanBalanceAt } from './loan.service';
import { getAccountAdjustmentTotal, getCashBalanceAt, getStorageTotalsAt } from './account.service';
import {
  buildMonthWindow,
  formatMonthKey,
  kstMonthEndUTC,
  kstMonthKey,
  parseMonthKey,
  previousMonth,
  ymFromMonthKey,
} from '@/lib/utils/asset-month';
import { latestSnapshotWhere } from './brokerage-latest';
import { filledPercent } from '@/lib/utils/percent';
import { isMonthRecorded, recordedFromDay } from '@/lib/utils/recorded-month';
import { getOldestTransactionDate } from './transaction.service';

const DEFAULT_RANGE = 6;
/** 한 해와 그 앞 해 12월(연간 자산이 견주는 기준) */
const MAX_RANGE = 13;

type DecimalLike = { toString(): string } | null | undefined;

export interface MonthlyAssetSnapshotData {
  month: string;
  totalAssetKrw: number;
  cashKrw: number;
  investmentKrw: number;
  savingsKrw: number;
  otherKrw: number;
  // 대출 잔액 합(Loan). totalAssetKrw에는 포함되지 않는다(순자산 = totalAssetKrw − liabilityKrw).
  liabilityKrw: number;
  cashRatio: number;
  investmentRatio: number;
  savingsRatio: number;
  otherRatio: number;
  monthlyIncomeKrw: number;
  monthlyExpenseKrw: number;
  monthlySavingsKrw: number;
  investmentPnlKrw: number;
  investmentChangeKrw: number | null;
  sourceStatus: string;
  stored: boolean;
}

export interface MonthlyInvestmentPosition {
  accountId: string;
  accountName: string;
  broker: string;
  snapshotDate: string;
  asOf: string;
  symbol: string;
  name: string;
  market: string | null;
  currency: string;
  quantity: number;
  avgCost: number | null;
  lastPrice: number | null;
  marketValue: number;
  marketValueKrw: number;
  unrealizedPnlKrw: number;
  pnlRate: number | null;
  fxRateToKrw: number | null;
}

export interface MonthlyInvestmentAccount {
  accountId: string;
  accountName: string;
  broker: string;
  snapshotDate: string;
  asOf: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
  savingsGoalId: string | null;
}

/** 달의 변동을 재기 시작하는 잔고. 이 달에 처음 연결한 계좌는 첫 잔고부터 잰다 — 들어 있던 돈은 번 돈이 아니다 */
interface OpeningBalance {
  openingKrw: number;
  isNewAccount: boolean;
}
type FirstBalance = OpeningBalance & { date: Date };

export interface MonthlyInvestmentDailyBalance {
  date: string;
  broker: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
}

export interface MonthlySavingsGoalReport {
  id: string;
  name: string;
  icon: string | null;
  currentAmount: number;
  targetAmount: number;
  targetYear: number;
  targetMonth: number;
  isPrimary: boolean;
  progressPercent: number;
  monthlyDepositKrw: number;
  // 증권 계좌 연결(원금 vs 평가액). 연결 계좌 ids, 평가액 = Σ 연결계좌 totalEquityKrw,
  // 손익 = 평가액 − 원금. 연결됐지만 유효 스냅샷이 없으면 marketValueKrw/pnlKrw = null
  // (동기화 중 상태). 미연결이면 linkedAccountIds = [], 둘 다 null.
  linkedAccountIds: string[];
  marketValueKrw: number | null;
  pnlKrw: number | null;
}

export interface MonthlyDailyExpense {
  date: string;
  day: number;
  amount: number;
  cumulativeAmount: number;
  budgetPaceKrw: number | null;
}

export interface MonthlyRecentExpense {
  id: string;
  date: string;
  description: string | null;
  amount: number;
  categoryName: string;
  categoryColor: string | null;
}

export interface MonthlyAssetReport {
  months: string[];
  snapshots: MonthlyAssetSnapshotData[];
  current: MonthlyAssetSnapshotData & {
    previousTotalAssetKrw: number | null;
    totalMomDelta: number | null;
    totalMomPercent: number | null;
  };
  report: {
    expenseBudgetKrw: number;
    /** 예산과 견줄 쓴 돈. 카테고리에만 예산을 정했으면 그 카테고리 것만이라 지출 합계보다 적다 */
    expenseBudgetSpentKrw: number;
    isCategoryBudget: boolean;
    /** 이번 달에 아직 나갈 고정비 중 예산에 드는 것 */
    upcomingFixedKrw: number;
    /** 이번 달에 나갔거나 나갈 고정비 전체. 하루하루 쓰는 돈이 아니라 월말 예상에서 따로 센다 */
    fixedKrw: { paid: number; upcoming: number };
    expenseBudgetUsedPercent: number | null;
    expenseMomPercent: number | null;
    /** 견줄 지난달 값. 진행 중인 달이면 지난달 같은 날까지, 끝난 달이면 한 달 전체. 지난달을 온전히 적지 않았으면 null */
    previousFlow: { incomeKrw: number; expenseKrw: number; savingsKrw: number } | null;
    /** previousFlow와 견줄 이 달 값. 진행 중인 달이면 오늘까지 */
    flowSoFar: { incomeKrw: number; expenseKrw: number; savingsKrw: number };
    /** 저장된 월말 잔고에 들지 못하고 나중에 적은 수입−지출이 이 달의 증감에 준 몫 */
    lateEntryKrw: number;
    /** 뒤늦게 적은 것이 이 달의 내역인지. 저장해 둔 총자산에는 없는 돈이라 지출이면 +로 되돌려 놓는다 */
    isLateThisMonth: boolean;
    /** 이 달에서 적기 시작한 날. 전부터 적어 왔으면 1 */
    recordedFromDay: number;
    savingsRate: number | null;
    /** 이 달 계좌 잔액 맞추기·새 계좌 등록으로 바뀐 자산 */
    accountAdjustmentKrw?: number;
    /** 이 달에 만든 저축 목표에 처음부터 모여 있던 돈 */
    newGoalKrw?: number;
    /** 이달에 지운 저축 목표와 함께 빠진 돈(0 이하) */
    deletedGoalKrw?: number;
    emergencyMonths: number | null;
    dailyExpenses: MonthlyDailyExpense[];
    recentExpenses: MonthlyRecentExpense[];
    expenseCategories: Array<{
      categoryId: string;
      name: string;
      icon: string | null;
      color: string | null;
      amount: number;
      budgetKrw: number | null;
    }>;
    topExpenseCategories?: Array<{
      categoryId: string;
      name: string;
      icon: string | null;
      color: string | null;
      amount: number;
      budgetKrw: number | null;
    }>;
    primarySavingsGoal: {
      id: string;
      name: string;
      currentAmount: number;
      targetAmount: number;
      targetYear: number;
      targetMonth: number;
      isPrimary: boolean;
      progressPercent: number;
      monthlyDepositKrw: number;
    } | null;
    savingsGoals: MonthlySavingsGoalReport[];
    investment: {
      totalKrw: number;
      /** 이 달에 벌거나 잃은 돈 — 연결하거나 끊은 계좌의 돈과, 연결한 목표에 넣은 저축은 뺀다 */
      gainKrw: number | null;
      /** 이 달에 증권 계좌를 연결하거나 끊어서 총자산이 바뀐 몫 */
      connectedKrw: number;
      /** 그 계산에서 뺀, 저축 목표로 세던 돈. 있으면 화면이 그렇게 말한다 */
      connectedGoalKrw: number;
      unrealizedPnlKrw: number;
      snapshotDate: string | null;
      snapshotDateCount: number;
      /** savedKrw: 이 달에 이 계좌로 넣은 저축 */
      accounts: (MonthlyInvestmentAccount & OpeningBalance & { savedKrw: number })[];
      dailyBalances: MonthlyInvestmentDailyBalance[];
      topPosition: {
        symbol: string;
        name: string;
        pnlKrw: number;
        pnlRate: number | null;
      } | null;
      positions: MonthlyInvestmentPosition[];
    };
  };
}

type InvestmentDailyBalanceAccumulator = {
  date: string;
  broker: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
};

function num(value: DecimalLike): number {
  const n = Number(value?.toString() ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function roundWon(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

function ratio(value: number, total: number): number {
  if (total <= 0) return 0;
  return Number(((value / total) * 100).toFixed(1));
}

function percentDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function kstDateKey(date: Date): string {
  const parts = getKSTDateParts(date);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

// 저축 목표별 monthEnd 시점 잔액. 합칠 때(computeSnapshot)는, 증권 계좌에 연결되어 투자 평가액(investmentKrw)으로
// 이미 카운트되는 목표(excludedGoalIds)는 원금을 제외해 이중계상을 막는다.
// 연결됐지만 유효 스냅샷이 없는 목표는 excludedGoalIds에 없으므로 원금 fallback으로 합산된다.
//
// SavingsGoal에는 월별 이력이 없고 currentAmount(현재값)만 있다. 그래서 과거 달은
// monthEnd 이후의 저축 이체를 되돌려 역산한다:
//   savings(M) = currentAmount − Σ(savingsGoalId 있는 거래 중 date > M월 말일)
// 이번 달은 monthEnd가 미래라 뺄 거래가 없어 자동으로 currentAmount 그대로다.
// 목표를 만들기 전 달은 그때까지의 저축 이체만 센다. 만들 때 적은 '현재 저축액'까지 거슬러 세면 가계부를 쓰기 전 달에도
// 그 돈이 있던 것이 되고(계좌는 등록한 날부터 센다), 그 무렵 저장해 둔 월말 기록과도 어긋난다.
//
// 한계: 거래로 남지 않은 변동은 되돌릴 수 없다. currentAmount를 사후에 수동 편집했다면
// 그 편집분이 과거 달에도 소급 반영되어 역산이 어긋난다(거래 이력이 진실의 원천일 때만 정확).
async function getSavingsBalancesAt(userId: string, monthEnd: Date): Promise<{ goalId: string; balance: number }[]> {
  const [goals, laterDeposits] = await Promise.all([
    prisma.savingsGoal.findMany({
      // 그 뒤에 지운 목표도 그때는 있던 돈이다 — 빼면 목표 하나를 지울 때 지난 한 해의 자산이 함께 줄었다
      where: { userId, OR: [{ deletedAt: null }, { deletedAt: { gt: monthEnd } }] },
      select: { id: true, currentAmount: true, createdAt: true },
    }),
    // rawCashFlow와 같은 기준(type 무관, savingsGoalId 있는 거래 전부)이라 잔차 항등식이 유지된다.
    prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: { userId, deletedAt: null, savingsGoalId: { not: null }, date: { gt: monthEnd } },
      _sum: { amount: true },
    }),
  ]);

  const laterByGoal = new Map(laterDeposits.map((row) => [row.savingsGoalId, row._sum.amount ?? 0]));
  const unborn = new Set(goals.filter((goal) => goal.createdAt > monthEnd).map((goal) => goal.id));
  const deposits = unborn.size > 0 ? await depositsByGoal(userId, { lte: monthEnd }) : new Map<string, number>();
  return goals.map((goal) => ({
    goalId: goal.id,
    balance: unborn.has(goal.id) ? deposits.get(goal.id) ?? 0 : goal.currentAmount - (laterByGoal.get(goal.id) ?? 0),
  }));
}

async function depositsByGoal(userId: string, date?: { lte: Date }): Promise<Map<string | null, number>> {
  const rows = await prisma.transaction.groupBy({
    by: ['savingsGoalId'],
    where: { userId, deletedAt: null, savingsGoalId: { not: null }, ...(date && { date }) },
    _sum: { amount: true },
  });
  return new Map(rows.map((row) => [row.savingsGoalId, row._sum.amount ?? 0]));
}

// 연결된 저축 목표별 증권 평가액 집계.
//
//   BrokerageAccount.savingsGoalId ──┐ (1목표 ↔ N계좌)
//                                    ▼
//   goalId ──> { marketValueKrw = Σ 연결계좌 totalEquityKrw(>0), accountIds }
//
// 유효 스냅샷(totalEquityKrw > 0)이 있는 연결 계좌만 합산한다. 맵의 key(goalId)는
// savingsKrw 총합에서 제외해야 한다(평가액이 대신 카운트). 유효 스냅샷이 없으면 맵에
// 없음 → 그 목표는 원금(currentAmount)으로 fallback되어 돈이 사라지지 않는다.
function linkedGoalValuations(
  accounts: MonthlyInvestmentAccount[]
): Map<string, { marketValueKrw: number; accountIds: string[] }> {
  const byGoal = new Map<string, { marketValueKrw: number; accountIds: string[] }>();
  for (const account of accounts) {
    if (!account.savingsGoalId) continue;
    if (account.totalEquityKrw <= 0) continue; // 유효성: 0원/실패 스냅샷은 제외 트리거 안 함
    const entry = byGoal.get(account.savingsGoalId) ?? { marketValueKrw: 0, accountIds: [] };
    entry.marketValueKrw += account.totalEquityKrw;
    entry.accountIds.push(account.accountId);
    byGoal.set(account.savingsGoalId, entry);
  }
  return byGoal;
}

async function getOtherAssetsAt(userId: string, monthKey: Date): Promise<number> {
  const result = await prisma.assetSnapshot.aggregate({
    where: { userId, month: monthKey },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

// 그 뒤에 끊은 증권 계좌도 그때는 있던 돈이다(저축 목표·월 비교와 같은 기준). 빼면 저장해 둔 총자산에는 있는 돈이
// 보유 종목과 평가금액에서만 사라진다
const heldAt = (userId: string, at: Date) => ({ connection: { userId, OR: [{ deletedAt: null }, { deletedAt: { gt: at } }] } });

async function getInvestmentAt(userId: string, monthEnd: Date) {
  const latestWhere = await latestSnapshotWhere({
    date: { lte: monthEnd },
    account: heldAt(userId, monthEnd),
  });
  const rows = latestWhere === null ? [] : await prisma.brokerageSnapshot.findMany({
    where: latestWhere,
    orderBy: { accountId: 'asc' },
    select: {
      accountId: true,
      date: true,
      asOf: true,
      cashKrw: true,
      totalEquityKrw: true,
      positionsValueKrw: true,
      account: {
        select: {
          displayName: true,
          nickname: true,
          savingsGoalId: true,
          connection: {
            select: {
              broker: true,
            },
          },
        },
      },
      positions: {
        select: {
          symbol: true,
          name: true,
          market: true,
          currency: true,
          quantity: true,
          avgCost: true,
          lastPrice: true,
          marketValue: true,
          marketValueKrw: true,
          unrealizedPnl: true,
          fxRateToKrw: true,
        },
      },
    },
  });

  let totalKrw = 0;
  let unrealizedPnlKrw = 0;
  let topPosition: {
    symbol: string;
    name: string;
    pnlKrw: number;
    pnlRate: number | null;
  } | null = null;
  const positions: MonthlyInvestmentPosition[] = [];
  const accounts: MonthlyInvestmentAccount[] = [];
  const snapshotDates = new Set<string>();
  let snapshotDate: string | null = null;

  for (const row of rows) {
    const rowSnapshotDate = dateKey(row.date);
    snapshotDates.add(rowSnapshotDate);
    if (!snapshotDate || rowSnapshotDate > snapshotDate) snapshotDate = rowSnapshotDate;
    const accountTotalKrw = num(row.totalEquityKrw);
    totalKrw += accountTotalKrw;
    accounts.push({
      accountId: row.accountId,
      accountName: accountName(row.account),
      broker: row.account.connection.broker,
      snapshotDate: rowSnapshotDate,
      asOf: row.asOf.toISOString(),
      cashKrw: roundWon(num(row.cashKrw)),
      positionsValueKrw: roundWon(num(row.positionsValueKrw)),
      totalEquityKrw: roundWon(accountTotalKrw),
      savingsGoalId: row.account.savingsGoalId,
    });
    for (const position of row.positions) {
      const pnl = num(position.unrealizedPnl);
      const marketValue = num(position.marketValueKrw);
      const costBasis = marketValue - pnl;
      const pnlRate = costBasis > 0 ? pnl / costBasis : null;
      unrealizedPnlKrw += pnl;
      positions.push({
        accountId: row.accountId,
        accountName: accountName(row.account),
        broker: row.account.connection.broker,
        snapshotDate: rowSnapshotDate,
        asOf: row.asOf.toISOString(),
        symbol: position.symbol,
        name: position.name,
        market: position.market,
        currency: position.currency,
        quantity: num(position.quantity),
        avgCost: position.avgCost == null ? null : num(position.avgCost),
        lastPrice: position.lastPrice == null ? null : num(position.lastPrice),
        marketValue: num(position.marketValue),
        marketValueKrw: roundWon(marketValue),
        unrealizedPnlKrw: roundWon(pnl),
        pnlRate,
        fxRateToKrw: position.fxRateToKrw == null ? null : num(position.fxRateToKrw),
      });
      if (!topPosition || pnl > topPosition.pnlKrw) {
        topPosition = {
          symbol: position.symbol,
          name: position.name,
          pnlKrw: roundWon(pnl),
          pnlRate,
        };
      }
    }
  }

  return {
    totalKrw: roundWon(totalKrw),
    unrealizedPnlKrw: roundWon(unrealizedPnlKrw),
    snapshotDate,
    snapshotDateCount: snapshotDates.size,
    accounts: accounts.sort((a, b) => b.totalEquityKrw - a.totalEquityKrw),
    topPosition,
    positions: positions.sort((a, b) => b.marketValueKrw - a.marketValueKrw),
  };
}

async function getInvestmentDailyBalances(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<{ dailyBalances: MonthlyInvestmentDailyBalance[]; openings: Map<string, FirstBalance> }> {
  const account = heldAt(userId, endDate);
  // 달이 시작할 때의 잔고. 월초에 못 받아온 계좌가 있으면 여기서부터 잇는다
  const openingWhere = await latestSnapshotWhere({ date: { lt: startDate }, account });
  const inMonth = { date: { gte: startDate, lte: endDate }, account };
  const rows = await prisma.brokerageSnapshot.findMany({
    where: openingWhere ? { OR: [openingWhere, inMonth] } : inMonth,
    orderBy: [{ date: 'asc' }, { accountId: 'asc' }],
    select: {
      accountId: true,
      date: true,
      cashKrw: true,
      totalEquityKrw: true,
      positionsValueKrw: true,
      account: {
        select: {
          connection: {
            select: {
              broker: true,
            },
          },
        },
      },
    },
  });

  const openings = new Map<string, FirstBalance>();
  for (const row of rows) {
    if (!openings.has(row.accountId)) openings.set(row.accountId, { openingKrw: roundWon(num(row.totalEquityKrw)), isNewAccount: row.date >= startDate, date: row.date });
  }

  const byDateAndBroker = new Map<string, InvestmentDailyBalanceAccumulator>();
  // 하루 못 받아온 계좌는 직전 잔고 그대로다. 빼고 더하면 그날 그 계좌의 돈이 사라진 것으로 보인다
  const latest = new Map<string, (typeof rows)[number]>();
  const byDay = new Map<string, typeof rows>();
  for (const row of rows) {
    latest.set(row.accountId, row);
    if (row.date >= startDate) byDay.set(dateKey(row.date), [...latest.values()]);
  }
  for (const [date, row] of [...byDay].flatMap(([day, held]) => held.map((r) => [day, r] as const))) {
    const broker = row.account.connection.broker;
    const key = `${date}:${broker}`;
    const current = byDateAndBroker.get(key) ?? {
      date,
      broker,
      cashKrw: 0,
      positionsValueKrw: 0,
      totalEquityKrw: 0,
    };
    current.cashKrw += num(row.cashKrw);
    current.positionsValueKrw += num(row.positionsValueKrw);
    current.totalEquityKrw += num(row.totalEquityKrw);
    byDateAndBroker.set(key, current);
  }

  const dailyBalances = Array.from(byDateAndBroker.values())
    .map((row) => ({
      ...row,
      cashKrw: roundWon(row.cashKrw),
      positionsValueKrw: roundWon(row.positionsValueKrw),
      totalEquityKrw: roundWon(row.totalEquityKrw),
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.broker.localeCompare(b.broker));
  return { dailyBalances, openings };
}

/**
 * 증권 계좌에 연결한 목표의 돈은 계좌 잔고로 센다. 그래서 두 가지를 투자 변동에서 가려낸다:
 *   savedKrw   — 이 달에 넣은 저축. 현금에서 계좌로 자리를 옮긴 돈이지 번 돈이 아니다
 *   countedKrw — 이 달에 계좌를 연결한(끊은) 목표로 세던 돈. 이제 계좌 쪽(목표 쪽)에서 세므로 새로 생긴 돈이 아니다
 *   recountedKrw — 전부터 있던 계좌를 이 달에 연결한 목표의 돈. 언제 연결했는지는 적어 두지 않아, 지난달을 저장한 뒤
 *                  줄어든 저축(previousSavingsKrw)이 그 목표에 모인 돈과 꼭 맞으면 연결한 것으로 본다
 */
async function getLinkedGoalMoves(
  userId: string,
  startDate: Date,
  endDate: Date,
  accounts: MonthlyInvestmentAccount[],
  openings: Map<string, FirstBalance>,
  depositByGoal: Map<string, number>,
  previousSavingsKrw: number
) {
  const beforeStart = new Date(startDate.getTime() - 1);
  const now = linkedGoalValuations(accounts);
  const gone = await prisma.brokerageAccount.findMany({
    where: { savingsGoalId: { not: null }, connection: { userId, deletedAt: { gte: startDate, lte: endDate } } },
    select: { savingsGoalId: true, snapshots: { where: { date: { lt: startDate }, totalEquityKrw: { gt: 0 } }, take: 1, select: { id: true } } },
  });
  const goneGoals = new Set(gone.filter((row) => row.snapshots.length > 0 && !now.has(row.savingsGoalId!)).map((row) => row.savingsGoalId!));

  const savedByAccount = new Map<string, number>();
  let savedKrw = 0;
  let countedKrw = 0;
  let recountedKrw = 0;
  const sumOf = (rows: { goalId: string; balance: number }[], goalId: string) => roundWon(rows.find((row) => row.goalId === goalId)?.balance ?? 0);
  for (const [goalId, { accountIds }] of now) {
    const held = accountIds.map((id) => openings.get(id)).filter((opening) => opening !== undefined);
    let saved = depositByGoal.get(goalId) ?? 0;
    if (!held.some((opening) => !opening.isNewAccount && opening.openingKrw > 0)) {
      // 처음 받아온 날까지 모인 돈은 그 계좌의 첫 잔고에 들어 있다
      const since = held.reduce<Date>((first, { date }) => (date < first ? date : first), endDate);
      const [then, before] = [getSavingsBalancesAt(userId, getKSTDayEndUTC(since)), getSavingsBalancesAt(userId, beforeStart)];
      const counted = sumOf(await then, goalId);
      saved -= counted - sumOf(await before, goalId);
      countedKrw += counted;
    } else if (previousSavingsKrw < 0 && recountedKrw === 0) {
      const counted = sumOf(await getSavingsBalancesAt(userId, beforeStart), goalId);
      if (counted === -previousSavingsKrw) recountedKrw = counted;
    }
    savedKrw += saved;
    if (saved !== 0) savedByAccount.set(accountIds[0], saved);
  }
  if (goneGoals.size > 0) {
    const before = await getSavingsBalancesAt(userId, beforeStart);
    for (const goalId of goneGoals) countedKrw -= sumOf(before, goalId);
  }
  return { savedKrw, countedKrw, recountedKrw, savedByAccount };
}

/** 이 달에 끊은 증권 계좌의 마지막 잔고. 지난달에는 있던 돈이라, 빼지 않으면 그만큼 잃은 달로 보인다 */
async function getDisconnectedInvestment(userId: string, startDate: Date, endDate: Date): Promise<number> {
  const where = await latestSnapshotWhere({
    date: { lt: startDate },
    account: { connection: { userId, deletedAt: { gte: startDate, lte: endDate } } },
  });
  const rows = where === null ? [] : await prisma.brokerageSnapshot.findMany({ where, select: { totalEquityKrw: true } });
  return roundWon(rows.reduce((sum, row) => sum + num(row.totalEquityKrw), 0));
}

// 임의 구간 [startDate, endDate]의 거래 집계. 한 달(getMonthlyFlow)과 여러 달 구간(월 비교)이 함께 쓴다.
export async function getFlowBetween(userId: string, startDate: Date, endDate: Date) {
  const [incomeAgg, expenseAgg, savingsAgg] = await Promise.all([
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'INCOME' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        type: 'EXPENSE',
        savingsGoalId: null,
      },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, savingsGoalId: { not: null } },
      _sum: { amount: true },
    }),
  ]);

  return {
    income: incomeAgg._sum.amount ?? 0,
    expense: expenseAgg._sum.amount ?? 0,
    savings: savingsAgg._sum.amount ?? 0,
  };
}

/** 여러 달의 수입·지출·저축을 한 번에. 나누는 기준은 getFlowBetween과 같다. 내역이 없는 달은 빠진다 */
export async function getMonthlyFlows(userId: string, monthKeys: Date[]) {
  const first = ymFromMonthKey(monthKeys[0]);
  const last = ymFromMonthKey(monthKeys[monthKeys.length - 1]);
  const { startDate } = getMonthRangeKST(first.year, first.month);
  const { endDate } = getMonthRangeKST(last.year, last.month);
  const rows = await prisma.$queryRaw<{ month: string; income: unknown; expense: unknown; savings: unknown }[]>`
    SELECT
      DATE_FORMAT(DATE_ADD(date, INTERVAL 9 HOUR), '%Y-%m') AS month,
      SUM(CASE WHEN type = 'INCOME' THEN amount ELSE 0 END) AS income,
      SUM(CASE WHEN type = 'EXPENSE' AND savingsGoalId IS NULL THEN amount ELSE 0 END) AS expense,
      SUM(CASE WHEN savingsGoalId IS NOT NULL THEN amount ELSE 0 END) AS savings
    FROM \`Transaction\`
    WHERE userId = ${userId} AND deletedAt IS NULL AND date BETWEEN ${startDate} AND ${endDate}
    GROUP BY month
  `;
  return new Map(rows.map((row) => [row.month, { income: Number(row.income), expense: Number(row.expense), savings: Number(row.savings) }]));
}

async function getMonthlyFlow(userId: string, monthKey: Date) {
  const { year, month } = ymFromMonthKey(monthKey);
  const { startDate, endDate } = getMonthRangeKST(year, month);
  return { ...(await getFlowBetween(userId, startDate, endDate)), startDate, endDate };
}

interface ExpenseOnDay {
  /** 1~31 */
  day: number;
  categoryId: string | null;
  amount: number;
}

async function getDailyExpenses(userId: string, startDate: Date, endDate: Date): Promise<(ExpenseOnDay & { isFixed: boolean })[]> {
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      date: { gte: startDate, lte: endDate },
      type: 'EXPENSE',
      savingsGoalId: null,
    },
    select: { date: true, amount: true, categoryId: true, recurringExpenseId: true },
  });
  return rows.map((row) => ({ day: getKSTDateParts(row.date).day, categoryId: row.categoryId, amount: row.amount, isFixed: row.recurringExpenseId !== null }));
}

async function getFixedExpenses(userId: string, year: number, month: number): Promise<ExpenseOnDay[]> {
  const days = new Date(year, month, 0).getDate();
  const monthEnd = kstMonthEndUTC(year, month);
  const rows = await prisma.recurringExpense.findMany({
    where: {
      userId,
      deletedAt: null,
      isActive: true,
      type: 'EXPENSE',
      createdAt: { lte: monthEnd },
    },
    select: {
      amount: true,
      categoryId: true,
      dayOfMonth: true,
      createdAt: true,
    },
  });

  return rows.flatMap((row) => {
    const day = Math.min(Math.max(row.dayOfMonth, 1), days);
    const created = getKSTDateParts(row.createdAt);
    if (created.year === year && created.month === month && created.day > day) return [];
    return [{ day, categoryId: row.categoryId, amount: row.amount }];
  });
}

/** 날마다 쓴 돈의 누적과, 예산대로라면 그날까지 썼을 돈 */
function buildDailyExpenses(
  year: number,
  month: number,
  expenses: ExpenseOnDay[],
  fixedExpenses: ExpenseOnDay[],
  budget: EffectiveBudget
): MonthlyDailyExpense[] {
  const days = new Date(year, month, 0).getDate();
  const sumOn = (rows: ExpenseOnDay[], day: number) => rows.reduce((sum, row) => (row.day === day ? sum + row.amount : sum), 0);
  const fixed = fixedExpenses.filter((row) => isInBudget(budget, row.categoryId));
  // 예산을 정하지 않은 카테고리에서 쓴 돈은 빠르지도 느리지도 않다 — 쓴 만큼 기준선도 같이 오른다
  const outside = expenses.filter((row) => !isInBudget(budget, row.categoryId));
  const variableBudget = Math.max(budget.amount - fixed.reduce((sum, row) => sum + row.amount, 0), 0);
  let cumulativeAmount = 0;
  let fixedCumulativeAmount = 0;
  let outsideCumulativeAmount = 0;
  return Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const amount = roundWon(sumOn(expenses, day));
    cumulativeAmount += amount;
    fixedCumulativeAmount += sumOn(fixed, day);
    outsideCumulativeAmount += sumOn(outside, day);
    // 고정비만으로 예산을 넘어도 '예산보다'의 기준은 예산이다
    const pace = Math.min(fixedCumulativeAmount + (variableBudget / days) * day, budget.amount);
    return {
      date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      day,
      amount,
      cumulativeAmount: roundWon(cumulativeAmount),
      budgetPaceKrw: budget.amount > 0 ? roundWon(pace + outsideCumulativeAmount) : null,
    };
  });
}

async function computeSnapshot(
  userId: string,
  monthKey: Date,
  investmentChangeKrw: number | null = null,
  sourceStatus = 'computed',
  /** 부르는 쪽도 같은 달 투자 내역이 필요하면 한 번만 읽어 나눠 쓴다 */
  sharedInvestment?: ReturnType<typeof getInvestmentAt>
): Promise<MonthlyAssetSnapshotData> {
  const { year, month } = ymFromMonthKey(monthKey);
  const monthEnd = kstMonthEndUTC(year, month);
  const [cash, other, liability, investment, flow, storage, savingsBalances] = await Promise.all([
    // 메인 대시보드의 "잔액"과 동일: 월말까지 누적 수입 − 소비 − 저축 이체 + 생활 계좌 맞춤
    getCashBalanceAt(userId, monthEnd),
    getOtherAssetsAt(userId, monthKey),
    getLoanBalanceAt(userId, monthEnd),
    sharedInvestment ?? getInvestmentAt(userId, monthEnd),
    getMonthlyFlow(userId, monthKey),
    getStorageTotalsAt(userId, monthEnd),
    getSavingsBalancesAt(userId, monthEnd),
  ]);
  // 투자 평가액·보관 계좌 잔액으로 카운트되는 연결 목표는 savings 총합에서 제외(이중계상 방지).
  const excludedGoalIds = new Set([...linkedGoalValuations(investment.accounts).keys(), ...storage.linkedGoalIds]);
  const savings = savingsBalances.reduce((sum, goal) => (excludedGoalIds.has(goal.goalId) ? sum : sum + goal.balance), 0);

  // 보관 계좌: 입출금·파킹은 현금, 예금·적금은 저축, 기타는 기타 칸
  const cashKrw = roundWon(cash + storage.cash);
  const savingsKrw = roundWon(savings + storage.savings);
  const otherKrw = roundWon(other + storage.other);
  const liabilityKrw = roundWon(liability);
  const investmentKrw = roundWon(investment.totalKrw);
  const totalAssetKrw = cashKrw + investmentKrw + savingsKrw + otherKrw;

  return {
    month: formatMonthKey(monthKey),
    totalAssetKrw,
    cashKrw,
    investmentKrw,
    savingsKrw,
    otherKrw,
    liabilityKrw,
    cashRatio: ratio(cashKrw, totalAssetKrw),
    investmentRatio: ratio(investmentKrw, totalAssetKrw),
    savingsRatio: ratio(savingsKrw, totalAssetKrw),
    otherRatio: ratio(otherKrw, totalAssetKrw),
    monthlyIncomeKrw: roundWon(flow.income),
    monthlyExpenseKrw: roundWon(flow.expense),
    monthlySavingsKrw: roundWon(flow.savings),
    investmentPnlKrw: roundWon(investment.unrealizedPnlKrw),
    investmentChangeKrw,
    sourceStatus,
    stored: false,
  };
}

function snapshotFromRow(row: {
  month: Date;
  totalAssetKrw: number;
  cashKrw: number;
  investmentKrw: number;
  savingsKrw: number;
  otherKrw: number;
  liabilityKrw: number;
  cashRatio: number;
  investmentRatio: number;
  savingsRatio: number;
  otherRatio: number;
  monthlyIncomeKrw: number;
  monthlyExpenseKrw: number;
  monthlySavingsKrw: number;
  investmentPnlKrw: number;
  investmentChangeKrw: number | null;
  sourceStatus: string;
}): MonthlyAssetSnapshotData {
  return {
    month: formatMonthKey(row.month),
    totalAssetKrw: roundWon(row.totalAssetKrw),
    cashKrw: roundWon(row.cashKrw),
    investmentKrw: roundWon(row.investmentKrw),
    savingsKrw: roundWon(row.savingsKrw),
    otherKrw: roundWon(row.otherKrw),
    liabilityKrw: roundWon(row.liabilityKrw),
    cashRatio: row.cashRatio,
    investmentRatio: row.investmentRatio,
    savingsRatio: row.savingsRatio,
    otherRatio: row.otherRatio,
    monthlyIncomeKrw: roundWon(row.monthlyIncomeKrw),
    monthlyExpenseKrw: roundWon(row.monthlyExpenseKrw),
    monthlySavingsKrw: roundWon(row.monthlySavingsKrw),
    investmentPnlKrw: roundWon(row.investmentPnlKrw),
    investmentChangeKrw: row.investmentChangeKrw == null ? null : roundWon(row.investmentChangeKrw),
    sourceStatus: row.sourceStatus,
    stored: true,
  };
}

// dryRun이면 저장할 값을 계산만 해서 그대로 돌려준다(stored: false). 계산 경로가 실제 저장과
// 완전히 같아야 미리보기가 의미 있으므로 upsert 직전에서만 갈라진다.
export async function upsertMonthlyAssetSnapshot(
  userId: string,
  monthKey: Date,
  sourceStatus = 'manual',
  dryRun = false
): Promise<MonthlyAssetSnapshotData> {
  const prevMonthKey = previousMonth(monthKey);
  const prevYm = ymFromMonthKey(prevMonthKey);
  const currentYm = ymFromMonthKey(monthKey);
  const [prevInvestment, currentInvestment] = await Promise.all([
    getInvestmentAt(userId, kstMonthEndUTC(prevYm.year, prevYm.month)),
    getInvestmentAt(userId, kstMonthEndUTC(currentYm.year, currentYm.month)),
  ]);
  const investmentChangeKrw = currentInvestment.totalKrw - prevInvestment.totalKrw;
  const computed = await computeSnapshot(userId, monthKey, investmentChangeKrw, sourceStatus);
  if (dryRun) return computed;

  const row = await prisma.monthlyAssetSnapshot.upsert({
    where: { userId_month: { userId, month: monthKey } },
    update: {
      totalAssetKrw: computed.totalAssetKrw,
      cashKrw: computed.cashKrw,
      investmentKrw: computed.investmentKrw,
      savingsKrw: computed.savingsKrw,
      otherKrw: computed.otherKrw,
      liabilityKrw: computed.liabilityKrw,
      cashRatio: computed.cashRatio,
      investmentRatio: computed.investmentRatio,
      savingsRatio: computed.savingsRatio,
      otherRatio: computed.otherRatio,
      monthlyIncomeKrw: computed.monthlyIncomeKrw,
      monthlyExpenseKrw: computed.monthlyExpenseKrw,
      monthlySavingsKrw: computed.monthlySavingsKrw,
      investmentPnlKrw: computed.investmentPnlKrw,
      investmentChangeKrw: computed.investmentChangeKrw,
      sourceStatus,
    },
    create: {
      userId,
      month: monthKey,
      totalAssetKrw: computed.totalAssetKrw,
      cashKrw: computed.cashKrw,
      investmentKrw: computed.investmentKrw,
      savingsKrw: computed.savingsKrw,
      otherKrw: computed.otherKrw,
      liabilityKrw: computed.liabilityKrw,
      cashRatio: computed.cashRatio,
      investmentRatio: computed.investmentRatio,
      savingsRatio: computed.savingsRatio,
      otherRatio: computed.otherRatio,
      monthlyIncomeKrw: computed.monthlyIncomeKrw,
      monthlyExpenseKrw: computed.monthlyExpenseKrw,
      monthlySavingsKrw: computed.monthlySavingsKrw,
      investmentPnlKrw: computed.investmentPnlKrw,
      investmentChangeKrw: computed.investmentChangeKrw,
      sourceStatus,
    },
  });

  return snapshotFromRow(row);
}

// 월 비교용 단건 조회. 진행 중인 이번 달은 리포트와 같은 규칙으로 실시간 계산하고,
// 완료된 과거 달은 저장된 행만 쓴다. 저장 안 된 과거 달은 null — 즉석 재계산으로 폴백하면
// '기록된 사실'이 아니라 오늘 규칙으로 만든 추정치가 되어 조회할 때마다 값이 달라진다.
export async function getComparableSnapshot(
  userId: string,
  monthKey: Date
): Promise<MonthlyAssetSnapshotData | null> {
  if (formatMonthKey(monthKey) === formatMonthKey(kstMonthKey(new Date()))) {
    return computeSnapshot(userId, monthKey);
  }
  const row = await prisma.monthlyAssetSnapshot.findUnique({
    where: { userId_month: { userId, month: monthKey } },
  });
  return row ? snapshotFromRow(row) : null;
}

/** 월별 스냅샷(오래된 순). 저장된 달은 그대로, 이번 달과 저장 안 된 달은 계산한다 */
async function loadSnapshots(
  userId: string,
  monthKeys: Date[],
  endInvestment?: ReturnType<typeof getInvestmentAt>
): Promise<MonthlyAssetSnapshotData[]> {
  const [storedRows, flows] = await Promise.all([
    prisma.monthlyAssetSnapshot.findMany({ where: { userId, month: { in: monthKeys } } }),
    getMonthlyFlows(userId, monthKeys),
  ]);
  // 월말 잔고는 그날의 기록이지만 수입·지출·저축은 내역의 합이다. 저장된 값을 쓰면 나중에 적거나 고친 내역이 빠져
  // 같은 화면의 카테고리 목록·홈·연말 결산과 합계가 어긋난다
  const storedByMonth = new Map(
    storedRows.map((row) => {
      const key = formatMonthKey(row.month);
      const { income, expense, savings } = flows.get(key) ?? { income: 0, expense: 0, savings: 0 };
      return [key, {
        ...snapshotFromRow(row),
        monthlyIncomeKrw: income,
        monthlyExpenseKrw: expense,
        monthlySavingsKrw: savings,
      }];
    })
  );

  // 진행 중인 이번 달은 항상 실시간 계산한다. 스냅샷은 월말(KST)에 cron이 freeze 하는 "완료된 달"의 값이므로,
  // 이번 달 행이 (수동 저장 등으로) 남아 있어도 무시하고 현재 현금/저축/투자 값을 그대로 반영한다.
  const currentMonthKey = formatMonthKey(kstMonthKey(new Date()));

  const snapshots = await Promise.all(
    monthKeys.map(async (monthKey, i) => {
      const key = formatMonthKey(monthKey);
      const stored = key === currentMonthKey ? undefined : storedByMonth.get(key);
      const isEnd = i === monthKeys.length - 1;
      return stored ?? computeSnapshot(userId, monthKey, null, 'computed', isEnd ? endInvestment : undefined);
    })
  );

  for (let i = 0; i < snapshots.length; i++) {
    if (snapshots[i].investmentChangeKrw != null) continue;
    snapshots[i].investmentChangeKrw = i > 0 ? snapshots[i].investmentKrw - snapshots[i - 1].investmentKrw : null;
  }
  return snapshots;
}

/**
 * 저장해 둔 월말 기록과, 지금 있는 내역으로 다시 센 그달 말의 차이 — 월말이 지난 뒤 적거나 고친 돈이다.
 * 수입·지출의 차이로 재면 잔액을 맞추기 전 날짜로 적은 내역(잔액은 그대로)까지 세어 같은 금액이 '기타'로 되돌아 나왔다.
 */
async function changedSinceStored(userId: string, snapshot: MonthlyAssetSnapshotData | null): Promise<{ totalKrw: number; savingsKrw: number }> {
  if (!snapshot?.stored) return { totalKrw: 0, savingsKrw: 0 };
  const now = await computeSnapshot(userId, parseMonthKey(snapshot.month));
  return {
    totalKrw: now.totalAssetKrw - now.investmentKrw - (snapshot.totalAssetKrw - snapshot.investmentKrw),
    savingsKrw: now.savingsKrw - snapshot.savingsKrw,
  };
}

function lastTwo(snapshots: MonthlyAssetSnapshotData[]) {
  return { current: snapshots[snapshots.length - 1], previous: snapshots[snapshots.length - 2] ?? null };
}

export async function getMonthlyAssetReport(
  userId: string,
  endMonthKey: Date,
  range = DEFAULT_RANGE
): Promise<MonthlyAssetReport> {
  const safeRange = Math.min(Math.max(range, 1), MAX_RANGE);
  const monthKeys = buildMonthWindow(endMonthKey, safeRange);
  // 상세는 앞뒤 달 숫자가 마지막에만 필요하다 — 스냅샷을 다 만들 때까지 기다리지 않고 나란히 읽는다
  const endYm = ymFromMonthKey(endMonthKey);
  const endInvestment = getInvestmentAt(userId, kstMonthEndUTC(endYm.year, endYm.month));
  const snapshotsPromise = loadSnapshots(userId, monthKeys, endInvestment);
  const [snapshots, detail] = await Promise.all([
    snapshotsPromise,
    getCurrentMonthReportDetail(userId, endMonthKey, snapshotsPromise, endInvestment),
  ]);
  const { current, previous } = lastTwo(snapshots);

  return {
    months: snapshots.map((snapshot) => snapshot.month),
    snapshots,
    current: {
      ...current,
      previousTotalAssetKrw: previous?.totalAssetKrw ?? null,
      totalMomDelta: previous ? current.totalAssetKrw - previous.totalAssetKrw : null,
      totalMomPercent: previous ? percentDelta(current.totalAssetKrw, previous.totalAssetKrw) : null,
    },
    report: detail,
  };
}

const FIRST_BALANCE_DATE = { balances: { orderBy: { date: 'asc' as const }, take: 1, select: { date: true } } };

async function getCurrentMonthReportDetail(
  userId: string,
  monthKey: Date,
  snapshotsPromise: Promise<MonthlyAssetSnapshotData[]>,
  endInvestment: ReturnType<typeof getInvestmentAt>
): Promise<MonthlyAssetReport['report']> {
  const { year, month } = ymFromMonthKey(monthKey);
  const { startDate, endDate } = getMonthRangeKST(year, month);
  const firstDatePromise = getOldestTransactionDate(userId);

  const [
    snapshots,
    investment,
    { dailyBalances, openings },
    dailyExpenseRows,
    fixedExpenseRows,
    recentExpenseRows,
    categories,
    expenseRows,
    budgets,
    userBudgetSetting,
    savingsGoals,
    deletedGoals,
    savingsDepositRows,
    accountAdjustmentKrw,
    late,
    isAccountDeleted,
    averageExpense,
    firstDate,
    currentByToday,
    previousByToday,
    pastGoalBalances,
    upcomingFixed,
    disconnectedKrw,
  ] = await Promise.all([
    snapshotsPromise,
    endInvestment,
    getInvestmentDailyBalances(userId, startDate, endDate),
    getDailyExpenses(userId, startDate, endDate),
    getFixedExpenses(userId, year, month),
    prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        type: 'EXPENSE',
        savingsGoalId: null,
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 5,
      select: {
        id: true,
        date: true,
        description: true,
        amount: true,
        category: {
          select: {
            name: true,
            color: true,
          },
        },
      },
    }),
    prisma.category.findMany({
      // 지운 카테고리도 이름이 필요하다 — 빼면 그 지출이 카테고리별 목록에서 사라져 합계가 총 지출보다 적었다
      where: { userId, type: 'EXPENSE' },
      select: { id: true, name: true, icon: true, color: true, defaultBudget: true, deletedAt: true },
    }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        type: 'EXPENSE',
        savingsGoalId: null,
      },
      _sum: { amount: true },
    }),
    prisma.budget.findMany({
      where: {
        userId,
        deletedAt: null,
        month: {
          gte: startDate,
          lt: new Date(endDate.getTime() + 1),
        },
      },
      select: { categoryId: true, amount: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { defaultExpenseBudget: true },
    }),
    prisma.savingsGoal.findMany({
      // 지난 달을 볼 때는 그 뒤에 지운 목표도 그달의 목표다
      where: { userId, OR: [{ deletedAt: null }, { deletedAt: { gt: endDate } }] },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        icon: true,
        currentAmount: true,
        targetAmount: true,
        targetYear: true,
        targetMonth: true,
        isPrimary: true,
        createdAt: true,
        // 연결한 계좌를 처음 확인한 날 — 그날부터 목표가 아니라 계좌 잔액으로 센다
        account: { select: FIRST_BALANCE_DATE },
        brokerageAccounts: { select: { id: true } },
      },
    }),
    prisma.savingsGoal.findMany({
      where: { userId, deletedAt: { gte: startDate, lte: endDate } },
      select: { id: true, currentAmount: true, createdAt: true, accountId: true, account: { select: FIRST_BALANCE_DATE } },
    }),
    prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        savingsGoalId: { not: null },
      },
      _sum: { amount: true },
    }),
    getAccountAdjustmentTotal(userId, startDate, endDate),
    snapshotsPromise.then(async (all) => {
      const { current, previous } = lastTwo(all);
      const [before, now] = await Promise.all([changedSinceStored(userId, previous), changedSinceStored(userId, current)]);
      return { totalKrw: before.totalKrw - now.totalKrw, isOnlyThisMonth: before.totalKrw === 0 && now.totalKrw !== 0, previousSavingsKrw: before.savingsKrw };
    }),
    // 계좌를 지우면 저장해 둔 달에만 그 돈이 남는다. 뒤늦게 적은 내역이 아니라 계좌 쪽 변화다
    prisma.account.count({ where: { userId, deletedAt: { gte: startDate } } }).then((count) => count > 0),
    getRecentAverageMonthlyExpense(userId, monthKey, 3, firstDatePromise),
    firstDatePromise,
    getFlowByToday(userId, monthKey, monthKey),
    getFlowByToday(userId, monthKey, previousMonth(monthKey)),
    isThisMonth(monthKey) ? null : getSavingsBalancesAt(userId, endDate),
    isThisMonth(monthKey) ? getUpcomingFixed(userId, year, month) : [],
    getDisconnectedInvestment(userId, startDate, endDate),
  ]);
  const { current, previous } = lastTwo(snapshots);
  // 진행 중인 달은 같은 날까지끼리, 끝난 달은 한 달 전체끼리 견준다. 앞날로 미리 적어 둔 내역은 아직 쓴 돈이 아니다
  const flowSoFar = {
    incomeKrw: currentByToday?.income ?? current.monthlyIncomeKrw,
    expenseKrw: currentByToday?.expense ?? current.monthlyExpenseKrw,
    savingsKrw: currentByToday?.savings ?? current.monthlySavingsKrw,
  };
  const previousYm = ymFromMonthKey(previousMonth(monthKey));
  const previousFlow = previous && isMonthRecorded(firstDate, previousYm, isThisMonth(monthKey) ? getSameDayInKST(previousYm.year, previousYm.month) : undefined) ? {
    incomeKrw: previousByToday?.income ?? previous.monthlyIncomeKrw,
    expenseKrw: previousByToday?.expense ?? previous.monthlyExpenseKrw,
    savingsKrw: previousByToday?.savings ?? previous.monthlySavingsKrw,
  } : null;

  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const budgetByCategory = new Map(budgets.map((budget) => [budget.categoryId, budget.amount]));
  const budget = effectiveMonthlyBudget(categories.filter((c) => !c.deletedAt), budgets, userBudgetSetting?.defaultExpenseBudget);
  const budgetSpent = budget.categoryIds
    ? amountInBudget(budget, expenseRows.map((row) => ({ categoryId: row.categoryId, amount: row._sum.amount ?? 0 })))
    : current.monthlyExpenseKrw;
  const dailyExpenses = buildDailyExpenses(year, month, dailyExpenseRows, fixedExpenseRows, budget);
  const depositByGoal = new Map(
    savingsDepositRows
      .filter((row) => row.savingsGoalId != null)
      .map((row) => [row.savingsGoalId!, roundWon(row._sum.amount ?? 0)])
  );
  // 연결 목표 평가액: 유효 스냅샷이 있는 연결 계좌만. 연결됐지만 유효 스냅샷 없으면
  // marketValueKrw=null(동기화 중)로 두어 UI가 원금만 표시한다.
  const goalValuations = linkedGoalValuations(investment.accounts);
  // 지난 달의 리포트에는 그달 말에 모여 있던 돈을 — 지금 잔액을 쓰면 같은 화면의 '저축' 자산과 어긋난다
  const pastBalance = pastGoalBalances && new Map(pastGoalBalances.map((row) => [row.goalId, row.balance]));
  const goalsThen = pastBalance
    ? savingsGoals.filter((goal) => goal.createdAt <= endDate || pastBalance.get(goal.id))
    : savingsGoals;
  const savingsGoalReports = goalsThen.map((goal) => {
    const currentAmount = roundWon(pastBalance?.get(goal.id) ?? goal.currentAmount);
    const linkedAccountIds = goal.brokerageAccounts.map((account) => account.id);
    const valuation = goalValuations.get(goal.id);
    const marketValueKrw = valuation ? roundWon(valuation.marketValueKrw) : null;
    const pnlKrw = marketValueKrw != null ? marketValueKrw - currentAmount : null;
    return {
      id: goal.id,
      name: goal.name,
      icon: goal.icon,
      currentAmount,
      targetAmount: roundWon(goal.targetAmount),
      targetYear: goal.targetYear,
      targetMonth: goal.targetMonth,
      isPrimary: goal.isPrimary,
      progressPercent: filledPercent(currentAmount, goal.targetAmount),
      monthlyDepositKrw: depositByGoal.get(goal.id) ?? 0,
      linkedAccountIds,
      marketValueKrw,
      pnlKrw,
    };
  });
  // 계좌·증권에 연결한 목표는 그쪽 잔액으로 세므로 뺀다
  const isNew = (goal: { createdAt: Date }) => goal.createdAt >= startDate && goal.createdAt <= endDate;
  const inAccountSince = (goal: { account: { balances: { date: Date }[] } | null }) => goal.account?.balances[0]?.date;
  const isInAccount = (goal: (typeof savingsGoals)[number]) => (inAccountSince(goal)?.getTime() ?? Infinity) <= endDate.getTime();
  const newGoals = savingsGoals.filter((goal) => isNew(goal) && !isInAccount(goal) && !goalValuations.has(goal.id));
  // 이달에 계좌로 옮겨 적은 목표(옮긴 뒤 지운 것도). 새 계좌의 잔액은 '계좌 잔액 맞춤'에 통째로 들어가므로 따로 세던 지난달 몫을 뺀다
  const movedGoals = [...savingsGoals, ...deletedGoals].filter((goal) => {
    const since = inAccountSince(goal);
    return since && since >= startDate && since <= endDate;
  });
  const goneGoals = deletedGoals.filter((goal) => !goal.accountId && !goalValuations.has(goal.id));
  const [allDeposits, lastMonthGoals] = await Promise.all([
    newGoals.length + goneGoals.length > 0 ? depositsByGoal(userId) : new Map<string, number>(),
    previous && movedGoals.length > 0 ? getSavingsBalancesAt(userId, new Date(startDate.getTime() - 1)) : [],
  ]);
  const movedKrw = lastMonthGoals.reduce((sum, row) => (movedGoals.some((goal) => goal.id === row.goalId) ? sum + row.balance : sum), 0);
  const startAmount = (goal: { id: string; currentAmount: number }) => goal.currentAmount - (allDeposits.get(goal.id) ?? 0);
  const newGoalKrw = roundWon(newGoals.reduce((sum, goal) => sum + startAmount(goal), 0));
  // 이달에 만들고 지웠으면 만들 때 적은 돈은 자산에 든 적이 없다
  const deletedGoalKrw = roundWon(goneGoals.reduce((sum, goal) => sum - goal.currentAmount + (isNew(goal) ? startAmount(goal) : 0), 0));
  const linked = await getLinkedGoalMoves(userId, startDate, endDate, investment.accounts, openings, depositByGoal, late.previousSavingsKrw);
  const lateKrw = late.totalKrw + linked.recountedKrw;
  const openedKrw = [...openings.values()].reduce((sum, opening) => (opening.isNewAccount ? sum + opening.openingKrw : sum), 0) - disconnectedKrw;
  const primaryGoal = savingsGoalReports.find((goal) => goal.isPrimary) ?? savingsGoalReports[0] ?? null;

  const expenseCategories = expenseRows
    .map((row) => {
      const categoryId = row.categoryId ?? UNCATEGORIZED_ID;
      const category = row.categoryId === null
        ? { name: '미분류', icon: null, color: null, defaultBudget: null, deletedAt: null }
        : categoryMap.get(row.categoryId);
      if (!category) return null;
      const amount = roundWon(row._sum.amount ?? 0);
      const budget = category.deletedAt ? null : budgetByCategory.get(categoryId) ?? (category.defaultBudget || null);
      return {
        categoryId,
        name: category.name,
        icon: category.icon,
        color: category.color,
        amount,
        budgetKrw: budget,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .sort((a, b) => b.amount - a.amount);
  const recentExpenses = recentExpenseRows.map((row) => ({
    id: row.id,
    date: kstDateKey(row.date),
    description: row.description,
    amount: roundWon(row.amount),
    categoryName: row.category?.name ?? '미분류',
    categoryColor: row.category?.color ?? null,
  }));

  return {
    expenseBudgetKrw: roundWon(budget.amount),
    expenseBudgetSpentKrw: roundWon(budgetSpent),
    /** 카테고리에만 정한 예산인지 */
    isCategoryBudget: budget.categoryIds !== null,
    expenseBudgetUsedPercent: budget.amount > 0 ? filledPercent(budgetSpent, budget.amount) : null,
    upcomingFixedKrw: roundWon(amountInBudget(budget, upcomingFixed)),
    fixedKrw: {
      paid: roundWon(dailyExpenseRows.reduce((sum, row) => (row.isFixed ? sum + row.amount : sum), 0)),
      upcoming: roundWon(upcomingFixed.reduce((sum, row) => sum + row.amount, 0)),
    },
    // 아직 한 푼도 안 쓴 날에 '100% 적음'이라고 하지 않는다
    expenseMomPercent: previousFlow && flowSoFar.expenseKrw > 0 ? percentDelta(flowSoFar.expenseKrw, previousFlow.expenseKrw) : null,
    flowSoFar,
    previousFlow,
    lateEntryKrw: isAccountDeleted ? 0 : lateKrw,
    isLateThisMonth: late.isOnlyThisMonth,
    recordedFromDay: recordedFromDay(firstDate, { year, month }),
    accountAdjustmentKrw: accountAdjustmentKrw - roundWon(movedKrw) + (isAccountDeleted ? lateKrw : 0),
    newGoalKrw,
    deletedGoalKrw,
    savingsRate: current.monthlyIncomeKrw > 0 ? Number(((current.monthlySavingsKrw / current.monthlyIncomeKrw) * 100).toFixed(1)) : null,
    emergencyMonths: averageExpense > 0 ? Number((current.cashKrw / averageExpense).toFixed(1)) : null,
    dailyExpenses,
    recentExpenses,
    expenseCategories,
    topExpenseCategories: expenseCategories,
    primarySavingsGoal: primaryGoal,
    savingsGoals: savingsGoalReports,
    investment: {
      totalKrw: current.investmentKrw,
      unrealizedPnlKrw: current.investmentPnlKrw,
      snapshotDate: investment.snapshotDate,
      snapshotDateCount: investment.snapshotDateCount,
      gainKrw: current.investmentChangeKrw == null ? null : current.investmentChangeKrw - openedKrw - linked.savedKrw,
      connectedKrw: openedKrw - linked.countedKrw - linked.recountedKrw,
      connectedGoalKrw: linked.countedKrw + linked.recountedKrw,
      accounts: investment.accounts.map((account) => ({
        ...account,
        openingKrw: openings.get(account.accountId)?.openingKrw ?? account.totalEquityKrw,
        isNewAccount: openings.get(account.accountId)?.isNewAccount ?? false,
        savedKrw: linked.savedByAccount.get(account.accountId) ?? 0,
      })),
      dailyBalances,
      topPosition: investment.topPosition,
      positions: investment.positions,
    },
  };
}

const isThisMonth = (monthKey: Date) => formatMonthKey(monthKey) === formatMonthKey(kstMonthKey(new Date()));

async function sumExpense(userId: string, startDate: Date, endDate: Date): Promise<number> {
  const { _sum } = await prisma.transaction.aggregate({
    where: { userId, deletedAt: null, date: { gte: startDate, lte: endDate }, type: 'EXPENSE', savingsGoalId: null },
    _sum: { amount: true },
  });
  return _sum.amount ?? 0;
}

/** 진행 중인 달을 볼 때 그 달(또는 지난달)의 오늘과 같은 날까지의 수입·지출·저축. 끝난 달이면 null(한 달 전체끼리 견준다) */
async function getFlowByToday(userId: string, shownMonth: Date, monthKey: Date) {
  if (!isThisMonth(shownMonth)) return null;
  const { year, month } = ymFromMonthKey(monthKey);
  return getFlowBetween(userId, getMonthRangeKST(year, month).startDate, getDayRangeKST(year, month, getSameDayInKST(year, month)).endDate);
}

/**
 * 최근 몇 달의 한 달 평균 지출. 온전히 적은 달만 센다 — 진행 중인 달과 중간부터 적기 시작한 달을 넣으면
 * 평균이 작아져 '비상금 9개월'처럼 넉넉해 보인다. 그런 달이 아직 없으면 0(말하지 않는다)
 */
async function getRecentAverageMonthlyExpense(userId: string, endMonthKey: Date, count: number, firstDate: Promise<Date | null>): Promise<number> {
  const window = buildMonthWindow(endMonthKey, count + 1);
  const [first, amounts] = await Promise.all([
    firstDate,
    Promise.all(
      window.map((monthKey) => {
        const { year, month } = ymFromMonthKey(monthKey);
        const { startDate, endDate } = getMonthRangeKST(year, month);
        return sumExpense(userId, startDate, endDate);
      })
    ),
  ]);
  const isFull = (i: number) => !isThisMonth(window[i]) && isMonthRecorded(first, ymFromMonthKey(window[i]));
  const nonZero = amounts.map((amount, i) => (isFull(i) ? amount : 0)).slice(isThisMonth(endMonthKey) ? 0 : 1).filter((expense) => expense > 0);
  if (nonZero.length === 0) return 0;
  return nonZero.reduce((sum, expense) => sum + expense, 0) / nonZero.length;
}

export function normalizeRange(rangeStr: string | null): number {
  const parsed = rangeStr ? parseInt(rangeStr, 10) : DEFAULT_RANGE;
  if (!Number.isFinite(parsed)) return DEFAULT_RANGE;
  return Math.min(Math.max(parsed, 1), MAX_RANGE);
}
