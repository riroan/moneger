'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore, useTransactionStore, type FilterType } from '@/stores';

/** 화면에서 본 숫자의 내역으로. 달은 1–12, endMonth를 주면 그 달까지 */
export function useViewTransactions() {
  const router = useRouter();
  const setFilters = useTransactionStore((state) => state.setFilters);

  return useCallback(
    (filterType: FilterType, filterCategories: string[], { year, month, endMonth = month }: { year: number; month: number; endMonth?: number }) => {
      setFilters({
        filterType,
        filterCategories,
        sortOrder: 'recent',
        searchKeyword: '',
        // 앞서 걸어 둔 조건이 남으면 누른 숫자와 목록이 어긋난다
        amountRange: null,
        recurringFilter: 'all',
        dateRange: {
          startYear: year,
          startMonth: month - 1,
          endYear: year,
          endMonth: endMonth - 1,
        },
      });
      router.push('/transactions');
    },
    [setFilters, router]
  );
}

export function useFilterHandlers() {
  const router = useRouter();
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

  const handleSavingsClick = useCallback(() => {
    router.push('/savings');
  }, [router]);

  return {
    handleCategoryClick,
    handleIncomeClick,
    handleExpenseClick,
    handleBalanceClick,
    handleSavingsClick,
  };
}
