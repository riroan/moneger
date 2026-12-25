'use client';

import { useState } from 'react';
import { YearFlowChart } from '@/components/charts';
import OngoingMonthNote from '@/components/charts/OngoingMonthNote';
import ChartLegend from '@/components/charts/ChartLegend';
import { formatCurrency, formatSignedCurrency, seoulTime } from '@moneger/shared';
import { comparedTo, moreOrLess, shareText } from '@/lib/utils/percent';
import { useModalStore, type FilterType, type SortOrder } from '@/stores';
import { getGoalIcon } from '@/components/savings/constants';
import { getIconComponent } from '@/components/settings/constants';
import type { YearReviewCategory, YearReviewResult } from '@/lib/services/year-review.service';
import { useApi } from '@/lib/client/api';
import { useViewTransactions } from '@/hooks/useFilterHandlers';
import { useShownYear } from '@/hooks/useShownYear';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { BarRow, CARD, CardTitle, DetailRows, EmptyState, LoadError, PageBar, PageColumns, PageLink, PageSkeleton, QuietButton, Stepper, SummaryHero, type DetailRow } from '@/components/common';
import { DOT } from '@/lib/utils/dot';

const COLOR_INCOME = 'var(--accent-mint)';
const COLOR_EXPENSE = 'var(--accent-coral)';
const COLOR_SAVINGS = 'var(--accent-blue)';

const CATEGORY_PREVIEW = 8;

function changePercent(current: number, prev: number): number | null {
  return prev > 0 ? ((current - prev) / prev) * 100 : null;
}

/**
 * 작년 대비 증감. goodWhenUp: 수입·저축은 늘면 좋고 지출은 줄면 좋다.
 * 색은 좋고 나쁨을, 말('많음·적음')은 방향을 — 색만으로 읽히지 않게 둘을 같이 쓴다.
 */
function YoY({
  current,
  prev,
  goodWhenUp,
  compact = false,
  versus,
}: {
  current: number;
  prev: number | null;
  goodWhenUp: boolean;
  /** 카테고리 행처럼 좁은 자리: '작년보다'를 뺀다 */
  compact?: boolean;
  /** 견준 기간: '작년 이맘때'나 '2025년' */
  versus: string;
}) {
  // 아직 한 푼도 없으면 ₩0이 이미 말해 준다. '100% 적음'은 새해 첫날 모두가 보는 말이 된다. 저축은 꺼낸 돈이 더 많으면 음수다
  if (prev === null || prev < 0 || current <= 0) return null;
  const pct = changePercent(current, prev);
  if (pct === null) {
    return <span className="whitespace-nowrap">{versus.split(' ')[0]}엔 없음</span>;
  }
  const words = moreOrLess(pct);
  const tone = words === '비슷' ? '' : (pct > 0) === goodWhenUp ? 'text-accent-mint' : 'text-accent-coral';
  return (
    <span className="whitespace-nowrap tabular-nums">
      {compact ? '' : `${comparedTo(versus, pct)} `}
      <span className={tone}>{words}</span>
    </span>
  );
}

