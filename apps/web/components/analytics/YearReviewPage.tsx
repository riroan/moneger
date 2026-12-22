'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MdBarChart, MdEmojiEvents, MdInsights, MdCategory, MdPayments, MdSavings, MdShowChart } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { useAppStore } from '@/stores';
import { getGoalIcon } from '@/components/savings/constants';
import type { YearReviewCategory, YearReviewResult } from '@/lib/services/year-review.service';
import { MdChevronLeft } from 'react-icons/md';
import { MdChevronRight } from 'react-icons/md';

const COLOR_INCOME = 'var(--accent-mint)';
const COLOR_EXPENSE = 'var(--accent-coral)';
const COLOR_SAVINGS = 'var(--accent-blue)';

const CARD = 'min-w-0 bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4';
const HEADING = 'text-base sm:text-lg font-semibold flex items-center gap-2';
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
}: {
  current: number;
  prev: number | null;
  goodWhenUp: boolean;
  /** 카테고리 행처럼 좁은 자리: '작년 대비' 접두어를 뺀다 */
  compact?: boolean;
}) {
  if (prev === null) return null;
  const pct = changePercent(current, prev);
  if (pct === null) {
    return current > 0 ? <span className="text-xs text-accent-blue">작년 기록 없음</span> : null;
  }
  if (Math.abs(pct) < 1) {
    return <span className="whitespace-nowrap text-xs text-text-muted">{compact ? '비슷 →' : '작년과 비슷 →'}</span>;
  }
  const up = pct > 0;
  const good = up === goodWhenUp;
  return (
    <span className={`whitespace-nowrap text-xs tabular-nums ${good ? 'text-accent-mint' : 'text-accent-coral'}`}>
      {compact ? '' : '작년 대비 '}
      {up ? '+' : '-'}
      {Math.abs(pct).toFixed(0)}% {up ? '↗' : '↘'}
    </span>
  );
}

function CategoryRow({ category, showYoY }: { category: YearReviewCategory; showYoY: boolean }) {
  const color = category.color ?? 'var(--text-muted)';
  return (
    <li className="py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm text-text-primary">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
          <span className="[overflow-wrap:anywhere]">{category.name}</span>
          <span className="shrink-0 text-xs tabular-nums text-text-muted">{category.share.toFixed(1)}%</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-text-primary">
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

/** 차트 축 눈금: `1,600만` / `1.2억` */
function axisMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000000) return `${sign}${Number((abs / 100000000).toFixed(1))}억`;
  if (abs >= 10000) return `${sign}${Math.round(abs / 10000).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(abs)}`;
}

