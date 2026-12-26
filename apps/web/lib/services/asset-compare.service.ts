import { prisma } from '@/lib/prisma';
import { getDayRangeKST, getKSTDateParts, getMonthRangeKST, getSameDayInKST } from '@/lib/date-utils';
import { formatMonthKey, kstMonthEndUTC, kstMonthKey, ymFromMonthKey } from '@/lib/utils/asset-month';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { accountName } from '@/lib/utils/account-name';
import {
  getComparableSnapshot,
  getFlowBetween,
  type MonthlyAssetSnapshotData,
} from './monthly-asset.service';
import { latestSnapshotWhere } from './brokerage-latest';

/**
 * 두 달을 대조해 "얼마나 / 왜 / 어디서" 달라졌는지 계산한다.
 *
 * 계산 규칙(엔지니어링 리뷰 확정):
 * - 투자·기타 항은 **양끝 스냅샷의 차이**로 구한다. 월별 델타를 더하면 망원경처럼 접혀
 *   같은 값이 나오므로 중간 달 순회가 불필요하다.
 * - `investmentPnlKrw`는 그 시점의 **누적** 미실현손익이라 월별로 더하면 중복 계상된다. 쓰지 않는다.
 * - 현금흐름은 **from 다음 달 1일 ~ to월 말일** 구간 1회 집계. 스냅샷은 해당 월 말일에
 *   freeze되므로 from월 거래는 이미 from 잔액에 반영돼 있다(from월부터 세면 한 달 중복).
 * - 저축 이체는 자산 안에서 자리만 옮기는 것이라 어떤 분해도 딱 떨어지지 않는다.
 *   남는 값은 감추지 않고 "설명되지 않은 차이"(= 가계부에 기록되지 않은 현금 변동)로 드러낸다.
 */

export interface CompareMonthSide {
  month: string;
  totalAssetKrw: number;
  cashKrw: number;
  investmentKrw: number;
  savingsKrw: number;
  otherKrw: number;
  /** 대출 잔액 합. 총자산에는 들어 있지 않다(순자산 = 총자산 − 부채) */
  liabilityKrw: number;
  stored: boolean;
}

export interface CompareBucketDelta {
  fromKrw: number;
  toKrw: number;
  deltaKrw: number;
}

export interface CompareRankRow {
  key: string;
  name: string;
  fromKrw: number | null; // null = 그 달 기록 없음
  toKrw: number | null;
  deltaKrw: number;
  /** 엔티티가 삭제됨. 버킷 합계에는 이미 포함돼 있어 순위에서 빼면 순위합 ≠ 버킷합이 된다. */
  deleted: boolean;
  /** 한쪽 달만 기록됨. 취득·처분 정보가 없어 "신규/처분"으로 단정할 수 없다. */
  oneSidedOnly: boolean;
}

export interface CompareCategoryRow {
  key: string;
  name: string;
  /** 그달 한 달치 지출. 지출이 없으면 null이 아니라 0이다(자산과 달리 "기록 없음" = 안 썼음). */
  fromKrw: number;
  toKrw: number;
  deltaKrw: number;
}

export interface AssetCompareResult {
  from: CompareMonthSide;
  to: CompareMonthSide;
  /** 총자산의 차이. 부채는 양쪽의 liabilityKrw로 따로 낸다 */
  totalDeltaKrw: number;
  buckets: {
    cash: CompareBucketDelta;
    investment: CompareBucketDelta;
    savings: CompareBucketDelta;
    other: CompareBucketDelta;
  };
  breakdown: {
    /** 평가손익이 아니다. 현금→증권 이체도 이 값을 올린다. */
    investmentChangeKrw: number;
    otherAssetChangeKrw: number;
    recordedNetFlowKrw: number;
    unexplainedKrw: number;
    incomeKrw: number;
    expenseKrw: number;
    rangeStart: string;
    rangeEnd: string;
  };
  rankings: {
    otherItems: CompareRankRow[];
    investmentAccounts: CompareRankRow[];
  };
  /**
   * 두 달의 **한 달치 흐름** 비교(수입·지출은 카테고리별, 저축은 목표별). 자산 분해와 창이 달라
   * breakdown.recordedNetFlowKrw와 합이 맞지 않는다. 투자·기타는 잔액 차이라 rankings에 있다.
   */
  flows: {
    income: CompareCategoryRow[];
    expense: CompareCategoryRow[];
    savings: CompareCategoryRow[];
    /** 뒤 달이 진행 중이면 두 달 모두 이 날까지만 센 것. 끝난 달이거나, 말일이라 앞 달을 끝까지 세었으면 null */
    throughDay: number | null;
  };
}

