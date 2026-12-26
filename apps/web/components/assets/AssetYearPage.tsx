'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MdChevronRight } from 'react-icons/md';
import { AssetDeltaChart } from '@/components/charts';
import { formatCurrency, formatSignedCurrency, seoulTime } from '@moneger/shared';
import { gainClass } from '@/lib/utils/pnl';
import { percentText } from '@/lib/utils/percent';
import { useApi } from '@/lib/client/api';
import { DOT } from '@/lib/utils/dot';
import { useShownYear } from '@/hooks/useShownYear';
import { useViewTransactions } from '@/hooks/useFilterHandlers';
import type { FilterType } from '@/stores';
import { CARD, CardTitle, EmptyState, LoadError, PageBar, PageColumns, PageLink, PageSkeleton, StatRows, Stepper, SummaryHero } from '@/components/common';

interface YearSnapshot {
  month: string;
  totalAssetKrw: number;
  /** 대출 잔액 합. 총자산에는 들어 있지 않다 */
  liabilityKrw: number;
  monthlyIncomeKrw: number;
  monthlyExpenseKrw: number;
  monthlySavingsKrw: number;
}

const netWorth = (snapshot: YearSnapshot) => snapshot.totalAssetKrw - snapshot.liabilityKrw;

function monthNumber(month: string): number {
  return Number(month.split('-')[1]);
}

/** 해당 연도에서 조회할 마지막 월. 올해면 이번 달, 지난 연도면 12월. */
function lastMonthOfYear(year: number, now: Date): number {
  return year === now.getFullYear() ? now.getMonth() + 1 : 12;
}

/** 기록을 시작한 달부터. 앞 해에 이미 자산이 있었으면 이 해의 ₩0은 정말 0원인 달이다 */
function recordedMonths(before: YearSnapshot | undefined, snapshots: YearSnapshot[]): YearSnapshot[] {
  if (before?.totalAssetKrw) return snapshots;
  return snapshots.slice(Math.max(0, snapshots.findIndex((s) => s.totalAssetKrw !== 0)));
}

/** 막대를 읽기 전에 결론부터. 늘어난 달과 줄어든 달을 하나씩 */
function changeSentence(points: { label: string; delta: number }[]): string {
  const up = points.reduce((a, b) => (b.delta > a.delta ? b : a));
  const down = points.reduce((a, b) => (b.delta < a.delta ? b : a));
  if (up.delta > 0 && down.delta < 0) return `${up.label}에 가장 많이 늘고, ${down.label}에 가장 많이 줄었습니다`;
  if (up.delta > 0) return `${up.label}에 가장 많이 늘었습니다`;
  if (down.delta < 0) return `${down.label}에 가장 많이 줄었습니다`;
  return '달라진 달이 없습니다';
}

