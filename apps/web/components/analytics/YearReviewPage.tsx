'use client';

import { useState } from 'react';
import Link from 'next/link';
import { YearFlowChart } from '@/components/charts';
import { MdBarChart } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { percentText } from '@/lib/utils/percent';
import { useAppStore, useModalStore } from '@/stores';
import { getGoalIcon } from '@/components/savings/constants';
import type { YearReviewCategory, YearReviewResult } from '@/lib/services/year-review.service';
import { MdChevronLeft } from 'react-icons/md';
import { MdChevronRight } from 'react-icons/md';
import { useApi } from '@/lib/client/api';
import { heroSize } from '@/lib/utils/line-fit';
import { useShownYear } from '@/hooks/useShownYear';
import { CARD, CardTitle, EmptyState, LoadError, PageSkeleton } from '@/components/common';
import { DOT } from '@/lib/utils/dot';

const COLOR_INCOME = 'var(--accent-mint)';
const COLOR_EXPENSE = 'var(--accent-coral)';
const COLOR_SAVINGS = 'var(--accent-blue)';

const NAV_BTN =
  'inline-flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer';

const CATEGORY_PREVIEW = 8;

function changePercent(current: number, prev: number): number | null {
  return prev > 0 ? ((current - prev) / prev) * 100 : null;
}

/**
 * 작년 대비 증감. goodWhenUp: 수입·저축은 늘면 좋고 지출은 줄면 좋다.
 * 색은 좋고 나쁨을, 화살표는 방향을 말한다 — 색만으로 읽히지 않게 둘을 같이 쓴다.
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
  /** 카테고리 행처럼 좁은 자리: '작년 대비' 접두어를 뺀다 */
  compact?: boolean;
  /** 견준 기간. 올해는 아직 지나지 않은 날이 있어 '작년 이맘때' */
  versus?: string;
}) {
  if (prev === null) return null;
  const pct = changePercent(current, prev);
  if (pct === null) {
    return current > 0 ? <span className="text-xs text-accent-blue">작년 기록 없음</span> : null;
  }
  if (Math.abs(pct) < 1) {
    return <span className="whitespace-nowrap text-xs text-text-muted">{compact ? '비슷' : `${versus}${versus === '작년' ? '과' : '와'} 비슷`}</span>;
  }
  const up = pct > 0;
  const good = up === goodWhenUp;
  return (
    <span className={`whitespace-nowrap text-xs tabular-nums ${good ? 'text-accent-mint' : 'text-accent-coral'}`}>
      {compact ? '' : `${versus} 대비 `}
      {percentText(pct, { signed: true })}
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
          <span className="shrink-0 text-xs tabular-nums text-text-muted">{category.share.toFixed(1)}%</span>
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
          <span className="w-16 shrink-0 text-right">
            {category.prevAmount === 0 ? (
              <span className="text-xs text-accent-blue">신규</span>
            ) : (
              <YoY current={category.amount} prev={category.prevAmount} goodWhenUp={false} compact />
            )}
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
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 w-full text-sm text-text-muted hover:text-text-secondary bg-bg-secondary hover:bg-bg-card-hover rounded-lg transition-colors min-h-11 px-3.5 cursor-pointer"
        >
          {expanded ? '접기' : `${categories.length - CATEGORY_PREVIEW}개 더 보기`}
        </button>
      )}
    </>
  );
}

// 카드 안에 박스를 또 두지 않는다(DESIGN.md 2026-08-20) — 구분선으로 나눈 라벨/값 행.
// sm 이상 2열에서는 첫 줄 두 칸 모두 위 구분선을 뗀다.
function Highlight({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <li className="flex min-w-0 items-start justify-between gap-3 border-t border-[var(--border)] py-2.5 first:border-t-0 sm:[&:nth-child(2)]:border-t-0">
      <span className="shrink-0 text-sm text-text-secondary">{label}</span>
      <span className="min-w-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-text-primary">{value}</span>
        {sub && <span className="block [overflow-wrap:anywhere] text-xs text-text-muted">{sub}</span>}
      </span>
    </li>
  );
}

