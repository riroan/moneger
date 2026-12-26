'use client';

import { useCallback, useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { lazyClient } from '@/lib/client/lazy-client';
import { useAppStore, useTransactionStore, useCategoryStore, useAuthStore, useModalStore } from '@/stores';
import { filterTransactions, useFilterHandlers } from '@/hooks/useFilterHandlers';
import { usePlan } from '@/hooks';
import { useApi } from '@/lib/client/api';
import { readHomeLayout, writeHomeLayout } from '@/lib/client/homeLayout';
import { dailyBudget } from '@/lib/utils/daily-budget';
import { monthWords } from '@/lib/utils/month-words';
import { CARD, CardAction, CardTitle, ListSkeleton, LoadError, MoreLink } from '@/components/common';
import HomeHero from '@/components/dashboard/HomeHero';
import { HOME_COLUMNS } from '@/components/dashboard/HomeSkeleton';
import TodaySummaryCard from '@/components/dashboard/TodaySummaryCard';
import FirstRecordCard from '@/components/dashboard/FirstRecordCard';
import CommittedSpendingCard from '@/components/dashboard/CommittedSpendingCard';
import RecurringAlertBanner from '@/components/dashboard/RecurringAlertBanner';
import YearReviewNotice from '@/components/dashboard/YearReviewNotice';
import SavingsCard from '@/components/dashboard/SavingsCard';
import GroupsCard from '@/components/dashboard/GroupsCard';
import InvestmentsSummaryCard from '@/components/dashboard/InvestmentsSummaryCard';
import TransactionItem from '@/components/transactions/TransactionItem';
import { MdPieChart, MdCalendarMonth } from 'react-icons/md';
import type { TransactionWithCategory, CategoryChartData } from '@/types';
import { seoulTime } from '@moneger/shared';

const CategoryChart = lazyClient(() => import('@/components/dashboard/CategoryChart'), <div className="h-[200px]" />);
const DailyCalendarView = lazyClient(() => import('@/components/dashboard/DailyCalendarView'));

type ChartViewMode = 'category' | 'calendar';

interface DailyBalanceData {
  date: Date;
  income: number;
  expense: number;
  savings: number;
  balance: number;
}

type DailyBalanceResponse = Omit<DailyBalanceData, 'date'> & { date: string };

interface DashboardTabProps {
  onTransactionClick: (tx: TransactionWithCategory) => void;
}

export default function DashboardTab({ onTransactionClick }: DashboardTabProps) {
  const router = useRouter();
  const isMobile = useAppStore((state) => state.isMobile);
  const currentDate = useAppStore((state) => state.currentDate);
  const userId = useAuthStore((state) => state.userId);
  const openTransactionModal = useModalStore((state) => state.openTransactionModal);
  const openTransactionModalWith = useModalStore((state) => state.openTransactionModalWith);
  const addOn = useCallback((date: string) => openTransactionModalWith({ date }), [openTransactionModalWith]);
  const { features, plan } = usePlan(userId);

  // 개별 selector로 불필요한 리렌더 방지
  const summary = useTransactionStore((state) => state.summary);
  const resetFilters = useTransactionStore((state) => state.resetFilters);
  const todaySummary = useTransactionStore((state) => state.todaySummary);
  const recentTransactions = useTransactionStore((state) => state.recentTransactions);
  const oldestTransactionDate = useTransactionStore((state) => state.oldestTransactionDate);
  const isLoadingSummary = useTransactionStore((state) => state.isLoadingSummary);
  const isLoadingTransactions = useTransactionStore((state) => state.isLoadingTransactions);
  const isLoadingTodaySummary = useTransactionStore((state) => state.isLoadingTodaySummary);

  // 잔액 맞추기 보정은 기준점을 옮긴 것이라 이 달의 증감에 넣지 않는다(첫 등록 때 수천만 원씩 튄다)
  const { balance = 0 } = summary?.summary ?? {};

  const { handleCategoryClick, handleIncomeClick, handleExpenseClick, handleSavingsClick, handleBalanceClick } = useFilterHandlers();

  const [layout] = useState(readHomeLayout);
  const [chartViewMode, setChartViewMode] = useState<ChartViewMode>(layout.chartView);
  const switchChartView = () => {
    const next = chartViewMode === 'category' ? 'calendar' : 'category';
    setChartViewMode(next);
    writeHomeLayout({ chartView: next });
  };
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth() + 1;

  // 달력 코드는 화면이 한가할 때 미리, 달력 데이터는 달력을 열었을 때만
  useEffect(() => {
    const id = window.setTimeout(() => void DailyCalendarView.preload().catch(() => {}), 2000);
    return () => window.clearTimeout(id);
  }, []);

  const { data: dailyBalances, isLoading: isLoadingCalendar, error: calendarError, refetch: refetchCalendar } = useApi<DailyBalanceResponse[]>(
    userId && chartViewMode === 'calendar' ? `/api/daily-balance?year=${year}&month=${month}` : null
  );
  const calendarData: DailyBalanceData[] = useMemo(
    () => (dailyBalances ?? []).map((d) => ({ ...d, date: new Date(d.date) })),
    [dailyBalances]
  );

  // 지난달을 볼 때는 '오늘'이 아니라 그 달의 내역을 보여 준다
  const now = seoulTime();
  const isThisMonth = year === now.getFullYear() && month === now.getMonth() + 1;
  const { self: monthName, prev: prevMonthName } = monthWords(year, month, now);
  const { data: monthTransactions, isLoading: isLoadingMonth, error: monthError, refetch: refetchMonth } = useApi<TransactionWithCategory[]>(
    userId && !isThisMonth ? `/api/transactions?year=${year}&month=${month}&limit=10&includeSavings=true` : null
  );
  const listed = isThisMonth ? recentTransactions : monthTransactions ?? [];
  const isLoadingList = isThisMonth ? isLoadingTransactions : isLoadingMonth;

  // 기록이 하나도 없는 사람 — '없습니다' 카드 대신 할 일 하나
  const isBrandNew =
    isThisMonth && !isLoadingTransactions && summary !== null && oldestTransactionDate === null &&
    recentTransactions.length === 0 &&
    summary.transactionCount.income + summary.transactionCount.expense === 0;

  /** 처음 두 달 */
  const isNew = oldestTransactionDate !== null && year * 12 + month - (oldestTransactionDate.year * 12 + oldestTransactionDate.month) <= 1;

  const totalIncome = summary?.summary?.totalIncome || 0;
  const totalExpense = summary?.summary?.totalExpense || 0;

  const categories = useCategoryStore((state) => state.categories);

  const categoryList: CategoryChartData[] = useMemo(
    () =>
      (summary?.categories || []).map((cat) => {
        const fullCategory = categories.find((c) => c.id === cat.id);
        return {
          ...cat,
          amount: cat.total,
          // 지운 카테고리는 목록에 없다 — 서버가 준 색을 쓴다
          color: fullCategory?.color ?? cat.color ?? null,
        };
      }),
    [summary?.categories, categories]
  );

  const hasBudget = summary ? (summary.budget?.amount ?? 0) > 0 : null;
  useEffect(() => {
    if (hasBudget !== null) writeHomeLayout({ hasBudget });
  }, [hasBudget]);

  // 못 불러온 것을 ₩0으로 보여 주지 않는다
  if (!isLoadingSummary && summary === null) {
    return <LoadError message="내역을 불러오지 못했습니다" onRetry={() => window.location.reload()} />;
  }

  return (
    <>
      {/* 왼쪽 기둥은 다른 화면과 같은 폭·같은 요약 카드(PageColumns). 홈만 아주 넓으면 오른쪽에 한 칸이 더 있다 */}
      <div className={`${HOME_COLUMNS} ${isLoadingSummary ? 'lg:min-h-dvh' : ''}`}>
        {/* 좁은 화면은 세로 한 줄이라 열 묶음을 풀고(contents) 자주 보는 순서로: 요약 → 오늘 → 최근 내역 → 카테고리 → 고정비 → 저축 → 그룹 → 증권 */}
        <div className="contents lg:row-span-3 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <HomeHero
            isLoading={isLoadingSummary}
            reserveBudget={layout.hasBudget}
            balance={balance}
            monthChange={totalIncome - totalExpense - (summary?.savings?.totalAmount || 0)}
            monthName={monthName}
            totalIncome={totalIncome}
            incomeCount={summary?.transactionCount?.income || 0}
            totalExpense={totalExpense}
            expenseCount={summary?.transactionCount?.expense || 0}
            totalSavings={summary?.savings?.totalAmount || 0}
            savingsCount={summary?.savings?.count || 0}
            budget={summary?.budget?.amount || 0}
            budgetSpent={summary?.budget?.used ?? 0}
            isCategoryBudget={summary?.budget?.isCategoryOnly}
            canSuggestBudget={isThisMonth && isNew && !!summary?.transactionCount.expense}
            dailyBudget={dailyBudget((summary?.budget?.amount ?? 0) - (summary?.budget?.used ?? 0) - (summary?.budget?.upcomingFixed ?? 0), year, month)}
            onBalanceClick={handleBalanceClick}
            onIncomeClick={handleIncomeClick}
            onExpenseClick={handleExpenseClick}
            // 아직 저축한 적이 없으면 볼 내역이 없다 — 목표를 만드는 곳으로
            onSavingsClick={summary?.savings?.count ? handleSavingsClick : plan && !features.includes('SAVINGS') ? undefined : () => router.push('/savings')}
            budgetHref={`/settings?tab=budget${isThisMonth ? '' : `&month=${year}-${String(month).padStart(2, '0')}`}`}
          />

          {/* 곧 나갈 고정비는 지금 이야기다 — 지난 달을 돌아볼 때는 내지 않는다 */}
          {isThisMonth && features.includes('RECURRING') && <RecurringAlertBanner />}
          {isThisMonth && features.includes('ANALYTICS') && <YearReviewNotice />}

          <div className="order-1 empty:hidden">
            {isBrandNew ? (
              <FirstRecordCard onAdd={openTransactionModal} canUseAccounts={features.includes('ASSETS')} />
            ) : (
              isThisMonth && <TodaySummaryCard data={todaySummary} isLoading={isLoadingTodaySummary} onAdd={openTransactionModal} />
            )}
          </div>

          {features.includes('RECURRING') && (
            <div className="order-4 empty:hidden">
              <CommittedSpendingCard isThisMonth={isThisMonth} />
            </div>
          )}

          {features.includes('SAVINGS') && (
            <div className="order-5 empty:hidden">
              <SavingsCard
                isThisMonth={isThisMonth}
                primaryGoal={summary?.savings?.primaryGoal}
                goals={summary?.savings?.goals}
                isLoading={summary === null}
              />
            </div>
          )}

          {features.includes('GROUPS') && (
            <div className="order-6 empty:hidden">
              <GroupsCard userId={userId || ''} />
            </div>
          )}
        </div>

        {/* 가운데: 차트/캘린더 */}
        <div
          className={`${CARD} animate-[fadeIn_0.2s_ease-out] order-3 lg:order-none lg:col-start-2 lg:row-start-2 xl:row-span-3 xl:row-start-1 ${isBrandNew ? 'max-lg:hidden' : ''}`}
        >
          <CardTitle
            className="mb-4"
            action={
              <CardAction
                onClick={switchChartView}
                aria-label={chartViewMode === 'category' ? '달력 보기' : '차트 보기'}
                icon={chartViewMode === 'category' ? <MdCalendarMonth className="text-base" /> : <MdPieChart className="text-base" />}
              >
                {chartViewMode === 'category' ? '달력' : '차트'}
              </CardAction>
            }
          >
            {chartViewMode === 'category' ? '카테고리별 지출' : '일별 내역'}
          </CardTitle>
          {chartViewMode === 'category' ? (
            <CategoryChart
              categories={categoryList}
              totalExpense={totalExpense}
              isLoading={isLoadingSummary}
              compareDay={summary?.compareDay}
              isPrevRecorded={summary?.isPrevRecorded}
              prevMonthName={prevMonthName}
              onCategoryClick={handleCategoryClick}
            />
          ) : calendarError && !dailyBalances ? (
            <LoadError inCard message={calendarError} onRetry={refetchCalendar} />
          ) : (
            <DailyCalendarView
              data={calendarData}
              year={year}
              month={month}
              isLoading={isLoadingCalendar}
              onTransactionClick={onTransactionClick}
              onAddOn={addOn}
            />
          )}
        </div>

        {/* 최근 내역·증권 — 아주 넓은 화면에서만 셋째 칸 */}
        <div className="contents xl:col-start-3 xl:row-span-3 xl:row-start-1 xl:flex xl:min-w-0 xl:flex-col xl:gap-4">
          <div
            className={`${CARD} order-2 lg:order-none lg:col-start-2 lg:row-start-1 animate-[fadeIn_0.2s_ease-out] ${isBrandNew ? 'max-lg:hidden' : ''}`}
          >
            <CardTitle
              className="mb-1"
              action={
                <MoreLink
                  href="/transactions"
                  label={isThisMonth ? '내역 전체 보기' : `${month}월 내역 전체 보기`}
                  // '전체 보기'인데 전에 걸어 둔 조건이 남아 있으면 일부만 보인다
                  onClick={() => (isThisMonth ? resetFilters() : filterTransactions('ALL', [], { year, month }))}
                />
              }
            >
              {isThisMonth ? '최근 내역' : `${month}월 내역`}
            </CardTitle>
            <div className="-mb-2 flex flex-col divide-y divide-[var(--border)]">
              {isLoadingList ? (
                <ListSkeleton rows={5} />
              ) : listed.length > 0 ? (
                listed.slice(0, isMobile ? 5 : 10).map((tx) => (
                  <TransactionItem key={tx.id} transaction={tx} onClick={() => onTransactionClick(tx)} />
                ))
              ) : monthError ? (
                <LoadError inCard message={monthError} onRetry={refetchMonth} />
              ) : (
                <div className="text-center text-text-muted py-6">내역이 없습니다</div>
              )}
            </div>
          </div>

          {features.includes('BROKERAGE') && (
            <div className="order-7 grid empty:hidden lg:order-none lg:col-start-2 lg:row-start-3">
              <InvestmentsSummaryCard userId={userId || ''} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