export default function AssetYearPage({ userId }: { userId: string }) {
  const router = useRouter();
  const viewTransactions = useViewTransactions();
  const { year, thisYear, setYear, skipIfEmpty, isFirstYear } = useShownYear();
  const range = lastMonthOfYear(year, seoulTime());
  const { data, isLoading, isStale, error, refetch } = useApi<{ snapshots: YearSnapshot[] }>(
    userId ? `/api/assets/monthly-report?month=${year}-${String(range).padStart(2, '0')}&range=${range + 1}` : null,
    { keepPrevious: true }
  );
  // 앞 해 12월부터 받는다 — 1월부터 견주면 1월에 늘고 준 돈이 한 해 증감에서 빠진다
  const [before, snapshots] = useMemo(() => [data?.snapshots[0], data?.snapshots.slice(1) ?? []], [data]);

  skipIfEmpty(snapshots.length > 0 && snapshots[0].month.startsWith(String(year)) && snapshots.every((s) => s.totalAssetKrw === 0));

  // 내역보다 자산을 먼저 등록했을 수 있다 — 앞 해 12월에 이미 자산이 있으면 그 해도 볼 수 있다
  const isFirst = isFirstYear && before?.totalAssetKrw === 0;

  const stats = useMemo(() => {
    if (snapshots.length === 0) return null;

    // 앞 해 12월이 기준이다. 앱을 연중에 시작했으면 그때 총자산은 0이고, 0을 기준으로 삼으면 증가율이 거짓말이 되므로
    // 실제 자산이 잡힌 첫 달을 기준월로 쓰고, 그 달을 화면에 표시한다.
    const active = recordedMonths(before, snapshots);
    if (active.every((s) => s.totalAssetKrw === 0)) return null;

    const isFromLastYear = before !== undefined && before.totalAssetKrw !== 0;
    const base = isFromLastYear ? before : active[0];
    const baseLabel = `${isFromLastYear ? `${before.month.slice(0, 4)}년 ` : ''}${monthNumber(base.month)}월`;
    const latest = snapshots[snapshots.length - 1];
    const delta = latest.totalAssetKrw - base.totalAssetKrw;
    const percent = base.totalAssetKrw > 0 ? (delta / base.totalAssetKrw) * 100 : null;

    const peak = active.reduce((a, b) => (b.totalAssetKrw > a.totalAssetKrw ? b : a));
    const trough = active.reduce((a, b) => (b.totalAssetKrw < a.totalAssetKrw ? b : a));

    const income = active.reduce((sum, s) => sum + s.monthlyIncomeKrw, 0);
    const expense = active.reduce((sum, s) => sum + s.monthlyExpenseKrw, 0);
    const savings = active.reduce((sum, s) => sum + s.monthlySavingsKrw, 0);

    // 기록이 이번 달뿐이면 견줄 달이 없다 — '12월 대비 12월 ₩0'이라고 하지 않는다
    const hasComparison = base !== latest;

    return { base, baseLabel, isFromLastYear, latest, delta, percent, peak, trough, income, expense, savings, left: income - expense - savings, hasComparison };
  }, [before, snapshots]);

  // 기록을 시작한 달부터. 그 전 달의 ₩0은 자산이 0원이었다는 뜻이 아니다(마이너스인 달은 기록이 있는 달이다)
  const rows = useMemo(() => {
    const active = recordedMonths(before, snapshots);
    return active.map((snapshot, i) => ({
      month: snapshot.month,
      total: snapshot.totalAssetKrw,
      momDelta: i > 0 ? snapshot.totalAssetKrw - active[i - 1].totalAssetKrw : before?.totalAssetKrw ? snapshot.totalAssetKrw - before.totalAssetKrw : null,
    }));
  }, [before, snapshots]);

  // 기록을 시작한 달은 비교 대상이 없어 증감이 정의되지 않는다. 0으로 그리면 "변화 없음"처럼 보이므로 뺀다.
  const deltaChart = useMemo(
    () =>
      rows
        .filter((row): row is typeof row & { momDelta: number } => row.momDelta !== null)
        .map((row) => ({ label: `${monthNumber(row.month)}월`, delta: row.momDelta })),
    [rows]
  );

  // 1월에는 한 달뿐이라 최고와 최저가 같다
  const extremes =
    stats && stats.peak.totalAssetKrw !== stats.trough.totalAssetKrw ? [{ name: '최고', at: stats.peak }, { name: '최저', at: stats.trough }] : [];
  const extremeOf = (snapshot: YearSnapshot) => extremes.find(({ at }) => at === snapshot)?.name;

  /** 연간 현금흐름의 줄에서 더한 달들의 내역으로 */
  const flowTarget = (name: string, type: FilterType, amount: number) =>
    amount === 0 ? undefined : {
      label: `${name} 내역 보기`,
      onClick: () => viewTransactions(type, [], { year, month: monthNumber(rows[0].month), endMonth: monthNumber(rows[rows.length - 1].month) }),
    };

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="연간 자산">
        <PageLink href="/assets" label="자산" />
        <Stepper label={`${year}년`} unit="해" onPrevious={() => setYear(year - 1)} onNext={() => setYear(year + 1)} isFirst={isFirst} isLast={year >= thisYear} />
      </PageBar>

      {isLoading ? (
        <PageSkeleton />
      ) : !data ? (
        <LoadError message={error ?? ''} onRetry={refetch} />
      ) : !stats ? (
        <section className={CARD}>
          <EmptyState title={`${year}년 자산 기록이 없습니다`} action={year === thisYear ? { label: '계좌 등록', href: '/accounts' } : undefined}>
            {year === thisYear ? '계좌나 저축을 등록하면 달마다 어떻게 바뀌었는지 보여줍니다' : '다른 해를 골라보세요'}
          </EmptyState>
        </section>
      ) : (
        // 해를 바꾸는 동안 앞 해 숫자를 새 해 것으로 읽지 않게 흐리게 둔다
        <div className={`transition-opacity ${isStale ? 'opacity-60' : ''}`} aria-busy={isStale}>
          <PageColumns
            summary={
              stats.hasComparison ? (
                <SummaryHero
                  label={`${stats.baseLabel}보다`}
                  value={formatSignedCurrency(stats.delta)}
                  valueTone={stats.delta > 0 ? 'text-accent-mint' : stats.delta < 0 ? 'text-accent-coral' : undefined}
                  sub={stats.delta === 0 ? '달라지지 않았습니다' : stats.percent !== null && percentText(stats.percent, { signed: true })}
                  stats={[
                    {
                      label: `${stats.baseLabel} 자산`,
                      value: formatCurrency(stats.base.totalAssetKrw),
                      sub: !stats.isFromLastYear && ['기록 시작', extremeOf(stats.base)].filter(Boolean).join(DOT),
                    },
                    { label: `${monthNumber(stats.latest.month)}월 자산`, value: formatCurrency(stats.latest.totalAssetKrw), sub: extremeOf(stats.latest) },
                    // 꾸준히 늘면 이번 달이 곧 최고라 같은 금액이 두 줄이 된다 — 위 두 줄에 없는 달만
                    ...extremes
                      .filter(({ at }) => at !== stats.base && at !== stats.latest)
                      .map(({ name, at }) => ({ label: `${name} ${monthNumber(at.month)}월`, value: formatCurrency(at.totalAssetKrw) })),
                    // 원금을 갚으면 총자산만 줄어 손해처럼 보인다
                    ...(stats.base.liabilityKrw !== 0 || stats.latest.liabilityKrw !== 0
                      ? [
                          { label: '부채', value: formatSignedCurrency(0 - stats.latest.liabilityKrw), tone: 'text-text-secondary' },
                          { label: '순자산', value: formatCurrency(netWorth(stats.latest)), below: `${stats.baseLabel}보다 ${formatSignedCurrency(netWorth(stats.latest) - netWorth(stats.base))}` },
                        ]
                      : []),
                  ]}
                />
              ) : (
                <SummaryHero
                  label={`${monthNumber(stats.latest.month)}월 자산`}
                  value={formatCurrency(stats.latest.totalAssetKrw)}
                  sub={year === thisYear && '다음 달부터 얼마나 늘고 줄었는지 보여줍니다'}
                />
              )
            }
            aside={
              <section className={CARD}>
                <CardTitle className="mb-1">연간 현금흐름</CardTitle>
                <StatRows
                  items={[
                    { label: '총 수입', value: formatSignedCurrency(stats.income), tone: stats.income === 0 ? 'text-text-muted' : 'text-accent-mint', go: flowTarget('총 수입', 'INCOME', stats.income) },
                    { label: '총 지출', value: formatSignedCurrency(-stats.expense), tone: stats.expense === 0 ? 'text-text-muted' : 'text-accent-coral', go: flowTarget('총 지출', 'EXPENSE', stats.expense) },
                    { label: '저축', value: formatCurrency(stats.savings), tone: stats.savings === 0 ? 'text-text-muted' : 'text-accent-blue', go: flowTarget('저축', 'SAVINGS', stats.savings) },
                    {
                      // 연말 결산·분석과 같은 값
                      label: '남은 돈',
                      value: formatSignedCurrency(stats.left),
                      tone: gainClass(stats.left),
                    },
                  ]}
                />
              </section>
            }
          >
            {stats.hasComparison && (
            <section className={CARD}>
              <CardTitle className="mb-4" sub={deltaChart.length > 1 && changeSentence(deltaChart)}>월별 자산 증감</CardTitle>
              <div className="h-[240px] min-w-0 lg:h-[300px]">
                <AssetDeltaChart data={deltaChart} />
              </div>
            </section>
            )}

            <section className={CARD}>
              <CardTitle>월별 자산</CardTitle>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-xs text-text-muted">
                      <th scope="col" className="py-2 text-left font-medium">월</th>
                      <th scope="col" className="py-2 text-right font-medium">
                        총자산<span className="lg:hidden"> · 전월 대비</span>
                      </th>
                      <th scope="col" className="hidden py-2 text-right font-medium lg:table-cell">전월 대비</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const hasDelta = row.momDelta !== null && row.momDelta !== 0;
                      const tone = gainClass(row.momDelta);
                      return (
                        // 줄 어디를 눌러도 그 달의 자산 화면으로. 키보드로는 달 이름의 링크
                        <tr
                          key={row.month}
                          onClick={() => router.push(`/assets?month=${row.month}`)}
                          className="cursor-pointer border-b border-[var(--border)] transition-colors last:border-0 hover:bg-bg-card-hover active:bg-bg-card-hover"
                        >
                          <th scope="row" className="py-2.5 text-left align-top font-normal text-text-secondary">
                            <Link href={`/assets?month=${row.month}`} onClick={(e) => e.stopPropagation()} aria-label={`${monthNumber(row.month)}월 자산 보기`} className="inline-flex items-center">
                              {monthNumber(row.month)}월
                              <MdChevronRight aria-hidden className="text-base text-text-muted" />
                            </Link>
                          </th>
                          <td className="py-2.5 text-right tabular-nums text-text-primary">
                            {formatCurrency(row.total)}
                            {/* 폰에는 셋째 열이 들어갈 자리가 없다 → 줄여 쓰지 않고 총자산 아래에 */}
                            {hasDelta && <span className={`mt-0.5 block text-xs lg:hidden ${tone}`}>{formatSignedCurrency(row.momDelta!)}</span>}
                          </td>
                          <td className={`hidden py-2.5 text-right tabular-nums lg:table-cell ${tone}`}>
                            {hasDelta ? formatSignedCurrency(row.momDelta!) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </PageColumns>
        </div>
      )}
    </div>
  );
}
