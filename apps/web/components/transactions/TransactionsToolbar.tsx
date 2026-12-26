'use client';

import { MdClose, MdSearch, MdTune } from 'react-icons/md';
import type { FilterType } from '@/stores';
import { Segmented } from '@/components/common';
import { hideKeyboardOnDrag } from '@/lib/client/hide-keyboard';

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
  /** 필터 시트에서 건 조건의 수 */
  filterCount: number;
  onOpenFilters: () => void;
}

const TYPES: { value: FilterType; label: string }[] = [
  { value: 'ALL', label: '전체' },
  { value: 'EXPENSE', label: '지출' },
  { value: 'INCOME', label: '수입' },
  { value: 'SAVINGS', label: '저축' },
];

/** 내역 화면 위쪽: 검색 · 종류. 나머지 조건은 좁은 화면에선 필터 시트, 넓은 화면에선 바로 아래 펼쳐진 칸(FilterPanel)에서 */
export default function TransactionsToolbar({
  searchKeyword,
  onSearch,
  filterType,
  onFilterType,
  filterCount,
  onOpenFilters,
}: TransactionsToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <MdSearch aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xl text-text-muted" />
          <input
            type="search"
            autoComplete="off"
            value={searchKeyword}
            onChange={(e) => onSearch(e.target.value)}
            onFocus={hideKeyboardOnDrag}
            // 치는 대로 찾는다 — '검색'을 누르면 자판만 내려 결과를 보인다
            enterKeyHint="search"
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
            placeholder="내역 검색"
            aria-label="내역 검색, 내용·카테고리·그룹·금액"
            className="h-11 w-full rounded-[12px] border border-[var(--border)] bg-bg-card pl-10 pr-3 text-base text-text-primary focus:outline-none focus:border-accent-blue"
          />
        </div>
        <button
          type="button"
          onClick={onOpenFilters}
          aria-haspopup="dialog"
          aria-label={filterCount > 0 ? `필터 (${filterCount}개 적용됨)` : '필터'}
          className={`relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border text-xl cursor-pointer lg:hidden ${
            filterCount > 0
              ? 'border-accent-blue bg-accent-blue/20 text-accent-blue'
              : 'border-[var(--border)] bg-bg-card text-text-secondary'
          }`}
        >
          <MdTune aria-hidden />
        </button>
      </div>

      <Segmented label="내역 종류" options={TYPES} value={filterType} onChange={onFilterType} />
    </div>
  );
}

/** 걸린 조건 — 무엇이 걸려 있는지 보이고 하나씩 뺄 수 있다. 데스크톱에서 필터 칸 위에 두면 고를 때마다 칸이 밀려 목록 쪽에 둔다 */
export function ActiveFilters({ filters }: { filters: ActiveFilter[] }) {
  if (filters.length === 0) return null;
  return (
    <ul aria-label="적용된 필터" className="flex flex-wrap gap-2">
      {filters.map((filter) => (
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
  );
}
