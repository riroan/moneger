'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { formatCurrency, formatSignedCurrency, shortMoney } from '@moneger/shared';
import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  MdAccountBalanceWallet,
  MdAutoAwesome,
  MdCalendarMonth,
  MdCheckCircle,
  MdCompareArrows,
  MdEdit,
  MdFlag,
  MdInfoOutline,
  MdLock,
  MdOutlineSavings,
  MdRefresh,
  MdShowChart,
  MdSouthEast,
  MdTrendingUp,
  MdChevronLeft,
  MdChevronRight,
} from 'react-icons/md';
import { FaPiggyBank } from 'react-icons/fa';
import { usePlan } from '@/hooks';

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
  lastInvestmentBalance: number | null;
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

const CARD = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px] sm:p-5';
const PANEL = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-secondary/60 p-4 sm:rounded-[20px] sm:p-5';
const ICON_BTN =
  'inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card px-3 text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer';

const REPORT_RANGE_MONTHS = 6;

const COLORS = {
  cash: '#60a5fa',
  investment: '#8b7cf6',
  savings: '#24b383',
  other: '#9a9a92',
  expense: '#e45f38',
  trend: '#38bdf8',
};

const CHECK_THRESHOLDS = {
  emergencyMonths: 6,
  savingsRate: 25,
  expenseBudgetUsed: 90,
  investmentCashRatio: 5,
};

