'use client';

import { formatCurrency } from '@moneger/shared';
import { CARD, CardTitle, LoadError } from '@/components/common';
import { AssetTrendChart, type AssetTrendSnapshot } from '@/components/charts';
import { useApi } from '@/lib/client/api';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import ChartLegend from '@/components/charts/ChartLegend';

interface AssetReportResponse {
  snapshots: AssetTrendSnapshot[];
}

/** 값이 하나라도 있는 구성만 범례에 */
const PARTS = [
  { key: 'cashKrw', label: '현금', color: 'var(--accent-mint)' },
  { key: 'investmentKrw', label: '투자', color: 'var(--accent-purple)' },
  { key: 'savingsKrw', label: '저축', color: 'var(--accent-blue)' },
  { key: 'otherKrw', label: '기타', color: 'var(--text-muted)' },
] as const;

export default function AssetTrendCard({ userId, months }: { userId: string; months: number }) {
  const { data, isLoading, error, refetch } = useApi<AssetReportResponse>(
    userId ? `/api/assets/monthly-report?month=${currentMonthKey()}&range=${months}` : null,
    { keepPrevious: true }
  );
  const all = data?.snapshots ?? [];
  // 기록을 시작하기 전 달은 그리지 않는다. 0으로 그리면 '자산이 없었다'로 읽힌다
  const firstRecorded = all.findIndex((s) => PARTS.some((part) => s[part.key] !== 0));
  const snapshots = firstRecorded < 0 ? [] : all.slice(firstRecorded);
  // 달이 하나면 이어 볼 것이 없다(금액은 자산 화면에 있다)
  if (data && snapshots.length < 2) return null;

  // 기록이 시작된 달부터 견준다
  const first = snapshots.find((s) => s.totalAssetKrw !== 0);
  const last = snapshots[snapshots.length - 1];
  const change = first && last && first.month !== last.month ? last.totalAssetKrw - first.totalAssetKrw : null;

  return (
    <section className={`${CARD} min-w-0`}>
      <CardTitle
        className="mb-4"
        sub={
          change !== null && first && (
            <>
              {Number(first.month.slice(5))}월보다{' '}
              {change === 0 ? (
                '달라지지 않았습니다'
              ) : (
                <>
                  <span className={`whitespace-nowrap font-medium ${change > 0 ? 'text-accent-mint' : 'text-accent-coral'}`}>{formatCurrency(Math.abs(change))}</span>{' '}
                  {change > 0 ? '늘었습니다' : '줄었습니다'}
                </>
              )}
            </>
          )
        }
      >
        총자산 추이
      </CardTitle>

      {isLoading ? (
        <div className="h-[280px] animate-pulse rounded-[12px] bg-bg-secondary lg:h-[340px]" />
      ) : error && !data ? (
        <LoadError inCard message={error} onRetry={refetch} />
      ) : snapshots.length > 0 ? (
        <>
          <div className="h-[280px] min-w-0 lg:h-[340px]">
            <AssetTrendChart snapshots={snapshots} />
          </div>
          <ChartLegend
            items={[
              { label: '총자산', color: 'var(--text-primary)', type: 'line' },
              ...PARTS.filter((part) => snapshots.some((snapshot) => snapshot[part.key] !== 0)).map((part) => ({
                label: part.label,
                color: part.color,
                type: 'rect' as const,
              })),
            ]}
          />
        </>
      ) : (
        <div className="flex h-[180px] items-center justify-center text-sm text-text-muted">자산 데이터가 없습니다</div>
      )}
    </section>
  );
}
