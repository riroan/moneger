'use client';

import { useRef, useEffect, useMemo, useState } from 'react';
import { useAuthStore, useTransactionStore, useCategoryStore, useModalStore } from '@/stores';
import { useTransactions } from '@/hooks/useTransactions';
import FilterPanel from '@/components/transactions/FilterPanel';
import TransactionsToolbar, { type ActiveFilter } from '@/components/transactions/TransactionsToolbar';
import TransactionList from '@/components/transactions/TransactionList';
import { MdReceipt } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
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
  const hasFilter =
    searchKeyword !== '' || filterType !== 'ALL' || filterCategories.length > 0 || amountRange !== null || dateRange !== null || recurringFilter !== 'all';
  const monthText = (year: number, month: number) => `${year}.${month + 1}`;
  const activeFilters: ActiveFilter[] = [
    ...(dateRange
      ? [{
          key: 'date',
          label:
            dateRange.startYear === dateRange.endYear && dateRange.startMonth === dateRange.endMonth
              ? `${dateRange.startYear}년 ${dateRange.startMonth + 1}월`
              : `${monthText(dateRange.startYear, dateRange.startMonth)}~${monthText(dateRange.endYear, dateRange.endMonth)}`,
          onRemove: () => setDateRange(null),
        }]
      : []),
    ...filterCategories.map((id) => ({
      key: id,
      label: categories.find((c) => c.id === id)?.name ?? '카테고리',
      onRemove: () => setFilterCategories(filterCategories.filter((c) => c !== id)),
    })),
    ...(amountRange ? [{ key: 'amount', label: '금액 범위', onRemove: () => setAmountRange(null) }] : []),
    ...(recurringFilter !== 'all'
      ? [{ key: 'recurring', label: recurringFilter === 'only' ? '고정비만' : '고정비 제외', onRemove: () => setRecurringFilter('all') }]
      : []),
    ...(sortOrder !== 'recent'
      ? [{
          key: 'sort',
          label: { recent: '최근 순', oldest: '오래된 순', expensive: '금액 높은 순', cheapest: '금액 낮은 순' }[sortOrder],
          onRemove: () => setSortOrder('recent'),
        }]
      : []),
  ];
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
      <TransactionsToolbar
        searchKeyword={searchKeyword}
        onSearch={setSearchKeyword}
        filterType={filterType}
        onFilterType={(type) => {
          setFilterType(type);
          // 종류를 바꾸면 반대편 카테고리 조건은 결과가 늘 0건이다
          if (type !== 'ALL') setFilterCategories(filterCategories.filter((id) => categories.find((c) => c.id === id)?.type === type));
        }}
        activeFilters={activeFilters}
        onOpenFilters={() => setIsFilterOpen(true)}
      />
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
        resultCount={totalCount}
      />

      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
        <div className="mb-2 flex items-baseline justify-between gap-3 sm:mb-4">
          <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
            <MdReceipt aria-hidden className="hidden sm:block text-xl text-accent-purple" />
            <span className="sm:hidden">합계</span>
            <span className="hidden sm:inline">전체 내역</span>
            {totalCount > 0 && (
              <span className="text-sm text-text-muted font-normal">{totalCount.toLocaleString()}건</span>
            )}
          </h2>
          <span className="whitespace-nowrap text-lg font-bold tabular-nums sm:hidden">
            {formatSignedCurrency(allTransactionsSummary.balance)}
          </span>
        </div>


        {/* 합계 — 모바일은 상자 없이 '라벨 왼쪽 · 금액 오른쪽' 한 줄씩(전에는 상자 넷이 첫 화면의 1/4을 썼다) */}
        <dl
          className="grid grid-cols-1 gap-y-1.5 sm:grid-cols-4 sm:gap-3"
        >
          {[
            { label: '수입', text: formatSignedCurrency(allTransactionsSummary.totalIncome), tone: 'text-accent-mint' },
            { label: '지출', text: formatSignedCurrency(-allTransactionsSummary.totalExpense), tone: 'text-accent-coral' },
            { label: '저축', text: formatCurrency(allTransactionsSummary.totalSavings), tone: 'text-accent-blue' },
            { label: '합계', text: formatSignedCurrency(allTransactionsSummary.balance), tone: 'text-text-primary' },
          ].map((item) => (
            <div
              key={item.label}
              // 모바일의 합계는 제목 줄에 있다
              className={`${item.label === '합계' ? 'hidden' : 'flex'} items-baseline justify-between gap-2 sm:block sm:rounded-[12px] sm:border sm:border-[var(--border)] sm:bg-bg-secondary sm:p-3 sm:text-right`}
            >
              <dt className="text-xs text-text-muted sm:mb-1">{item.label}</dt>
              <dd className={`text-sm sm:text-base font-semibold tabular-nums whitespace-nowrap ${item.tone}`}>{item.text}</dd>
            </div>
          ))}
        </dl>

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