const tooltipStyle = {
  backgroundColor: 'var(--bg-card)',
  border: '1px solid var(--border)',
  borderRadius: '10px',
  color: 'var(--text-primary)',
  fontSize: '12px',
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
  lastInvestmentBalance: null,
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

function percent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function ratioText(value: number | null | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${value.toFixed(digits)}%`;
}

function percentagePoint(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '-';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%p`;
}

function percentChange(currentValue: number, previousValue: number | null | undefined): number | null {
  if (previousValue == null || previousValue <= 0) return null;
  return ((currentValue - previousValue) / previousValue) * 100;
}

function monthLabel(month: string): string {
  const [, m] = month.split('-');
  return `${Number(m)}월`;
}

function dayLabel(date: string): string {
  const [, , day] = date.split('-');
  return `${Number(day)}일`;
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

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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

// 최소자승법(OLS)으로 (day, cumulativeAmount) 점들에 직선을 맞춘다.
function linearRegression(points: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const sumX = points.reduce((sum, p) => sum + p.x, 0);
  const sumY = points.reduce((sum, p) => sum + p.y, 0);
  const sumXY = points.reduce((sum, p) => sum + p.x * p.y, 0);
  const sumXX = points.reduce((sum, p) => sum + p.x * p.x, 0);
  const denominator = n * sumXX - sumX * sumX;
  if (denominator === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

/**
 * 구성비 표시용. 비율은 양수 항목 합계 기준으로 다시 계산한다 — 현금(가계부 잔액)이 마이너스면
 * 스냅샷 비율(총자산 기준)이 '현금 -142%, 기타 135%'처럼 100%를 넘어 막대도 읽을 수 없었다.
 * 마이너스 항목은 비율 0 + negative 표시(막대에서 빠지고 범례에 '제외'). 음수가 없으면 결과는 이전과 같다.
 */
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

function checkToneClass(tone: CheckTone) {
  if (tone === 'good') return 'bg-accent-mint/12 text-accent-mint';
  if (tone === 'warn') return 'bg-yellow-500/12 text-yellow-400';
  if (tone === 'bad') return 'bg-accent-coral/12 text-accent-coral';
  return 'bg-bg-secondary text-text-muted';
}

function checkToneIcon(tone: CheckTone) {
  if (tone === 'good') return <MdCheckCircle />;
  if (tone === 'neutral') return <MdInfoOutline />;
  return <MdFlag />;
}

export default function AssetsPage({ userId }: AssetsPageProps) {
  const [month, setMonth] = useState(currentMonthKey);
  const [selectedReport, setSelectedReport] = useState<'expense' | 'savings' | 'investment'>('expense');
  const [selectedInvestmentBroker, setSelectedInvestmentBroker] = useState('ALL');
  const [data, setData] = useState<AssetReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      lastInvestmentBalance,
      investmentBalanceDelta,
    };
  }, [data?.report.investment, selectedInvestmentBroker]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/assets/monthly-report?month=${month}&range=${REPORT_RANGE_MONTHS}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || '자산 리포트를 불러오지 못했습니다');
      setData(json.data as AssetReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : '자산 리포트를 불러오지 못했습니다');
    } finally {
      setLoading(false);
    }
  }, [month, userId]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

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
        const res = await fetch(`/api/assets/ai-summary?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(json.error || 'AI 한 줄 평을 불러오지 못했습니다');
        if (ignore) return;
        if (json.data) {
          setAiSummary({ month, ...(json.data as Omit<AiSummaryResult, 'month'>) });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!ignore) {
          setAiError(err instanceof Error ? err.message : 'AI 한 줄 평을 불러오지 못했습니다');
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
        if (!res.ok || !json.success) throw new Error(json.error || 'AI 한 줄 평을 불러오지 못했습니다');
        setAiSummary({ month: requestedMonth, ...(json.data as Omit<AiSummaryResult, 'month'>) });
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'AI 한 줄 평을 불러오지 못했습니다');
      } finally {
        setAiLoading(false);
      }
    },
    [aiCacheLoading, aiLoading, aiNoticeAccepted, canUseAiSummary, month, userId]
  );

  if (loading && !data) {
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
  // 저축은 현금 → 저축으로 자리를 옮긴 돈이라 총자산을 바꾸지 않는다. 원인에 넣으면 같은 금액이 '기타'에서 빠져 나온다.
  const otherAdjustment =
    current.totalMomDelta == null
      ? null
      : current.totalMomDelta - (netOperatingFlow + investmentChange + accountAdjustment);
  const changeDrivers =
    current.totalMomDelta == null
      ? []
      : [
          {
            key: 'income',
            label: '수입',
            description: '이번 달 들어온 금액',
            value: current.monthlyIncomeKrw,
            color: COLORS.savings,
            icon: <MdTrendingUp />,
          },
          {
            key: 'expense',
            label: '소비',
            description: '이번 달 빠져나간 소비',
            value: -current.monthlyExpenseKrw,
            color: COLORS.expense,
            icon: <MdSouthEast />,
          },
          {
            key: 'investment',
            label: '투자 변동',
            description: '증권 자산 평가금액 변화',
            value: investmentChange,
            color: COLORS.investment,
            icon: <MdShowChart />,
          },
          ...(accountAdjustment !== 0
            ? [
                {
                  key: 'account',
                  label: '계좌 잔액 맞춤',
                  description: '잔액 맞추기 차이와 새로 등록한 계좌',
                  value: accountAdjustment,
                  color: COLORS.savings,
                  icon: <MdOutlineSavings />,
                },
              ]
            : []),
          {
            key: 'other',
            label: '기타',
            description: '위 항목으로 설명되지 않는 차이',
            value: otherAdjustment ?? 0,
            color: COLORS.other,
            icon: <MdEdit />,
          },
        ];
  const maxDriverAmount = Math.max(1, ...changeDrivers.map((item) => Math.abs(item.value)));
  const strongestDriver = changeDrivers.reduce<(typeof changeDrivers)[number] | null>((strongest, item) => {
    if (!strongest || Math.abs(item.value) > Math.abs(strongest.value)) return item;
    return strongest;
  }, null);
  const {
    brokerStats,
    activeInvestmentBroker,
    visibleInvestmentPositions,
    visibleInvestmentTotalKrw,
    visibleInvestmentCashKrw,
    visibleInvestmentPnlKrw,
    totalInvestmentCashKrw,
    investmentCashRatio,
    visibleInvestmentWeight,
    investmentBalanceChartData,
    lastInvestmentBalance,
    investmentBalanceDelta,
  } = investmentDerived;
  const totalDaysInSelectedMonth = daysInMonth(current.month);
  const elapsedDays = elapsedDaysInMonth(current.month);
  const remainingDays = Math.max(totalDaysInSelectedMonth - elapsedDays, 0);
  const expenseBudgetRemaining =
    data.report.expenseBudgetKrw > 0 ? data.report.expenseBudgetKrw - current.monthlyExpenseKrw : null;
  const averageDailyExpense = elapsedDays > 0 ? current.monthlyExpenseKrw / elapsedDays : 0;
  const remainingDailyBudget =
    expenseBudgetRemaining != null && remainingDays > 0 ? expenseBudgetRemaining / remainingDays : null;
  const expenseTrendRows = data.report.dailyExpenses.slice(0, Math.max(1, elapsedDays));
  const latestExpensePace = expenseTrendRows[expenseTrendRows.length - 1]?.budgetPaceKrw ?? null;
  const expensePaceDelta = latestExpensePace == null ? null : current.monthlyExpenseKrw - latestExpensePace;
  const projectedMonthlyExpense = elapsedDays > 0 ? (current.monthlyExpenseKrw / elapsedDays) * totalDaysInSelectedMonth : 0;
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
  const monthChecks = [
    {
      key: 'emergency',
      label: '비상금',
      value: data.report.emergencyMonths == null ? '-' : `${data.report.emergencyMonths.toFixed(1)}개월`,
      sub: '최근 소비 기준 현금 여력',
      tone: emergencyTone,
    },
    {
      key: 'savingsRate',
      label: '저축률',
      value: ratioText(data.report.savingsRate, 0),
      sub: data.report.savingsRate == null ? '수입 데이터 없음' : `전월 대비 ${percentagePoint(savingsRateDelta)}`,
      tone: savingsRateTone,
    },
    {
      key: 'expenseBudget',
      label: '소비 예산',
      value: data.report.expenseBudgetUsedPercent == null ? '-' : `${data.report.expenseBudgetUsedPercent}% 사용`,
      sub:
        expenseBudgetRemaining == null
          ? '예산 미설정'
          : expenseBudgetRemaining >= 0
            ? `${money(expenseBudgetRemaining)} 남음`
            : `${money(Math.abs(expenseBudgetRemaining))} 초과`,
      tone: expenseBudgetTone,
    },
    {
      key: 'investmentCash',
      label: '투자 현금',
      value: ratioText(investmentCashRatio, 1),
      sub: `계좌 현금 ${money(totalInvestmentCashKrw)}`,
      tone: investmentCashTone,
    },
  ];
  const monthlyStatusItems = [
    {
      key: 'netFlow',
      label: '순현금흐름',
      value: formatSignedCurrency(netOperatingFlow),
      sub: `수입 ${money(current.monthlyIncomeKrw)} · 소비 ${money(current.monthlyExpenseKrw)}`,
      valueClass: positiveGoodClass(netOperatingFlow),
    },
    {
      key: 'afterSavings',
      label: '저축 후 남은 돈',
      value: money(afterSavingsCashFlow),
      sub: `저축 ${money(current.monthlySavingsKrw)}`,
      valueClass: positiveGoodClass(afterSavingsCashFlow),
    },
    {
      key: 'investmentEffect',
      label: '투자 변동',
      value: formatSignedCurrency(investmentChange),
      sub: `평가손익 ${formatSignedCurrency(current.investmentPnlKrw)}`,
      valueClass: signedAmountClass(investmentChange),
    },
  ];
  const maxExpenseCategoryAmount = Math.max(1, ...expenseCategories.map((category) => category.amount));
  return (
    <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 좁은 화면(확대 보기 375px)에서 제목이 '자산 …'으로 잘린다 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hidden sm:flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-text-secondary">
            <MdAccountBalanceWallet className="text-2xl" />
          </span>
          <h1 className="whitespace-nowrap text-xl font-bold tracking-tight text-text-primary sm:text-3xl">자산 현황</h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/assets/year"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdCalendarMonth className="text-lg" />
            <span className="hidden sm:inline">연간 보기</span>
            <span className="sr-only sm:hidden">연간 보기</span>
          </Link>
          <div className="flex flex-1 items-center justify-between bg-bg-card border border-[var(--border)] rounded-xl relative select-none py-2 px-3 gap-1 sm:flex-none sm:justify-start sm:gap-2">
            <button
              className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="이전 달"
              onClick={() => setMonth((value) => moveMonth(value, -1))}
            >
              <MdChevronLeft aria-hidden className="text-2xl" />
            </button>
            <span className="min-w-[76px] sm:min-w-[120px] text-center text-sm font-semibold text-text-secondary sm:text-base">
              {fullMonthLabel(month)}
            </span>
            <button
              className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="다음 달"
              disabled={month >= currentMonthKey()}
              onClick={() => setMonth((value) => moveMonth(value, 1))}
            >
              <MdChevronRight aria-hidden className="text-2xl" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-accent-coral/30 bg-accent-coral/10 px-4 py-3 text-sm text-accent-coral">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <section className={CARD}>
          <div className="text-sm text-text-secondary">총 자산</div>
          <div
            className={`mt-1 tabular-nums font-bold leading-tight tracking-tight whitespace-nowrap text-text-primary sm:text-5xl ${
              money(current.totalAssetKrw).length >= 13 ? 'text-3xl' : 'text-4xl'
            }`}
          >
            {money(current.totalAssetKrw)}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 text-sm">
            {current.totalMomDelta != null ? (
              <>
                <span className="text-text-muted">지난달보다</span>
                <span className={`font-semibold tabular-nums whitespace-nowrap ${signedAmountClass(current.totalMomDelta)}`}>
                  {formatSignedCurrency(current.totalMomDelta)}
                </span>
                <span className="text-text-muted">({percent(current.totalMomPercent)})</span>
              </>
            ) : (
              <span className="text-sm text-text-muted">전월 스냅샷 대기 중</span>
            )}
          </div>
          {current.liabilityKrw > 0 && (
            <dl className="mt-4 border-t border-[var(--border)] pt-2 text-sm tabular-nums sm:max-w-sm">
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-text-muted">부채</dt>
                <dd className="font-semibold text-text-secondary">{formatSignedCurrency(-current.liabilityKrw)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-1">
                <dt className="text-text-muted">순자산</dt>
                <dd className="font-semibold">{money(current.totalAssetKrw - current.liabilityKrw)}</dd>
              </div>
            </dl>
          )}
        </section>

        <section className={CARD}>
          <h2 className="text-base font-semibold text-text-muted">자산 구성비</h2>
          <div className="mt-4 h-5 overflow-hidden rounded-full bg-bg-primary">
            <div className="flex h-full w-full">
              {comp.map((item) => (
                <div
                  key={item.key}
                  className="border-r border-bg-card last:border-r-0"
                  style={{ width: `${item.ratio}%`, backgroundColor: item.color }}
                  title={`${item.label} ${item.ratio}%`}
                />
              ))}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {comp.map((item) => (
              <div key={item.key} className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
                  <span className="h-3 w-3 rounded-[4px]" style={{ backgroundColor: item.color }} />
                  {item.label} {item.negative ? '제외' : `${item.ratio.toFixed(0)}%`}
                </div>
                <div className={`mt-1 text-xs tabular-nums ${item.negative ? 'text-accent-coral' : 'text-text-muted'}`}>
                  {money(item.value)}
                </div>
              </div>
            ))}
          </div>
          {comp.some((item) => item.negative) && (
            <p className="mt-4 text-xs text-text-muted">
              마이너스인 항목은 비율 계산에서 뺐습니다. 현금은 가계부에 기록한 수입·지출로 계산돼, 앱을 쓰기 전 잔액이 없으면 마이너스가 될 수 있습니다.
            </p>
          )}
        </section>
      </div>

      <section className={CARD}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent-purple/15 text-accent-purple">
                <MdAutoAwesome className="text-xl" />
              </span>
              <h2 className="text-base font-semibold text-text-primary">AI 한 줄 평</h2>
            </div>
            {!aiNoticeAccepted && canUseAiSummary && (
              <p className="mt-3 max-w-3xl text-xs leading-5 text-text-muted">
                AI 한 줄 평은 회원님의 자산 요약 지표(금액·비율 등)를 OpenAI에 전송해 생성됩니다.
                보유 종목명·목표명 등 세부는 전송하지 않습니다.
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            {isPlanLoading ? (
              <span className="inline-flex h-10 items-center rounded-xl bg-bg-secondary px-3 text-xs font-semibold text-text-muted">
                확인 중
              </span>
            ) : canUseAiSummary ? (
              <>
                {aiSummary?.month === current.month ? (
                  <button
                    className={`${ICON_BTN} gap-2`}
                    onClick={() => fetchAiSummary(true)}
                    disabled={aiLoading || aiCacheLoading}
                  >
                    <MdRefresh className="text-lg" />
                    {aiLoading ? '생성 중...' : aiCacheLoading ? '확인 중...' : '다시 생성'}
                  </button>
                ) : (
                  <button
                    className={`${ICON_BTN} gap-2`}
                    onClick={() => fetchAiSummary(false)}
                    disabled={aiLoading || aiCacheLoading}
                  >
                    <MdAutoAwesome className="text-lg" />
                    {aiLoading ? '생성 중...' : aiCacheLoading ? '확인 중...' : '생성'}
                  </button>
                )}
              </>
            ) : (
              <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-bg-secondary px-3 text-xs font-semibold text-text-muted">
                <MdLock className="text-base" />
                ULTIMATE 전용
              </span>
            )}
          </div>
        </div>

        {(aiError || aiLoading || aiCacheLoading || aiSummary?.month === current.month || !canUseAiSummary) && (
        <div className="mt-4 min-h-12 rounded-xl bg-bg-secondary px-4 py-3">
          {aiError ? (
            <div className="text-sm font-semibold text-accent-coral">{aiError}</div>
          ) : aiSummary?.month === current.month ? (
            <div className="text-sm leading-6 text-text-secondary">{aiSummary.text}</div>
          ) : aiLoading ? (
            <div className="text-sm font-semibold text-text-muted">생성 중...</div>
          ) : aiCacheLoading ? (
            <div className="text-sm font-semibold text-text-muted">저장된 요약 확인 중...</div>
          ) : (
            <div className="text-sm text-text-muted">현재 요금제에서는 사용할 수 없습니다</div>
          )}
        </div>
        )}
      </section>

      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-text-muted">월간 결산</h2>
            <p className="mt-1 text-sm text-text-muted">
              수입, 소비, 저축, 투자 변동을 한 번에 확인합니다
            </p>
          </div>
        </div>
        {/* 모바일은 상자를 쌓지 않고 줄로: 라벨 왼쪽, 값 오른쪽, 설명은 그 아래 */}
        <div className="mt-3 grid max-md:divide-y max-md:divide-[var(--border)] md:mt-5 md:grid-cols-3 md:gap-3">
          {monthlyStatusItems.map((item) => (
            <div key={item.key} className="max-md:grid max-md:grid-cols-[auto_1fr] max-md:items-baseline max-md:gap-x-3 max-md:py-3 md:rounded-xl md:border md:border-[var(--border)] md:bg-bg-primary md:px-4 md:py-4">
              <div className="text-sm font-medium text-text-secondary">{item.label}</div>
              <div className={`tabular-nums text-lg font-bold max-md:text-right md:mt-3 md:min-h-7 md:text-xl ${item.valueClass}`}>{item.value}</div>
              <div className="mt-1 [overflow-wrap:anywhere] text-xs text-text-muted max-md:col-span-2">{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      <section className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-text-muted">이번 달 체크</h2>
            <p className="mt-1 text-sm text-text-muted">
              {elapsedDays}/{totalDaysInSelectedMonth}일 기준으로 바로 확인할 지표입니다
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-0 sm:mt-5 sm:overflow-hidden sm:rounded-xl sm:border sm:border-[var(--border)] sm:grid-cols-2 lg:grid-cols-4">
          {monthChecks.map((item, index) => (
            <div
              key={item.key}
              className={`py-3 sm:bg-bg-primary sm:px-4 sm:py-4 max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center max-sm:gap-x-3 ${
                index < monthChecks.length - 1 ? 'border-b border-[var(--border)] sm:border-r lg:border-b-0' : ''
              } ${index === 1 ? 'sm:border-r-0 lg:border-r' : ''}`}
            >
              <div className="flex items-center gap-2 max-sm:flex-row-reverse max-sm:justify-end sm:justify-between sm:gap-3">
                <span className="text-sm font-medium text-text-secondary">{item.label}</span>
                <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-base ${checkToneClass(item.tone)}`}>
                  {checkToneIcon(item.tone)}
                </span>
              </div>
              <div className="tabular-nums text-lg font-bold text-text-primary sm:mt-3 sm:text-xl">{item.value}</div>
              <div className="mt-1 text-xs text-text-muted max-sm:col-span-2">{item.sub}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <section className={CARD}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-text-muted">자산 변화 원인</h2>
              <p className="mt-1 text-sm text-text-muted">
                {strongestDriver
                  ? `가장 크게 작용한 요인은 '${strongestDriver.label}'입니다`
                  : '전월 데이터가 쌓이면 변화 원인을 분해합니다'}
              </p>
            </div>
            <div className={`tabular-nums text-xl font-bold sm:text-right ${signedAmountClass(current.totalMomDelta)}`}>
              {current.totalMomDelta == null ? '-' : formatSignedCurrency(current.totalMomDelta)}
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {changeDrivers.length === 0 ? (
              <div className="rounded-xl border border-[var(--border)] bg-bg-secondary/50 px-4 py-5 text-sm text-text-muted">
                전월 스냅샷이 있으면 수입, 소비, 투자 변동, 기타 요인으로 총자산 변화를 나눠 보여줍니다.
              </div>
            ) : (
              changeDrivers.map((item) => {
                const width = Math.round((Math.abs(item.value) / maxDriverAmount) * 100);
                return (
                  <div key={item.key}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-lg" style={{ color: item.color }}>{item.icon}</span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-text-primary">{item.label}</div>
                          <div className="[overflow-wrap:anywhere] text-xs text-text-muted">{item.description}</div>
                        </div>
                      </div>
                      <span className={`shrink-0 tabular-nums text-sm font-bold ${signedAmountClass(item.value)}`}>
                        {formatSignedCurrency(item.value)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-bg-primary">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${width}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <Link
            href="/assets/compare"
            className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg text-sm text-accent-blue transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            두 달을 직접 비교하기
            <MdCompareArrows className="text-lg" aria-hidden />
          </Link>
        </section>

        <section className={CARD}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-text-muted">구성비 변화</h2>
              <p className="mt-1 text-sm text-text-muted">
                {previousSnapshot ? `${monthLabel(previousSnapshot.month)} 대비` : '전월 스냅샷 대기 중'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            {comp.map((item) => {
              // 전월도 같은 방식(양수 합계 기준)으로 계산해야 증감이 맞는다
              const prevRatio = previousSnapshot
                ? composition(previousSnapshot).find((prev) => prev.key === item.key)?.ratio ?? 0
                : null;
              const delta = prevRatio === null || item.negative ? null : item.ratio - prevRatio;
              return (
                <div key={item.key} className="rounded-xl bg-bg-secondary/60 px-3 py-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-[4px]" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <span className="tabular-nums text-lg font-bold text-text-primary">
                      {item.negative ? '제외' : `${item.ratio.toFixed(0)}%`}
                    </span>
                    <span className={`tabular-nums text-xs font-bold text-text-secondary`}>
                      {percentagePoint(delta)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-text-primary">{fullMonthLabel(current.month)} 리포트</h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <ReportMetric
            icon={<MdSouthEast />}
            label="소비"
            value={money(current.monthlyExpenseKrw)}
            delta={percent(data.report.expenseMomPercent, 0)}
            deltaClass={expenseChangeClass(data.report.expenseMomPercent)}
            sub={`예산 ${data.report.expenseBudgetUsedPercent == null ? '-' : `${data.report.expenseBudgetUsedPercent}%`} · 일평균 ${money(averageDailyExpense)}`}
            tone="expense"
            active={selectedReport === 'expense'}
            onClick={() => setSelectedReport('expense')}
          />
          <ReportMetric
            icon={<MdOutlineSavings />}
            label="저축"
            value={money(current.monthlySavingsKrw)}
            delta={percent(savingsAmountMomPercent, 0)}
            deltaClass={positiveGoodClass(savingsAmountMomPercent)}
            sub={`저축률 ${ratioText(data.report.savingsRate, 0)} · 전월 ${percentagePoint(savingsRateDelta)}`}
            tone="savings"
            active={selectedReport === 'savings'}
            onClick={() => setSelectedReport('savings')}
          />
          <ReportMetric
            icon={<MdShowChart />}
            label="투자"
            value={formatSignedCurrency(data.report.investment.monthlyChangeKrw ?? 0)}
            delta={percent(investmentBalanceMomPercent, 0)}
            valueClass={signedAmountClass(data.report.investment.monthlyChangeKrw)}
            deltaClass={signedAmountClass(investmentBalanceMomPercent)}
            sub={`평가손익 ${formatSignedCurrency(data.report.investment.unrealizedPnlKrw)} · 현금 ${ratioText(investmentCashRatio, 1)}`}
            tone="investment"
            active={selectedReport === 'investment'}
            onClick={() => setSelectedReport('investment')}
          />
        </div>

        {selectedReport === 'expense' && (
          <section className={PANEL}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-lg font-bold text-text-primary">
                <MdSouthEast className="text-xl" style={{ color: COLORS.expense }} />
                소비 분석
              </h3>
              <span className="text-sm font-semibold text-text-muted">
                예산 {data.report.expenseBudgetKrw > 0 ? money(data.report.expenseBudgetKrw) : '-'}
              </span>
            </div>

            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-4">
              <ReportLine
                label="월말 예상"
                value={projectedMonthlyExpense > 0 ? money(projectedMonthlyExpense) : '-'}
                valueClass={positiveGoodClass(projectedBudgetDelta == null ? null : -projectedBudgetDelta)}
                bordered={false}
              />
              <ReportLine
                label={expenseBudgetRemaining != null && expenseBudgetRemaining < 0 ? '예산 초과' : '예산 잔액'}
                value={expenseBudgetRemaining == null ? '-' : money(Math.abs(expenseBudgetRemaining))}
                valueClass={positiveGoodClass(expenseBudgetRemaining)}
                bordered={false}
              />
              <ReportLine
                label="하루 사용 가능"
                value={remainingDailyBudget == null ? '-' : money(remainingDailyBudget)}
                valueClass={positiveGoodClass(remainingDailyBudget)}
                bordered={false}
              />
              <ReportLine
                label="최대 카테고리"
                value={
                  topExpenseCategory
                    ? `${topExpenseCategory.name} ${topExpenseShare == null ? '-' : `${topExpenseShare.toFixed(0)}%`}`
                    : '-'
                }
                bordered={false}
              />
            </div>

            <div className="mt-5 rounded-xl border border-[var(--border)] bg-bg-primary p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-text-primary">일별 누적 소비</div>
                  <div className="mt-1 text-xs font-semibold text-text-muted">
                    {elapsedDays}/{totalDaysInSelectedMonth}일 기준 · 고정비 반영 페이스 · 선형 추세선 비교
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold tabular-nums text-text-primary">{money(current.monthlyExpenseKrw)}</div>
                  <div className={`mt-1 text-xs font-bold tabular-nums ${positiveGoodClass(expensePaceDelta == null ? null : -expensePaceDelta)}`}>
                    {expensePaceDelta == null
                      ? '예산 미설정'
                      : expensePaceDelta <= 0
                        ? `${money(Math.abs(expensePaceDelta))} 여유`
                        : `${money(expensePaceDelta)} 빠름`}
                  </div>
                </div>
              </div>
              <ExpenseCumulativeChart data={expenseTrendRows} hasBudget={data.report.expenseBudgetKrw > 0} />
            </div>

            <div className="mt-5 rounded-xl border border-[var(--border)] bg-bg-primary p-4">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="text-sm font-bold text-text-primary">카테고리별 지출</div>
                <div className="text-xs font-semibold text-text-muted">예산 대비</div>
              </div>
              <div className="space-y-4">
                {expenseCategories.length === 0 ? (
                  <div className="py-8 text-center text-sm text-text-muted">이번 달 소비 데이터가 없습니다</div>
                ) : (
                  expenseCategories.map((category) => {
                    const width =
                      category.usedPercent == null
                        ? Math.round((category.amount / maxExpenseCategoryAmount) * 100)
                        : Math.min(category.usedPercent, 100);
                    const remaining =
                      category.budgetKrw == null ? null : category.budgetKrw - category.amount;
                    return (
                      <div key={category.categoryId}>
                        <div className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold">
                          <span className="min-w-0 [overflow-wrap:anywhere] text-text-secondary">{category.name}</span>
                          <span className="shrink-0 tabular-nums text-text-muted">
                            {money(category.amount)} · {category.usedPercent == null ? '예산 없음' : `${category.usedPercent}%`}
                          </span>
                        </div>
                        <div className="h-3 overflow-hidden rounded-full bg-bg-card">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${width}%`, backgroundColor: category.color ?? COLORS.expense }}
                          />
                        </div>
                        {remaining != null && (
                          <div className={`mt-1 text-right text-xs font-bold tabular-nums ${positiveGoodClass(remaining)}`}>
                            {remaining >= 0 ? `${money(remaining)} 남음` : `${money(Math.abs(remaining))} 초과`}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        )}

        {selectedReport === 'savings' && (
          <section className={PANEL}>
            <h3 className="flex items-center gap-2 text-lg font-bold text-text-primary">
              <FaPiggyBank style={{ color: COLORS.savings }} />
              저축 분석
            </h3>

            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <ReportLine
                label="이번 달 총 저축액"
                value={money(current.monthlySavingsKrw)}
                valueClass="text-accent-mint"
                bordered={false}
              />
              <ReportLine
                label="저축 후 남은 돈"
                value={money(afterSavingsCashFlow)}
                valueClass={positiveGoodClass(afterSavingsCashFlow)}
                bordered={false}
              />
              <ReportLine
                label="전체 목표 잔여"
                value={data.report.savingsGoals.length === 0 ? '-' : money(totalSavingsGoalRemaining)}
                bordered={false}
              />
            </div>

            {data.report.primarySavingsGoal ? (
              <div className="mt-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-text-muted">대표 목표</div>
                    <div className="mt-1 text-xl font-bold text-text-primary">{data.report.primarySavingsGoal.name}</div>
                  </div>
                  <div className="text-right tabular-nums text-2xl font-bold" style={{ color: COLORS.savings }}>
                    {data.report.primarySavingsGoal.progressPercent}%
                  </div>
                </div>
                <div className="mt-5 h-3 overflow-hidden rounded-full bg-bg-primary">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${data.report.primarySavingsGoal.progressPercent}%`, backgroundColor: COLORS.savings }}
                  />
                </div>
                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                  <ReportLine
                    label="현재 금액"
                    value={money(data.report.primarySavingsGoal.currentAmount)}
                    bordered={false}
                  />
                  <ReportLine
                    label="목표 금액"
                    value={money(data.report.primarySavingsGoal.targetAmount)}
                    bordered={false}
                  />
                  <ReportLine
                    label="이번 달 납입"
                    value={formatSignedCurrency(data.report.primarySavingsGoal.monthlyDepositKrw)}
                    valueClass={positiveGoodClass(data.report.primarySavingsGoal.monthlyDepositKrw)}
                    bordered={false}
                  />
                  <ReportLine
                    label="현재 속도"
                    value={savingsGoalMonthsLeft == null ? '-' : `${savingsGoalMonthsLeft}개월`}
                    valueClass={savingsGoalMonthsLeft != null && savingsGoalMonthsLeft <= 6 ? 'text-accent-mint' : undefined}
                    bordered={false}
                  />
                </div>

                <div className="mt-6 border-t border-[var(--border)] pt-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="text-sm font-bold text-text-primary">전체 저축 목표</div>
                    <div className="text-xs font-semibold text-text-muted">{data.report.savingsGoals.length}개</div>
                  </div>
                  <div className="space-y-3">
                    {data.report.savingsGoals.map((goal) => {
                      const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
                      const monthsLeft = goal.monthlyDepositKrw > 0 ? Math.ceil(remaining / goal.monthlyDepositKrw) : null;
                      return (
                        <div key={goal.id} className="rounded-xl bg-bg-primary px-4 py-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="[overflow-wrap:anywhere] text-sm font-bold text-text-primary">{goal.name}</span>
                                {goal.isPrimary && (
                                  <span className="rounded-md bg-accent-mint/15 px-2 py-0.5 text-xs font-bold text-accent-mint">
                                    대표
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-xs font-semibold text-text-muted">
                                목표 {targetMonthLabel(goal.targetYear, goal.targetMonth)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="tabular-nums text-sm font-bold text-text-primary">{goal.progressPercent}%</div>
                              <div className="mt-1 text-xs tabular-nums text-text-muted">
                                {money(goal.currentAmount)} / {money(goal.targetAmount)}
                              </div>
                            </div>
                          </div>
                          <div className="mt-3 h-2 overflow-hidden rounded-full bg-bg-card">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${goal.progressPercent}%`, backgroundColor: COLORS.savings }}
                            />
                          </div>
                          <div className="mt-3 grid gap-2 text-xs font-semibold text-text-muted sm:grid-cols-3">
                            <div>잔여 {money(remaining)}</div>
                            <div className="tabular-nums">이번 달 {formatSignedCurrency(goal.monthlyDepositKrw)}</div>
                            <div>{monthsLeft == null ? '현재 속도 -' : `현재 속도 ${monthsLeft}개월`}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 text-sm text-text-muted">저축 목표가 없습니다</div>
            )}
          </section>
        )}

        {selectedReport === 'investment' && (
          <section className={PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-lg font-bold text-text-primary">
                <MdShowChart style={{ color: COLORS.investment }} />
                투자 분석
              </h3>
            </div>
            {data.report.investment.snapshotDateCount > 1 && (
              <div className="mt-3 rounded-xl border border-[var(--border)] bg-bg-primary px-3 py-2 text-xs font-semibold text-text-muted">
                계좌별 최신 스냅샷 기준일이 달라 일부 종목은 다른 날짜 기준으로 집계되었습니다.
              </div>
            )}

            {brokerStats.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={activeInvestmentBroker === 'ALL'}
                  className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 cursor-pointer ${
                    activeInvestmentBroker === 'ALL'
                      ? 'border-accent-blue/60 bg-accent-blue/15 text-text-primary'
                      : 'border-[var(--border)] bg-bg-primary text-text-muted hover:bg-bg-card-hover hover:text-text-primary'
                  }`}
                  onClick={() => setSelectedInvestmentBroker('ALL')}
                >
                  전체
                </button>
                {brokerStats.map((stat) => {
                  const active = activeInvestmentBroker === stat.broker;
                  return (
                    <button
                      key={stat.broker}
                      type="button"
                      aria-pressed={active}
                      className={`min-h-11 rounded-xl border px-4 py-2 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 cursor-pointer ${
                        active
                          ? 'border-accent-blue/60 bg-accent-blue/15 text-text-primary'
                          : 'border-[var(--border)] bg-bg-primary text-text-muted hover:bg-bg-card-hover hover:text-text-primary'
                      }`}
                      onClick={() => setSelectedInvestmentBroker(stat.broker)}
                    >
                      {stat.broker}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-4">
              <ReportLine
                label={activeInvestmentBroker === 'ALL' ? '평가금액' : `${activeInvestmentBroker} 평가금액`}
                value={money(visibleInvestmentTotalKrw)}
                bordered={false}
              />
              <ReportLine
                label="계좌 현금"
                value={money(visibleInvestmentCashKrw)}
                bordered={false}
              />
              <ReportLine
                label={activeInvestmentBroker === 'ALL' ? '월간 변동' : '투자 내 비중'}
                value={
                  activeInvestmentBroker === 'ALL'
                    ? data.report.investment.monthlyChangeKrw == null
                      ? '-'
                      : formatSignedCurrency(data.report.investment.monthlyChangeKrw)
                    : visibleInvestmentWeight == null
                      ? '-'
                      : `${visibleInvestmentWeight.toFixed(1)}%`
                }
                valueClass={
                  activeInvestmentBroker === 'ALL'
                    ? signedAmountClass(data.report.investment.monthlyChangeKrw)
                    : undefined
                }
                bordered={false}
              />
              <ReportLine
                label="평가손익"
                value={formatSignedCurrency(visibleInvestmentPnlKrw)}
                valueClass={signedAmountClass(visibleInvestmentPnlKrw)}
                bordered={false}
              />
            </div>

            <div className="mt-5 rounded-xl border border-[var(--border)] bg-bg-primary p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-text-primary">한달간 투자 잔고</div>
                  <div className="mt-1 text-xs font-semibold text-text-muted">
                    {activeInvestmentBroker === 'ALL' ? '전체' : activeInvestmentBroker} · 일별 스냅샷 · 현금 포함
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-bold tabular-nums text-text-primary">
                    {lastInvestmentBalance == null ? '-' : money(lastInvestmentBalance)}
                  </div>
                  <div className={`mt-1 text-xs font-bold tabular-nums ${signedAmountClass(investmentBalanceDelta)}`}>
                    {investmentBalanceDelta == null ? '스냅샷 없음' : formatSignedCurrency(investmentBalanceDelta)}
                  </div>
                </div>
              </div>
              {investmentBalanceChartData.length === 0 ? (
                <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-sm font-semibold text-text-muted">
                  이번 달 투자 일별 스냅샷이 없습니다
                </div>
              ) : (
                <InvestmentBalanceChart data={investmentBalanceChartData} />
              )}
            </div>

            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="text-sm font-bold text-text-primary">월말 보유 종목</div>
                <div className="text-xs font-semibold text-text-muted">
                  {activeInvestmentBroker === 'ALL' ? '전체' : activeInvestmentBroker} · 평가금액순
                </div>
              </div>
              {visibleInvestmentPositions.length === 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-bg-primary px-4 py-6 text-center text-sm text-text-muted">
                  월말 기준 보유 종목이 없습니다
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-4 md:hidden">
                    {groupPositionsByBroker(visibleInvestmentPositions).map((group) => (
                      <div key={group.broker}>
                        <div className="mb-2 text-xs font-bold text-text-muted">{group.broker}</div>
                        <div className="flex flex-col gap-2">
                          {group.positions.map((position) => (
                            <div
                              key={`${position.accountId}-${position.symbol}`}
                              className="rounded-xl border border-[var(--border)] bg-bg-card px-3 py-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="font-bold text-text-primary">{position.symbol}</div>
                                <div className="shrink-0 text-right font-bold tabular-nums text-text-primary">
                                  {money(position.marketValueKrw)}
                                </div>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-3 text-xs">
                                <div className="tabular-nums text-text-muted">{quantity(position.quantity)}주</div>
                                <div className={`shrink-0 text-right tabular-nums font-semibold ${signedAmountClass(position.unrealizedPnlKrw)}`}>
                                  {formatSignedCurrency(position.unrealizedPnlKrw)} ({percent(position.pnlRate == null ? null : position.pnlRate * 100)})
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto rounded-xl border border-[var(--border)] bg-bg-card md:block">
                    <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border)] text-xs font-semibold text-text-muted">
                          <th className="px-4 py-3">종목</th>
                          <th className="px-4 py-3">계좌</th>
                          <th className="px-4 py-3 text-right">수량</th>
                          <th className="px-4 py-3 text-right">현재가</th>
                          <th className="px-4 py-3 text-right">비중</th>
                          <th className="px-4 py-3 text-right">평가금액</th>
                          <th className="px-4 py-3 text-right">평가손익</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleInvestmentPositions.map((position) => {
                          const weight =
                            visibleInvestmentTotalKrw > 0
                              ? (position.marketValueKrw / visibleInvestmentTotalKrw) * 100
                              : null;
                          return (
                            <tr key={`${position.accountId}-${position.symbol}`} className="border-b border-[var(--border)] last:border-b-0">
                              <td className="px-4 py-3">
                                <div className="font-bold text-text-primary">{position.symbol}</div>
                                <div className="mt-0.5 max-w-[220px] truncate text-xs text-text-muted">
                                  {position.name}
                                  {position.market ? ` · ${position.market}` : ''}
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <div className="font-semibold text-text-secondary">{position.accountName}</div>
                                <div className="mt-0.5 text-xs text-text-muted">
                                  {position.broker} · {position.snapshotDate}
                                </div>
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums font-semibold text-text-secondary">
                                {quantity(position.quantity)}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums font-semibold text-text-secondary">
                                {position.lastPrice == null ? '-' : `${position.lastPrice.toLocaleString('ko-KR')} ${position.currency}`}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums font-bold text-text-primary">
                                {weight == null ? '-' : `${weight.toFixed(1)}%`}
                              </td>
                              <td className="px-4 py-3 text-right tabular-nums font-bold text-text-primary">
                                {money(position.marketValueKrw)}
                              </td>
                              <td className={`px-4 py-3 text-right tabular-nums font-bold ${signedAmountClass(position.unrealizedPnlKrw)}`}>
                                <div>{formatSignedCurrency(position.unrealizedPnlKrw)}</div>
                                <div className="mt-0.5 text-xs">{percent(position.pnlRate == null ? null : position.pnlRate * 100)}</div>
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
    </div>
  );
}

function ExpenseCumulativeChart({ data, hasBudget }: { data: DailyExpense[]; hasBudget: boolean }) {
  const trend = linearRegression(data.map((point) => ({ x: point.day, y: point.cumulativeAmount })));
  const chartData = data.map((point) => ({
    label: `${point.day}일`,
    spent: point.cumulativeAmount,
    pace: point.budgetPaceKrw,
    trend: trend ? Math.max(0, trend.slope * point.day + trend.intercept) : undefined,
  }));
  const firstPoint = data[0];
  const lastPoint = data[data.length - 1];
  const ariaLabel =
    firstPoint && lastPoint
      ? `일별 누적 소비 그래프. ${firstPoint.day}일 ${money(firstPoint.cumulativeAmount)}에서 ${lastPoint.day}일 ${money(lastPoint.cumulativeAmount)}`
      : '일별 누적 소비 그래프';

  return (
    <div className="h-[220px] min-w-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="expenseCumulativeGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={COLORS.expense} stopOpacity={0.34} />
              <stop offset="100%" stopColor={COLORS.expense} stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={shortMoney}
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={56}
            domain={[0, 'dataMax']}
          />
          <Tooltip
            contentStyle={tooltipStyle}
	            formatter={(value, name) => [
	              money(Number(value ?? 0)),
	              name === 'pace' ? '고정비 반영 페이스' : name === 'trend' ? '선형 추세선' : '누적 소비',
	            ]}
          />
          <Area
            type="monotone"
            dataKey="spent"
            name="spent"
            stroke={COLORS.expense}
            strokeWidth={2.5}
            fill="url(#expenseCumulativeGradient)"
            dot={data.length === 1 ? { r: 4, fill: COLORS.expense, strokeWidth: 0 } : false}
            activeDot={{ r: 5, stroke: COLORS.expense, strokeWidth: 2, fill: 'var(--bg-card)' }}
          />
          {hasBudget && (
            <Line
              type="linear"
              dataKey="pace"
              name="pace"
              stroke="var(--accent-yellow)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, stroke: 'var(--accent-yellow)', strokeWidth: 2, fill: 'var(--bg-card)' }}
            />
          )}
          {trend && (
            <Line
              type="linear"
              dataKey="trend"
              name="trend"
              stroke={COLORS.trend}
              strokeWidth={1.8}
              strokeDasharray="2 3"
              dot={false}
              activeDot={{ r: 4, stroke: COLORS.trend, strokeWidth: 2, fill: 'var(--bg-card)' }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function InvestmentBalanceChart({ data }: { data: InvestmentBalancePoint[] }) {
  const chartData = data.map((point) => ({
    date: point.date,
    label: dayLabel(point.date),
    value: point.totalEquityKrw,
  }));
  const firstPoint = data[0];
  const lastPoint = data[data.length - 1];
  const ariaLabel =
    firstPoint && lastPoint
      ? `투자 잔고 변화 그래프. ${firstPoint.date} ${money(firstPoint.totalEquityKrw)}에서 ${lastPoint.date} ${money(lastPoint.totalEquityKrw)}`
      : '투자 잔고 변화 그래프';

  return (
    <div className="h-[220px] min-w-0" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="investmentBalanceGradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={COLORS.investment} stopOpacity={0.38} />
              <stop offset="100%" stopColor={COLORS.investment} stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            tickFormatter={shortMoney}
            tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={56}
            domain={['dataMin', 'dataMax']}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value) => [money(Number(value ?? 0)), '투자 잔고']}
          />
          <Area
            type="monotone"
            dataKey="value"
            name="투자 잔고"
            stroke={COLORS.investment}
            strokeWidth={2.5}
            fill="url(#investmentBalanceGradient)"
            dot={data.length === 1 ? { r: 4, fill: COLORS.investment, strokeWidth: 0 } : false}
            activeDot={{ r: 5, stroke: COLORS.investment, strokeWidth: 2, fill: 'var(--bg-card)' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex items-center justify-between">
      <div className="h-10 w-44 rounded-xl bg-bg-card" />
      <div className="h-11 w-64 rounded-xl bg-bg-card" />
    </div>
  );
}

function ReportMetric({
  icon,
  label,
  value,
  valueClass,
  delta,
  deltaClass,
  sub,
  tone,
  active,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  valueClass?: string;
  delta?: string;
  deltaClass?: string;
  sub: string;
  tone: 'expense' | 'savings' | 'investment';
  active: boolean;
  onClick: () => void;
}) {
  const color = tone === 'expense' ? COLORS.expense : tone === 'savings' ? COLORS.savings : COLORS.investment;
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`${CARD} w-full cursor-pointer text-left transition-colors hover:bg-bg-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 ${
        active ? 'border-text-muted bg-bg-card-hover' : ''
      }`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-base font-bold text-text-muted">
          <span className="text-xl" style={{ color }}>{icon}</span>
          {label}
        </div>
        {delta && (
          <span className={`shrink-0 rounded-lg bg-bg-secondary px-2 py-1 text-xs font-bold tabular-nums ${deltaClass ?? 'text-text-muted'}`}>
            전월 {delta}
          </span>
        )}
      </div>
      <div
        className={`mt-5 tabular-nums text-3xl font-bold tracking-tight ${valueClass ?? ''}`}
        style={valueClass ? undefined : { color }}
      >
        {value}
      </div>
      <div className="mt-2 text-sm font-semibold text-text-muted">{sub}</div>
    </button>
  );
}

function ReportLine({
  label,
  value,
  valueClass,
  bordered = true,
}: {
  label: string;
  value: string;
  valueClass?: string;
  bordered?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between gap-3 ${bordered ? 'border-b border-[var(--border)] pb-3 last:border-b-0 last:pb-0' : ''}`}>
      <span className="font-semibold text-text-muted">{label}</span>
      <span className={`text-right tabular-nums font-bold text-text-primary ${valueClass ?? ''}`}>{value}</span>
    </div>
  );
}
