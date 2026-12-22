'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { formatNumber } from '@/utils/formatters';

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

function formatAmount(value: number): string {
  if (value >= 10000) {
    return `${Math.round(value / 10000)}만`;
  }
  return formatNumber(value);
}

export default function SavingsTrendChart({ userId }: SavingsTrendChartProps) {
  const [data, setData] = useState<TrendData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchTrend = useCallback(async () => {
    try {
      setError(false);
      const response = await fetch(`/api/savings/trend`);
      if (response.ok) {
        const result = await response.json();
        setData(result.data || []);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchTrend();
  }, [fetchTrend]);

  if (isLoading) {
    return (
      <div className="text-center text-text-muted py-8 text-sm">
        로딩 중...
      </div>
    );
  }

  if (error) {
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
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 5, right: 2, left: 2, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" opacity={0.3} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
            axisLine={{ stroke: 'var(--border)' }}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            width={44}
            tick={{ fontSize: 12, fill: 'var(--accent-mint)' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatAmount}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            width={44}
            tick={{ fontSize: 12, fill: 'var(--accent-blue)' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatAmount}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            labelStyle={{ color: 'var(--text-secondary)', marginBottom: '4px' }}
            formatter={(value: number | undefined, name: string | undefined) => {
              const label = name === 'amount' ? '월 저축' : '누적';
              return [`₩${formatNumber(value ?? 0)}`, label];
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="amount"
            fill="var(--accent-mint)"
            opacity={0.7}
            radius={[4, 4, 0, 0]}
            barSize={data.length > 6 ? 20 : 32}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="cumulative"
            stroke="var(--accent-blue)"
            strokeWidth={2}
            dot={{ fill: 'var(--accent-blue)', r: 3 }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}
