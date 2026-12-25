'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore, useTransactionStore, type FilterType } from '@/stores';

/** 달은 1–12, endMonth를 주면 그 달까지 */
interface Months {
  year: number;
  month: number;
  endMonth?: number;
}

/** 내역 화면을 화면에서 본 숫자의 조건으로 맞춘다. 앞서 걸어 둔 조건이 남으면 누른 숫자와 목록이 어긋난다 */
export function filterTransactions(filterType: FilterType, filterCategories: string[], { year, month, endMonth = month }: Months) {
  useTransactionStore.getState().setFilters({
    filterType,
    filterCategories,
    sortOrder: 'recent',
    searchKeyword: '',
    amountRange: null,
    recurringFilter: 'all',
    dateRange: { startYear: year, startMonth: month - 1, endYear: year, endMonth: endMonth - 1 },
  });
}

/** 화면에서 본 숫자의 내역으로 */
export function useViewTransactions() {
  const router = useRouter();

  return useCallback(
    (filterType: FilterType, filterCategories: string[], months: Months) => {
      filterTransactions(filterType, filterCategories, months);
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