function CategoryList({ categories, versus, onPick }: { categories: YearReviewCategory[]; /** 견줄 해가 있을 때만 */ versus?: string; onPick: (categoryId: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? categories : categories.slice(0, CATEGORY_PREVIEW);
  return (
    <>
      <ul className="flat-list">
        {visible.map((c) => (
          <BarRow
            key={c.id ?? 'none'}
            name={c.name}
            value={formatCurrency(c.amount)}
            icon={getIconComponent(c.icon)}
            color={c.color}
            left={shareText(c.share)}
            right={versus && c.prevAmount !== null && <YoY current={c.amountSoFar} prev={c.prevAmount} goodWhenUp={false} versus={versus} compact />}
            bar={c.share}
            onClick={() => onPick(c.id ?? UNCATEGORIZED_ID)}
          />
        ))}
      </ul>
      {categories.length > CATEGORY_PREVIEW && (
        <QuietButton onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="mt-3 w-full">
          {expanded ? '접기' : `${categories.length - CATEGORY_PREVIEW}개 더 보기`}
        </QuietButton>
      )}
    </>
  );
}

function formatShortDate(iso: string): string {
  // 서버가 UTC로 준다. 표시만 KST로.
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일`;
}

function highlights(data: YearReviewResult['highlights'], viewMonth: (month: number, sortOrder?: SortOrder) => void): DetailRow[] {
  const { peakExpenseMonth: peak, lowestExpenseMonth: lowest, largestExpense: largest } = data;
  return [
    // 모르는 값을 '-'로 늘어놓지 않는다
    peak && { key: 'peak', label: '가장 많이 쓴 달', value: `${peak.month}월`, sub: formatCurrency(peak.amount), go: { label: `${peak.month}월 지출 내역 보기`, onClick: () => viewMonth(peak.month) } },
    lowest && { key: 'lowest', label: '가장 아낀 달', value: `${lowest.month}월`, sub: formatCurrency(lowest.amount), go: { label: `${lowest.month}월 지출 내역 보기`, onClick: () => viewMonth(lowest.month) } },
    largest && {
      key: 'largest',
      label: '가장 큰 지출',
      value: formatCurrency(largest.amount),
      sub: `${formatShortDate(largest.date)}${DOT}${largest.description || largest.categoryName || '내역 없음'}`,
      go: { label: '그 달에 많이 쓴 순으로 보기', onClick: () => viewMonth(seoulTime(new Date(largest.date)).getMonth() + 1, 'expensive') },
    },
    {
      key: 'daily',
      label: '하루 평균 지출',
      value: formatCurrency(data.avgDailyExpense),
      sub: `${data.activeDays}일 기록${DOT}${data.transactionCount.toLocaleString('ko-KR')}건`,
    },
  ].filter((row): row is NonNullable<typeof row> => row !== null);
}

export default function YearReviewPage({ userId }: { userId: string }) {
  const { year, thisYear, setYear, skipIfEmpty, isFirstYear } = useShownYear();
  const openTransactionModal = useModalStore((state) => state.openTransactionModal);
  const { data = null, isLoading, isStale, error, refetch } = useApi<YearReviewResult>(userId ? `/api/analytics/year?year=${year}` : null, { keepPrevious: true });

  const isEmpty = data !== null && data.highlights.transactionCount === 0;
  skipIfEmpty(isEmpty && data.year === year);
  const startMonth = data?.startMonth ?? 1;
  const endMonth = data?.endMonth ?? 12;
  const period = startMonth === endMonth ? `${endMonth}월` : `${startMonth}–${endMonth}월`;
  const viewTransactions = useViewTransactions();
  const viewYear = (type: FilterType, categoryIds: string[] = []) => viewTransactions(type, categoryIds, { year: data?.year ?? year, month: startMonth, endMonth });
  // 지난해를 볼 때 '작년'은 보고 있는 그 해로 읽힌다(1월에 여는 결산은 늘 지난해) → 해를 그대로 적는다
  const versus = data?.isCurrentYear ? '작년 이맘때' : `${(data?.year ?? year) - 1}년`;

  // 아직 오지 않은 달은 null로 두어 선을 잇지 않고, 기록을 시작하기 전 달은 뺀다. 0으로 그리면 "안 썼다"로 읽힌다.
  const chartData = data
    ? data.months.slice(startMonth - 1).map((m) => ({
        label: `${m.month}월`,
        수입: m.isFuture ? null : m.income,
        지출: m.isFuture ? null : m.expense,
        저축: m.isFuture ? null : m.savings,
      }))
    : [];

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="연말 결산">
        <PageLink href="/analytics" label="분석" />
        <Stepper label={`${year}년`} unit="해" onPrevious={() => setYear(year - 1)} onNext={() => setYear(year + 1)} isFirst={isFirstYear} isLast={year >= thisYear} />
      </PageBar>

      {isLoading ? (
        <PageSkeleton />
      ) : !data ? (
        <LoadError message={error ?? ''} onRetry={refetch} />
      ) : isEmpty ? (
        <section className={CARD}>
          <EmptyState title={`${year}년 기록이 없습니다`} action={year === thisYear ? { label: '내역 추가', onClick: openTransactionModal } : undefined}>
            {year === thisYear ? '내역을 적으면 한 해 흐름을 모아 보여줍니다' : '다른 해를 골라 보세요'}
          </EmptyState>
        </section>
      ) : (
        <div className={`transition-opacity ${isStale ? 'opacity-60' : ''}`}>
          <PageColumns
            summary={
              <>
                {/* ① 총계 — 홈 요약과 같은 짜임: 남은 돈이 주인공, 수입·지출·저축은 한 줄씩 */}
                <SummaryHero
                  label={`${data.year}년 ${period} 남은 돈`}
                  value={formatSignedCurrency(data.totals.net)}
                  sub={
                    data.savingsRate !== null && data.totals.savings > 0 && (
                      <>
                        수입의 <span className="font-medium text-text-primary">{shareText(data.savingsRate)}</span> 저축
                      </>
                    )
                  }
                  stats={[
                    { label: '총 수입', dot: 'bg-accent-mint', tone: 'text-accent-mint', value: formatSignedCurrency(data.totals.income), now: data.totals.income, soFar: data.totalsSoFar.income, prev: data.prevTotals?.income, up: true, type: 'INCOME' as const },
                    { label: '총 지출', dot: 'bg-accent-coral', tone: 'text-accent-coral', value: formatSignedCurrency(-data.totals.expense), now: data.totals.expense, soFar: data.totalsSoFar.expense, prev: data.prevTotals?.expense, up: false, type: 'EXPENSE' as const },
                    { label: '저축', dot: 'bg-accent-blue', tone: 'text-accent-blue', value: formatCurrency(data.totals.savings), now: data.totals.savings, soFar: data.totalsSoFar.savings, prev: data.prevTotals?.savings, up: true, type: 'SAVINGS' as const },
                  ].map(({ now, soFar, prev, up, type, tone, ...row }) => ({
                    ...row,
                    go: now === 0 ? undefined : { label: `${row.label} 내역 보기`, onClick: () => viewYear(type) },
                    tone: now === 0 ? 'text-text-muted' : tone,
                    below: <YoY current={soFar} prev={prev ?? null} goodWhenUp={up} versus={versus} />,
                  }))}
                />

                {/* ② 하이라이트 */}
                <section className={CARD}>
                  <CardTitle>한 해 돌아보기</CardTitle>
                  <DetailRows rows={highlights(data.highlights, (month, sortOrder) => viewTransactions('EXPENSE', [], { year: data.year, month }, sortOrder))} />
                </section>
              </>
            }
            aside={
              <>
                {/* ⑤ 수입 구성 */}
                <section className={CARD}>
                  <CardTitle>어디서 벌었나</CardTitle>
                  {data.incomeCategories.length === 0 ? (
                    <p className="py-6 text-center text-sm text-text-muted">수입 기록이 없습니다</p>
                  ) : (
                    <CategoryList categories={data.incomeCategories} onPick={(id) => viewYear('INCOME', [id])} />
                  )}
                </section>

                {/* ⑥ 저축 */}
                {data.savingsGoals.length > 0 && (
                  <section className={CARD}>
                    <CardTitle>저축한 돈</CardTitle>
                    <ul className="flat-list">
                      {data.savingsGoals.map((goal) => (
                        <BarRow key={goal.id} name={goal.name} value={formatCurrency(goal.amount)} icon={getGoalIcon(goal.icon)} color="var(--accent-blue)" />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            }
          >
            {/* ③ 월별 흐름 — 한 달뿐이면 점 세 개만 찍힌다 */}
            {startMonth < endMonth && (
              <section className={CARD}>
                <CardTitle className="">월별 흐름</CardTitle>
                <div className="mt-4 h-[200px] min-w-0 lg:h-[260px]">
                  <YearFlowChart data={chartData} />
                </div>
                <ChartLegend
                  items={[
                    { label: '수입', color: COLOR_INCOME, type: 'line' },
                    { label: '지출', color: COLOR_EXPENSE, type: 'line' },
                    { label: '저축', color: COLOR_SAVINGS, type: 'line' },
                  ]}
                />
                {data.isCurrentYear && <OngoingMonthNote month={data.months.findLast((m) => !m.isFuture)?.month ?? endMonth} />}
              </section>
            )}

            {/* ④ 지출 카테고리 */}
            <section className={CARD}>
              {/* 행의 증감은 숫자만 보이므로 기준을 여기서 밝힌다 */}
              <CardTitle action={data.prevTotals && <span className="text-xs text-text-muted">{versus}보다</span>}>어디에 썼나</CardTitle>
              {data.expenseCategories.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">지출 기록이 없습니다</p>
              ) : (
                <CategoryList categories={data.expenseCategories} versus={data.prevTotals ? versus : undefined} onPick={(id) => viewYear('EXPENSE', [id])} />
              )}
            </section>
          </PageColumns>
        </div>
      )}
    </div>
  );
}
