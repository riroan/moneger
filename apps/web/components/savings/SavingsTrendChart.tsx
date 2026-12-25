'use client';

import { formatCurrency } from '@moneger/shared';
import { useApi } from '@/lib/client/api';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import { SavingsFlowChart } from '@/components/charts';
import { LoadError, Skeleton } from '@/components/common';

interface TrendData {
  month: string;
  amount: number;
  cumulative: number;
}

interface SavingsTrendChartProps {
  userId: string;
}

function formatMonth(month: string): string {
  return `${Number(month.split('-')[1])}월`;
}

export default function SavingsTrendChart({ userId }: SavingsTrendChartProps) {
  const { data: trend, isLoading, error, refetch } = useApi<TrendData[]>(userId ? '/api/savings/trend' : null);
  const data = trend ?? [];

  if (isLoading) {
    return (
      <Skeleton className="h-[200px] w-full rounded-[12px]" />
    );
  }

  if (error && !trend) {
    return <LoadError inCard message={error} onRetry={refetch} />;
  }

  if (data.length === 0) {
    return (
      <div className="text-center text-text-muted py-8 text-sm">
        저축 기록이 없습니다
      </div>
    );
  }

  // 한 달치로는 추세가 없다. 막대 하나가 카드를 꽉 채우는 대신 숫자로
  if (data.length === 1) {
    return (
      <p className="text-sm text-text-muted">
        {Number(data[0].month.split('-')[1])}월 저축 <span className="font-semibold text-text-primary tabular-nums">{formatCurrency(data[0].amount)}</span>
        <br />
        다음 달부터 추세를 보여줍니다
      </p>
    );
  }

  const chartData = data.map((d) => ({ ...d, label: formatMonth(d.month) }));
  const total = data.reduce((sum, d) => sum + d.amount, 0);
  // 막 시작한 달까지 나누면 1일에 평균이 뚝 떨어진다
  const past = data.filter((d) => d.month < currentMonthKey());
  const average = past.length > 0 ? past.reduce((sum, d) => sum + d.amount, 0) / past.length : total / data.length;
  const figure = 'font-semibold tabular-nums text-text-primary';

  return (
    <>
      <p className="mb-4 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-text-muted">
        <span className="whitespace-nowrap">최근 {data.length}개월 저축 <span className={figure}>{formatCurrency(total)}</span></span>
        <span className="whitespace-nowrap">{past.length > 0 && past.length < data.length ? '지난달까지 ' : ''}한 달 평균 <span className={figure}>{formatCurrency(Math.round(average))}</span></span>
      </p>
      <div className="h-[200px] w-full lg:h-[240px]">
        <SavingsFlowChart data={chartData} />
      </div>
    </>
  );
}
