'use client';

import { useState } from 'react';
import { YearFlowChart } from '@/components/charts';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { comparedTo, moreOrLess, shareText } from '@/lib/utils/percent';
import { useAppStore, useModalStore } from '@/stores';
import { getGoalIcon } from '@/components/savings/constants';
import type { YearReviewCategory, YearReviewResult } from '@/lib/services/year-review.service';
import { useApi } from '@/lib/client/api';
import { useShownYear } from '@/hooks/useShownYear';
import { CARD, CardTitle, DetailRows, EmptyState, LoadError, PageBar, PageColumns, PageLink, PageSkeleton, QuietButton, Stepper, SummaryHero, type DetailRow } from '@/components/common';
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
  versus = '작년',
}: {
  current: number;
  prev: number | null;
  goodWhenUp: boolean;
  /** 카테고리 행처럼 좁은 자리: '작년보다'를 뺀다 */
  compact?: boolean;
  /** 견준 기간. 올해는 아직 지나지 않은 날이 있어 '작년 이맘때' */
  versus?: string;
}) {
  if (prev === null) return null;
  const pct = changePercent(current, prev);
  if (pct === null) {
    return current > 0 ? <span className="whitespace-nowrap text-xs text-text-muted">작년엔 없음</span> : null;
  }
  const words = moreOrLess(pct);
  const tone = words === '비슷' ? '' : (pct > 0) === goodWhenUp ? 'text-accent-mint' : 'text-accent-coral';
  return (
    <span className="whitespace-nowrap text-xs tabular-nums text-text-muted">
      {compact ? '' : `${comparedTo(versus, pct)} `}
      <span className={tone}>{words}</span>
    </span>
  );
}

