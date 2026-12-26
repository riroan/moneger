'use client';

import type { AnalyticsResult } from '@/lib/services/analytics.service';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { gainClass } from '@/lib/utils/pnl';
import { categoryLines } from '@/lib/utils/line-style';
import { comparedTo, moreOrLess, moreOrLessSentence, percentText, shareText } from '@/lib/utils/percent';
import { useAppStore, useModalStore } from '@/stores';
import { usePlan } from '@/hooks';
import { useViewTransactions } from '@/hooks/useFilterHandlers';
import { CategoryTrendsChart, MonthlyFlowChart, WeekdayChart } from '@/components/charts';
import { othersLabel } from '@/components/charts/others-label';
import OngoingMonthNote from '@/components/charts/OngoingMonthNote';
import ChartLegend from '@/components/charts/ChartLegend';
import AssetTrendCard from '@/components/analytics/AssetTrendCard';
import { CARD, CardTitle, EmptyState, PageColumns, SummaryHero } from '@/components/common';

// DESIGN.md accent tokens — CSS 변수라 라이트 모드 재정의를 함께 받는다
const COLOR_MINT   = 'var(--accent-mint)';
const COLOR_CORAL  = 'var(--accent-coral)';
const COLOR_BLUE   = 'var(--accent-blue)';
const COLOR_PURPLE = 'var(--accent-purple)';
const COLOR_YELLOW = 'var(--accent-yellow)';

interface AnalyticsChartProps {
  data: AnalyticsResult;
  months: number;
  userId: string;
}

function monthLabel(year: number, month: number) {
  return `${year}년 ${month}월`;
}