function formatShortDate(iso: string): string {
  // 서버가 UTC로 준다. 표시만 KST로.
  const kst = new Date(new Date(iso).getTime() + 9 * 60 * 60 * 1000);
  return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일`;
}

export default function YearReviewPage({ userId }: { userId: string }) {
  const isMobile = useAppStore((state) => state.isMobile);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState<YearReviewResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading/error reset for fetch
    setLoading(true);
    setError(null);

    fetch(`/api/analytics/year?year=${year}`)
      .then((res) => res.json())
      .then((res) => {
        if (cancelled) return;
        if (res.success) setData(res.data);
        else setError(res.error ?? '데이터를 불러오지 못했습니다');
      })
      .catch(() => {
        if (!cancelled) setError('데이터를 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, year]);

  const isEmpty = data !== null && data.highlights.transactionCount === 0;
  const period = data && data.isCurrentYear ? `1–${data.endMonth}월` : '1–12월';

  // 아직 오지 않은 달은 null로 두어 막대를 그리지 않는다. 0으로 그리면 "안 썼다"로 읽힌다.
  const chartData = data
    ? data.months.map((m) => ({
        label: isMobile ? String(m.month) : `${m.month}월`,
        수입: m.isFuture ? null : m.income,
        지출: m.isFuture ? null : m.expense,
        저축: m.isFuture ? null : m.savings,
      }))
    : [];

  return (
    <div className="space-y-4 animate-[fadeIn_0.5s_ease-out]">
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 글자가 큰 기기에서 제목이 잘린다 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hidden sm:flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-accent-yellow">
            <MdEmojiEvents className="text-2xl" />
          </span>
          <h1 className="whitespace-nowrap text-xl font-bold tracking-tight text-text-primary sm:text-3xl">연말 결산</h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/analytics"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdBarChart className="text-lg" />
            <span className="hidden sm:inline">소비 분석</span>
            <span className="sr-only sm:hidden">소비 분석</span>
          </Link>
          <div className="flex flex-1 items-center justify-between rounded-xl border border-[var(--border)] bg-bg-card px-1 sm:flex-none">
            <button className={NAV_BTN} aria-label="이전 해" onClick={() => setYear((y) => y - 1)}>
              <MdChevronLeft aria-hidden className="text-2xl" />
            </button>
            <span className="min-w-[64px] text-center text-sm font-semibold tabular-nums text-text-secondary sm:min-w-[80px] sm:text-base">
              {year}년
            </span>
            <button
              className={NAV_BTN}
              aria-label="다음 해"
              disabled={year >= thisYear}
              onClick={() => setYear((y) => y + 1)}
            >
              <MdChevronRight aria-hidden className="text-2xl" />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-accent-coral/30 bg-accent-coral/10 px-4 py-3 text-sm text-accent-coral">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="h-[220px] animate-pulse rounded-[16px] bg-bg-secondary sm:rounded-[20px]" />
      ) : !data ? null : isEmpty ? (
        <section className={CARD}>
          <p className="py-10 text-center text-sm text-text-muted">{year}년에 기록된 거래가 없습니다</p>
        </section>
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* ① 총계 */}
          <section className={CARD}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className={HEADING}>
                {data.year}년 {period}
              </h2>
              {data.prevTotals && <span className="text-xs text-text-muted">작년 같은 기간과 비교</span>}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="text-sm text-text-muted">총 수입</div>
                <div className="mt-1 whitespace-nowrap text-2xl font-bold tabular-nums text-accent-mint sm:text-3xl">
                  {formatCurrency(data.totals.income)}
                </div>
                <div className="mt-1">
                  <YoY current={data.totals.income} prev={data.prevTotals?.income ?? null} goodWhenUp />
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-sm text-text-muted">총 지출</div>
                <div className="mt-1 whitespace-nowrap text-2xl font-bold tabular-nums text-accent-coral sm:text-3xl">
                  {formatCurrency(data.totals.expense)}
                </div>
                <div className="mt-1">
                  <YoY current={data.totals.expense} prev={data.prevTotals?.expense ?? null} goodWhenUp={false} />
                </div>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-3">
              <div className="min-w-0">
                <dt className="text-xs text-text-muted">저축</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-accent-blue sm:text-base">
                  {formatCurrency(data.totals.savings)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-text-muted">남은 돈</dt>
                <dd
                  className={`mt-0.5 text-sm font-semibold tabular-nums sm:text-base ${
                    data.totals.net >= 0 ? 'text-accent-mint' : 'text-accent-coral'
                  }`}
                >
                  {formatSignedCurrency(data.totals.net)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-text-muted">저축률</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums text-text-primary sm:text-base">
                  {data.savingsRate === null ? '-' : `${data.savingsRate.toFixed(1)}%`}
                </dd>
              </div>
            </dl>
          </section>

          {/* ② 월별 흐름 */}
          <section className={CARD}>
            <h2 className={HEADING}>
              <MdShowChart className="text-lg text-accent-blue sm:text-xl" />
              월별 흐름
            </h2>
            <div className="mt-4 h-[200px] min-w-0 sm:h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                {/* 12개월 × 3계열을 막대로 그리면 모바일에서 막대가 실선처럼 가늘어진다 → 곡선 3개로 흐름을 본다 */}
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    interval={0}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={axisMoney}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={60}
                  />
                  <Tooltip
                    cursor={{ stroke: 'var(--border)' }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => [formatCurrency(Number(value ?? 0)), String(name)]}
                  />
                  {/* 아직 오지 않은 달은 null이라 선이 거기서 끊긴다(connectNulls 기본 false) — 0으로 떨어지지 않게 */}
                  {[
                    ['수입', COLOR_INCOME],
                    ['지출', COLOR_EXPENSE],
                    ['저축', COLOR_SAVINGS],
                  ].map(([key, color]) => (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      stroke={color}
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
                      activeDot={{ r: 4, stroke: color, strokeWidth: 2, fill: 'var(--bg-card)' }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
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
            <h2 className={HEADING}>
              <MdInsights className="text-lg text-accent-purple sm:text-xl" />
              한 해 돌아보기
            </h2>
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
                    ? `${formatShortDate(data.highlights.largestExpense.date)} · ${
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
                sub={`${data.highlights.activeDays}일 기록 · ${data.highlights.transactionCount.toLocaleString('ko-KR')}건`}
              />
            </ul>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* ④ 지출 카테고리 */}
            <section className={CARD}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className={HEADING}>
                  <MdCategory className="text-lg text-accent-coral sm:text-xl" />
                  어디에 썼나
                </h2>
                {/* 행의 증감은 숫자만 보이므로 기준을 여기서 밝힌다 */}
                {data.prevTotals && <span className="text-xs text-text-muted">작년 대비</span>}
              </div>
              {data.expenseCategories.length === 0 ? (
                <p className="py-6 text-center text-sm text-text-muted">지출 기록이 없습니다</p>
              ) : (
                <CategoryList categories={data.expenseCategories} showYoY={data.prevTotals !== null} />
              )}
            </section>

            <div className="space-y-4">
              {/* ⑤ 수입 구성 */}
              <section className={CARD}>
                <h2 className={HEADING}>
                  <MdPayments className="text-lg text-accent-mint sm:text-xl" />
                  어디서 벌었나
                </h2>
                {data.incomeCategories.length === 0 ? (
                  <p className="py-6 text-center text-sm text-text-muted">수입 기록이 없습니다</p>
                ) : (
                  <CategoryList categories={data.incomeCategories} showYoY={false} />
                )}
              </section>

              {/* ⑥ 저축 */}
              {data.savingsGoals.length > 0 && (
                <section className={CARD}>
                  <h2 className={HEADING}>
                    <MdSavings className="text-lg text-accent-blue sm:text-xl" />
                    저축한 돈
                  </h2>
                  <ul className="mt-2 divide-y divide-[var(--border)]">
                    {data.savingsGoals.map((goal) => {
                      const Icon = getGoalIcon(goal.icon);
                      return (
                        <li key={goal.id} className="flex items-center justify-between gap-3 py-2.5">
                          <span className="flex min-w-0 items-center gap-2 text-sm text-text-primary">
                            <Icon className="shrink-0 text-base text-accent-blue" />
                            <span className="[overflow-wrap:anywhere]">{goal.name}</span>
                          </span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-accent-blue">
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
