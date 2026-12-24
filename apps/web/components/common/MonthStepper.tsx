'use client';

import { startTransition, useOptimistic } from 'react';
import { MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { currentMonthKey } from '@/lib/client/asset-report-url';
import { fullMonthLabel, moveMonth } from '@/lib/utils/month-key';

/** 달 넘기기('YYYY-MM'). 달 이름을 먼저 바꾸고 내용은 뒤이어 그린다 */
export default function MonthStepper({ month, onChange }: { month: string; onChange: (next: (month: string) => string) => void }) {
  const [shown, setShown] = useOptimistic(month);
  const move = (delta: number) =>
    startTransition(() => {
      setShown((value) => moveMonth(value, delta));
      onChange((value) => moveMonth(value, delta));
    });

  return (
    <div className="flex flex-1 items-center justify-between bg-bg-card border border-[var(--border)] rounded-xl relative select-none h-11 px-3 gap-1 sm:flex-none sm:justify-start sm:gap-2">
      <button
        className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="이전 달"
        onClick={() => move(-1)}
      >
        <MdChevronLeft aria-hidden className="text-2xl" />
      </button>
      <span className="min-w-[76px] whitespace-nowrap sm:min-w-[120px] text-center text-sm font-semibold text-text-secondary sm:text-base">
        {fullMonthLabel(shown)}
      </span>
      <button
        className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="다음 달"
        disabled={shown >= currentMonthKey()}
        onClick={() => move(1)}
      >
        <MdChevronRight aria-hidden className="text-2xl" />
      </button>
    </div>
  );
}