function formatShortDate(iso: string): string {
  // 서버가 UTC로 준다. 표시만 KST로.
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일`;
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
    <div className="space-y-4 animate-[fadeIn_0.2s_ease-out]">
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 글자가 큰 기기에서 제목이 잘린다 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="hidden text-2xl font-bold tracking-tight text-text-primary lg:block">연말 결산</h1>

        <div className="flex items-center justify-between gap-2">
          <Link
            href="/analytics"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdBarChart className="text-lg" />
            <span className="hidden sm:inline">소비 분석</span>
            <span className="sm:hidden" aria-hidden>분석</span>
            <span className="sr-only sm:hidden">소비 분석</span>
          </Link>
          <div className="flex h-11 flex-1 items-center justify-between rounded-xl border border-[var(--border)] bg-bg-card px-1 sm:flex-none">
            <button className={NAV_BTN} aria-label="이전 해" onClick={() => setYear(year - 1)}>
              <MdChevronLeft aria-hidden className="text-2xl" />
            </button>
            <span className="min-w-[64px] text-center text-sm font-semibold tabular-nums text-text-secondary sm:min-w-[80px] sm:text-base">
              {year}년
            </span>
            <button
              className={NAV_BTN}
              aria-label="다음 해"
              disabled={year >= thisYear}
              onClick={() => setYear(year + 1)}
            >
              <MdChevronRight aria-hidden className="text-2xl" />
            </button>
          </div>
        </div>
      </div>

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
        <div className={`space-y-4 transition-opacity ${isStale ? 'opacity-60' : ''}`}>
          {/* ① 총계 — 홈 요약과 같은 짜임: 남은 돈이 주인공, 수입·지출·저축은 한 줄씩 */}
          <section aria-label={`${data.year}년 총계`} className={`${CARD} pb-1.5 sm:grid sm:grid-cols-2 sm:items-center sm:gap-8`}>
            <div>
              <h2 className="text-sm text-text-secondary">
                {data.year}년 {period} 남은 돈
              </h2>
              <p className={`mt-1 whitespace-nowrap font-bold leading-tight tracking-tight tabular-nums text-text-primary ${heroSize(formatSignedCurrency(data.totals.net))}`}>
                {formatSignedCurrency(data.totals.net)}
              </p>
              {data.savingsRate !== null && data.totals.savings > 0 && (
                <p className="mt-1 text-sm text-text-muted">
                  수입의 <span className="font-medium text-text-primary">{percentText(data.savingsRate, { digits: 1 })}</span>를 저축했습니다
                </p>
              )}
            </div>
            <dl className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)] sm:mt-0 sm:border-l sm:border-t-0 sm:pl-8">
              {[
                { label: '총 수입', dot: 'bg-accent-mint', tone: 'text-accent-mint', value: formatSignedCurrency(data.totals.income), now: data.totals.income, prev: data.prevTotals?.income, up: true },
                { label: '총 지출', dot: 'bg-accent-coral', tone: 'text-accent-coral', value: formatSignedCurrency(-data.totals.expense), now: data.totals.expense, prev: data.prevTotals?.expense, up: false },
                { label: '저축', dot: 'bg-accent-blue', tone: 'text-accent-blue', value: formatCurrency(data.totals.savings), now: data.totals.savings, prev: data.prevTotals?.savings, up: true },
              ].map((row) => (
                <div key={row.label} className="flex min-h-11 items-center gap-2 py-2">
                  <dt className="flex shrink-0 items-center gap-2 text-sm text-text-secondary">
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
                    {row.label}
                  </dt>
                  <dd className="ml-auto text-right">
                    <span className={`block whitespace-nowrap text-base font-semibold tabular-nums sm:text-lg ${row.now === 0 ? 'text-text-muted' : row.tone}`}>{row.value}</span>
                    <YoY current={row.now} prev={row.prev ?? null} goodWhenUp={row.up} versus={versus} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* ② 월별 흐름 */}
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

          {/* ③ 하이라이트 */}
          <section className={CARD}>
            <CardTitle className="">한 해 돌아보기</CardTitle>
            <ul className="mt-2 sm:grid sm:grid-cols-2 sm:gap-x-8">
              <Highlight
                label="가장 많이 쓴 달"
                value={data.highlights.peakExpenseMonth ? `${data.highlights.peakExpenseMonth.month}월` : '-'}
                sub={data.highlights.peakExpenseMonth ? formatCurrency(data.highlights.peakExpenseMonth.amount) : undefined}
              />
              <Highlight
                label="가장 아낀 달"
                value={data.highlights.lowestExpenseMonth ? `${data.highlights.lowestExpenseMonth.month}월` : '-'}
                sub={data.highlights.lowestExpenseMonth ? formatCurrency(data.highlights.lowestExpenseMonth.amount) : undefined}
              />
              <Highlight
                label="가장 큰 지출"
                value={data.highlights.largestExpense ? formatCurrency(data.highlights.largestExpense.amount) : '-'}
                sub={
                  data.highlights.largestExpense
                    ? `${formatShortDate(data.highlights.largestExpense.date)}${DOT}${
                        data.highlights.largestExpense.description ||
                        data.highlights.largestExpense.categoryName ||
                        '내역 없음'
                      }`
                    : undefined
                }
              />
              <Highlight
                label="하루 평균 지출"
                value={formatCurrency(data.highlights.avgDailyExpense)}
                sub={`${data.highlights.activeDays}일 기록${DOT}${data.highlights.transactionCount.toLocaleString('ko-KR')}건`}
              />
            </ul>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* ④ 지출 카테고리 */}
            <section className={CARD}>
              {/* 행의 증감은 숫자만 보이므로 기준을 여기서 밝힌다 */}
              <CardTitle className="" action={data.prevTotals && <span className="text-xs text-text-muted">{versus} 대비</span>}>어디에 썼나</CardTitle>
              {data.expenseCategories.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">지출 기록이 없습니다</p>
              ) : (
                <CategoryList categories={data.expenseCategories} showYoY={data.prevTotals !== null} />
              )}
            </section>

            <div className="space-y-4">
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
