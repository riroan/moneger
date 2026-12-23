'use client';

import { memo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { MdToday } from 'react-icons/md';
import { Skeleton } from '@/components/common';

interface TodaySummary {
  date: string;
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
  expense: {
    total: number;
    count: number;
  };
  income: {
    total: number;
    count: number;
  };
  savings: {
    total: number;
    count: number;
  };
}

interface TodaySummaryCardProps {
  data: TodaySummary | null;
  isLoading: boolean;
  /** 오늘 기록이 없을 때 빈 상태에서 바로 입력 시트를 연다 */
  onAdd?: () => void;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function TodaySummaryCard({ data, isLoading, onAdd }: TodaySummaryCardProps) {
  if (isLoading) {
    // 빈 상태('오늘 거래 내역이 없습니다')와 같은 높이
    return (
      <div className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px]">
        <div className="flex min-h-11 items-center">
          <Skeleton className="h-6 w-36" />
        </div>
        <Skeleton className="my-0.5 h-4 w-44" />
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { month, day, dayOfWeek, expense, income, savings } = data;
  const rows = [
    { label: '수입', ...income, tone: 'text-accent-mint' },
    { label: '지출', ...expense, tone: 'text-accent-coral' },
    { label: '저축', ...savings, tone: 'text-accent-blue' },
  ].filter((row) => row.count > 0);

  return (
    <div
      className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-[fadeIn_0.2s_ease-out] p-4"
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 className="flex flex-wrap items-center gap-x-2 text-base sm:text-lg font-semibold text-text-primary">
          <MdToday className="text-lg sm:text-xl text-accent-yellow" aria-hidden />
          오늘 <span className="whitespace-nowrap text-sm font-normal text-text-muted">{month}월 {day}일 {DAY_NAMES[dayOfWeek]}</span>
        </h2>
        {rows.length === 0 && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            aria-label="오늘 내역 추가"
            className="min-h-11 shrink-0 rounded-[10px] bg-accent-mint/15 px-3 text-sm font-medium text-accent-mint cursor-pointer hover:opacity-80"
          >
            + 추가
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">오늘 거래 내역이 없습니다</p>
      ) : (
        // 있는 것만 — 0건인 줄에 '-'를 늘어놓지 않는다
        <dl className="mt-1 flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-sm text-text-secondary">
                {row.label} <span className="text-xs text-text-muted">{row.count}건</span>
              </dt>
              <dd className={`text-base sm:text-lg font-bold ${row.tone}`}>
                <CurrencyDisplay amount={`₩${formatNumber(row.total)}`} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default memo(TodaySummaryCard);