function CategoryRow({ category, showYoY }: { category: YearReviewCategory; showYoY: boolean }) {
  const color = category.color ?? 'var(--text-muted)';
  return (
    <li className="py-2.5">
      {/* 이름이 길면 금액이 아래 줄로 — 좁은 칸에서 한 글자씩 꺾였다 */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="flex min-w-0 items-baseline gap-2 text-sm text-text-primary">
          <span className="h-2 w-2 shrink-0 -translate-y-px rounded-full" style={{ backgroundColor: color }} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{category.name}</span>
          <span className="shrink-0 text-xs tabular-nums text-text-muted">{shareText(category.share)}</span>
        </span>
        <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-text-primary">
          {formatCurrency(category.amount)}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-secondary">
          <div className="h-full rounded-full" style={{ width: `${Math.max(category.share, 1)}%`, backgroundColor: color }} />
        </div>
        {showYoY && category.prevAmount !== null && (
          <span className="min-w-16 shrink-0 text-right">
            <YoY current={category.amount} prev={category.prevAmount} goodWhenUp={false} compact />
          </span>
        )}
      </div>
    </li>
  );
}

function CategoryList({ categories, showYoY }: { categories: YearReviewCategory[]; showYoY: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? categories : categories.slice(0, CATEGORY_PREVIEW);
  return (
    <>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {visible.map((c) => (
          <CategoryRow key={c.id ?? 'none'} category={c} showYoY={showYoY} />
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

function highlights(data: YearReviewResult['highlights']): DetailRow[] {
  const { peakExpenseMonth: peak, lowestExpenseMonth: lowest, largestExpense: largest } = data;
  return [
    // 모르는 값을 '-'로 늘어놓지 않는다
    peak && { key: 'peak', label: '가장 많이 쓴 달', value: `${peak.month}월`, sub: formatCurrency(peak.amount) },
    lowest && { key: 'lowest', label: '가장 아낀 달', value: `${lowest.month}월`, sub: formatCurrency(lowest.amount) },
    largest && {
      key: 'largest',
      label: '가장 큰 지출',
      value: formatCurrency(largest.amount),
      sub: `${formatShortDate(largest.date)}${DOT}${largest.description || largest.categoryName || '내역 없음'}`,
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
  const isMobile = useAppStore((state) => state.isMobile);
  const { year, thisYear, setYear, skipIfEmpty } = useShownYear();
  const openTransactionModal = useModalStore((state) => state.openTransactionModal);
  const { data = null, isLoading, isStale, error, refetch } = useApi<YearReviewResult>(userId ? `/api/analytics/year?year=${year}` : null, { keepPrevious: true });

  const isEmpty = data !== null && data.highlights.transactionCount === 0;
  skipIfEmpty(isEmpty && data.year === year);
  const startMonth = data?.startMonth ?? 1;
  const endMonth = data?.endMonth ?? 12;
  const period = startMonth === endMonth ? `${endMonth}월` : `${startMonth}–${endMonth}월`;
  const versus = data?.isCurrentYear ? '작년 이맘때' : '작년';

  // 아직 오지 않은 달은 null로 두어 선을 잇지 않고, 기록을 시작하기 전 달은 뺀다. 0으로 그리면 "안 썼다"로 읽힌다.
  const chartData = data
    ? data.months.slice(startMonth - 1).map((m) => ({
        label: isMobile ? String(m.month) : `${m.month}월`,
        수입: m.isFuture ? null : m.income,
        지출: m.isFuture ? null : m.expense,
        저축: m.isFuture ? null : m.savings,
      }))
    : [];

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="연말 결산">
        <PageLink href="/analytics" label="분석" />
        <Stepper label={`${year}년`} unit="해" onPrevious={() => setYear(year - 1)} onNext={() => setYear(year + 1)} isLast={year >= thisYear} />
      </PageBar>

      {isLoading ? (
        <PageSkeleton heroRows={3} rows={3} />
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
                    { label: '총 수입', dot: 'bg-accent-mint', tone: 'text-accent-mint', value: formatSignedCurrency(data.totals.income), now: data.totals.income, prev: data.prevTotals?.income, up: true },
                    { label: '총 지출', dot: 'bg-accent-coral', tone: 'text-accent-coral', value: formatSignedCurrency(-data.totals.expense), now: data.totals.expense, prev: data.prevTotals?.expense, up: false },
                    { label: '저축', dot: 'bg-accent-blue', tone: 'text-accent-blue', value: formatCurrency(data.totals.savings), now: data.totals.savings, prev: data.prevTotals?.savings, up: true },
                  ].map(({ now, prev, up, tone, ...row }) => ({
                    ...row,
                    tone: now === 0 ? 'text-text-muted' : tone,
                    below: <YoY current={now} prev={prev ?? null} goodWhenUp={up} versus={versus} />,
                  }))}
                />

                {/* ② 하이라이트 */}
                <section className={CARD}>
                  <CardTitle>한 해 돌아보기</CardTitle>
                  <DetailRows rows={highlights(data.highlights)} />
                </section>
              </>
            }
            aside={
              <>
                {/* ⑤ 수입 구성 */}
                <section className={CARD}>
                  <CardTitle className="">어디서 벌었나</CardTitle>
                  {data.incomeCategories.length === 0 ? (
                    <p className="py-6 text-center text-sm text-text-muted">수입 기록이 없습니다</p>
                  ) : (
                    <CategoryList categories={data.incomeCategories} showYoY={false} />
                  )}
                </section>

                {/* ⑥ 저축 */}
                {data.savingsGoals.length > 0 && (
                  <section className={CARD}>
                    <CardTitle className="">저축한 돈</CardTitle>
                    <ul className="mt-2 divide-y divide-[var(--border)]">
                      {data.savingsGoals.map((goal) => {
                        const Icon = getGoalIcon(goal.icon);
                        return (
                          <li key={goal.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5">
                            <span className="flex min-w-0 gap-2 text-sm text-text-primary">
                              <Icon className="mt-0.5 shrink-0 text-base text-accent-blue" />
                              <span className="min-w-0 [overflow-wrap:anywhere]">{goal.name}</span>
                            </span>
                            <span className="ml-auto shrink-0 text-sm font-semibold tabular-nums text-accent-blue">
                              {formatCurrency(goal.amount)}
                            </span>
                          </li>
                        );
                      })}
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
                <div className="mt-4 h-[200px] min-w-0 sm:h-[260px]">
                  <YearFlowChart data={chartData} />
                </div>
                <div className="mt-3 flex items-center justify-center gap-4 text-xs text-text-muted">
                  {[
                    ['수입', COLOR_INCOME],
                    ['지출', COLOR_EXPENSE],
                    ['저축', COLOR_SAVINGS],
                  ].map(([label, color]) => (
                    <span key={label} className="flex items-center gap-1">
                      <span className="inline-block h-0.5 w-4 rounded-full" style={{ backgroundColor: color }} />
                      {label}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* ④ 지출 카테고리 */}
            <section className={CARD}>
              {/* 행의 증감은 숫자만 보이므로 기준을 여기서 밝힌다 */}
              <CardTitle className="" action={data.prevTotals && <span className="text-xs text-text-muted">{versus}보다</span>}>어디에 썼나</CardTitle>
              {data.expenseCategories.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">지출 기록이 없습니다</p>
              ) : (
                <CategoryList categories={data.expenseCategories} showYoY={data.prevTotals !== null} />
              )}
            </section>
          </PageColumns>
        </div>
      )}
    </div>
  );
}