export type AssetCompareOutcome =
  | { ok: true; data: AssetCompareResult }
  | { ok: false; missingMonths: string[] };

function won(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

function bucket(fromKrw: number, toKrw: number): CompareBucketDelta {
  return { fromKrw, toKrw, deltaKrw: toKrw - fromKrw };
}

function side(snapshot: MonthlyAssetSnapshotData): CompareMonthSide {
  return {
    month: snapshot.month,
    totalAssetKrw: snapshot.totalAssetKrw,
    cashKrw: snapshot.cashKrw,
    investmentKrw: snapshot.investmentKrw,
    savingsKrw: snapshot.savingsKrw,
    otherKrw: snapshot.otherKrw,
    liabilityKrw: snapshot.liabilityKrw,
    stored: snapshot.stored,
  };
}

function rankRows(rows: Iterable<Omit<CompareRankRow, 'deltaKrw' | 'oneSidedOnly'>>): CompareRankRow[] {
  return [...rows]
    .map((row) => ({
      ...row,
      deltaKrw: (row.toKrw ?? 0) - (row.fromKrw ?? 0),
      oneSidedOnly: row.fromKrw == null || row.toKrw == null,
    }))
    .sort((a, b) => Math.abs(b.deltaKrw) - Math.abs(a.deltaKrw));
}

/**
 * 기타자산 항목별 증감. `getOtherAssetsAt`은 AssetItem 조인 없이 집계해 삭제 항목의
 * 스냅샷도 버킷 합계에 들어간다. 순위합 = 버킷합을 지키려면 삭제분도 넣고 표시만 해야 한다.
 */
async function otherItemRanking(userId: string, fromMonthKey: Date, toMonthKey: Date) {
  const rows = await prisma.assetSnapshot.findMany({
    where: { userId, month: { in: [fromMonthKey, toMonthKey] } },
    select: {
      assetItemId: true,
      month: true,
      amount: true,
      assetItem: { select: { name: true, deletedAt: true } },
    },
  });

  const fromKey = formatMonthKey(fromMonthKey);
  const byItem = new Map<string, Omit<CompareRankRow, 'deltaKrw' | 'oneSidedOnly'>>();
  for (const row of rows) {
    const entry = byItem.get(row.assetItemId) ?? {
      key: row.assetItemId,
      name: row.assetItem.name,
      fromKrw: null,
      toKrw: null,
      deleted: row.assetItem.deletedAt != null,
    };
    if (formatMonthKey(row.month) === fromKey) entry.fromKrw = won(row.amount);
    else entry.toKrw = won(row.amount);
    byItem.set(row.assetItemId, entry);
  }
  return rankRows(byItem.values());
}

/**
 * 월말 시점의 계좌별 평가액. `getInvestmentAt`과 같은 "계좌별 최신 스냅샷(date <= 월말)" 규칙이고,
 * 연결 삭제 필터도 같이 **그 월말 시점 기준**으로 본다. 지금 삭제된 연결을 빼면 이미 freeze된
 * investmentKrw와 순위합이 어긋나기 때문이다.
 */
async function investmentAccountsAt(userId: string, monthEnd: Date) {
  const latestWhere = await latestSnapshotWhere({
    date: { lte: monthEnd },
    account: {
      connection: {
        userId,
        OR: [{ deletedAt: null }, { deletedAt: { gt: monthEnd } }],
      },
    },
  });
  const rows = latestWhere === null ? [] : await prisma.brokerageSnapshot.findMany({
    where: latestWhere,
    orderBy: { accountId: 'asc' },
    select: {
      accountId: true,
      totalEquityKrw: true,
      account: {
        select: { displayName: true, nickname: true, connection: { select: { deletedAt: true } } },
      },
    },
  });

  const latest = new Map<string, { name: string; deleted: boolean; amountKrw: number }>();
  for (const row of rows) {
    latest.set(row.accountId, {
      name: accountName(row.account),
      deleted: row.account.connection.deletedAt != null,
      amountKrw: won(Number(row.totalEquityKrw.toString())),
    });
  }
  return latest;
}

async function investmentAccountRanking(userId: string, fromMonthEnd: Date, toMonthEnd: Date) {
  const [fromAccounts, toAccounts] = await Promise.all([
    investmentAccountsAt(userId, fromMonthEnd),
    investmentAccountsAt(userId, toMonthEnd),
  ]);

  const keys = new Set([...fromAccounts.keys(), ...toAccounts.keys()]);
  return rankRows(
    [...keys].map((key) => {
      const from = fromAccounts.get(key);
      const to = toAccounts.get(key);
      return {
        key,
        name: (to ?? from)!.name,
        fromKrw: from ? from.amountKrw : null,
        toKrw: to ? to.amountKrw : null,
        deleted: (to ?? from)!.deleted,
      };
    })
  );
}

type FlowWindow = { startDate: Date; endDate: Date };

/**
 * 수입·지출·저축 섹션의 공통 계산. 자산 분해(투자·기타)와 달리 **from월 한 달 vs to월 한 달**을
 * 맞댄다 — 습관 비교라 누적 구간(from 다음 달~to월)을 쓰면 두 달을 비교한 값이 아니게 된다.
 *
 * 삭제된 카테고리·목표로도 빠지지 않는다. 그달엔 실제로 오간 돈이라 빼면 통째로 사라진다.
 */
function flowRows(
  fromByKey: Map<string, number>,
  toByKey: Map<string, number>,
  nameByKey: Map<string, string>,
  deletedName: string
): CompareCategoryRow[] {
  return [...new Set([...fromByKey.keys(), ...toByKey.keys()])]
    .map((key) => {
      const fromKrw = fromByKey.get(key) ?? 0;
      const toKrw = toByKey.get(key) ?? 0;
      return { key, name: nameByKey.get(key) ?? deletedName, fromKrw, toKrw, deltaKrw: toKrw - fromKrw };
    })
    .sort((a, b) => Math.abs(b.deltaKrw) - Math.abs(a.deltaKrw));
}

/** 카테고리별 한 달치 수입/지출. 저축 이체(savingsGoalId)는 소비가 아니라 자산 이동이라 뺀다. */
async function categoryRanking(
  userId: string,
  from: FlowWindow,
  to: FlowWindow,
  type: 'INCOME' | 'EXPENSE'
): Promise<CompareCategoryRow[]> {
  const monthlyTotals = ({ startDate, endDate }: FlowWindow) => {
    return prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        type,
        savingsGoalId: null,
        date: { gte: startDate, lte: endDate },
      },
      _sum: { amount: true },
    });
  };

  const [fromRows, toRows] = await Promise.all([monthlyTotals(from), monthlyTotals(to)]);
  const fromByKey = new Map(fromRows.map((row) => [row.categoryId ?? UNCATEGORIZED_ID, won(row._sum.amount ?? 0)]));
  const toByKey = new Map(toRows.map((row) => [row.categoryId ?? UNCATEGORIZED_ID, won(row._sum.amount ?? 0)]));
  if (fromByKey.size === 0 && toByKey.size === 0) return [];

  const categories = await prisma.category.findMany({
    where: { id: { in: [...new Set([...fromByKey.keys(), ...toByKey.keys()])] } },
    select: { id: true, name: true },
  });
  const names = new Map(categories.map((c) => [c.id, c.name]));
  names.set(UNCATEGORIZED_ID, '미분류');
  return flowRows(fromByKey, toByKey, names, '삭제된 카테고리');
}

