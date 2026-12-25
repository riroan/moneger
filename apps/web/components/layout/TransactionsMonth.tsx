'use client';

import { useEffect, useRef, useState } from 'react';
import { MdChevronLeft, MdChevronRight, MdExpandMore } from 'react-icons/md';
import { MonthPanel } from '@/components/common';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { useApi } from '@/lib/client/api';
import { useTransactionStore } from '@/stores';
import { seoulTime } from '@moneger/shared';

const STEP_BTN =
  'inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary transition-colors hover:text-text-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-30';

/**
 * 내역의 달 고르기. 홈의 달 옮기기와 같은 자리에 두어 필터 시트를 열지 않고 달을 옮긴다.
 * 기간을 고르지 않았으면 '전체 기간', 여러 달이면 '기간 지정'(자세한 기간은 조건 칩에).
 */
export default function TransactionsMonth() {
  const { dateRange, setDateRange } = useTransactionStore();
  const { data: bounds } = useApi<{
    year: number | null;
    month: number | null;
    latest?: { year: number; month: number } | null;
  }>('/api/transactions/oldest-date');
  const [isOpen, setIsOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, () => setIsOpen(false));
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [isOpen]);

  // 기록이 하나도 없으면 옮길 달도 없다
  if (bounds && !bounds.year && !dateRange) return null;

  const now = seoulTime();
  const single =
    dateRange && dateRange.startYear === dateRange.endYear && dateRange.startMonth === dateRange.endMonth
      ? new Date(dateRange.startYear, dateRange.startMonth, 1)
      : null;
  const indexOf = (year: number, month: number) => year * 12 + month;
  const first = bounds?.year && bounds.month ? indexOf(bounds.year, bounds.month - 1) : -Infinity;
  // 앞날로 적어 둔 내역이 있으면 그달까지
  const last = Math.max(
    indexOf(now.getFullYear(), now.getMonth()),
    bounds?.latest ? indexOf(bounds.latest.year, bounds.latest.month - 1) : -Infinity
  );
  const current = single ? indexOf(single.getFullYear(), single.getMonth()) : null;

  const select = (year: number, month: number) => {
    setDateRange({ startYear: year, startMonth: month, endYear: year, endMonth: month });
    setIsOpen(false);
  };
  const step = (by: number) => current !== null && select(Math.floor((current + by) / 12), (current + by) % 12);

  return (
    <div ref={boxRef} className="flex select-none items-center rounded-[12px] border border-[var(--border)] bg-bg-card sm:relative">
      {current !== null && (
        <button type="button" aria-label="이전 달" onClick={() => step(-1)} disabled={current <= first} className={STEP_BTN}>
          <MdChevronLeft aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={single ? `${single.getFullYear()}년 ${single.getMonth() + 1}월, 달 고르기` : `${dateRange ? '기간 지정' : '전체 기간'}, 달 고르기`}
        className={`inline-flex h-11 items-center justify-center gap-0.5 whitespace-nowrap text-base font-semibold tabular-nums cursor-pointer ${single ? '' : 'pl-3.5 pr-2'}`}
      >
        {single ? (
          single.getFullYear() === now.getFullYear() ? (
            <>
              <span className="lg:hidden">{`${single.getMonth() + 1}월`}</span>
              <span className="hidden lg:inline">{`${single.getFullYear()}년 ${single.getMonth() + 1}월`}</span>
            </>
          ) : (
            <>
              <span className="lg:hidden">{`${single.getFullYear()}.${single.getMonth() + 1}`}</span>
              <span className="hidden lg:inline">{`${single.getFullYear()}년 ${single.getMonth() + 1}월`}</span>
            </>
          )
        ) : dateRange ? (
          '기간 지정'
        ) : (
          '전체 기간'
        )}
        <MdExpandMore aria-hidden className="text-lg text-text-muted" />
      </button>
      {current !== null && (
        <button type="button" aria-label="다음 달" onClick={() => step(1)} disabled={current >= last} className={STEP_BTN}>
          <MdChevronRight aria-hidden />
        </button>
      )}

      {isOpen && (
        <MonthPanel
          selected={single}
          oldest={bounds?.year && bounds.month ? { year: bounds.year, month: bounds.month } : null}
          latest={bounds?.latest}
          onSelect={select}
          onClear={
            dateRange
              ? () => {
                  setDateRange(null);
                  setIsOpen(false);
                }
              : undefined
          }
          className="right-0"
        />
      )}
    </div>
  );
}