export default function AnalyticsChart({ data, months: selectedMonths, userId }: AnalyticsChartProps) {
  const isMobile = useAppStore((state) => state.isMobile);
  const { features } = usePlan(userId);
  const openTransactionModal = useModalStore((state) => state.openTransactionModal);
  const viewTransactions = useViewTransactions();
  const { months, averages, expenseSoFar, monthlyTarget, categoryTrends, dowPattern } = data;

  // 기록을 시작하기 전 달은 그리지 않는다 — 12개월을 고르면 빈 달이 반을 차지해 막대가 실처럼 가늘었다
  const isRecorded = (m: AnalyticsResult['months'][number]) => m.income > 0 || m.expense > 0 || m.savingsDeposit !== 0;
  const firstRecorded = Math.max(0, months.findIndex(isRecorded));
  const trends = { ...categoryTrends, data: categoryTrends.data.slice(firstRecorded) };

  // --- 차트 1: 수입/지출/저축/남은 돈 ---
  const barData = months.slice(firstRecorded).map((m) => ({
    label: monthLabel(m.year, m.month),
    수입: m.income,
    지출: m.expense,
    저축: m.savingsDeposit,
    '남은 돈': m.net,
  }));

  // 요약 카드
  const currentMonth = months[months.length - 1];
  const usual = averages.expenseByToday;
  const expenseDiff = usual ? Math.round(((expenseSoFar - usual) / usual) * 100) : 0;
  const peakMonth = months.reduce((max, m) => (m.expense > max.expense ? m : max), months[0]);
  // 기록이 없는데 '상승 중'·'흑자'라고 하지 않는다
  const recorded = months.filter(isRecorded);
  const hasRecords = recorded.length > 0;
  // 저축률은 '모은 돈 합 ÷ 번 돈 합'. 달마다 낸 비율을 평균하면 이자 몇 원만 들어온 달이 월급날과 같은 무게가 되고,
  // 연말 결산의 저축률과도 어긋났다. 흐름은 끝난 달끼리 견준다 — 아직 저축하지 않은 이번 달을 넣으면 월초마다 '하락 중'이 된다
  const rateOf = (list: typeof months) => {
    const income = list.reduce((sum, m) => sum + m.income, 0);
    return income > 0 ? (list.reduce((sum, m) => sum + m.savingsDeposit, 0) / income) * 100 : null;
  };
  const savingsRate = rateOf(months);
  const earnedMonths = months.slice(0, -1).filter((m) => m.income > 0);
  const savingsRateDelta = earnedMonths.length >= 2 ? (rateOf(earnedMonths.slice(-1)) ?? 0) - (rateOf(earnedMonths.slice(0, -1)) ?? 0) : 0;
  const expenseMonths = months.filter((m) => m.expense > 0).length;
  const totalNet = months.reduce((sum, m) => sum + m.net, 0);
  const dowTotal = dowPattern.reduce((sum, d) => sum + d.amount, 0);
  // 이번 달은 월급이 아직이면 늘 마이너스다. 끝난 달만 센다
  const closedMonths = months.slice(0, -1).filter(isRecorded);
  const shortMonths = closedMonths.filter((m) => m.net < 0).length;
  // 가장 많이 쓴 카테고리(목록은 많이 쓴 순)의 몫. 요일도 카테고리도 하나뿐이면 견줄 것이 없어 말하지 않는다
  const spentOn = (key: string) => categoryTrends.data.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
  const trendTotal = [...categoryTrends.categories.map((c) => c.id), 'others'].reduce((sum, key) => sum + spentOn(key), 0);
  // 미분류가 가장 많으면 그것을 말한다 — 9%를 쓴 카테고리가 1등처럼 읽혔다
  const topCategory = [
    { name: '미분류', amount: categoryTrends.uncategorized },
    ...categoryTrends.categories.slice(0, 1).map((category) => ({ name: category.name, amount: spentOn(category.id) })),
  ].reduce((max, category) => (category.amount > max.amount ? category : max));
  const topCategoryShare = trendTotal > 0 ? (topCategory.amount / trendTotal) * 100 : 0;
  const hasFixed = dowTotal < months.reduce((sum, m) => sum + m.expense, 0);
  const peakDay = dowPattern.reduce((max, d) => (d.amount > max.amount ? d : max), dowPattern[0]);

  return (
    <PageColumns
      summary={hasRecords && (
        <SummaryHero
          label="이번 달 지출"
          value={formatCurrency(currentMonth.expense)}
          sub={
            expenseMonths === 0 ? (
              '지출 기록 없음'
            ) : expenseSoFar === 0 ? (
              // 앞날로 미리 적어 둔 것만 있으면 '100% 적습니다'가 아니다
              currentMonth.expense > 0 ? '오늘까지 쓴 돈은 없습니다' : '이번 달은 아직 쓴 돈이 없습니다'
            ) : usual === null ? (
              // 견줄 달이 없는데 '평균과 같습니다'라고 하지 않는다
              '한 달을 다 적으면 평균과 견줘 보여줍니다'
            ) : usual === 0 ? undefined : (
              <>
                {comparedTo('이맘때 평균', expenseDiff)}{' '}
                <span className={moreOrLess(expenseDiff) === '비슷' ? '' : expenseDiff > 0 ? 'text-accent-coral' : 'text-accent-mint'}>
                  {moreOrLessSentence(expenseDiff)}
                </span>
              </>
            )
          }
          stats={
            [
              ...(expenseMonths > 0
                ? [{
                    label: '가장 많이 쓴 달',
                    value: `${peakMonth.month}월`,
                    sub: formatCurrency(peakMonth.expense),
                    go: { label: `${peakMonth.month}월 지출 내역 보기`, onClick: () => viewTransactions('EXPENSE', [], peakMonth) },
                  }]
                : []),
              // 수입이 없으면 저축률을 낼 수 없다
              ...(savingsRate !== null
                ? [{
                    label: `${selectedMonths}개월 저축률`,
                    value: percentText(savingsRate),
                    sub: savingsRateDelta >= 1 ? '상승 중' : savingsRateDelta <= -1 ? '하락 중' : undefined,
                  }]
                : []),
              {
                label: `${selectedMonths}개월 남은 돈`,
                value: formatSignedCurrency(totalNet),
                tone: gainClass(totalNet),
              },
            ]
          }
        />
      )}
      aside={hasRecords && (
        <>
          {/* ② 요일별 지출 — 쓴 돈이 없으면 눈금만 있는 그래프가 된다 */}
          {peakDay.amount > 0 && (
          <div className={CARD}>
            <CardTitle
              className="mb-4"
              sub={dowPattern.filter((d) => d.amount > 0).length > 1 && <>{hasFixed && '고정비를 뺀 '}지출의 {shareText((peakDay.amount / dowTotal) * 100)}를 <strong className="font-medium text-text-primary">{peakDay.day}요일</strong>에 썼습니다</>}
            >
              요일별 지출
            </CardTitle>
            <div className="h-[160px] lg:h-[200px]">
              <WeekdayChart data={dowPattern} />
            </div>
          </div>
          )}

          {/* ③ 카테고리별 월간 지출 추이 — 한 달뿐이면 점만 찍힌다 */}
          {categoryTrends.categories.length > 0 && recorded.length > 1 && (
            <div className={CARD}>
              <CardTitle
                className="mb-4"
                sub={topCategoryShare > 0 && topCategoryShare < 100 && (topCategory.name === '미분류' ? (
                  <>지출의 {shareText(topCategoryShare)}가 <strong className="font-medium text-text-primary">미분류</strong>입니다</>
                ) : (
                  <>지출의 {shareText(topCategoryShare)}를 <strong className="font-medium text-text-primary">{topCategory.name}</strong>에 썼습니다</>
                ))}
              >
                카테고리별 지출 추이
              </CardTitle>
              <div className="h-[180px] lg:h-[200px]">
                <CategoryTrendsChart trends={trends} isMobile />
              </div>
              <ChartLegend items={[
                ...categoryLines(categoryTrends.categories).map((line, i) => ({ label: categoryTrends.categories[i].name, ...line })),
                ...(categoryTrends.data.some((d) => 'others' in d)
                  ? [{ label: othersLabel(categoryTrends), color: 'var(--text-muted)', type: 'dashed' as const }]
                  : []),
              ]} />
              <OngoingMonthNote month={currentMonth.month} />
            </div>
          )}
        </>
      )}
    >
      {!hasRecords && (
        <div className={CARD}>
          <EmptyState title={`최근 ${selectedMonths}개월 기록이 없습니다`} action={{ label: '내역 추가', onClick: openTransactionModal }}>
            내역을 적으면 월별 흐름과 요일별 습관을 보여줍니다
          </EmptyState>
        </div>
      )}
      {/* ① 수입 / 지출 / 저축 */}
      {hasRecords && (
      <div className={CARD}>
        <CardTitle
          className="mb-4"
          sub={
            closedMonths.length >= 2 &&
            (shortMonths === 0 ? (
              <>지난 {closedMonths.length}개월 모두 돈이 남았습니다</>
            ) : (
              <>지난 {closedMonths.length}개월 중 <strong className="font-medium text-text-primary">{shortMonths}개월</strong>은 남은 돈이 마이너스였습니다</>
            ))
          }
        >
          월별 수입 / 지출 / 저축
        </CardTitle>
        <div className="h-[200px] lg:h-[260px]">
          <MonthlyFlowChart data={barData} monthlyTarget={monthlyTarget} isMobile={isMobile} />
        </div>
        <ChartLegend items={[
          { label: '수입',   color: COLOR_MINT,   type: 'rect' },
          { label: '지출',   color: COLOR_CORAL,  type: 'rect' },
          { label: '저축',   color: COLOR_BLUE,   type: 'rect' },
          { label: '남은 돈', color: COLOR_PURPLE, type: 'dashed' },
          ...(monthlyTarget != null ? [{ label: '목표 저축액', color: COLOR_YELLOW, type: 'dashed' as const }] : []),
        ]} />
      </div>
      )}

      {userId && features.includes('ASSETS') && <AssetTrendCard userId={userId} months={selectedMonths} />}
    </PageColumns>
  );
}
