'use client';

import { memo } from 'react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { CARD, CardTitle, ListAddButton, Skeleton } from '@/components/common';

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
    // 빈 상태('오늘 내역이 없습니다')와 같은 높이
    return (
      <div className={CARD}>
        <Skeleton className="mb-1 h-6 w-36 sm:h-7" />
        <Skeleton className="my-0.5 h-4 w-44" />
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { month, day, dayOfWeek, expense, income, savings } = data;
  // 부호는 위 잔액 카드와 같게: 수입 +, 지출 -, 저축은 없음
  const rows = [
    { label: '수입', ...income, text: formatSignedCurrency(income.total), tone: 'text-accent-mint' },
    { label: '지출', ...expense, text: formatSignedCurrency(-expense.total), tone: 'text-accent-coral' },
    { label: '저축', ...savings, text: formatCurrency(savings.total), tone: 'text-accent-blue' },
  ].filter((row) => row.count > 0);

  return (
    <div
      className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}
    >
      <CardTitle
        className="mb-1"
        count={`${month}월 ${day}일 ${DAY_NAMES[dayOfWeek]}`}
        action={rows.length === 0 && onAdd && <ListAddButton label="오늘 내역 추가" onClick={onAdd} />}
      >
        오늘
      </CardTitle>

      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">오늘 내역이 없습니다</p>
      ) : (
        // 있는 것만 — 0건인 줄에 '-'를 늘어놓지 않는다
        <dl className="mt-2 flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-sm text-text-secondary">
                {row.label} <span className="text-xs text-text-muted">{row.count}건</span>
              </dt>
              <dd className={`text-base font-semibold ${row.tone}`}>
                <CurrencyDisplay amount={row.text} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default memo(TodaySummaryCard);
