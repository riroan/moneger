'use client';

import { useRef, useEffect, useMemo, useState } from 'react';
import { useAuthStore, useTransactionStore, useCategoryStore, useModalStore } from '@/stores';
import { useTransactions } from '@/hooks/useTransactions';
import FilterPanel from '@/components/transactions/FilterPanel';
import TransactionList from '@/components/transactions/TransactionList';
import { MdReceipt } from 'react-icons/md';
import { formatSignedCurrency } from '@moneger/shared';
import type { TransactionWithCategory } from '@/types';

interface TransactionsTabProps {
  onTransactionClick: (tx: TransactionWithCategory) => void;
}

export default function TransactionsTab({ onTransactionClick }: TransactionsTabProps) {
  const userId = useAuthStore((state) => state.userId);
  const categories = useCategoryStore((state) => state.categories);
  const {
    filterType,
    setFilterType,
    filterCategories,
    setFilterCategories,
    searchKeyword,
    setSearchKeyword,
    sortOrder,
    setSortOrder,
    isFilterOpen,
    setIsFilterOpen,
    dateRange,
    setDateRange,
    amountRange,
    setAmountRange,
    recurringFilter,
    setRecurringFilter,
    oldestTransactionDate,
  } = useTransactionStore();

  const transactionVersion = useModalStore((state) => state.transactionVersion);
  const transactionsEndRef = useRef<HTMLDivElement>(null);

  const {
    transactions: allTransactions,
    totals: serverTotals,
    isLoading: isLoadingAllTransactions,
    hasMore: hasMoreTransactions,
    loadMore: loadMoreTransactions,
    refresh: refreshAllTransactions,
  } = useTransactions({
    userId,
    filterType,
    filterCategories,
    searchKeyword,
    sortOrder,
    activeTab: 'transactions',
    dateRange,
    amountRange,
    recurringFilter,
  });

  // Infinite scroll
  useEffect(() => {
    if (!transactionsEndRef.current || !hasMoreTransactions) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMoreTransactions && !isLoadingAllTransactions) {
          loadMoreTransactions();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(transactionsEndRef.current);
    return () => observer.disconnect();
  }, [hasMoreTransactions, isLoadingAllTransactions, loadMoreTransactions]);

  // 거래 변경 시 자동 갱신
  useEffect(() => {
    if (transactionVersion > 0) {
      refreshAllTransactions();
    }
  }, [transactionVersion, refreshAllTransactions]);

  // 요약: 서버가 준 필터 전체 합계(불러온 20건만 더하면 스크롤할수록 숫자가 바뀐다). 없으면 불러온 목록으로
  const loadedSummary = useMemo(() => {
    const income = allTransactions
      .filter((tx) => tx.type === 'INCOME')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const savings = allTransactions
      .filter((tx) => tx.savingsGoalId)
      .reduce((sum, tx) => sum + tx.amount, 0);

    const expense = allTransactions
      .filter((tx) => tx.type === 'EXPENSE' && !tx.savingsGoalId)
      .reduce((sum, tx) => sum + tx.amount, 0);

    return {
      totalIncome: income,
      totalExpense: expense,
      totalSavings: savings,
      balance: income - expense - savings,
    };
  }, [allTransactions]);
  const allTransactionsSummary = serverTotals ?? loadedSummary;
  const totalCount = serverTotals?.count ?? allTransactions.length;
  // 100억 이상이면 좁은 화면 2열에 안 들어가 숫자 중간에서 줄이 바뀐다 → 한 줄에 하나씩
  const hasLongAmount = [
    allTransactionsSummary.totalIncome,
    allTransactionsSummary.totalExpense,
    allTransactionsSummary.balance,
  ].some((v) => Math.abs(v) >= 10_000_000_000);
  const hasFilter =
    searchKeyword !== '' || filterType !== 'ALL' || filterCategories.length > 0 || amountRange !== null || dateRange !== null || recurringFilter !== 'all';
  // 필터 패널 안의 체크·입력 상태까지 비우도록 새로 마운트한다
  const [filterResetKey, setFilterResetKey] = useState(0);
  const resetFilters = () => {
    setFilterType('ALL');
    setFilterCategories([]);
    setSearchKeyword('');
    setDateRange(null);
    setAmountRange(null);
    setRecurringFilter('all');
    setFilterResetKey((k) => k + 1);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] animate-[fadeIn_0.5s_ease-out] gap-4">
      <FilterPanel
        key={filterResetKey}
        filterType={filterType}
        setFilterType={setFilterType}
        filterCategories={filterCategories}
        setFilterCategories={setFilterCategories}
        searchKeyword={searchKeyword}
        setSearchKeyword={setSearchKeyword}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        categories={categories}
        isFilterOpen={isFilterOpen}
        setIsFilterOpen={setIsFilterOpen}
        dateRange={dateRange}
        setDateRange={setDateRange}
        oldestDate={oldestTransactionDate}
        amountRange={amountRange}
        setAmountRange={setAmountRange}
        recurringFilter={recurringFilter}
        setRecurringFilter={setRecurringFilter}
      />

      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
        <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2 mb-4">
          <MdReceipt className="text-lg sm:text-xl text-accent-purple" /> 전체 내역
          {totalCount > 0 && (
            <span className="text-sm text-text-muted font-normal">({totalCount.toLocaleString()}건)</span>
          )}
        </h2>

        {/* Summary Cards */}
        <div className={`grid ${hasLongAmount ? 'grid-cols-1 min-[400px]:grid-cols-2' : 'grid-cols-2'} sm:grid-cols-4 gap-2 sm:gap-3`}>
          <div
            className="bg-bg-secondary rounded-[12px] border border-[var(--border)] text-right p-3"
          >
            <p className="text-xs text-text-muted mb-1">
              수입
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums whitespace-nowrap text-accent-mint">
              {formatSignedCurrency(allTransactionsSummary.totalIncome)}
            </p>
          </div>
          <div
            className="bg-bg-secondary rounded-[12px] border border-[var(--border)] text-right p-3"
          >
            <p className="text-xs text-text-muted mb-1">
              지출
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums whitespace-nowrap text-accent-coral">
              {formatSignedCurrency(-allTransactionsSummary.totalExpense)}
            </p>
          </div>
          <div
            className="bg-bg-secondary rounded-[12px] border border-[var(--border)] text-right p-3"
          >
            <p className="text-xs text-text-muted mb-1">
              저축
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums whitespace-nowrap text-accent-blue">
              ₩{allTransactionsSummary.totalSavings.toLocaleString()}
            </p>
          </div>
          <div
            className="bg-bg-secondary rounded-[12px] border border-[var(--border)] text-right p-3"
          >
            <p className="text-xs text-text-muted mb-1">
              합계
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums whitespace-nowrap text-accent-purple">
              {formatSignedCurrency(allTransactionsSummary.balance)}
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-[var(--border)] my-4" />

        <TransactionList
          ref={transactionsEndRef}
          transactions={allTransactions}
          isLoading={isLoadingAllTransactions}
          hasMore={hasMoreTransactions}
          emptyMessage={hasFilter ? '검색 결과가 없습니다' : '거래 내역이 없습니다'}
          onTransactionClick={onTransactionClick}
          // 날짜순일 때만 날짜별로 묶는다(금액순이면 날짜가 섞여 머리글이 의미 없음)
          showDateHeaders={sortOrder === 'recent' || sortOrder === 'oldest'}
        />
        {hasFilter && totalCount === 0 && !isLoadingAllTransactions && (
          <div className="flex justify-center pb-4">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-11 rounded-[10px] bg-bg-secondary px-4 text-sm font-medium text-text-secondary hover:bg-bg-card-hover transition-colors cursor-pointer"
            >
              필터 초기화
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
