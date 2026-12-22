'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Bar, BarChart, Cell, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { MdCalendarMonth, MdCalendarViewMonth, MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';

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
  if (value === 0) return '0';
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
  const [snapshots, setSnapshots] = useState<YearSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading/error reset for fetch
    setLoading(true);
    setError(null);

    const range = lastMonthOfYear(year, new Date());
    const month = `${year}-${String(range).padStart(2, '0')}`;

    fetch(`/api/assets/monthly-report?month=${month}&range=${range}`)
      .then((res) => res.json())
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          setSnapshots(res.data.snapshots as YearSnapshot[]);
        } else {
          setError(res.error ?? '연간 자산을 불러오지 못했습니다');
        }
      })
      .catch(() => {
        if (!cancelled) setError('연간 자산을 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [year, userId]);

  const stats = useMemo(() => {
    if (snapshots.length === 0) return null;

    // 앱을 연중에 시작했으면 1월 총자산은 0이다. 0을 기준으로 삼으면 증가율이 거짓말이 되므로
    // 실제 자산이 잡힌 첫 달을 기준월로 쓰고, 그 달을 화면에 표시한다.
    const baseIndex = snapshots.findIndex((s) => s.totalAssetKrw > 0);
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

    return { base, latest, delta, percent, peak, trough, income, expense, savings };
  }, [snapshots]);

  const rows = useMemo(
    () =>
      snapshots.map((snapshot, i) => ({
        month: snapshot.month,
        total: snapshot.totalAssetKrw,
        momDelta: i === 0 ? null : snapshot.totalAssetKrw - snapshots[i - 1].totalAssetKrw,
      })),
    [snapshots]
  );

  // 첫 달은 비교 대상이 없어 증감이 정의되지 않는다. 0으로 그리면 "변화 없음"처럼 보이므로 뺀다.
  const deltaChart = useMemo(
    () =>
      rows
        .filter((row): row is typeof row & { momDelta: number } => row.momDelta !== null)
        .map((row) => ({ label: `${monthNumber(row.month)}월`, delta: row.momDelta })),
    [rows]
  );

  return (
    <div className="space-y-6 animate-[fadeIn_0.4s_ease-out]">
      {/* 모바일은 두 줄: 제목 / 이동 컨트롤. 한 줄에 몰면 좁은 화면(확대 보기 375px)에서 제목이 '자산 …'으로 잘린다 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="hidden sm:flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-bg-card text-text-secondary">
            <MdCalendarMonth className="text-2xl" />
          </span>
          <h1 className="whitespace-nowrap text-xl font-bold tracking-tight text-text-primary sm:text-3xl">연간 자산</h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/assets"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
          >
            <MdCalendarViewMonth className="text-lg" />
            <span className="hidden sm:inline">월간 보기</span>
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

      {error && (
        <div className="rounded-xl border border-accent-coral/30 bg-accent-coral/10 px-4 py-3 text-sm text-accent-coral">
          {error}
        </div>
      )}

      {loading && snapshots.length === 0 ? (
        <div className="h-[220px] animate-pulse rounded-[16px] bg-bg-secondary sm:rounded-[20px]" />
      ) : !stats ? (
        <section className={CARD}>
          <p className="py-10 text-center text-sm text-text-muted">{year}년에 기록된 자산이 없습니다</p>
        </section>
      ) : (
        <>
          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">
              {monthNumber(stats.base.month)}월 대비 {monthNumber(stats.latest.month)}월
            </h2>
            <p
              className={`mt-3 text-3xl font-bold tabular-nums sm:text-4xl ${
                stats.delta >= 0 ? 'text-accent-mint' : 'text-accent-coral'
              }`}
            >
              {formatSignedCurrency(stats.delta)}
            </p>
            {stats.percent !== null && (
              <p
                className={`mt-1 text-sm font-medium tabular-nums ${
                  stats.delta >= 0 ? 'text-accent-mint' : 'text-accent-coral'
                }`}
              >
                {stats.delta >= 0 ? '↗' : '↘'} {Math.abs(stats.percent).toFixed(1)}%
              </p>
            )}

            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-4">
              <div>
                <dt className="text-xs text-text-muted">
                  {monthNumber(stats.base.month)}월 자산
                  {monthNumber(stats.base.month) !== 1 && <span className="ml-1">(기록 시작)</span>}
                </dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-text-primary">
                  {formatCurrency(stats.base.totalAssetKrw)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{monthNumber(stats.latest.month)}월 자산</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-text-primary">
                  {formatCurrency(stats.latest.totalAssetKrw)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">최고 {monthNumber(stats.peak.month)}월</dt>
                <dd className="mt-0.5 text-sm tabular-nums text-text-secondary">
                  {formatCurrency(stats.peak.totalAssetKrw)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">최저 {monthNumber(stats.trough.month)}월</dt>
                <dd className="mt-0.5 text-sm tabular-nums text-text-secondary">
                  {formatCurrency(stats.trough.totalAssetKrw)}
                </dd>
              </div>
            </dl>
          </section>

          <section className={CARD}>
            <h2 className="text-base font-semibold text-text-primary sm:text-lg">월별 자산 증감</h2>
            <p className="mt-1 text-xs text-text-muted">
              그 달에 자산이 얼마나 늘고 줄었는지. 누적 추이는 소비 분석에서 볼 수 있습니다.
            </p>
            <div className="mt-4 h-[240px] min-w-0 sm:h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deltaChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={shortMoney}
                    tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--bg-card-hover)' }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border)',
                      borderRadius: '10px',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                    // Bar에 fill이 없고 Cell로만 색을 주면 항목 색이 비어 Recharts 기본 #000이 된다 → 다크 모드에서 묻힘
                    itemStyle={{ color: 'var(--text-primary)' }}
                    formatter={(value) => [formatSignedCurrency(Number(value ?? 0)), '증감']}
                  />
                  <ReferenceLine y={0} stroke="var(--border)" />
                  <Bar dataKey="delta" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {deltaChart.map((row) => (
                      <Cell key={row.label} fill={row.delta >= 0 ? COLOR_GAIN : COLOR_LOSS} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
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

          <section className={CARD}>
            <h2 className="mb-4 text-base font-semibold text-text-primary sm:text-lg">연간 현금흐름</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-bg-secondary/60 p-3">
                <dt className="text-xs text-text-muted">수입 합계</dt>
                <dd className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-accent-mint min-[360px]:text-base sm:text-lg">
                  {formatCurrency(stats.income)}
                </dd>
              </div>
              <div className="rounded-xl bg-bg-secondary/60 p-3">
                <dt className="text-xs text-text-muted">지출 합계</dt>
                <dd className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-accent-coral min-[360px]:text-base sm:text-lg">
                  {formatCurrency(stats.expense)}
                </dd>
              </div>
              <div className="rounded-xl bg-bg-secondary/60 p-3">
                <dt className="text-xs text-text-muted">저축 합계</dt>
                <dd className="mt-1 whitespace-nowrap text-sm font-semibold tabular-nums text-accent-blue min-[360px]:text-base sm:text-lg">
                  {formatCurrency(stats.savings)}
                </dd>
              </div>
              <div className="rounded-xl bg-bg-secondary/60 p-3">
                <dt className="text-xs text-text-muted">수입 − 지출</dt>
                <dd
                  className={`mt-1 whitespace-nowrap text-sm font-semibold tabular-nums min-[360px]:text-base sm:text-lg ${
                    stats.income - stats.expense >= 0 ? 'text-accent-mint' : 'text-accent-coral'
                  }`}
                >
                  {formatSignedCurrency(stats.income - stats.expense)}
                </dd>
              </div>
            </dl>
          </section>

          <section className={CARD}>
            <h2 className="mb-4 text-base font-semibold text-text-primary sm:text-lg">월별 자산</h2>
            <div className="-mx-1 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs text-text-muted">
                    <th scope="col" className="py-2 pl-1 text-left font-medium">월</th>
                    <th scope="col" className="py-2 text-right font-medium">총자산</th>
                    <th scope="col" className="py-2 pr-1 text-right font-medium">전월 대비</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.month} className="border-b border-[var(--border)] last:border-0">
                      <th scope="row" className="py-2.5 pl-1 text-left font-normal text-text-secondary">
                        {monthNumber(row.month)}월
                      </th>
                      <td className="py-2.5 text-right tabular-nums text-text-primary">
                        {formatCurrency(row.total)}
                      </td>
                      <td
                        className={`py-2.5 pr-1 text-right tabular-nums ${
                          row.momDelta === null || row.momDelta === 0
                            ? 'text-text-muted'
                            : row.momDelta >= 0
                              ? 'text-accent-mint'
                              : 'text-accent-coral'
                        }`}
                      >
                        {row.momDelta === null ? (
                          '—'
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
