'use client';

import { MdAccountBalanceWallet } from 'react-icons/md';
import { AssetTrendChart, type AssetTrendSnapshot } from '@/components/charts';
import { useApi } from '@/lib/client/api';

interface AssetReportResponse {
  snapshots: AssetTrendSnapshot[];
}

function currentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function AssetTrendCard({ userId, months }: { userId: string; months: number }) {
  const { data, isLoading, error } = useApi<AssetReportResponse>(
    userId ? `/api/assets/monthly-report?month=${currentMonthKey()}&range=${months}` : null,
    { keepPrevious: true }
  );
  const snapshots = data?.snapshots ?? [];

  return (
    <section className="min-w-0 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px]">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold sm:text-lg">
        <MdAccountBalanceWallet className="text-lg text-accent-blue sm:text-xl" />
        총자산 추이 · 구성별 누적
      </h2>

      {isLoading ? (
        <div className="h-[280px] animate-pulse rounded-xl bg-bg-secondary sm:h-[340px]" />
      ) : error && !data ? (
        <div className="flex h-[180px] items-center justify-center text-sm text-text-muted">{error}</div>
      ) : snapshots.length > 0 ? (
        <div className="h-[280px] min-w-0 sm:h-[340px]">
          <AssetTrendChart snapshots={snapshots} />
        </div>
      ) : (
        <div className="flex h-[180px] items-center justify-center text-sm text-text-muted">자산 데이터가 없습니다</div>
      )}
    </section>
  );
}
