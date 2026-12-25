'use client';

import { useEffect, useRef, useState } from 'react';
import { MdChevronLeft, MdChevronRight, MdExpandMore } from 'react-icons/md';
import { MonthPanel } from '@/components/common';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { formatYearMonth } from '@/utils/formatters';
import { seoulTime } from '@moneger/shared';

interface MonthNavProps {
  currentDate: Date;
  onSelect: (year: number, month: number) => void;
  oldestDate?: { year: number; month: number } | null;
  /** 고를 수 있는 마지막 달(기본: 이번 달). month는 1–12 */
  latest?: { year: number; month: number };
  isBooting?: boolean;
  className?: string;
}

/**
 * 홈의 달 옮기기. 좁은 화면은 머리글, 넓은 화면은 제목 줄에 놓인다.
 * 달 목록은 좁은 화면에서 머리글 전체 폭(relative)에 맞춰 오른쪽으로 붙인다 — 버튼 기준이면 화면 밖으로 나간다.
 */
export default function MonthNav({ currentDate, onSelect, oldestDate, latest, isBooting = false, className = '' }: MonthNavProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useEscapeKey(isOpen, () => setIsOpen(false));
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [isOpen]);

  const indexOf = (year: number, month: number) => year * 12 + month;
  const now = seoulTime();
  const current = indexOf(currentDate.getFullYear(), currentDate.getMonth());
  const isLast = current >= (latest ? indexOf(latest.year, latest.month - 1) : indexOf(now.getFullYear(), now.getMonth()));
  const isFirst = !!oldestDate && current <= indexOf(oldestDate.year, oldestDate.month - 1);
  const move = (by: number) => onSelect(Math.floor((current + by) / 12), (current + by) % 12);

  return (
    <div ref={boxRef} className={`flex select-none items-center rounded-[12px] border border-[var(--border)] bg-bg-card max-sm:min-w-0 sm:relative ${className}`}>
      <button aria-label="이전 달"
        onClick={() => move(-1)}
        disabled={isBooting || isFirst}
        className="inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <MdChevronLeft aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isBooting}
        aria-expanded={isOpen}
        className="inline-flex h-11 items-center justify-center gap-0.5 whitespace-nowrap text-base font-semibold sm:min-w-[120px] cursor-pointer"
      >
        {isBooting ? <span className="invisible">0000년 12월</span> : formatYearMonth(currentDate)}
        <MdExpandMore aria-hidden className="text-lg text-text-muted" />
      </button>
      <button aria-label="다음 달"
        onClick={() => move(1)}
        disabled={isBooting || isLast}
        className="inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
      >
        <MdChevronRight aria-hidden />
      </button>
      {isOpen && (
        <MonthPanel
          selected={currentDate}
          oldest={oldestDate}
          latest={latest}
          onSelect={(year, month) => {
            onSelect(year, month);
            setIsOpen(false);
          }}
          className="right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 lg:left-auto lg:right-0 lg:translate-x-0"
        />
      )}
    </div>
  );
}