/** 저축 목표별 한 달치 이체액. getCashAt과 같은 기준(type 무관, savingsGoalId 있는 거래 전부). */
async function savingsGoalRanking(
  userId: string,
  from: FlowWindow,
  to: FlowWindow
): Promise<CompareCategoryRow[]> {
  const monthlyTotals = ({ startDate, endDate }: FlowWindow) => {
    return prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: {
        userId,
        deletedAt: null,
        savingsGoalId: { not: null },
        date: { gte: startDate, lte: endDate },
      },
      _sum: { amount: true },
    });
  };

  const [fromRows, toRows] = await Promise.all([monthlyTotals(from), monthlyTotals(to)]);
  const fromByKey = new Map(fromRows.map((row) => [row.savingsGoalId!, won(row._sum.amount ?? 0)]));
  const toByKey = new Map(toRows.map((row) => [row.savingsGoalId!, won(row._sum.amount ?? 0)]));
  if (fromByKey.size === 0 && toByKey.size === 0) return [];

  const goals = await prisma.savingsGoal.findMany({
    where: { id: { in: [...new Set([...fromByKey.keys(), ...toByKey.keys()])] } },
    select: { id: true, name: true },
  });
  return flowRows(fromByKey, toByKey, new Map(goals.map((g) => [g.id, g.name])), '삭제된 목표');
}

