'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { formatCurrency, formatSignedCurrency, seoulTime } from '@moneger/shared';
import { gainClass, pnlClass } from '@/lib/utils/pnl';
import { comparedTo, moreOrLess, percentText, shareText, usedText } from '@/lib/utils/percent';
import { monthWords } from '@/lib/utils/month-words';
import { fullMonthLabel, moveMonth } from '@/lib/utils/month-key';
import { BarRow, CARD, CardAction, Skeleton, CardTitle, DetailRows, DotList, EmptyState, IconTile, LoadError, MonthStepper, PageBar, PageColumns, PageLink, PageSkeleton, RowText, Segmented, ShareBar, SummaryHero } from '@/components/common';
import ChartLegend from '@/components/charts/ChartLegend';
import { ExpenseCumulativeChart, InvestmentBalanceChart } from '@/components/charts';
import {
  MdAutoAwesome,
  MdCheckCircle,
  MdCompareArrows,
  MdFlag,
  MdLock,
} from 'react-icons/md';
import { usePlan } from '@/hooks';
import { useViewTransactions } from '@/hooks/useFilterHandlers';
import { useUrlState } from '@/hooks/useUrlState';
import { useApi } from '@/lib/client/api';
import { bootFetch } from '@/lib/client/boot';
import { assetReportUrl, currentMonthKey } from '@/lib/client/asset-report-url';
import { brokerName } from '@/lib/utils/broker-name';
import { dailyBudget, restOfMonth } from '@/lib/utils/daily-budget';
import { errorText } from '@/lib/client/error-text';
import { LOAD_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import { DOT } from '@/lib/utils/dot';
import { getIconComponent } from '@/components/settings/constants';
import { getGoalIcon } from '@/components/savings/constants';
import GoalAmount from '@/components/savings/GoalAmount';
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
  /** 달의 변동을 재기 시작하는 잔고. 이 달에 처음 연결했으면 첫 잔고 */
  openingKrw: number;
  isNewAccount: boolean;
  /** 이 달에 이 계좌로 넣은 저축 */
  savedKrw: number;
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
  /** 고른 증권사만의 달 변동. 전체면 null(총자산의 변화 원인과 같은 값을 쓴다) */
  brokerChangeKrw: number | null;
  visibleOpeningKrw: number;
  visibleNewKrw: number;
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
  icon?: string | null;
  color: string | null;
  amount: number;
  budgetKrw: number | null;
}

interface SavingsGoalReport {
  id: string;
  name: string;
  icon?: string | null;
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
    /** 예산과 견줄 쓴 돈. 카테고리에만 예산을 정했으면 지출 합계보다 적다 */
    expenseBudgetSpentKrw: number;
    /** 카테고리에만 정한 예산인지 */
    isCategoryBudget: boolean;
    upcomingFixedKrw: number;
    fixedKrw: { paid: number; upcoming: number };
    expenseBudgetUsedPercent: number | null;
    expenseMomPercent: number | null;
    /** 견줄 지난달 값. 진행 중인 달이면 지난달 같은 날까지 */
    previousFlow: { incomeKrw: number; expenseKrw: number; savingsKrw: number } | null;
    /** previousFlow와 견줄 이 달 값. 진행 중인 달이면 오늘까지 */
    flowSoFar: { incomeKrw: number; expenseKrw: number; savingsKrw: number };
    /** 월말 기록 뒤에 적은 내역이 이 달의 증감에 준 몫 */
    lateEntryKrw: number;
    /** 뒤늦게 적은 것이 이 달의 내역인지 */
    isLateThisMonth: boolean;
    /** 이 달에서 적기 시작한 날. 전부터 적어 왔으면 1 */
    recordedFromDay: number;
    savingsRate: number | null;
    accountAdjustmentKrw?: number;
    newGoalKrw?: number;
    deletedGoalKrw?: number;
    emergencyMonths: number | null;
    dailyExpenses: DailyExpense[];
    expenseCategories: ExpenseCategoryReport[];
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
      /** 이 달에 벌거나 잃은 돈 */
      gainKrw: number | null;
      /** 증권 계좌를 연결하거나 끊어서 총자산이 바뀐 몫 */
      connectedKrw: number;
      /** 그 계산에서 뺀, 저축 목표로 세던 돈 */
      connectedGoalKrw: number;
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
type ReportKind = (typeof REPORTS)[number]['value'];
const isReportKind = (value: string) => REPORTS.some((report) => report.value === value);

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
  brokerChangeKrw: null,
  visibleOpeningKrw: 0,
  visibleNewKrw: 0,
};

function money(value: number): string {
  return formatCurrency(Math.round(value));
}

function quantity(value: number): string {
  return value.toLocaleString('ko-KR', {
    maximumFractionDigits: 6,
  });
}

/** `shareText`가 보이는 수. 1%가 안 되면 '1% 미만'이라 0으로 본다 */
const shownPercent = (ratio: number) => (ratio < 1 ? 0 : ratio < 100 ? Math.min(Math.round(ratio), 99) : 100);

/** 낼 수 없는 값. 줄로 늘어놓을 때는 그 줄을 뺀다 */
const UNKNOWN = '-';

