'use client';

import { formatNumber } from '@/utils/formatters';
import { useApi } from '@/lib/client/api';
import { SavingsFlowChart } from '@/components/charts';
import { Skeleton } from '@/components/common';

interface TrendData {
  month: string;
  amount: number;
  cumulative: number;
}

interface SavingsTrendChartProps {
  userId: string;
}

function formatMonth(month: string): string {
  const [year, m] = month.split('-');
  return `${year.slice(2)}-${m.padStart(2, '0')}`;
}

export default function SavingsTrendChart({ userId }: SavingsTrendChartProps) {
  const { data: trend, isLoading, error } = useApi<TrendData[]>(userId ? '/api/savings/trend' : null);
  const data = trend ?? [];

  if (isLoading) {
    return (
      <Skeleton className="h-[200px] w-full rounded-xl" />
    );
  }

  if (error && !trend) {
    return (
      <div className="text-center text-text-muted py-8 text-sm">
        데이터를 불러올 수 없습니다
      </div>
    );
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
      <p className="py-2 text-sm text-text-muted">
        {Number(data[0].month.split('-')[1])}월 저축 <span className="font-semibold text-text-primary tabular-nums">₩{formatNumber(data[0].amount)}</span>
        <br />
        다음 달부터 추세를 보여줍니다.
      </p>
    );
  }

  const chartData = data.map((d) => ({
    ...d,
    label: formatMonth(d.month),
  }));

  return (
    <div className="w-full">
      {/* 두 세로축은 단위가 달라(월 저축 / 누적) 축 글자색을 계열 색에 맞추고 범례로 어느 쪽인지 밝힌다 */}
      <div className="flex items-center justify-between gap-2 text-xs text-text-muted mb-2">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-2.5 h-2.5 rounded-sm bg-accent-mint/70" />
          월 저축 · 왼쪽 축
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-3 h-0.5 rounded-full bg-accent-blue" />
          누적 · 오른쪽 축
        </span>
      </div>
      <div className="w-full h-[260px] sm:h-[300px]">
      <SavingsFlowChart data={chartData} />
      </div>
    </div>
  );
}
