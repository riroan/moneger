'use client';

import { MdClose, MdSearch, MdTune } from 'react-icons/md';
import type { FilterType } from '@/stores';

export interface ActiveFilter {
  key: string;
  label: string;
  onRemove: () => void;
}

interface TransactionsToolbarProps {
  searchKeyword: string;
  onSearch: (value: string) => void;
  filterType: FilterType;
  onFilterType: (value: FilterType) => void;
  /** 필터 시트에서 건 조건들 — 무엇이 걸려 있는지 보이고 하나씩 뺄 수 있다 */
  activeFilters: ActiveFilter[];
  onOpenFilters: () => void;
}

const TYPES: { value: FilterType; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'EXPENSE', label: '지출' },
  { value: 'INCOME', label: '수입' },
  { value: 'SAVINGS', label: '저축' },
];

/** 모바일 내역 화면 위쪽: 검색 · 종류 · 걸려 있는 조건. 자주 쓰는 것은 바로, 나머지는 필터 시트에서 */
export default function TransactionsToolbar({
  searchKeyword,
  onSearch,
  filterType,
  onFilterType,
  activeFilters,
  onOpenFilters,
}: TransactionsToolbarProps) {
  return (
    <div className="flex flex-col gap-3 lg:hidden">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <MdSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-text-muted" />
          <input
            type="search"
            value={searchKeyword}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="내역 검색"
            aria-label="내역 검색"
            className="h-11 w-full rounded-[12px] border border-[var(--border)] bg-bg-card pl-10 pr-3 text-base text-text-primary focus:outline-none focus:border-accent-blue"
          />
        </div>
        <button
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          aria-label={activeFilters.length > 0 ? `필터 (${activeFilters.length}개 적용됨)` : '필터'}
          className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border text-xl cursor-pointer ${
            activeFilters.length > 0
              ? 'border-accent-blue bg-accent-blue/20 text-accent-blue'
              : 'border-[var(--border)] bg-bg-card text-text-secondary'
          }`}
        >
          <MdTune aria-hidden />
        </button>
      </div>

      <div role="group" aria-label="거래 종류" className="grid grid-cols-4 gap-1 rounded-[12px] border border-[var(--border)] bg-bg-card p-1">
        {TYPES.map((type) => (
          <button
            key={type.value}
            type="button"
            aria-pressed={filterType === type.value}
            onClick={() => onFilterType(type.value)}
            className={`min-h-10 rounded-[8px] text-sm font-medium transition-colors cursor-pointer ${
              filterType === type.value ? 'bg-accent-blue/20 text-accent-blue' : 'text-text-secondary'
            }`}
          >
            {type.label}
          </button>
        ))}
      </div>

      {activeFilters.length > 0 && (
        <ul aria-label="적용된 필터" className="flex flex-wrap gap-2">
          {activeFilters.map((filter) => (
            <li key={filter.key}>
              <button
                type="button"
                onClick={filter.onRemove}
                aria-label={`${filter.label} 조건 빼기`}
                className="tap-target inline-flex min-h-8 items-center gap-1 rounded-full bg-accent-blue/20 pl-3 pr-2 text-sm font-medium text-accent-blue cursor-pointer"
              >
                {filter.label}
                <MdClose aria-hidden className="text-base" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