function percent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return UNKNOWN;
  return percentText(value, { digits, signed: true });
}

function ratioText(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return UNKNOWN;
  return percentText(value);
}

/** 비중이 달라진 폭. 옆에 적는 비중처럼 정수로 */
function percentagePoint(value: number | null | undefined, digits = 0): string {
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

function daysInMonth(month: string): number {
  const [year, rawMonth] = month.split('-').map(Number);
  return new Date(year, rawMonth, 0).getDate();
}

function elapsedDaysInMonth(month: string): number {
  const totalDays = daysInMonth(month);
  if (month !== currentMonthKey()) return totalDays;
  return Math.min(seoulTime().getDate(), totalDays);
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

const isShownMonth = (value: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) && value <= currentMonthKey();

const anyAsset = (s: Snapshot) => [s.cashKrw, s.investmentKrw, s.savingsKrw, s.otherKrw].some((v) => v !== 0);

export default function AssetsPage({ userId }: AssetsPageProps) {
  const [pickedMonth, setPickedMonth] = useUrlState('month', isShownMonth);
  const month = pickedMonth ?? currentMonthKey();
  const setMonth = (next: (month: string) => string) =>
    setPickedMonth((picked) => {
      const moved = next(picked ?? currentMonthKey());
      return moved === currentMonthKey() ? null : moved;
    });
  const viewTransactions = useViewTransactions();
  const [pickedReport, setPickedReport] = useUrlState('report', isReportKind);
  const selectedReport = (pickedReport as ReportKind | null) ?? 'expense';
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
    const visibleOpeningKrw = visibleInvestmentAccounts.reduce((sum, account) => sum + account.openingKrw, 0);
    const brokerChangeKrw = activeInvestmentBroker === 'ALL' ? null : visibleInvestmentAccounts.reduce((sum, account) => sum + account.totalEquityKrw - account.openingKrw - account.savedKrw, 0);
    const visibleNewKrw = visibleInvestmentAccounts.reduce((sum, account) => (account.isNewAccount ? sum + account.openingKrw : sum), 0);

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
      brokerChangeKrw,
      visibleOpeningKrw,
      visibleNewKrw,
    };
  }, [data?.report.investment, selectedInvestmentBroker]);

  const [aiRetry, setAiRetry] = useState(0);
  // 달을 옮기면 앞 달에서 부탁한 한 줄 평은 이 화면 것이 아니다(서버에는 남아 돌아가면 보인다)
  const aiTurn = useRef(0);
  useEffect(() => {
    aiTurn.current++;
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
  }, [canUseAiSummary, isPlanLoading, month, userId, aiRetry]);

  // 화면의 다른 칸은 연결되면 저절로 새로 받는다. 이 칸만 '인터넷 연결을 확인해주세요'로 남아 있었다
  useEffect(() => {
    if (!aiError) return;
    const retry = () => setAiRetry((n) => n + 1);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [aiError]);

  const fetchAiSummary = useCallback(
    async (regenerate = false) => {
      if (!canUseAiSummary || aiLoading || aiCacheLoading) return;
      const requestedMonth = month;
      const turn = aiTurn.current;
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
          signal: withTimeLimit(LOAD_LIMIT_MS),
        });
        const json = await res.json();
        if (!res.ok || !json.success) throw new Error(errorText(json.error, 'AI 한 줄 평을 생성하지 못했습니다'));
        if (turn !== aiTurn.current) return;
        setAiSummary({ month: requestedMonth, ...(json.data as Omit<AiSummaryResult, 'month'>) });
      } catch (err) {
        if (turn === aiTurn.current) setAiError(errorText(err, 'AI 한 줄 평을 생성하지 못했습니다'));
      } finally {
        if (turn === aiTurn.current) setAiLoading(false);
      }
    },
    [aiCacheLoading, aiLoading, aiNoticeAccepted, canUseAiSummary, month]
  );

  // 이 달의 자산만 보고 열어 두면, 이번 달에 시작한 사람이 빈 지난달로 넘어간다
  const hasEarlier = data?.current.month === month && data.snapshots.some((snapshot) => snapshot.month < month && anyAsset(snapshot));
  // 불러오는 동안이나 못 받았을 때도 다른 달로 갈 수 있게 늘 둔다
  const pageBar = (
    <PageBar title="자산">
      <PageLink href="/assets/year" label="연간 자산" short="연간" />
      <MonthStepper month={month} onChange={setMonth} hasEarlier={hasEarlier} />
    </PageBar>
  );

  if (!data) {
    return (
      <>
        {pageBar}
        {isLoading ? <PageSkeleton /> : <LoadError message={error ?? '자산을 불러오지 못했습니다'} onRetry={fetchReport} />}
      </>
    );
  }

  const current = data.current;
  const comp = composition(current);
  const previousSnapshot =
    data.snapshots.find((snapshot) => snapshot.month === moveMonth(current.month, -1)) ??
    data.snapshots[data.snapshots.length - 2] ??
    null;
  const connectedInvestment = data.report.investment.connectedKrw;
  const investmentChange = data.report.investment.gainKrw ?? 0;
  const hasAssets = anyAsset(current);
  const hasPreviousAssets = previousSnapshot != null && anyAsset(previousSnapshot);
  // 수입·지출·자산 중 하나라도 있는가
  const hasAnything = hasAssets || current.monthlyIncomeKrw !== 0 || current.monthlyExpenseKrw !== 0;
  // 두 쪽 모두 같은 날까지(끝난 달이면 한 달 전체)
  const { previousFlow, flowSoFar, lateEntryKrw } = data.report;
  const savingsAmountMomPercent = percentChange(flowSoFar.savingsKrw, previousFlow?.savingsKrw);
  const previousSavingsRate =
    previousFlow && previousFlow.incomeKrw > 0
      ? (previousFlow.savingsKrw / previousFlow.incomeKrw) * 100
      : null;
  const savingsRateDelta =
    flowSoFar.incomeKrw > 0 && previousSavingsRate != null ? (flowSoFar.savingsKrw / flowSoFar.incomeKrw) * 100 - previousSavingsRate : null;
  const netOperatingFlow = current.monthlyIncomeKrw - current.monthlyExpenseKrw;
  const afterSavingsCashFlow = netOperatingFlow - current.monthlySavingsKrw;
  const accountAdjustment = data.report.accountAdjustmentKrw ?? 0;
  const newGoal = data.report.newGoalKrw ?? 0;
  const deletedGoal = data.report.deletedGoalKrw ?? 0;
  // 저축은 현금 → 저축으로 자리를 옮긴 돈이라 총자산을 바꾸지 않는다. 원인에 넣으면 같은 금액이 '기타'에서 빠져 나온다.
  const otherAdjustment =
    current.totalMomDelta == null
      ? null
      : current.totalMomDelta - (netOperatingFlow + investmentChange + connectedInvestment + accountAdjustment + newGoal + deletedGoal + lateEntryKrw);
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
            description: '증권 평가금액 변화',
            value: investmentChange,
          },
          {
            key: 'connected',
            label: '증권 계좌 연결',
            description: data.report.investment.connectedGoalKrw ? '계좌에 있던 돈과 저축으로 세던 돈의 차이' : '연결하거나 끊은 계좌에 들어 있던 돈',
            value: connectedInvestment,
          },
          ...(accountAdjustment !== 0
            ? [
                {
                  key: 'account',
                  label: '계좌 잔액 맞춤',
                  description: '잔액 맞추기 차이와 새로 등록하거나 지운 계좌',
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
            key: 'deletedGoal',
            label: '삭제한 저축 목표',
            description: '목표와 함께 저축에서 빠진 돈',
            value: deletedGoal,
          },
          {
            key: 'late',
            label: '뒤늦게 적은 내역',
            // 이 달 화면에서는 지출이 '+'로 나온다 — 위의 지출에는 들어 있고 저장해 둔 총자산에는 없어서다
            description: data.report.isLateThisMonth ? '월말 자산을 저장한 뒤 적어 총자산에는 없는 돈' : '월말이 지난 뒤 적거나 고친 돈',
            value: lateEntryKrw,
          },
          {
            key: 'other',
            label: '기타',
            description: '직접 적은 자산의 금액 변화 등',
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
    brokerChangeKrw,
    visibleOpeningKrw,
    visibleNewKrw,
  } = investmentDerived;
  // 고른 증권사의 숫자끼리 — 제목은 전체, 아래는 한 곳이면 서로 맞지 않는다
  const visibleInvestmentChange = brokerChangeKrw ?? investmentChange;
  const visibleCashRatio = visibleInvestmentTotalKrw > 0 ? (visibleInvestmentCashKrw / visibleInvestmentTotalKrw) * 100 : null;
  const visiblePositionsKrw = visibleInvestmentPositions.reduce((sum, position) => sum + position.marketValueKrw, 0);
  const totalDaysInSelectedMonth = daysInMonth(current.month);
  const elapsedDays = elapsedDaysInMonth(current.month);
  const expenseBudgetRemaining =
    data.report.expenseBudgetKrw > 0 ? data.report.expenseBudgetKrw - data.report.expenseBudgetSpentKrw : null;
  const upcomingFixed = data.report.upcomingFixedKrw;
  const remainingDailyBudget =
    expenseBudgetRemaining == null
      ? null
      : dailyBudget(expenseBudgetRemaining - upcomingFixed, Number(current.month.slice(0, 4)), Number(current.month.slice(5, 7)));
  const expenseTrendRows = data.report.dailyExpenses.slice(0, Math.max(1, elapsedDays));
  // 앞날로 미리 적어 둔 내역은 합계에는 들어가지만 '오늘까지 쓴 돈'은 아니다
  const spentByToday = expenseTrendRows[expenseTrendRows.length - 1]?.cumulativeAmount ?? current.monthlyExpenseKrw;
  const recordedFrom = data.report.recordedFromDay;
  const recordedDays = elapsedDays - recordedFrom + 1;
  const averageDailyExpense = recordedDays > 0 ? spentByToday / recordedDays : 0;
  const latestExpensePace = expenseTrendRows[expenseTrendRows.length - 1]?.budgetPaceKrw ?? null;
  const expensePaceDelta = latestExpensePace == null ? null : spentByToday - latestExpensePace;
  // 달을 넘기는 동안은 앞 달의 숫자가 남아 있다. 이름도 그 숫자의 달로
  const [shownYear, shownMonth] = current.month.split('-').map(Number);
  const { self: monthName, prev: prevMonthName } = monthWords(shownYear, shownMonth);
  const isOngoing = elapsedDays < totalDaysInSelectedMonth;
  /** 달 중간에는 지난달 같은 날까지와 견준다 */
  const versusName = isOngoing ? '지난달 이맘때' : prevMonthName;
  // 첫 주에는 말하지 않는다 — 며칠 치로는 한 달을 알 수 없다. 끝난 달은 위의 합계와 같은 값이다
  const projectedMonthlyExpense =
    isOngoing && recordedDays >= 7
      ? current.monthlyExpenseKrw + restOfMonth({ spent: spentByToday, days: recordedDays, daysLeft: totalDaysInSelectedMonth - elapsedDays, fixed: data.report.fixedKrw })
      : 0;
  // 예산을 정하지 않은 카테고리까지 든 예상은 예산과 견줄 수 없다
  const projectedBudgetDelta =
    data.report.expenseBudgetKrw > 0 && data.report.expenseBudgetSpentKrw === current.monthlyExpenseKrw ? projectedMonthlyExpense - data.report.expenseBudgetKrw : null;
  const expenseCategories = data.report.expenseCategories;
  const topExpenseCategory = expenseCategories[0] ?? null;
  const viewCategory = (id: string) => viewTransactions('EXPENSE', [id], { year: Number(current.month.slice(0, 4)), month: Number(current.month.slice(5, 7)) });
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
    savingsGoalRemaining && data.report.primarySavingsGoal && data.report.primarySavingsGoal.monthlyDepositKrw > 0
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
    // 화면에 보이는 정수끼리 뺀다 — '1% 미만' 옆에 '+1%p'가 붙었다
    const delta = prevRatio === null || item.negative ? null : shownPercent(item.ratio) - shownPercent(prevRatio);
    return {
      key: item.key,
      label: item.label,
      ratio: item.ratio,
      ratioText: item.negative ? '제외' : undefined,
      color: item.color,
      value: money(item.value),
      valueClass: item.negative ? 'text-accent-coral' : undefined,
      note: delta ? percentagePoint(delta) : undefined,
      isEmpty: item.value === 0,
    };
  }).filter((share) => !share.isEmpty || share.note);
  const monthChecks = [
    {
      key: 'emergency',
      label: '비상금',
      value: data.report.emergencyMonths == null ? UNKNOWN : data.report.emergencyMonths >= 100 ? '100개월 이상' : `${Math.max(0, data.report.emergencyMonths).toFixed(1)}개월`,
      // 빨간 표시만 있고 무엇과 견줬는지 없었다
      sub: emergencyTone === 'good' ? '최근 지출 기준 현금 여력' : `최근 지출 기준 · ${CHECK_THRESHOLDS.emergencyMonths}개월 이상 권장`,
      tone: emergencyTone,
    },
    {
      key: 'savingsRate',
      label: '저축률',
      value: ratioText(data.report.savingsRate),
      sub: [
        savingsRateDelta == null
          ? '수입 가운데 저축한 몫'
          : Math.round(Math.abs(savingsRateDelta)) === 0
            ? `${versusName}${isOngoing ? '와' : '과'} 비슷합니다`
            : `${versusName}보다 ${percentagePoint(savingsRateDelta)}`,
        savingsRateTone !== 'good' && `${CHECK_THRESHOLDS.savingsRate}% 이상 권장`,
      ].filter(Boolean).join(' · '),
      tone: savingsRateTone,
    },
    {
      key: 'expenseBudget',
      label: data.report.isCategoryBudget ? '카테고리 예산' : '예산',
      value: data.report.expenseBudgetUsedPercent == null ? UNKNOWN : usedText(data.report.expenseBudgetUsedPercent),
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
          value: investmentCashRatio == null ? UNKNOWN : shareText(investmentCashRatio),
          sub: `계좌 현금 ${money(totalInvestmentCashKrw)}`,
          tone: investmentCashTone,
        }]
      : []),
  ].filter((item) => item.value !== UNKNOWN);
  const monthlyStatusItems = [
    {
      key: 'netFlow',
      // '남은 돈'은 어느 화면에서나 수입에서 지출과 저축을 뺀 값이다
      label: '남은 돈',
      value: formatSignedCurrency(afterSavingsCashFlow),
      // 줄이 바뀌어도 이름과 금액, 부호와 금액은 떨어지지 않게
      sub: (
        <DotList
          items={[
            `수입 ${money(current.monthlyIncomeKrw)}`,
            `지출 ${money(current.monthlyExpenseKrw)}`,
            current.monthlySavingsKrw !== 0 && `저축 ${money(current.monthlySavingsKrw)}`,
          ]}
        />
      ),
      tone: gainClass(afterSavingsCashFlow),
    },
    ...(hasInvestment
      ? [{
          key: 'investmentEffect',
          label: '투자 변동',
          value: formatSignedCurrency(investmentChange),
          sub: `평가손익 ${formatSignedCurrency(current.investmentPnlKrw)}`,
          tone: gainClass(investmentChange),
        }]
      : []),
  ];
  const hasAiSummary = aiSummary?.month === current.month;
  const expenseTotal = expenseCategories.reduce((sum, category) => sum + category.amount, 0);
  const hasCategoryBudget = expenseCategories.some((category) => category.budgetKrw != null);
  return (
    // 달을 바꾸는 동안 앞 달 숫자를 새 달 것으로 읽지 않게 흐리게 둔다
    <div className={`animate-[fadeIn_0.2s_ease-out] ${isStale ? '[&>*:not(:first-child)]:opacity-50' : ''}`} aria-busy={isStale}>
      {pageBar}

      <PageColumns
        summary={
          !hasAssets && !hasPreviousAssets && current.liabilityKrw === 0 ? (
            <section className={CARD}>
              {pickedMonth === null ? (
                <EmptyState title="자산을 등록해보세요" action={{ label: '계좌 등록', href: '/accounts' }}>
                  계좌 잔액이나 저축을 등록하면 어디에 얼마가 있는지 나눠 보여줍니다
                </EmptyState>
              ) : (
                // 지난달에는 이제 와서 등록할 수 없다
                <EmptyState title={`${monthName} 자산 기록이 없습니다`}>다른 달을 골라보세요</EmptyState>
              )}
            </section>
          ) : (
            <>
              <SummaryHero
                label="총자산"
                value={money(current.totalAssetKrw)}
                sub={
                  previousSnapshot && !hasPreviousAssets ? (
                    // 지난달엔 자산 기록이 없었다 — 전액이 '늘어난 돈'은 아니다
                    hasAssets ? `${monthName}부터 기록했습니다` : '아직 등록한 자산이 없습니다'
                  ) : current.totalMomDelta === 0 ? (
                    `${prevMonthName}과 같습니다`
                  ) : current.totalMomDelta != null ? (
                    <span className="flex flex-wrap items-baseline gap-x-1.5">
                      {prevMonthName}보다
                      <span className={`font-semibold tabular-nums whitespace-nowrap ${gainClass(current.totalMomDelta)}`}>
                        {formatSignedCurrency(current.totalMomDelta)}
                      </span>
                      {current.totalMomPercent != null && <span className="max-[359px]:hidden">({percent(current.totalMomPercent, 0)})</span>}
                    </span>
                  ) : isOngoing ? (
                    '지난달 기록이 쌓이면 견줘 보여줍니다'
                  ) : (
                    `${prevMonthName} 기록이 없습니다`
                  )
                }
                stats={
                  current.liabilityKrw > 0
                    ? [
                        { label: '부채', value: formatSignedCurrency(-current.liabilityKrw), tone: 'text-text-secondary', go: { label: '대출 보기', href: '/loans' } },
                        { label: '순자산', value: money(current.totalAssetKrw - current.liabilityKrw) },
                      ]
                    : []
                }
              />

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
                    마이너스인 항목은 비율 계산에서 뺐습니다. 현금이 실제 통장과 다르면 잔액을 맞춰주세요.
                    <Link
                      href="/accounts"
                      className="tap-target ml-1 whitespace-nowrap font-medium text-accent-blue underline-offset-2 hover:underline"
                    >
                      계좌로 가기
                    </Link>
                  </p>
                )}
                </>)}
              </section>
            </>
          )
        }
        // 한 번도 적은 것이 없으면 0과 '-'만 늘어서므로 통째로 접는다
        aside={hasAnything && (
          <section className={CARD}>
            <CardTitle className="mb-4" count={`${elapsedDays}/${totalDaysInSelectedMonth}일`}>{monthName} 체크</CardTitle>
            {monthChecks.length > 0 ? (
              <DetailRows rows={monthChecks.map((item) => ({ ...item, tone: undefined, mark: checkMark(item.tone) }))} />
            ) : (
              <p className="text-sm text-text-muted">수입과 지출을 기록하면 비상금·저축률·예산을 점검합니다</p>
            )}
          </section>
        )}
      >
        {hasAnything && (
          <>
            <section className={CARD}>
              <CardTitle
                className=""
                action={
                  isPlanLoading ? (
                    <span className="text-sm text-text-muted">확인 중</span>
                  ) : canUseAiSummary ? (
                    <CardAction
                      onClick={() => fetchAiSummary(hasAiSummary)}
                      disabled={aiLoading || aiCacheLoading}
                      icon={<MdAutoAwesome className="text-base" />}
                    >
                      {aiLoading ? '생성 중…' : aiCacheLoading ? '확인 중…' : hasAiSummary ? '다시 생성' : '생성'}
                    </CardAction>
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
                <p className="mt-2 max-w-3xl text-xs leading-5 text-text-muted lg:text-sm">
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
                <>
                  <AiSummaryText text={aiSummary?.text ?? ''} />
                  {/* AI가 답하지 못하면 서버가 정해진 문장으로 채운다. AI가 쓴 글로 읽히지 않게 */}
                  {aiSummary?.source === 'template' && (
                    <p className="mt-3 text-xs text-text-muted">AI가 답하지 않아 정해진 문장으로 요약했습니다</p>
                  )}
                </>
              ) : !isPlanLoading && !canUseAiSummary ? (
                <p className="mt-3 text-sm text-text-muted">현재 요금제에서는 사용할 수 없습니다</p>
              ) : null}
            </section>

            <section className={CARD}>
              <CardTitle className="mb-4">월간 결산</CardTitle>
              <DetailRows isMain rows={monthlyStatusItems} />
            </section>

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
                    isMain
                    rows={changeDrivers.map((item) => ({
                      key: item.key,
                      label: item.label,
                      sub: item.description,
                      value: formatSignedCurrency(item.value),
                      tone: gainClass(item.value),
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
          </>
        )}
      </PageColumns>

      {hasAnything && (<>
      <section className="mt-4 space-y-4">
        {/* 고르기 → 고른 것 하나. 카드 셋을 늘어놓으면 같은 금액을 카드와 분석에서 두 번 읽었다 */}
        <div className="flex flex-col gap-3 pt-2 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-lg font-bold tracking-tight text-text-primary lg:text-xl">{fullMonthLabel(current.month)} 리포트</h2>
          <Segmented label="리포트 종류" options={REPORTS} value={selectedReport} onChange={(report) => setPickedReport(report === 'expense' ? null : report)} className="lg:w-80" />
        </div>

        {selectedReport === 'expense' && (
          <PageColumns
            summary={
              <SummaryHero
                isSub
                label={`${monthName} 지출`}
                value={money(current.monthlyExpenseKrw)}
                sub={
                  <ReportSub
                    delta={data.report.expenseMomPercent}
                    deltaClass={expenseChangeClass(data.report.expenseMomPercent)}
                    versus={versusName}
                    extra={`일평균 ${money(averageDailyExpense)}`}
                  />
                }
                stats={[
                  {
                    label: '월말 예상',
                    value: projectedMonthlyExpense > 0 ? money(projectedMonthlyExpense) : UNKNOWN,
                    tone: projectedBudgetDelta != null && projectedBudgetDelta > 0 ? 'text-accent-coral' : undefined,
                  },
                  {
                    label: expenseBudgetRemaining != null && expenseBudgetRemaining < 0 ? '예산 초과' : '남은 예산',
                    value: expenseBudgetRemaining == null ? UNKNOWN : money(Math.abs(expenseBudgetRemaining)),
                    tone: expenseBudgetRemaining != null && expenseBudgetRemaining < 0 ? 'text-accent-coral' : undefined,
                    // 총 지출 바로 아래 있어, 말하지 않으면 그 지출을 뺀 돈으로 읽힌다
                    below: expenseBudgetRemaining != null && data.report.isCategoryBudget ? '예산을 정한 카테고리만 셉니다' : undefined,
                    go: { label: '예산 보기', href: `/settings?tab=budget&month=${current.month}` },
                  },
                  {
                    label: '하루 쓸 수 있는 돈',
                    value: remainingDailyBudget == null ? UNKNOWN : money(remainingDailyBudget),
                    below: upcomingFixed > 0 ? `고정비 ${money(upcomingFixed)} 제외` : data.report.isCategoryBudget ? '예산을 정한 카테고리에서' : undefined,
                  },
                  {
                    label: '가장 많이 쓴 곳',
                    value: topExpenseCategory
                      ? `${topExpenseCategory.name} ${topExpenseShare == null ? UNKNOWN : `${topExpenseShare.toFixed(0)}%`}`
                      : UNKNOWN,
                    go: topExpenseCategory && { label: `${topExpenseCategory.name} 내역 보기`, onClick: () => viewCategory(topExpenseCategory.categoryId) },
                  },
                ].filter((item) => item.value !== UNKNOWN)}
              />
            }
          >

            <section className={CARD}>
              <CardTitle as="h3" className="">일별 누적 지출</CardTitle>
              {/* 그래프보다 결론 먼저 */}
              <p className="mb-3 mt-0.5 text-sm text-text-muted tabular-nums">
                {expensePaceDelta == null ? (
                  '예산을 정하면 얼마나 빠르게 쓰는지 견줘 보여줍니다'
                ) : recordedFrom > 1 ? (
                  // 안 적은 날까지 예산과 견주면 늘 '덜 썼습니다'가 된다
                  `${recordedFrom}일부터 기록했습니다`
                ) : (
                  <>
                    {/* 위의 '예산 초과'는 한 달 예산과 견준 값이다. 어느 만큼과 견줬는지 밝힌다 */}
                    {isOngoing ? `${elapsedDays}일치 ` : ''}{data.report.isCategoryBudget && '카테고리 '}예산보다{' '}
                    <span className={`whitespace-nowrap font-medium ${gainClass(-expensePaceDelta)}`}>
                      {money(Math.abs(expensePaceDelta))} {expensePaceDelta <= 0 ? '덜' : '더'}
                    </span>{' '}
                    썼습니다{isOngoing && upcomingFixed > 0 && ` (남은 고정비 ${money(upcomingFixed)} 제외)`}
                  </>
                )}
              </p>
              <div className="h-[220px] min-w-0">
                <ExpenseCumulativeChart data={expenseTrendRows} hasBudget={data.report.expenseBudgetKrw > 0} />
              </div>
              <ChartLegend
                items={[
                  { label: '쓴 돈', color: 'var(--accent-coral)', type: 'line' },
                  ...(data.report.expenseBudgetKrw > 0 ? [{ label: '예산대로라면', color: 'var(--accent-yellow)', type: 'dashed' as const }] : []),
                  { label: '추세', color: 'var(--accent-blue)', type: 'dotted' },
                ]}
              />
            </section>

            <section className={CARD}>
              <CardTitle as="h3">카테고리별 지출</CardTitle>
              {expenseCategories.length === 0 ? (
                <div className="py-8 text-center text-sm text-text-muted">{monthName} 지출 기록이 없습니다</div>
              ) : (
                <ul className="flat-list">
                  {expenseCategories.map((category) => {
                    const share = expenseTotal > 0 ? (category.amount / expenseTotal) * 100 : 0;
                    const budget = category.budgetKrw;
                    return (
                      <BarRow
                        key={category.categoryId}
                        name={category.name}
                        value={money(category.amount)}
                        icon={getIconComponent(category.icon)}
                        color={category.color ?? COLORS.expense}
                        left={budget != null ? undefined : shareText(share)}
                        budget={budget != null ? { spent: category.amount, amount: budget } : undefined}
                        // 막대의 기준은 하나만 — 예산 막대와 몫 막대를 섞으면 예산 없는 쪽이 더 많이 쓴 것처럼 보인다
                        bar={hasCategoryBudget ? null : share}
                        onClick={() => viewCategory(category.categoryId)}
                      />
                    );
                  })}
                </ul>
              )}
            </section>
          </PageColumns>
        )}

        {selectedReport === 'savings' && (
          <PageColumns
            summary={
              <SummaryHero
                isSub
                label={`${monthName} 저축`}
                value={money(current.monthlySavingsKrw)}
                sub={
                  <ReportSub
                    // 넣은 것보다 많이 꺼낸 달을 '312% 적음'이라고 하지 않는다
                    delta={flowSoFar.savingsKrw > 0 || (flowSoFar.savingsKrw === 0 && !isOngoing) ? savingsAmountMomPercent : null}
                    deltaClass={gainClass(savingsAmountMomPercent)}
                    versus={versusName}
                    extra={data.report.savingsRate == null ? `${monthName} 수입 기록이 없습니다` : `저축률 ${ratioText(data.report.savingsRate)}`}
                  />
                }
                stats={[
                  { label: `${monthName} 남은 돈`, value: money(afterSavingsCashFlow), tone: afterSavingsCashFlow < 0 ? 'text-accent-coral' : undefined },
                  { label: '목표까지 남은 돈', value: data.report.savingsGoals.length === 0 ? UNKNOWN : money(totalSavingsGoalRemaining) },
                  ...(data.report.primarySavingsGoal
                    ? [{ label: '대표 목표까지', value: savingsGoalMonthsLeft == null ? UNKNOWN : `지금 속도로 ${savingsGoalMonthsLeft}개월` }]
                    : []),
                ].filter((item) => item.value !== UNKNOWN)}
              />
            }
          >

            {data.report.savingsGoals.length > 0 ? (
              <section className={CARD}>
                <CardTitle as="h3" count={`${data.report.savingsGoals.length}개`}>저축 목표</CardTitle>
                <ul className="flat-list">
                  {data.report.savingsGoals.map((goal) => {
                    const remaining = Math.max(goal.targetAmount - goal.currentAmount, 0);
                    const monthsLeft = goal.monthlyDepositKrw > 0 ? Math.ceil(remaining / goal.monthlyDepositKrw) : null;
                    return (
                      <li key={goal.id} className="flat-row">
                        <div className="flex min-h-11 items-center gap-3">
                          <IconTile icon={getGoalIcon(goal.icon)} color="var(--accent-blue)" />
                          <RowText
                            title={goal.name}
                            value={`${goal.progressPercent}%`}
                            meta={
                              <DotList
                                items={[
                                  goal.isPrimary && <span key="primary" className="font-medium text-accent-yellow">대표</span>,
                                  `${goal.targetYear}년 ${goal.targetMonth}월 목표`,
                                ]}
                              />
                            }
                          />
                        </div>
                        <GoalAmount current={goal.currentAmount} target={goal.targetAmount} percent={goal.progressPercent} />
                        <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-xs text-text-muted tabular-nums lg:text-sm">
                          {remaining === 0 ? (
                            <span className="font-medium text-accent-mint">목표를 다 모았습니다</span>
                          ) : (
                            <span>{money(remaining)} 남음{monthsLeft != null && `${DOT}지금 속도로 ${monthsLeft}개월`}</span>
                          )}
                          <span className="whitespace-nowrap">{monthName} {formatSignedCurrency(goal.monthlyDepositKrw)}</span>
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : (
              <section className={CARD}>
                <EmptyState action={{ label: '목표 만들기', href: '/savings' }}>모을 금액과 날짜를 정하면 여기서 진행률을 보여줍니다</EmptyState>
              </section>
            )}
          </PageColumns>
        )}

        {selectedReport === 'investment' && !hasInvestment && brokerStats.length === 0 && (
          <section className={CARD}>
            <EmptyState action={{ label: '증권사 연결', href: '/investments' }}>
              증권 계좌를 연결하면 평가금액과 손익, 보유 종목을 달마다 모아 보여줍니다
            </EmptyState>
          </section>
        )}
        {selectedReport === 'investment' && (hasInvestment || brokerStats.length > 0) && (
          <PageColumns
            summary={
              <SummaryHero
                isSub
                label={`${monthName} 투자 변동`}
                value={formatSignedCurrency(visibleInvestmentChange)}
                valueTone={gainClass(visibleInvestmentChange)}
                sub={
                  <ReportSub
                    delta={visibleNewKrw > 0 || visibleOpeningKrw <= 0 ? null : (visibleInvestmentChange / visibleOpeningKrw) * 100}
                    deltaClass={gainClass(visibleInvestmentChange)}
                    subject="평가금액은"
                    versus={prevMonthName}
                    extra={
                      visibleNewKrw > 0
                        ? `${monthName}에 연결한 계좌의 ${money(visibleNewKrw)}은 뺐습니다`
                        : visibleCashRatio == null ? null : `현금 비중 ${shareText(visibleCashRatio)}`
                    }
                  />
                }
                stats={[
                  { label: '평가금액', value: money(visibleInvestmentTotalKrw) },
                  { label: '계좌 현금', value: money(visibleInvestmentCashKrw) },
                  ...(activeInvestmentBroker === 'ALL'
                    ? []
                    : [{ label: '투자 내 비중', value: visibleInvestmentWeight == null ? UNKNOWN : shareText(visibleInvestmentWeight) }]),
                  { label: '평가손익', value: formatSignedCurrency(visibleInvestmentPnlKrw), tone: pnlClass(visibleInvestmentPnlKrw) },
                ].filter((item) => item.value !== UNKNOWN)}
              >
                {data.report.investment.snapshotDateCount > 1 && (
                  <div className="mt-3 text-xs text-text-muted">
                    계좌마다 마지막으로 동기화한 날이 달라, 일부 종목은 앞선 날의 값입니다
                  </div>
                )}

                {brokerStats.length > 1 && (
                  <Segmented
                    label="증권사"
                    options={[{ value: 'ALL', label: '전체' }, ...brokerStats.map((stat) => ({ value: stat.broker, label: brokerName(stat.broker) }))]}
                    value={activeInvestmentBroker}
                    onChange={setSelectedInvestmentBroker}
                    className="mt-4 lg:max-w-sm"
                  />
                )}
              </SummaryHero>
            }
          >

            <section className={CARD}>
              <CardTitle as="h3" sub="하루에 한 번, 계좌 현금까지 더해 기록합니다">일별 투자 잔고</CardTitle>
              {/* 하루치로는 점 하나만 찍힌 빈 그래프가 된다 */}
              {investmentBalanceChartData.length < 2 ? (
                <div className="flex h-[120px] items-center justify-center text-center text-sm text-text-muted">
                  {investmentBalanceChartData.length === 0 ? '이 달의 잔고 기록이 없습니다' : '이틀 이상 모이면 그래프로 보여줍니다'}
                </div>
              ) : (
                <div className="h-[220px] min-w-0">
                  <InvestmentBalanceChart data={investmentBalanceChartData} />
                </div>
              )}
            </section>

            <section className={CARD}>
              <CardTitle as="h3" sub={holdingsDate && <>{holdingsDate} 기준{DOT}평가금액순</>}>보유 종목</CardTitle>
              {visibleInvestmentPositions.length === 0 ? (
                <div className="py-6 text-center text-sm text-text-muted">
                  이 달에 보유한 종목이 없습니다
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-4 lg:hidden">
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
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[600px] border-collapse text-left text-sm">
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
                            // 증권 화면의 '종목 비중'처럼 현금을 뺀 종목끼리
                            visiblePositionsKrw > 0 ? (position.marketValueKrw / visiblePositionsKrw) * 100 : null;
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
                              <td className="px-3 py-3 text-right text-text-secondary">{weight == null ? UNKNOWN : shareText(weight)}</td>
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
            </section>
          </PageColumns>
        )}
      </section>
      </>)}
    </div>
  );
}

/** 리포트 숫자 아래 한 줄: 견준 달과의 차이 · 곁들일 값 */
function ReportSub({
  delta,
  deltaClass,
  subject,
  versus,
  extra,
}: {
  /** 견준 달에서 몇 % 달라졌나. 견줄 것이 없으면 null */
  delta: number | null | undefined;
  deltaClass: string;
  /** 큰 숫자와 다른 것을 견줄 때 무엇인지 */
  subject?: string;
  /** 견준 달의 이름 */
  versus: string;
  extra: string | null;
}) {
  return (
    <DotList
      items={[
        delta != null && Number.isFinite(delta) && (
          <>
            {subject && `${subject} `}
            {comparedTo(versus, delta)} <span className={`font-medium ${moreOrLess(delta) === '비슷' ? '' : deltaClass}`}>{moreOrLess(delta)}</span>
          </>
        ),
        extra,
      ]}
    />
  );
}