/** 픽커용. 저장된 달 + 진행 중인 이번 달(항상 실시간 계산 가능). 오름차순. */
export async function listComparableMonths(userId: string): Promise<string[]> {
  const rows = await prisma.monthlyAssetSnapshot.findMany({
    where: { userId },
    select: { month: true },
    orderBy: { month: 'asc' },
  });
  const months = rows.map((row) => formatMonthKey(row.month));
  const currentMonth = formatMonthKey(kstMonthKey(new Date()));
  if (!months.includes(currentMonth)) months.push(currentMonth);
  return months;
}

export async function compareMonths(
  userId: string,
  fromMonthKey: Date,
  toMonthKey: Date
): Promise<AssetCompareOutcome> {
  const [fromSnapshot, toSnapshot] = await Promise.all([
    getComparableSnapshot(userId, fromMonthKey),
    getComparableSnapshot(userId, toMonthKey),
  ]);

  const missingMonths = [
    ...(fromSnapshot ? [] : [formatMonthKey(fromMonthKey)]),
    ...(toSnapshot ? [] : [formatMonthKey(toMonthKey)]),
  ];
  if (!fromSnapshot || !toSnapshot) return { ok: false, missingMonths };

  const fromYm = ymFromMonthKey(fromMonthKey);
  const toYm = ymFromMonthKey(toMonthKey);
  const fromMonthEnd = kstMonthEndUTC(fromYm.year, fromYm.month);
  const toMonthEnd = kstMonthEndUTC(toYm.year, toYm.month);
  // 진행 중인 달의 25일치를 지난달 한 달치와 맞대면 모든 지출이 '줄었음'이 된다 — 다른 화면처럼 같은 날까지만 센다
  const today = getKSTDateParts(new Date());
  const isOngoing = toYm.year === today.year && toYm.month === today.month;
  const sameDay = getSameDayInKST(fromYm.year, fromYm.month);
  const [fromWindow, toWindow] = [fromYm, toYm].map(({ year, month }): FlowWindow => {
    const range = getMonthRangeKST(year, month);
    return isOngoing ? { ...range, endDate: getDayRangeKST(year, month, getSameDayInKST(year, month)).endDate } : range;
  });
  // from월 거래는 이미 from 잔액에 반영됐다. 집계는 from 다음 달 1일부터.
  const rangeStart = getMonthRangeKST(fromYm.year, fromYm.month + 1).startDate;

  const [flow, otherItems, investmentAccounts, income, expense, savings] = await Promise.all([
    getFlowBetween(userId, rangeStart, toMonthEnd),
    otherItemRanking(userId, fromMonthKey, toMonthKey),
    investmentAccountRanking(userId, fromMonthEnd, toMonthEnd),
    categoryRanking(userId, fromWindow, toWindow, 'INCOME'),
    categoryRanking(userId, fromWindow, toWindow, 'EXPENSE'),
    savingsGoalRanking(userId, fromWindow, toWindow),
  ]);

  const totalDeltaKrw = toSnapshot.totalAssetKrw - fromSnapshot.totalAssetKrw;
  const investmentChangeKrw = toSnapshot.investmentKrw - fromSnapshot.investmentKrw;
  const otherAssetChangeKrw = toSnapshot.otherKrw - fromSnapshot.otherKrw;
  const recordedNetFlowKrw = won(flow.income - flow.expense);

  return {
    ok: true,
    data: {
      from: side(fromSnapshot),
      to: side(toSnapshot),
      totalDeltaKrw,
      buckets: {
        cash: bucket(fromSnapshot.cashKrw, toSnapshot.cashKrw),
        investment: bucket(fromSnapshot.investmentKrw, toSnapshot.investmentKrw),
        savings: bucket(fromSnapshot.savingsKrw, toSnapshot.savingsKrw),
        other: bucket(fromSnapshot.otherKrw, toSnapshot.otherKrw),
      },
      breakdown: {
        investmentChangeKrw,
        otherAssetChangeKrw,
        recordedNetFlowKrw,
        unexplainedKrw:
          totalDeltaKrw - investmentChangeKrw - otherAssetChangeKrw - recordedNetFlowKrw,
        incomeKrw: won(flow.income),
        expenseKrw: won(flow.expense),
        rangeStart: rangeStart.toISOString(),
        rangeEnd: toMonthEnd.toISOString(),
      },
      rankings: { otherItems, investmentAccounts },
      flows: { income, expense, savings, throughDay: isOngoing && sameDay === today.day ? today.day : null },
    },
  };
}
