'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore, useTransactionStore, type FilterType, type SortOrder } from '@/stores';

/** 달은 1–12, endMonth를 주면 그 달까지 */
interface Months {
  year: number;
  month: number;
  endMonth?: number;
}

const conditionsNow = () => {
  const { filterType, filterCategories, sortOrder, searchKeyword, amountRange, recurringFilter, dateRange } = useTransactionStore.getState();
  return { filterType, filterCategories, sortOrder, searchKeyword, amountRange, recurringFilter, dateRange };
};

/** 마지막으로 숫자를 눌러 걸린 조건 */
let fromNumber: ReturnType<typeof conditionsNow> | null = null;

/** 내역 화면을 화면에서 본 숫자의 조건으로 맞춘다. 앞서 걸어 둔 조건이 남으면 누른 숫자와 목록이 어긋난다 */
export function filterTransactions(filterType: FilterType, filterCategories: string[], { year, month, endMonth = month }: Months, sortOrder: SortOrder = 'recent') {
  fromNumber = {
    filterType,
    filterCategories,
    sortOrder,
    searchKeyword: '',
    amountRange: null,
    recurringFilter: 'all',
    dateRange: { startYear: year, startMonth: month - 1, endYear: year, endMonth: endMonth - 1 },
  };
  useTransactionStore.getState().setFilters(fromNumber);
}

/**
 * 메뉴에서 화면을 고를 때. '내역'이면, 숫자를 눌러 걸린 조건은 그 숫자를 보려던 것이라 푼다 —
 * 며칠 뒤 탭을 눌렀는데 '11월 지출, 금액 높은 순'이 나왔다. 직접 걸었거나 고친 조건은 남긴다.
 */
export function enterByMenu(href: string) {
  if (href !== '/transactions') return;
  const now = conditionsNow();
  if (fromNumber && (Object.keys(now) as (keyof typeof now)[]).every((key) => now[key] === fromNumber![key])) {
    useTransactionStore.getState().resetFilters();
  }
  fromNumber = null;
}

/** 화면에서 본 숫자의 내역으로 */
export function useViewTransactions() {
  const router = useRouter();

  return useCallback(
    (...condition: Parameters<typeof filterTransactions>) => {
      filterTransactions(...condition);
      router.push('/transactions');
    },
    [router]
  );
}

export function useFilterHandlers() {
  const currentDate = useAppStore((state) => state.currentDate);
  const viewTransactions = useViewTransactions();

  const navigateWithFilter = useCallback(
    (filterType: FilterType, filterCategories: string[] = []) =>
      viewTransactions(filterType, filterCategories, { year: currentDate.getFullYear(), month: currentDate.getMonth() + 1 }),
    [currentDate, viewTransactions]
  );

  const handleCategoryClick = useCallback(
    (categoryId: string) => navigateWithFilter('EXPENSE', [categoryId]),
    [navigateWithFilter]
  );

  const handleIncomeClick = useCallback(
    () => navigateWithFilter('INCOME'),
    [navigateWithFilter]
  );

  const handleExpenseClick = useCallback(
    () => navigateWithFilter('EXPENSE'),
    [navigateWithFilter]
  );

  const handleBalanceClick = useCallback(
    () => navigateWithFilter('ALL'),
    [navigateWithFilter]
  );

  const handleSavingsClick = useCallback(
    () => navigateWithFilter('SAVINGS'),
    [navigateWithFilter]
  );

  return {
    handleCategoryClick,
    handleIncomeClick,
    handleExpenseClick,
    handleBalanceClick,
    handleSavingsClick,
  };
}
