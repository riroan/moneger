'use client';

import { useState } from 'react';
import { MdChevronLeft, MdChevronRight } from 'react-icons/md';

interface MonthPanelProps {
  selected: Date;
  /** 고를 수 있는 가장 이른 달(1~12월). 없으면 제한하지 않는다 */
  oldest?: { year: number; month: number } | null;
  /** month는 0~11 */
  onSelect: (year: number, month: number) => void;
  /** 여는 버튼 기준 자리 */
  className?: string;
}

const YEAR_BTN =
  '-my-1.5 flex h-11 w-11 items-center justify-center text-2xl text-text-secondary transition-colors hover:text-text-primary cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed';

/** 연도를 넘기며 열두 달 중 하나를 고르는 상자. 열 때마다 새로 그려 고른 해에서 시작한다. 이번 달 뒤는 고를 수 없다 */
export default function MonthPanel({ selected, oldest, onSelect, className = '' }: MonthPanelProps) {
  const [year, setYear] = useState(selected.getFullYear());
  const now = new Date();
  const current = now.getFullYear() * 12 + now.getMonth();
  const first = oldest ? oldest.year * 12 + oldest.month - 1 : -Infinity;

  return (
    <div className={`absolute top-full z-50 mt-2 w-[min(320px,calc(100vw-2rem))] select-none rounded-[16px] border border-[var(--border)] bg-bg-card p-4 shadow-2xl ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" aria-label="이전 해" onClick={() => setYear(year - 1)} disabled={oldest != null && year <= oldest.year} className={YEAR_BTN}>
          <MdChevronLeft aria-hidden />
        </button>
        <div className="text-base font-semibold text-text-primary tabular-nums">{year}년</div>
        <button type="button" aria-label="다음 해" onClick={() => setYear(year + 1)} disabled={year >= now.getFullYear()} className={YEAR_BTN}>
          <MdChevronRight aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {Array.from({ length: 12 }, (_, month) => {
          const index = year * 12 + month;
          const isSelected = selected.getFullYear() === year && selected.getMonth() === month;
          return (
            <button
              key={month}
              type="button"
              onClick={() => onSelect(year, month)}
              disabled={index > current || index < first}
              aria-pressed={isSelected}
              className={`min-h-11 cursor-pointer rounded-[10px] text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
                isSelected ? 'bg-accent-blue/20 font-semibold text-accent-blue' : 'text-text-secondary enabled:hover:bg-bg-card-hover'
              }`}
            >
              {month + 1}월
            </button>
          );
        })}
      </div>
    </div>
  );
}
