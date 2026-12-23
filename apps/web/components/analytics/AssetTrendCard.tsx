'use client';

import { MdAccountBalanceWallet } from 'react-icons/md';
import { AssetTrendChart, type AssetTrendSnapshot } from '@/components/charts';
import { useApi } from '@/lib/client/api';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import ChartLegend from './ChartLegend';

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
  const { data, isLoading, error } = useApi<AssetReportResponse>(
    userId ? `/api/assets/monthly-report?month=${currentMonthKey()}&range=${months}` : null,
    { keepPrevious: true }
  );
  const snapshots = data?.snapshots ?? [];
  // 등록한 자산이 없으면 0에 붙은 선만 남는다
  if (data && !snapshots.some((s) => PARTS.some((part) => s[part.key] !== 0))) return null;

  return (
    <section className="min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px]">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold sm:text-lg">
        <MdAccountBalanceWallet className="text-lg text-accent-blue sm:text-xl" />
        총자산 추이
      </h2>

      {isLoading ? (
        <div className="h-[280px] animate-pulse rounded-xl bg-bg-secondary sm:h-[340px]" />
      ) : error && !data ? (
        <div className="flex h-[180px] items-center justify-center text-sm text-text-muted">{error}</div>
      ) : snapshots.length > 0 ? (
        <>
          <div className="h-[280px] min-w-0 sm:h-[340px]">
            <AssetTrendChart snapshots={snapshots} />
          </div>
          <ChartLegend
            items={[
              { label: '총자산', color: 'var(--text-primary)', type: 'line' },
              ...PARTS.filter((part) => snapshots.some((snapshot) => snapshot[part.key] !== 0)).map((part) => ({
                label: part.label,
                color: part.color,
                type: 'area' as const,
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
