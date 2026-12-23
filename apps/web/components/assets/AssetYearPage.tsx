'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AssetDeltaChart } from '@/components/charts';
import { MdCalendarMonth, MdCalendarViewMonth, MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { percentText } from '@/lib/utils/percent';
import { useApi } from '@/lib/client/api';
import { EmptyState, LoadError, PageSkeleton, StatRows } from '@/components/common';

interface YearSnapshot {
  month: string;
  totalAssetKrw: number;
  monthlyIncomeKrw: number;
  monthlyExpenseKrw: number;
  monthlySavingsKrw: number;
}

const COLOR_GAIN = 'var(--accent-mint)';
const COLOR_LOSS = 'var(--accent-coral)';

function shortMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 100000000) return `${sign}${Number((abs / 100000000).toFixed(1))}억`;
  if (abs >= 10000) return `${sign}${Math.round(abs / 10000).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
}

const CARD = 'min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px] sm:p-5';
const NAV_BTN =
  'inline-flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer';

/** 표의 좁은 칸용 부호 축약 금액: +1,206만 / -296만 / 0 */
function signedShort(value: number): string {
  return `${value > 0 ? '+' : '-'}${shortMoney(Math.abs(value))}`;
}

function monthNumber(month: string): number {
  return Number(month.split('-')[1]);
}

/** 해당 연도에서 조회할 마지막 월. 올해면 이번 달, 지난 연도면 12월. */
function lastMonthOfYear(year: number, now: Date): number {
  return year === now.getFullYear() ? now.getMonth() + 1 : 12;
}

export default function AssetYearPage({ userId }: { userId: string }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const range = lastMonthOfYear(year, new Date());
  const { data, isLoading, error, refetch } = useApi<{ snapshots: YearSnapshot[] }>(
    userId ? `/api/assets/monthly-report?month=${year}-${String(range).padStart(2, '0')}&range=${range}` : null,
    { keepPrevious: true }
  );
  const snapshots = useMemo(() => data?.snapshots ?? [], [data]);

  const stats = useMemo(() => {
    if (snapshots.length === 0) return null;

    // 앱을 연중에 시작했으면 1월 총자산은 0이다. 0을 기준으로 삼으면 증가율이 거짓말이 되므로
    // 실제 자산이 잡힌 첫 달을 기준월로 쓰고, 그 달을 화면에 표시한다.
    const baseIndex = snapshots.findIndex((s) => s.totalAssetKrw !== 0);
    if (baseIndex === -1) return null;

    const base = snapshots[baseIndex];
    const latest = snapshots[snapshots.length - 1];
    const delta = latest.totalAssetKrw - base.totalAssetKrw;
    const percent = base.totalAssetKrw > 0 ? (delta / base.totalAssetKrw) * 100 : null;

    const active = snapshots.slice(baseIndex);
    const peak = active.reduce((a, b) => (b.totalAssetKrw > a.totalAssetKrw ? b : a));
    const trough = active.reduce((a, b) => (b.totalAssetKrw < a.totalAssetKrw ? b : a));

    const income = active.reduce((sum, s) => sum + s.monthlyIncomeKrw, 0);
    const expense = active.reduce((sum, s) => sum + s.monthlyExpenseKrw, 0);
    const savings = active.reduce((sum, s) => sum + s.monthlySavingsKrw, 0);

    // 기록이 이번 달뿐이면 견줄 달이 없다 — '12월 대비 12월 ₩0'이라고 하지 않는다
    const hasComparison = base !== latest;

    return { base, latest, delta, percent, peak, trough, income, expense, savings, hasComparison };
  }, [snapshots]);

  // 기록을 시작한 달부터. 그 전 달의 ₩0은 자산이 0원이었다는 뜻이 아니다(마이너스인 달은 기록이 있는 달이다)
  const rows = useMemo(() => {
    const active = snapshots.slice(Math.max(0, snapshots.findIndex((s) => s.totalAssetKrw !== 0)));
    return active.map((snapshot, i) => ({
      month: snapshot.month,
      total: snapshot.totalAssetKrw,
      momDelta: i === 0 ? null : snapshot.totalAssetKrw - active[i - 1].totalAssetKrw,
    }));
  }, [snapshots]);

  // 첫 달은 비교 대상이 없어 증감이 정의되지 않는다. 0으로 그리면 "변화 없음"처럼 보이므로 뺀다.
  const deltaChart = useMemo(
    () =>
      rows
        .filter((row): row is typeof row & { momDelta: number } => row.momDelta !== null)
        .map((row) => ({ label: `${monthNumber(row.month)}월`, delta: row.momDelta })),
    [rows]
  );

  return (
    <div className="space-y-4 animate-[fadeIn_0.2s_ease-out]">
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 좁은 화면(확대 보기 375px)에서 제목이 '자산 …'으로 잘린다 */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="hidden lg:flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-text-secondary">
            <MdCalendarMonth className="text-2xl" />
          </span>
          <h1 className="whitespace-nowrap text-xl font-bold tracking-tight text-text-primary sm:text-3xl">연간 자산</h1>
        </div>

        <div className="flex items-center justify-between gap-2">
          <Link
            href="/assets"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdCalendarViewMonth className="text-lg" />
            <span className="hidden sm:inline">월간 보기</span>
            <span className="sm:hidden" aria-hidden>월간</span>
            <span className="sr-only sm:hidden">월간 보기</span>
          </Link>
          <div className="flex flex-1 items-center justify-between rounded-xl border border-[var(--border)] bg-bg-card px-1 sm:flex-none">
            <button className={NAV_BTN} aria-label="이전 해" onClick={() => setYear((y) => y - 1)}>
              <MdChevronLeft aria-hidden className="text-2xl" />
            </button>
            <span className="min-w-[64px] text-center text-sm font-semibold text-text-secondary sm:min-w-[80px] sm:text-base">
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

      {isLoading ? (
        <PageSkeleton />
      ) : !data ? (
        <LoadError message={error ?? ''} onRetry={refetch} />
      ) : !stats ? (
        <section className={CARD}>
          <EmptyState action={year === thisYear ? { label: '계좌 등록', href: '/accounts' } : undefined}>
            {year === thisYear ? '올해 기록한 자산이 없습니다. 계좌나 저축을 등록하면 달마다 어떻게 바뀌었는지 보여줍니다' : `${year}년에 기록한 자산이 없습니다`}
          </EmptyState>
        </section>
      ) : (
        <>
          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">
              {stats.hasComparison ? `${monthNumber(stats.base.month)}월 대비 ${monthNumber(stats.latest.month)}월` : `${monthNumber(stats.latest.month)}월 자산`}
            </h2>
            {!stats.hasComparison && (
              <>
                <p className="mt-3 text-3xl font-bold tabular-nums text-text-primary sm:text-4xl">{formatCurrency(stats.latest.totalAssetKrw)}</p>
                <p className="mt-1 text-sm text-text-muted">다음 달부터 얼마나 늘고 줄었는지 보여줍니다</p>
              </>
            )}
            {stats.hasComparison && (<>
            <p
              className={`mt-3 text-3xl font-bold tabular-nums sm:text-4xl ${
                stats.delta > 0 ? 'text-accent-mint' : stats.delta < 0 ? 'text-accent-coral' : 'text-text-primary'
              }`}
            >
              {formatSignedCurrency(stats.delta)}
            </p>
            {stats.percent !== null && (
              <p
                className={`mt-1 text-sm font-medium tabular-nums ${
                  stats.delta > 0 ? 'text-accent-mint' : stats.delta < 0 ? 'text-accent-coral' : 'text-text-primary'
                }`}
              >
                {stats.delta > 0 ? '↗ ' : stats.delta < 0 ? '↘ ' : ''}{percentText(Math.abs(stats.percent), { digits: 1 })}
              </p>
            )}

            <StatRows
              className="mt-4 border-t border-[var(--border)] pt-1 sm:pt-4"
              items={[
                {
                  label: `${monthNumber(stats.base.month)}월 자산${monthNumber(stats.base.month) !== 1 ? ' (기록 시작)' : ''}`,
                  value: formatCurrency(stats.base.totalAssetKrw),
                },
                { label: `${monthNumber(stats.latest.month)}월 자산`, value: formatCurrency(stats.latest.totalAssetKrw) },
                { label: `최고 ${monthNumber(stats.peak.month)}월`, value: formatCurrency(stats.peak.totalAssetKrw) },
                { label: `최저 ${monthNumber(stats.trough.month)}월`, value: formatCurrency(stats.trough.totalAssetKrw) },
              ]}
            />
            </>)}
          </section>

          {stats.hasComparison && (
          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">월별 자산 증감</h2>
            <p className="mt-1 text-xs text-text-muted">
              한 달 동안 늘거나 줄어든 금액입니다.
            </p>
            <div className="mt-4 h-[240px] min-w-0 sm:h-[300px]">
              <AssetDeltaChart data={deltaChart} />
            </div>
            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COLOR_GAIN }} />
                증가
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COLOR_LOSS }} />
                감소
              </span>
            </div>
          </section>
          )}

          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">연간 현금흐름</h2>
            <StatRows
              className="mt-1 sm:mt-4"
              items={[
                { label: '수입 합계', value: formatCurrency(stats.income), tone: 'text-accent-mint' },
                { label: '지출 합계', value: formatCurrency(stats.expense), tone: 'text-accent-coral' },
                { label: '저축 합계', value: formatCurrency(stats.savings), tone: 'text-accent-blue' },
                {
                  label: '수입 − 지출',
                  value: formatSignedCurrency(stats.income - stats.expense),
                  tone: stats.income - stats.expense >= 0 ? 'text-accent-mint' : 'text-accent-coral',
                },
              ]}
            />
          </section>

          <section className={CARD}>
            <h2 className="mb-4 text-base font-semibold text-text-primary sm:text-lg">월별 자산</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-text-muted">
                    <th scope="col" className="py-2 text-left font-medium">월</th>
                    <th scope="col" className="py-2 text-right font-medium">총자산</th>
                    <th scope="col" className="py-2 text-right font-medium">전월 대비</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.month} className="border-b border-[var(--border)] last:border-0">
                      <th scope="row" className="py-2.5 text-left font-normal text-text-secondary">
                        {monthNumber(row.month)}월
                      </th>
                      <td className="py-2.5 text-right tabular-nums text-text-primary">
                        {formatCurrency(row.total)}
                      </td>
                      <td
                        className={`py-2.5 text-right tabular-nums ${
                          row.momDelta === null || row.momDelta === 0
                            ? 'text-text-muted'
                            : row.momDelta >= 0
                              ? 'text-accent-mint'
                              : 'text-accent-coral'
                        }`}
                      >
                        {row.momDelta === null || row.momDelta === 0 ? (
                          '-'
                        ) : (
                          <>
                            {/* '더 큰 텍스트'(320px)에선 전체 금액이 카드 폭을 넘어 셋째 열이 잘린다 → 모바일은 축약 */}
                            <span className="sm:hidden">{signedShort(row.momDelta)}</span>
                            <span className="hidden sm:inline">{formatSignedCurrency(row.momDelta)}</span>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
