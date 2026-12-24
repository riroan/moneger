'use client';

import { startTransition, useCallback, useEffect, useMemo, useOptimistic, useState } from 'react';
import Link from 'next/link';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { pnlClass } from '@/lib/utils/pnl';
import { comparedTo, moreOrLess, percentText } from '@/lib/utils/percent';
import { monthWords } from '@/lib/utils/month-words';
import { heroSize, subHeroSize } from '@/lib/utils/line-fit';
import { CARD, Skeleton, CardTitle, DetailRows, DotList, EmptyState, Segmented, ShareBar, StatRows } from '@/components/common';
import { ExpenseCumulativeChart, InvestmentBalanceChart } from '@/components/charts';
import {
  MdAutoAwesome,
  MdCalendarMonth,
  MdCheckCircle,
  MdCompareArrows,
  MdFlag,
  MdLock,
  MdRefresh,
  MdChevronLeft,
  MdChevronRight,
} from 'react-icons/md';
import { usePlan } from '@/hooks';
import { useApi } from '@/lib/client/api';
import { bootFetch } from '@/lib/client/boot';
import { assetReportUrl, currentMonthKey } from '@/lib/client/asset-report-url';
import { brokerName } from '@/lib/utils/broker-name';
import { dailyBudget } from '@/lib/utils/daily-budget';
import { errorText } from '@/lib/client/error-text';
import { DOT } from '@/lib/utils/dot';
import AiSummaryText from './AiSummaryText';

interface AssetsPageProps {
  userId: string;
}

interface Snapshot {
  month: string;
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
  stored: boolean;
}

interface InvestmentPosition {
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

interface InvestmentAccount {
  accountId: string;
  accountName: string;
  broker: string;
  snapshotDate: string;
  asOf: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
}

interface InvestmentDailyBalance {
  date: string;
  broker: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
}

interface InvestmentBalancePoint {
  date: string;
  cashKrw: number;
  positionsValueKrw: number;
  totalEquityKrw: number;
}

interface BrokerStat {
  broker: string;
  count: number;
  totalKrw: number;
  cashKrw: number;
  positionsValueKrw: number;
  pnlKrw: number;
}

interface InvestmentDerivedData {
  investmentPositions: InvestmentPosition[];
  investmentAccounts: InvestmentAccount[];
  brokerStats: BrokerStat[];
  activeInvestmentBroker: string;
  visibleInvestmentAccounts: InvestmentAccount[];
  visibleInvestmentPositions: InvestmentPosition[];
  visibleInvestmentTotalKrw: number;
  visibleInvestmentCashKrw: number;
  visibleInvestmentPnlKrw: number;
  totalInvestmentEquityKrw: number;
  totalInvestmentCashKrw: number;
  investmentCashRatio: number | null;
  visibleInvestmentWeight: number | null;
  investmentBalanceChartData: InvestmentBalancePoint[];
  firstInvestmentBalance: number | null;
  investmentBalanceDelta: number | null;
}

interface DailyExpense {
  date: string;
  day: number;
  amount: number;
  cumulativeAmount: number;
  budgetPaceKrw: number | null;
}

interface ExpenseCategoryReport {
  categoryId: string;
  name: string;
  color: string | null;
  amount: number;
  budgetKrw: number | null;
  usedPercent: number | null;
}

interface SavingsGoalReport {
  id: string;
  name: string;
  currentAmount: number;
  targetAmount: number;
  targetYear: number;
  targetMonth: number;
  isPrimary: boolean;
  progressPercent: number;
  monthlyDepositKrw: number;
}

interface AssetReport {
  months: string[];
  snapshots: Snapshot[];
  current: Snapshot & {
    previousTotalAssetKrw: number | null;
    totalMomDelta: number | null;
    totalMomPercent: number | null;
  };
  report: {
    expenseBudgetKrw: number;
    expenseBudgetUsedPercent: number | null;
    expenseMomPercent: number | null;
    savingsRate: number | null;
    accountAdjustmentKrw?: number;
    newGoalKrw?: number;
    emergencyMonths: number | null;
    dailyExpenses: DailyExpense[];
    expenseCategories?: ExpenseCategoryReport[];
    topExpenseCategories?: ExpenseCategoryReport[];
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
    savingsGoals: SavingsGoalReport[];
    investment: {
      totalKrw: number;
      monthlyChangeKrw: number | null;
      unrealizedPnlKrw: number;
      snapshotDate: string | null;
      snapshotDateCount: number;
      accounts: InvestmentAccount[];
      dailyBalances: InvestmentDailyBalance[];
      topPosition: {
        symbol: string;
        name: string;
        pnlKrw: number;
        pnlRate: number | null;
      } | null;
      positions: InvestmentPosition[];
    };
  };
}

interface AiSummaryResult {
  month: string;
  text: string;
  generatedAt: string;
  source: 'ai' | 'template';
}

/** 카드 안의 다음 묶음: 상자 대신 구분선(카드 안 카드 금지) */
const INSET = 'mt-5 border-t border-[var(--border)] pt-5';
const STATS = 'mt-4 border-t border-[var(--border)] pt-2 sm:pt-4';
const ICON_BTN =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card px-3 text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';


// charts.tsx와 같은 뜻으로: 저축 blue · 투자 purple · 지출 coral · 현금 mint
const COLORS = {
  cash: 'var(--accent-mint)',
  investment: 'var(--accent-purple)',
  savings: 'var(--accent-blue)',
  other: 'var(--text-muted)',
  expense: 'var(--accent-coral)',
};

const REPORTS = [
  { value: 'expense', label: '지출' },
  { value: 'savings', label: '저축' },
  { value: 'investment', label: '투자' },
] as const;

const CHECK_THRESHOLDS = {
  emergencyMonths: 6,
  savingsRate: 25,
  expenseBudgetUsed: 90,
  investmentCashRatio: 5,
};

const EMPTY_INVESTMENT_DERIVED: InvestmentDerivedData = {
  investmentPositions: [],
  investmentAccounts: [],
  brokerStats: [],
  activeInvestmentBroker: 'ALL',
  visibleInvestmentAccounts: [],
  visibleInvestmentPositions: [],
  visibleInvestmentTotalKrw: 0,
  visibleInvestmentCashKrw: 0,
  visibleInvestmentPnlKrw: 0,
  totalInvestmentEquityKrw: 0,
  totalInvestmentCashKrw: 0,
  investmentCashRatio: null,
  visibleInvestmentWeight: null,
  investmentBalanceChartData: [],
  firstInvestmentBalance: null,
  investmentBalanceDelta: null,
};

function money(value: number): string {
  return formatCurrency(Math.round(value));
}

function quantity(value: number): string {
  return value.toLocaleString('ko-KR', {
    maximumFractionDigits: 6,
  });
}

/** 낼 수 없는 값. 줄로 늘어놓을 때는 그 줄을 뺀다 */
const UNKNOWN = '-';

function percent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return UNKNOWN;
  return percentText(value, { digits, signed: true });
}

function ratioText(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return UNKNOWN;
  return percentText(value, { digits });
}

function percentagePoint(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return UNKNOWN;
  return `${percentText(value, { digits, signed: true })}`.replace('%', '%p');
}

function percentChange(currentValue: number, previousValue: number | null | undefined): number | null {
  if (previousValue == null || previousValue <= 0) return null;
  return ((currentValue - previousValue) / previousValue) * 100;
}

function monthLabel(month: string): string {
  const [, m] = month.split('-');
  return `${Number(m)}월`;
}

function fullMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

function targetMonthLabel(year: number, month: number): string {
  return `${year}.${String(month).padStart(2, '0')}`;
}

function moveMonth(month: string, delta: number): string {
  const [year, rawMonth] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, rawMonth - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function daysInMonth(month: string): number {
  const [year, rawMonth] = month.split('-').map(Number);
  return new Date(year, rawMonth, 0).getDate();
}

function elapsedDaysInMonth(month: string): number {
  const totalDays = daysInMonth(month);
  if (month !== currentMonthKey()) return totalDays;
  return Math.min(new Date().getDate(), totalDays);
}

function composition(snapshot: Snapshot) {
  const items = [
    { key: 'cash', label: '현금', value: snapshot.cashKrw, color: COLORS.cash },
    { key: 'investment', label: '투자', value: snapshot.investmentKrw, color: COLORS.investment },
    { key: 'savings', label: '저축', value: snapshot.savingsKrw, color: COLORS.savings },
    { key: 'other', label: '기타', value: snapshot.otherKrw, color: COLORS.other },
  ].filter((item) => item.value > 0 || item.key !== 'other');
  const positiveTotal = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  return items.map((item) => ({
    ...item,
    ratio: item.value > 0 && positiveTotal > 0 ? (item.value / positiveTotal) * 100 : 0,
    negative: item.value < 0,
  }));
}

/** 지출처럼 늘면 나쁜 값의 증감 색 */
function expenseChangeClass(value: number | null | undefined) {
  if (value == null || value === 0) return 'text-text-muted';
  return value > 0 ? 'text-accent-coral' : 'text-accent-mint';
}

function positiveGoodClass(value: number | null | undefined) {
  if (value == null || value === 0) return 'text-text-muted';
  return value > 0 ? 'text-accent-mint' : 'text-accent-coral';
}

function signedAmountClass(value: number | null | undefined) {
  if (value == null || value === 0) return 'text-text-muted';
  return value > 0 ? 'text-accent-mint' : 'text-accent-coral';
}

function groupPositionsByBroker(positions: InvestmentPosition[]) {
  const groups: { broker: string; positions: InvestmentPosition[] }[] = [];
  const indexByBroker = new Map<string, number>();
  for (const position of positions) {
    const existingIndex = indexByBroker.get(position.broker);
    if (existingIndex == null) {
      indexByBroker.set(position.broker, groups.length);
      groups.push({ broker: position.broker, positions: [position] });
    } else {
      groups[existingIndex].positions.push(position);
    }
  }
  return groups;
}

type CheckTone = 'good' | 'warn' | 'bad' | 'neutral';

function checkMark(tone: CheckTone) {
  if (tone === 'good') return <MdCheckCircle role="img" aria-label="좋음" className="text-base text-accent-mint" />;
  if (tone === 'warn') return <MdFlag role="img" aria-label="주의" className="text-base text-accent-yellow" />;
  if (tone === 'bad') return <MdFlag role="img" aria-label="부족" className="text-base text-accent-coral" />;
  return null;
}

export default function AssetsPage({ userId }: AssetsPageProps) {
  const [month, setMonth] = useState(currentMonthKey);
  const [selectedReport, setSelectedReport] = useState<'expense' | 'savings' | 'investment'>('expense');
  const [selectedInvestmentBroker, setSelectedInvestmentBroker] = useState('ALL');
  const { data = null, isLoading, isStale, error, refetch: fetchReport } = useApi<AssetReport>(
    assetReportUrl(month),
    { keepPrevious: true }
  );
  const [aiSummary, setAiSummary] = useState<AiSummaryResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiCacheLoading, setAiCacheLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiNoticeAccepted, setAiNoticeAccepted] = useState(false);
  const { features, isLoading: isPlanLoading } = usePlan(userId);
  const canUseAiSummary = features.includes('AI_SUMMARY');
  const investmentDerived = useMemo<InvestmentDerivedData>(() => {
    const investment = data?.report.investment;
    if (!investment) return EMPTY_INVESTMENT_DERIVED;

    const investmentPositions = investment.positions;
    const investmentAccounts = investment.accounts;
    const brokerStatsByBroker = investmentAccounts.reduce((map, account) => {
      const currentStat = map.get(account.broker) ?? {
        broker: account.broker,
        count: 0,
        totalKrw: 0,
        cashKrw: 0,
        positionsValueKrw: 0,
        pnlKrw: 0,
      };
      currentStat.totalKrw += account.totalEquityKrw;
      currentStat.cashKrw += account.cashKrw;
      currentStat.positionsValueKrw += account.positionsValueKrw;
      map.set(account.broker, currentStat);
      return map;
    }, new Map<string, BrokerStat>());

    for (const position of investmentPositions) {
      const currentStat = brokerStatsByBroker.get(position.broker);
      if (!currentStat) continue;
      currentStat.count += 1;
      currentStat.pnlKrw += position.unrealizedPnlKrw;
    }

    const brokerStats = Array.from(brokerStatsByBroker.values()).sort((a, b) => b.totalKrw - a.totalKrw);
    const activeInvestmentBroker =
      selectedInvestmentBroker === 'ALL' || brokerStats.some((stat) => stat.broker === selectedInvestmentBroker)
        ? selectedInvestmentBroker
        : 'ALL';
    const visibleInvestmentAccounts =
      activeInvestmentBroker === 'ALL'
        ? investmentAccounts
        : investmentAccounts.filter((account) => account.broker === activeInvestmentBroker);
    const visibleInvestmentPositions =
      activeInvestmentBroker === 'ALL'
        ? investmentPositions
        : investmentPositions.filter((position) => position.broker === activeInvestmentBroker);
    const visibleInvestmentTotalKrw = visibleInvestmentAccounts.reduce((sum, account) => sum + account.totalEquityKrw, 0);
    const visibleInvestmentCashKrw = visibleInvestmentAccounts.reduce((sum, account) => sum + account.cashKrw, 0);
    const visibleInvestmentPnlKrw = visibleInvestmentPositions.reduce((sum, position) => sum + position.unrealizedPnlKrw, 0);
    const totalInvestmentEquityKrw = brokerStats.reduce((sum, stat) => sum + stat.totalKrw, 0);
    const totalInvestmentCashKrw = brokerStats.reduce((sum, stat) => sum + stat.cashKrw, 0);
    const investmentCashRatio =
      totalInvestmentEquityKrw > 0 ? (totalInvestmentCashKrw / totalInvestmentEquityKrw) * 100 : null;
    const visibleInvestmentWeight =
      totalInvestmentEquityKrw > 0 ? (visibleInvestmentTotalKrw / totalInvestmentEquityKrw) * 100 : null;
    const investmentDailyBalances = investment.dailyBalances ?? [];
    const visibleInvestmentDailyRows =
      activeInvestmentBroker === 'ALL'
        ? investmentDailyBalances
        : investmentDailyBalances.filter((row) => row.broker === activeInvestmentBroker);
    const investmentBalanceByDate = visibleInvestmentDailyRows.reduce((map, row) => {
      const currentPoint = map.get(row.date) ?? {
        date: row.date,
        cashKrw: 0,
        positionsValueKrw: 0,
        totalEquityKrw: 0,
      };
      currentPoint.cashKrw += row.cashKrw;
      currentPoint.positionsValueKrw += row.positionsValueKrw;
      currentPoint.totalEquityKrw += row.totalEquityKrw;
      map.set(row.date, currentPoint);
      return map;
    }, new Map<string, InvestmentBalancePoint>());
    const investmentBalanceChartData = Array.from(investmentBalanceByDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    const firstInvestmentBalance =
      investmentBalanceChartData.length > 0 ? investmentBalanceChartData[0].totalEquityKrw : null;
    const lastInvestmentBalance =
      investmentBalanceChartData.length > 0
        ? investmentBalanceChartData[investmentBalanceChartData.length - 1].totalEquityKrw
        : null;
    const investmentBalanceDelta =
      firstInvestmentBalance == null || lastInvestmentBalance == null ? null : lastInvestmentBalance - firstInvestmentBalance;

    return {
      investmentPositions,
      investmentAccounts,
      brokerStats,
      activeInvestmentBroker,
      visibleInvestmentAccounts,
      visibleInvestmentPositions,
      visibleInvestmentTotalKrw,
      visibleInvestmentCashKrw,
      visibleInvestmentPnlKrw,
      totalInvestmentEquityKrw,
      totalInvestmentCashKrw,
      investmentCashRatio,
      visibleInvestmentWeight,
      investmentBalanceChartData,
      firstInvestmentBalance,
      investmentBalanceDelta,
    };
  }, [data?.report.investment, selectedInvestmentBroker]);

  useEffect(() => {
    setAiSummary(null);
    setAiError(null);
    setAiLoading(false);
    setAiCacheLoading(false);
  }, [month]);

  useEffect(() => {
    const stored = window.localStorage.getItem('moneger.assetAiSummary.noticeAccepted');
    setAiNoticeAccepted(stored === 'true');
  }, []);

  useEffect(() => {
    if (isPlanLoading || !canUseAiSummary) return;

    let ignore = false;
    const controller = new AbortController();

    const fetchCachedAiSummary = async () => {
      setAiCacheLoading(true);
      setAiError(null);

      try {
        const params = new URLSearchParams({ month });
        const res = await bootFetch(`/api/assets/ai-summary?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(errorText(json.error, 'AI 한 줄 평을 불러오지 못했습니다'));
        if (ignore) return;
        if (json.data) {
          setAiSummary({ month, ...(json.data as Omit<AiSummaryResult, 'month'>) });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!ignore) {
          setAiError(errorText(err, 'AI 한 줄 평을 불러오지 못했습니다'));
        }
      } finally {
        if (!ignore) setAiCacheLoading(false);
      }
    };

    fetchCachedAiSummary();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [canUseAiSummary, isPlanLoading, month, userId]);

  const fetchAiSummary = useCallback(
    async (regenerate = false) => {
      if (!canUseAiSummary || aiLoading || aiCacheLoading) return;
      const requestedMonth = month;
      setAiLoading(true);
      setAiError(null);
      if (!aiNoticeAccepted) {
        window.localStorage.setItem('moneger.assetAiSummary.noticeAccepted', 'true');
        setAiNoticeAccepted(true);
      }

      try {
        const res = await fetch('/api/assets/ai-summary', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ month: requestedMonth, regenerate }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(errorText(json.error, 'AI 한 줄 평을 불러오지 못했습니다'));
        setAiSummary({ month: requestedMonth, ...(json.data as Omit<AiSummaryResult, 'month'>) });
      } catch (err) {
        setAiError(errorText(err, 'AI 한 줄 평을 불러오지 못했습니다'));
      } finally {
        setAiLoading(false);
      }
    },
    [aiCacheLoading, aiLoading, aiNoticeAccepted, canUseAiSummary, month, userId]
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <HeaderSkeleton />
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className={`${CARD} h-[210px] animate-pulse`} />
          <div className={`${CARD} h-[210px] animate-pulse`} />
        </div>
        <div className={`${CARD} h-[320px] animate-pulse`} />
      </div>
    );
  }

  if (!data) {
    return (
      <section className={CARD}>
        <div className="text-base font-semibold text-text-primary">자산 현황</div>
        <div className="mt-2 text-sm text-text-muted">{error ?? '데이터가 없습니다'}</div>
        <button className={`${ICON_BTN} mt-4 gap-2`} onClick={fetchReport}>
          <MdRefresh className="text-lg" />
          다시 불러오기
        </button>
      </section>
    );
  }

  const current = data.current;
  const comp = composition(current);
  const previousSnapshot =
    data.snapshots.find((snapshot) => snapshot.month === moveMonth(current.month, -1)) ??
    data.snapshots[data.snapshots.length - 2] ??
    null;
  const investmentChange = data.report.investment.monthlyChangeKrw ?? 0;
  const anyAsset = (s: Snapshot) => [s.cashKrw, s.investmentKrw, s.savingsKrw, s.otherKrw].some((v) => v !== 0);
  const hasAssets = anyAsset(current);
  const hasPreviousAssets = previousSnapshot != null && anyAsset(previousSnapshot);
  // 수입·지출·자산 중 하나라도 있는가
  const hasAnything = hasAssets || current.monthlyIncomeKrw !== 0 || current.monthlyExpenseKrw !== 0;
  const savingsAmountMomPercent = percentChange(current.monthlySavingsKrw, previousSnapshot?.monthlySavingsKrw);
  const previousSavingsRate =
    previousSnapshot && previousSnapshot.monthlyIncomeKrw > 0
      ? (previousSnapshot.monthlySavingsKrw / previousSnapshot.monthlyIncomeKrw) * 100
      : null;
  const savingsRateDelta =
    data.report.savingsRate != null && previousSavingsRate != null ? data.report.savingsRate - previousSavingsRate : null;
  const investmentBalanceMomPercent =
    previousSnapshot && previousSnapshot.investmentKrw > 0 ? (investmentChange / previousSnapshot.investmentKrw) * 100 : null;
  const netOperatingFlow = current.monthlyIncomeKrw - current.monthlyExpenseKrw;
  const afterSavingsCashFlow = netOperatingFlow - current.monthlySavingsKrw;
  const accountAdjustment = data.report.accountAdjustmentKrw ?? 0;
  const newGoal = data.report.newGoalKrw ?? 0;
  // 저축은 현금 → 저축으로 자리를 옮긴 돈이라 총자산을 바꾸지 않는다. 원인에 넣으면 같은 금액이 '기타'에서 빠져 나온다.
  const otherAdjustment =
    current.totalMomDelta == null
      ? null
      : current.totalMomDelta - (netOperatingFlow + investmentChange + accountAdjustment + newGoal);
  // 이름만으로 아는 것(수입·소비)에는 설명을 붙이지 않는다
  const changeDrivers: { key: string; label: string; description?: string; value: number }[] =
    current.totalMomDelta == null
      ? []
      : [
          {
            key: 'income',
            label: '수입',
            value: current.monthlyIncomeKrw,
          },
          {
            key: 'expense',
            label: '지출',
            value: -current.monthlyExpenseKrw,
          },
          {
            key: 'investment',
            label: '투자 변동',
            description: '증권 자산 평가금액 변화',
            value: investmentChange,
          },
          ...(accountAdjustment !== 0
            ? [
                {
                  key: 'account',
                  label: '계좌 잔액 맞춤',
                  description: '잔액 맞추기 차이와 새로 등록한 계좌',
                  value: accountAdjustment,
                },
              ]
            : []),
          {
            key: 'goal',
            label: '새 저축 목표',
            description: '목표를 만들 때 이미 모여 있던 돈',
            value: newGoal,
          },
          {
            key: 'other',
            label: '기타',
            description: '위 항목으로 설명되지 않는 차이',
            value: otherAdjustment ?? 0,
          },
          // ₩0짜리 줄은 원인이 아니다
        ].filter((item) => item.value !== 0);
  const maxDriverAmount = Math.max(1, ...changeDrivers.map((item) => Math.abs(item.value)));
  const strongestDriver = changeDrivers.reduce<(typeof changeDrivers)[number] | null>((strongest, item) => {
    if (!strongest || Math.abs(item.value) > Math.abs(strongest.value)) return item;
    return strongest;
  }, null);
  const {
    brokerStats,
    activeInvestmentBroker,
    visibleInvestmentAccounts,
    visibleInvestmentPositions,
    visibleInvestmentTotalKrw,
    visibleInvestmentCashKrw,
    visibleInvestmentPnlKrw,
    totalInvestmentCashKrw,
    investmentCashRatio,
    visibleInvestmentWeight,
    investmentBalanceChartData,
    investmentBalanceDelta,
  } = investmentDerived;
  const totalDaysInSelectedMonth = daysInMonth(current.month);
  const elapsedDays = elapsedDaysInMonth(current.month);
  const expenseBudgetRemaining =
    data.report.expenseBudgetKrw > 0 ? data.report.expenseBudgetKrw - current.monthlyExpenseKrw : null;
  const averageDailyExpense = elapsedDays > 0 ? current.monthlyExpenseKrw / elapsedDays : 0;
  const remainingDailyBudget =
    expenseBudgetRemaining == null
      ? null
      : dailyBudget(expenseBudgetRemaining, Number(current.month.slice(0, 4)), Number(current.month.slice(5, 7)));
  const expenseTrendRows = data.report.dailyExpenses.slice(0, Math.max(1, elapsedDays));
  const latestExpensePace = expenseTrendRows[expenseTrendRows.length - 1]?.budgetPaceKrw ?? null;
  const expensePaceDelta = latestExpensePace == null ? null : current.monthlyExpenseKrw - latestExpensePace;
  const [shownYear, shownMonth] = month.split('-').map(Number);
  const { self: monthName, prev: prevMonthName } = monthWords(shownYear, shownMonth);
  const isOngoing = elapsedDays < totalDaysInSelectedMonth;
  // 첫 주에는 말하지 않는다 — 1일에 월세가 나가면 '월말 예상 2,000만 원'이 된다. 끝난 달은 위의 합계와 같은 값이다
  const projectedMonthlyExpense =
    isOngoing && elapsedDays >= 7 ? (current.monthlyExpenseKrw / elapsedDays) * totalDaysInSelectedMonth : 0;
  const projectedBudgetDelta =
    data.report.expenseBudgetKrw > 0 ? projectedMonthlyExpense - data.report.expenseBudgetKrw : null;
  const expenseCategories = data.report.expenseCategories ?? data.report.topExpenseCategories ?? [];
  const topExpenseCategory = expenseCategories[0] ?? null;
  const topExpenseShare =
    topExpenseCategory && current.monthlyExpenseKrw > 0
      ? (topExpenseCategory.amount / current.monthlyExpenseKrw) * 100
      : null;
  const savingsGoalRemaining = data.report.primarySavingsGoal
    ? Math.max(data.report.primarySavingsGoal.targetAmount - data.report.primarySavingsGoal.currentAmount, 0)
    : null;
  const totalSavingsGoalRemaining = data.report.savingsGoals.reduce(
    (sum, goal) => sum + Math.max(goal.targetAmount - goal.currentAmount, 0),
    0
  );
  const savingsGoalMonthsLeft =
    savingsGoalRemaining != null && data.report.primarySavingsGoal && data.report.primarySavingsGoal.monthlyDepositKrw > 0
      ? Math.ceil(savingsGoalRemaining / data.report.primarySavingsGoal.monthlyDepositKrw)
      : null;
  const emergencyTone: CheckTone =
    data.report.emergencyMonths == null
      ? 'neutral'
      : data.report.emergencyMonths >= CHECK_THRESHOLDS.emergencyMonths
        ? 'good'
        : data.report.emergencyMonths >= 3
          ? 'warn'
          : 'bad';
  const savingsRateTone: CheckTone =
    data.report.savingsRate == null
      ? 'neutral'
      : data.report.savingsRate >= CHECK_THRESHOLDS.savingsRate
        ? 'good'
        : data.report.savingsRate >= 15
          ? 'warn'
          : 'bad';
  const expenseBudgetTone: CheckTone =
    data.report.expenseBudgetUsedPercent == null
      ? 'neutral'
      : data.report.expenseBudgetUsedPercent <= CHECK_THRESHOLDS.expenseBudgetUsed
        ? 'good'
        : data.report.expenseBudgetUsedPercent <= 100
          ? 'warn'
          : 'bad';
  const investmentCashTone: CheckTone =
    investmentCashRatio == null
      ? 'neutral'
      : investmentCashRatio <= CHECK_THRESHOLDS.investmentCashRatio
        ? 'good'
        : investmentCashRatio <= 10
          ? 'warn'
          : 'bad';
  // 증권 계좌가 없는 사람에게 투자 ₩0 줄을 보여주지 않는다
  const hasInvestment = current.investmentKrw !== 0 || (previousSnapshot?.investmentKrw ?? 0) !== 0 || totalInvestmentCashKrw !== 0;
  const lastHoldingDay = visibleInvestmentAccounts.map((account) => account.snapshotDate.slice(0, 10)).sort().at(-1);
  const holdingsDate = lastHoldingDay ? `${Number(lastHoldingDay.slice(5, 7))}월 ${Number(lastHoldingDay.slice(8, 10))}일` : null;
  const shares = comp.filter((item) => item.key !== 'investment' || hasInvestment).map((item) => {
    // 전월도 같은 방식(양수 합계 기준)으로 계산해야 증감이 맞는다
    const prevRatio = previousSnapshot && hasPreviousAssets
      ? composition(previousSnapshot).find((prev) => prev.key === item.key)?.ratio ?? 0
      : null;
    const delta = prevRatio === null || item.negative ? null : item.ratio - prevRatio;
    return {
      key: item.key,
      label: item.label,
      ratio: item.ratio,
      ratioText: item.negative ? '제외' : undefined,
      color: item.color,
      value: money(item.value),
      valueClass: item.negative ? 'text-accent-coral' : undefined,
      note: delta !== null && Math.abs(delta) >= 0.05 ? percentagePoint(delta) : undefined,
      isEmpty: item.value === 0,
    };
  }).filter((share) => !share.isEmpty || share.note);
  const monthChecks = [
    {
      key: 'emergency',
      label: '비상금',
      value: data.report.emergencyMonths == null ? UNKNOWN : `${Math.max(0, data.report.emergencyMonths).toFixed(1)}개월`,
      sub: '최근 지출 기준 현금 여력',
      tone: emergencyTone,
    },
    {
      key: 'savingsRate',
      label: '저축률',
      value: ratioText(data.report.savingsRate, 0),
      sub: savingsRateDelta == null
          ? '수입 가운데 저축한 몫'
          : Math.abs(savingsRateDelta) < 0.05
            ? `${prevMonthName}과 같습니다`
            : `${prevMonthName}보다 ${percentagePoint(savingsRateDelta)}`,
      tone: savingsRateTone,
    },
    {
      key: 'expenseBudget',
      label: '예산',
      value: data.report.expenseBudgetUsedPercent == null ? UNKNOWN : `${data.report.expenseBudgetUsedPercent}% 사용`,
      sub:
        expenseBudgetRemaining == null
          ? undefined
          : expenseBudgetRemaining >= 0
            ? `${money(expenseBudgetRemaining)} 남음`
            : `${money(Math.abs(expenseBudgetRemaining))} 초과`,
      tone: expenseBudgetTone,
    },
    ...(hasInvestment
      ? [{
          key: 'investmentCash',
          label: '투자 현금',
          value: ratioText(investmentCashRatio, 1),
          sub: `계좌 현금 ${money(totalInvestmentCashKrw)}`,
          tone: investmentCashTone,
        }]
      : []),
  ].filter((item) => item.value !== UNKNOWN);
  const monthlyStatusItems = [
    {
      key: 'netFlow',
      // 저축이 없으면 '저축 후'도 같은 금액이라 한 줄로 끝낸다
      label: current.monthlySavingsKrw === 0 ? '남은 돈' : '저축 전 남은 돈',
      value: formatSignedCurrency(netOperatingFlow),
      sub: `수입 ${money(current.monthlyIncomeKrw)}${DOT}지출 ${money(current.monthlyExpenseKrw)}`,
      tone: positiveGoodClass(netOperatingFlow),
    },
    ...(current.monthlySavingsKrw !== 0
      ? [{
          key: 'afterSavings',
          label: '저축 후 남은 돈',
          value: formatSignedCurrency(afterSavingsCashFlow),
          sub: `저축 ${money(current.monthlySavingsKrw)}`,
          tone: positiveGoodClass(afterSavingsCashFlow),
        }]
      : []),
    ...(hasInvestment
      ? [{
          key: 'investmentEffect',
          label: '투자 변동',
          value: formatSignedCurrency(investmentChange),
          sub: `평가손익 ${formatSignedCurrency(current.investmentPnlKrw)}`,
          tone: signedAmountClass(investmentChange),
        }]
      : []),
  ];
  const hasAiSummary = aiSummary?.month === current.month;
  const maxExpenseCategoryAmount = Math.max(1, ...expenseCategories.map((category) => category.amount));
  const hasCategoryBudget = expenseCategories.some((category) => category.usedPercent != null);
  return (
    // 달을 바꾸는 동안 앞 달 숫자를 새 달 것으로 읽지 않게 흐리게 둔다
    <div className={`space-y-4 animate-[fadeIn_0.2s_ease-out] ${isStale ? '[&>*:not(:first-child)]:opacity-50' : ''}`} aria-busy={isStale}>
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 좁은 화면(확대 보기 375px)에서 제목이 '자산 …'으로 잘린다 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="hidden text-2xl font-bold tracking-tight text-text-primary lg:block">자산 현황</h1>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/assets/year"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdCalendarMonth className="text-lg" />
            <span className="hidden sm:inline">연간 보기</span>
            <span className="sm:hidden" aria-hidden>연간</span>
            <span className="sr-only sm:hidden">연간 보기</span>
          </Link>
          <MonthStepper month={month} onChange={setMonth} />
        </div>
      </div>

      {error && (
        <p role="alert" className={`${CARD} text-sm text-accent-coral`}>{error}</p>
      )}

      {!hasAssets && !hasPreviousAssets && current.liabilityKrw === 0 ? (
        <section className={CARD}>
          <EmptyState title="자산을 등록해보세요" action={{ label: '계좌 등록', href: '/accounts' }}>
            계좌 잔액이나 저축을 등록하면 어디에 얼마가 있는지 나눠 보여줍니다
          </EmptyState>
        </section>
      ) : (
      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        {/* 홈 요약과 같은 짜임: 왼쪽 큰 숫자, 오른쪽 줄 */}
        <section className={`${CARD} sm:flex sm:flex-wrap sm:items-center sm:gap-x-8 lg:content-center`}>
          <div className="sm:flex-1">
          <div className="text-sm text-text-secondary">총 자산</div>
          <div
            className={`mt-1 tabular-nums font-bold leading-tight tracking-tight whitespace-nowrap text-text-primary ${heroSize(money(current.totalAssetKrw))}`}
          >
            {money(current.totalAssetKrw)}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {previousSnapshot && !hasPreviousAssets ? (
              // 지난달엔 자산 기록이 없었다 — 전액이 '늘어난 돈'은 아니다
              <span className="text-text-muted">{hasAssets ? `${monthName}부터 기록했습니다` : '아직 등록한 자산이 없습니다'}</span>
            ) : current.totalMomDelta != null ? (
              <>
                <span className="text-text-muted">{prevMonthName}보다</span>
                <span className={`font-semibold tabular-nums whitespace-nowrap ${signedAmountClass(current.totalMomDelta)}`}>
                  {formatSignedCurrency(current.totalMomDelta)}
                </span>
                {current.totalMomPercent != null && <span className="text-text-muted max-[359px]:hidden">({percent(current.totalMomPercent)})</span>}
              </>
            ) : (
              <span className="text-sm text-text-muted">
                {isOngoing ? '지난달 기록이 쌓이면 견줘 보여줍니다' : `${prevMonthName} 기록이 없습니다`}
              </span>
            )}
          </div>
          </div>
          {current.liabilityKrw > 0 && (
            <dl className="mt-4 divide-y divide-[var(--border)] border-t border-[var(--border)] pt-1 text-sm tabular-nums sm:mt-0 sm:min-w-[220px] sm:flex-1 sm:border-l sm:border-t-0 sm:pl-8 sm:pt-0">
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-text-muted">부채</dt>
                <dd className="font-semibold text-text-secondary">{formatSignedCurrency(-current.liabilityKrw)}</dd>
              </div>
              <div className="flex justify-between gap-3 pt-2.5 sm:pb-2.5">
                <dt className="text-text-muted">순자산</dt>
                <dd className="font-semibold">{money(current.totalAssetKrw - current.liabilityKrw)}</dd>
              </div>
            </dl>
          )}
        </section>

        <section className={CARD}>
          <CardTitle className="mb-4">자산 구성비</CardTitle>
          {!hasAssets ? (
            <EmptyState action={{ label: '계좌 등록', href: '/accounts' }}>
              계좌 잔액이나 저축을 등록하면 어디에 얼마가 있는지 나눠 보여줍니다
            </EmptyState>
          ) : (<>
          {/* 비율·지난달 대비·금액을 한 줄에. 전에는 '구성비 변화' 카드가 따로 있어 같은 네 항목을 두 번 읽었다 */}
          <ShareBar
            items={shares}
          />
          {previousSnapshot && shares.some((share) => share.note) && <p className="mt-3 text-xs text-text-muted">%p는 {monthLabel(previousSnapshot.month)}보다 달라진 비중입니다</p>}
          {comp.some((item) => item.negative) && (
            <p className="mt-4 text-xs text-text-muted">
              마이너스인 항목은 비율 계산에서 뺐습니다. 현금은 가계부에 기록한 수입·지출로 계산돼, 앱을 쓰기 전 잔액이 없으면 마이너스가 될 수 있습니다.
            </p>
          )}
          </>)}
        </section>
      </div>
      )}

      {/* 결산·지표·리포트. 한 번도 적은 것이 없으면 0과 '-'만 늘어서므로 통째로 접는다 */}
      {hasAnything && (<>
      <section className={CARD}>
        <CardTitle
          className=""
          action={
            isPlanLoading ? (
              <span className="text-sm text-text-muted">확인 중</span>
            ) : canUseAiSummary ? (
              <button
                type="button"
                className="-my-2 inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm font-medium text-accent-blue transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => fetchAiSummary(hasAiSummary)}
                disabled={aiLoading || aiCacheLoading}
              >
                <MdAutoAwesome aria-hidden className="text-base" />
                {aiLoading ? '생성 중…' : aiCacheLoading ? '확인 중…' : hasAiSummary ? '다시 생성' : '생성'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                <MdLock aria-hidden className="text-sm" /> ULTIMATE 전용
              </span>
            )
          }
        >
          AI 한 줄 평
        </CardTitle>
        {!aiNoticeAccepted && canUseAiSummary && (
          <p className="mt-2 max-w-3xl text-xs leading-5 text-text-muted">
            AI 한 줄 평은 회원님의 자산 요약 지표(금액·비율 등)를 OpenAI에 전송해 생성됩니다.
            보유 종목명·목표명 등 세부는 전송하지 않습니다.
          </p>
        )}

        {aiLoading ? (
          // 글이 들어올 자리. 비워 두면 카드가 줄었다 늘어 아래 화면이 튄다
          <div className="mt-4 space-y-3 pb-1" role="status">
            <span className="sr-only">AI 한 줄 평을 생성하고 있습니다</span>
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : aiError ? (
          <p role="alert" className="mt-3 text-sm font-medium text-accent-coral">{aiError}</p>
        ) : hasAiSummary ? (
          <AiSummaryText text={aiSummary?.text ?? ''} />
        ) : !isPlanLoading && !canUseAiSummary ? (
          <p className="mt-3 text-sm text-text-muted">현재 요금제에서는 사용할 수 없습니다</p>
        ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={CARD}>
          <CardTitle className="mb-4">월간 결산</CardTitle>
          <DetailRows rows={monthlyStatusItems} />
        </section>

        <section className={CARD}>
          <CardTitle className="mb-4" count={`${elapsedDays}/${totalDaysInSelectedMonth}일`}>{monthName} 체크</CardTitle>
          {monthChecks.length > 0 ? (
            <DetailRows rows={monthChecks.map((item) => ({ ...item, tone: undefined, mark: checkMark(item.tone) }))} />
          ) : (
            <p className="text-sm text-text-muted">수입과 지출을 기록하면 비상금·저축률·예산을 점검합니다</p>
          )}
        </section>
      </div>

      <section className={CARD}>
          <CardTitle
            className="mb-4"
            sub={
              strongestDriver
                ? `가장 크게 작용한 요인은 '${strongestDriver.label}'입니다`
                : current.totalMomDelta === null
                  ? isOngoing ? '지난달 기록이 쌓이면 수입·지출·투자 변동으로 나눠 보여줍니다' : `견줄 ${prevMonthName} 기록이 없습니다`
                  : `${prevMonthName}과 달라진 것이 없습니다`
            }
          >
            자산 변화 원인
          </CardTitle>
          {changeDrivers.length > 0 && (
            <DetailRows
              rows={changeDrivers.map((item) => ({
                key: item.key,
                label: item.label,
                sub: item.description,
                value: formatSignedCurrency(item.value),
                tone: signedAmountClass(item.value),
                // 0이 아니면 아주 작아도 자국은 남긴다 — 빈 막대는 '없음'으로 읽힌다
                bar: item.value === 0 ? 0 : Math.max(1, Math.round((Math.abs(item.value) / maxDriverAmount) * 100)),
              }))}
            />
          )}

          {/* 월 비교는 월말에 저장해 둔 달만 고른다. 저장한 달이 없으면 눌러도 '기록이 부족합니다'뿐이다 */}
          {data.snapshots.some((snapshot) => snapshot.sourceStatus !== 'computed') && (
            <Link
              href="/assets/compare"
              className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg text-sm text-accent-blue transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
            >
              두 달을 직접 비교하기
              <MdCompareArrows className="text-lg" aria-hidden />
            </Link>
          )}
      </section>

      <section className="space-y-4">
        {/* 고르기 → 고른 것 하나. 카드 셋을 늘어놓으면 같은 금액을 카드와 분석에서 두 번 읽었다 */}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold tracking-tight text-text-primary sm:text-xl">{fullMonthLabel(current.month)} 리포트</h2>
          <Segmented label="리포트 종류" options={REPORTS} value={selectedReport} onChange={setSelectedReport} className="sm:w-80" />
        </div>

        {selectedReport === 'expense' && (
          <section className={CARD}>
            <ReportHero
              label={`${monthName} 지출`}
              value={money(current.monthlyExpenseKrw)}
              // 아직 한 푼도 안 쓴 날에 '-100%'라고 하지 않는다
              delta={current.monthlyExpenseKrw > 0 ? data.report.expenseMomPercent : null}
              deltaClass={expenseChangeClass(data.report.expenseMomPercent)}
              versus={isOngoing ? '지난달 이맘때' : prevMonthName}
              sub={`일평균 ${money(averageDailyExpense)}`}
            />
            <StatRows
              className={STATS}
              items={[
                {
                  label: '월말 예상',
                  value: projectedMonthlyExpense > 0 ? money(projectedMonthlyExpense) : UNKNOWN,
                  tone: projectedBudgetDelta != null && projectedBudgetDelta > 0 ? 'text-accent-coral' : undefined,
                },
                {
                  label: expenseBudgetRemaining != null && expenseBudgetRemaining < 0 ? '예산 초과' : '남은 예산',
                  value: expenseBudgetRemaining == null ? UNKNOWN : money(Math.abs(expenseBudgetRemaining)),
                  tone: expenseBudgetRemaining != null && expenseBudgetRemaining < 0 ? 'text-accent-coral' : undefined,
                },
                { label: '하루 쓸 수 있는 돈', value: remainingDailyBudget == null ? UNKNOWN : money(remainingDailyBudget) },
                {
                  label: '가장 많이 쓴 곳',
                  value: topExpenseCategory
                    ? `${topExpenseCategory.name} ${topExpenseShare == null ? UNKNOWN : `${topExpenseShare.toFixed(0)}%`}`
                    : UNKNOWN,
                },
              ].filter((item) => item.value !== UNKNOWN)}
            />

            <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
            <div className={INSET}>
              <h3 className="text-sm font-semibold text-text-primary sm:text-base">일별 누적 지출</h3>
              {/* 그래프보다 결론 먼저 */}
              <p className="mb-3 mt-1 text-sm text-text-muted tabular-nums">
                {expensePaceDelta == null ? (
                  '예산을 정하면 얼마나 빠르게 쓰는지 견줘 보여줍니다'
                ) : (
                  <>
                    예산보다{' '}
                    <span className={`whitespace-nowrap font-medium ${positiveGoodClass(-expensePaceDelta)}`}>
                      {money(Math.abs(expensePaceDelta))} {expensePaceDelta <= 0 ? '덜' : '더'}
                    </span>{' '}
                    썼습니다
                  </>
                )}
              </p>
              <div className="h-[220px] min-w-0">
                <ExpenseCumulativeChart data={expenseTrendRows} hasBudget={data.report.expenseBudgetKrw > 0} />
              </div>
              <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-text-muted">
                {[
                  { label: '쓴 돈', line: 'border-solid border-accent-coral' },
                  ...(data.report.expenseBudgetKrw > 0 ? [{ label: '예산대로라면', line: 'border-dashed border-accent-yellow' }] : []),
                  { label: '추세', line: 'border-dotted border-accent-blue' },
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5">
                    <span aria-hidden className={`w-4 border-t-2 ${item.line}`} />
                    {item.label}
                  </li>
                ))}
              </ul>
            </div>

            <div className={INSET}>
              <h3 className="mb-3 text-sm font-semibold text-text-primary sm:text-base">카테고리별 지출</h3>
              {expenseCategories.length === 0 ? (
                <div className="py-8 text-center text-sm text-text-muted">{monthName} 지출 기록이 없습니다</div>
              ) : (
                <ul className="flat-list">
                  {expenseCategories.map((category) => {
                    // 막대의 기준은 하나만 — 예산 있는 것과 없는 것을 섞으면 예산 없는 쪽이 더 많이 쓴 것처럼 보인다
                    const width = !hasCategoryBudget
                      ? Math.round((category.amount / maxExpenseCategoryAmount) * 100)
                      : category.usedPercent == null
                        ? null
                        : Math.min(category.usedPercent, 100);
                    const remaining = category.budgetKrw == null ? null : category.budgetKrw - category.amount;
                    return (
                      <li key={category.categoryId} className="flat-row">
                        {/* 이름이 길면 금액을 다음 줄로 — 한 줄에 버티면 이름이 한 글자씩 세로로 늘어선다 */}
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                          <span className="min-w-0 [overflow-wrap:anywhere] text-text-secondary">{category.name}</span>
                          <span className="ml-auto shrink-0 font-semibold tabular-nums">{money(category.amount)}</span>
                        </div>
                        {width != null && (
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-secondary">
                            <div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: category.color ?? COLORS.expense }} />
                          </div>
                        )}
                        {remaining != null && (
                          <div className="mt-1 flex justify-between gap-2 text-xs tabular-nums text-text-muted">
                            <span className="whitespace-nowrap">예산 {category.usedPercent}% 사용</span>
                            <span className={`whitespace-nowrap ${remaining < 0 ? 'font-semibold text-accent-coral' : ''}`}>
                              {remaining >= 0 ? `${money(remaining)} 남음` : `${money(-remaining)} 초과`}
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            </div>
          </section>
        )}

        {selectedReport === 'savings' && (
          <section className={CARD}>
            <ReportHero
              label={`${monthName} 저축`}
              value={money(current.monthlySavingsKrw)}
              delta={savingsAmountMomPercent}
              deltaClass={positiveGoodClass(savingsAmountMomPercent)}
              versus={prevMonthName}
              sub={data.report.savingsRate == null ? `${monthName} 수입 기록이 없습니다` : `저축률 ${ratioText(data.report.savingsRate, 0)}`}
            />
            <StatRows
              className={STATS}
              items={[
                { label: '저축 후 남은 돈', value: money(afterSavingsCashFlow), tone: afterSavingsCashFlow < 0 ? 'text-accent-coral' : undefined },
                { label: '목표까지 남은 돈', value: data.report.savingsGoals.length === 0 ? UNKNOWN : money(totalSavingsGoalRemaining) },
                ...(data.report.primarySavingsGoal
                  ? [{ label: '대표 목표까지', value: savingsGoalMonthsLeft == null ? UNKNOWN : `지금 속도로 ${savingsGoalMonthsLeft}개월` }]
                  : []),
              ].filter((item) => item.value !== UNKNOWN)}
            />

            {data.report.savingsGoals.length > 0 ? (
              <div className={INSET}>
                <h3 className="mb-3 text-sm font-semibold text-text-primary sm:text-base">
                  저축 목표 <span className="font-normal text-text-muted">{data.report.savingsGoals.length}</span>
                </h3>
                <ul className="flat-list">
                  {data.report.savingsGoals.map((goal) => {
                    const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
                    const monthsLeft = goal.monthlyDepositKrw > 0 ? Math.ceil(remaining / goal.monthlyDepositKrw) : null;
                    return (
                      <li key={goal.id} className="flat-row">
                        <div className="flex items-baseline justify-between gap-3 text-sm sm:text-base">
                          <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{goal.name}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{goal.progressPercent}%</span>
                        </div>
                        <p className="mt-0.5 text-xs text-text-muted tabular-nums sm:text-sm">
                          {goal.isPrimary && <span className="font-medium text-accent-yellow">대표{DOT}</span>}
                          <span className="whitespace-nowrap">{targetMonthLabel(goal.targetYear, goal.targetMonth)} 목표</span>
                          {DOT}
                          <span className="whitespace-nowrap">{money(goal.currentAmount)}</span> / <span className="whitespace-nowrap">{money(goal.targetAmount)}</span>
                        </p>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-secondary">
                          <div className="h-full rounded-full bg-accent-blue" style={{ width: `${Math.min(goal.progressPercent, 100)}%` }} />
                        </div>
                        <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-text-muted tabular-nums">
                          <span>{money(remaining)} 남음{monthsLeft != null && `${DOT}지금 속도로 ${monthsLeft}개월`}</span>
                          <span className="whitespace-nowrap">{monthName} {formatSignedCurrency(goal.monthlyDepositKrw)}</span>
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <div className={INSET}>
                <EmptyState action={{ label: '목표 만들기', href: '/savings' }}>모을 금액과 날짜를 정하면 여기서 진행률을 보여줍니다</EmptyState>
              </div>
            )}
          </section>
        )}

        {selectedReport === 'investment' && !hasInvestment && brokerStats.length === 0 && (
          <section className={CARD}>
            <EmptyState action={{ label: '증권사 연결', href: '/investments' }}>
              증권 계좌를 연결하면 평가금액과 손익, 보유 종목을 달마다 모아 보여줍니다
            </EmptyState>
          </section>
        )}
        {selectedReport === 'investment' && (hasInvestment || brokerStats.length > 0) && (
          <section className={CARD}>
            <ReportHero
              label={`${monthName} 투자 변동`}
              value={formatSignedCurrency(investmentChange)}
              valueClass={signedAmountClass(investmentChange)}
              delta={investmentBalanceMomPercent}
              deltaClass={signedAmountClass(investmentBalanceMomPercent)}
              versus={prevMonthName}
              sub={`현금 비중 ${ratioText(investmentCashRatio, 1)}`}
            />
            {data.report.investment.snapshotDateCount > 1 && (
              <div className="mt-3 text-xs text-text-muted">
                계좌별 최신 스냅샷 기준일이 달라 일부 종목은 다른 날짜 기준으로 집계했습니다
              </div>
            )}

            {brokerStats.length > 0 && (
              <Segmented
                label="증권사"
                options={[{ value: 'ALL', label: '전체' }, ...brokerStats.map((stat) => ({ value: stat.broker, label: brokerName(stat.broker) }))]}
                value={activeInvestmentBroker}
                onChange={setSelectedInvestmentBroker}
                className="mt-4 sm:max-w-sm"
              />
            )}

            <StatRows
              className={STATS}
              items={[
                { label: '평가금액', value: money(visibleInvestmentTotalKrw) },
                { label: '계좌 현금', value: money(visibleInvestmentCashKrw) },
                ...(activeInvestmentBroker === 'ALL'
                  ? []
                  : [{ label: '투자 내 비중', value: visibleInvestmentWeight == null ? UNKNOWN : `${visibleInvestmentWeight.toFixed(1)}%` }]),
                { label: '평가손익', value: formatSignedCurrency(visibleInvestmentPnlKrw), tone: pnlClass(visibleInvestmentPnlKrw) },
              ].filter((item) => item.value !== UNKNOWN)}
            />

            <div className={INSET}>
              <h3 className="text-sm font-semibold text-text-primary sm:text-base">일별 투자 잔고</h3>
              <p className="mb-3 mt-1 text-sm text-text-muted tabular-nums">
                {investmentBalanceDelta == null ? (
                  '하루에 한 번, 계좌 현금까지 더해 기록합니다'
                ) : (
                  <>
                    월초보다{' '}
                    <span className={`whitespace-nowrap font-medium ${signedAmountClass(investmentBalanceDelta)}`}>{formatSignedCurrency(investmentBalanceDelta)}</span>
                    {DOT}
                    <span className="whitespace-nowrap">계좌 현금 포함</span>
                  </>
                )}
              </p>
              {investmentBalanceChartData.length === 0 ? (
                <div className="flex h-[120px] items-center justify-center text-sm text-text-muted">
                  이 달의 잔고 기록이 없습니다
                </div>
              ) : (
                <div className="h-[220px] min-w-0">
                  <InvestmentBalanceChart data={investmentBalanceChartData} />
                </div>
              )}
            </div>

            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="text-sm font-semibold text-text-primary sm:text-base">보유 종목</h3>
                {holdingsDate && <span className="text-xs text-text-muted">{holdingsDate} 기준{DOT}평가금액순</span>}
              </div>
              {visibleInvestmentPositions.length === 0 ? (
                <div className="py-6 text-center text-sm text-text-muted">
                  이 달에 보유한 종목이 없습니다
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-4 md:hidden">
                    {groupPositionsByBroker(visibleInvestmentPositions).map((group) => (
                      <div key={group.broker}>
                        <div className="mb-2 text-xs font-bold text-text-muted">{brokerName(group.broker)}</div>
                        <div className="divide-y divide-[var(--border)]">
                          {group.positions.map((position) => (
                            <div
                              key={`${position.accountId}-${position.symbol}`}
                              className="py-3"
                            >
                              <div className="flex items-baseline justify-between gap-3 text-sm">
                                <div className="font-medium text-text-primary [overflow-wrap:anywhere]">{position.name || position.symbol}</div>
                                <div className="shrink-0 whitespace-nowrap text-right font-semibold tabular-nums text-text-primary">
                                  {money(position.marketValueKrw)}
                                </div>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-3 text-xs">
                                <div className="tabular-nums text-text-muted">
                                  {position.name && position.name !== position.symbol ? `${position.symbol} · ` : ''}
                                  {quantity(position.quantity)}주
                                </div>
                                <div className={`shrink-0 text-right tabular-nums font-semibold ${pnlClass(position.unrealizedPnlKrw)}`}>
                                  {formatSignedCurrency(position.unrealizedPnlKrw)} ({percent(position.pnlRate == null ? null : position.pnlRate * 100)})
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-xs text-text-muted">
                          <th scope="col" className="py-2 pr-3 font-medium">종목</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">수량</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">현재가</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">비중</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">평가금액</th>
                          <th scope="col" className="py-2 pl-3 text-right font-medium">평가손익</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums">
                        {visibleInvestmentPositions.map((position) => {
                          const weight =
                            visibleInvestmentTotalKrw > 0
                              ? (position.marketValueKrw / visibleInvestmentTotalKrw) * 100
                              : null;
                          return (
                            <tr key={`${position.accountId}-${position.symbol}`} className="border-b border-[var(--border)] last:border-b-0">
                              <th scope="row" className="py-3 pr-3 font-medium text-text-primary">
                                <span className="[overflow-wrap:anywhere]">{position.name || position.symbol}</span>
                                <span className="mt-0.5 block text-xs font-normal text-text-muted">
                                  {position.name && position.name !== position.symbol ? `${position.symbol} · ` : ''}
                                  {brokerName(position.broker)}
                                </span>
                              </th>
                              <td className="px-3 py-3 text-right text-text-secondary">{quantity(position.quantity)}</td>
                              <td className="whitespace-nowrap px-3 py-3 text-right text-text-secondary">
                                {position.lastPrice == null
                                  ? UNKNOWN
                                  : position.currency === 'USD'
                                    ? `$${position.lastPrice.toLocaleString('ko-KR')}`
                                    : formatCurrency(position.lastPrice)}
                              </td>
                              <td className="px-3 py-3 text-right text-text-secondary">{weight == null ? UNKNOWN : `${weight.toFixed(1)}%`}</td>
                              <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-text-primary">{money(position.marketValueKrw)}</td>
                              <td className={`whitespace-nowrap py-3 pl-3 text-right font-semibold ${pnlClass(position.unrealizedPnlKrw)}`}>
                                {formatSignedCurrency(position.unrealizedPnlKrw)}
                                <span className="mt-0.5 block text-xs font-medium">{percent(position.pnlRate == null ? null : position.pnlRate * 100)}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </section>
      </>)}
    </div>
  );
}

/** 달 이름을 먼저 바꾸고 리포트는 뒤이어 그린다 */
function MonthStepper({ month, onChange }: { month: string; onChange: (next: (month: string) => string) => void }) {
  const [shown, setShown] = useOptimistic(month);
  const move = (delta: number) =>
    startTransition(() => {
      setShown((value) => moveMonth(value, delta));
      onChange((value) => moveMonth(value, delta));
    });

  return (
    <div className="flex flex-1 items-center justify-between bg-bg-card border border-[var(--border)] rounded-xl relative select-none h-11 px-3 gap-1 sm:flex-none sm:justify-start sm:gap-2">
      <button
        className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="이전 달"
        onClick={() => move(-1)}
      >
        <MdChevronLeft aria-hidden className="text-2xl" />
      </button>
      <span className="min-w-[76px] whitespace-nowrap sm:min-w-[120px] text-center text-sm font-semibold text-text-secondary sm:text-base">
        {fullMonthLabel(shown)}
      </span>
      <button
        className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="다음 달"
        disabled={shown >= currentMonthKey()}
        onClick={() => move(1)}
      >
        <MdChevronRight aria-hidden className="text-2xl" />
      </button>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="h-11 w-24 rounded-xl bg-bg-card" />
      <div className="h-11 w-44 rounded-xl bg-bg-card sm:w-52" />
    </div>
  );
}

/** 리포트 맨 위: 큰 숫자 하나와 지난달 대비 */
function ReportHero({
  label,
  value,
  valueClass = 'text-text-primary',
  delta,
  deltaClass,
  versus,
  sub,
}: {
  label: string;
  value: string;
  valueClass?: string;
  /** 견준 달에서 몇 % 달라졌나. 견줄 것이 없으면 null */
  delta: number | null | undefined;
  deltaClass: string;
  /** 견준 달의 이름 */
  versus: string;
  sub: string;
}) {
  return (
    <div>
      <div className="text-sm text-text-secondary">{label}</div>
      <div className={`mt-1 whitespace-nowrap ${subHeroSize(value)} font-bold leading-tight tracking-tight tabular-nums ${valueClass}`}>{value}</div>
      <div className="mt-1 text-sm text-text-muted tabular-nums">
        <DotList
          items={[
            delta != null && Number.isFinite(delta) && (
              <>
                {comparedTo(versus, delta)} <span className={`font-medium ${moreOrLess(delta) === '비슷' ? '' : deltaClass}`}>{moreOrLess(delta)}</span>
              </>
            ),
            sub,
          ]}
        />
      </div>
    </div>
  );
}
