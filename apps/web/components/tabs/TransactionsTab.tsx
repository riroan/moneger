'use client';

import { useRef, useEffect, useMemo, useState } from 'react';
import { useAppStore, useAuthStore, useTransactionStore, useCategoryStore, useModalStore } from '@/stores';
import { useTransactions } from '@/hooks/useTransactions';
import FilterPanel from '@/components/transactions/FilterPanel';
import TransactionsToolbar, { ActiveFilters, type ActiveFilter } from '@/components/transactions/TransactionsToolbar';
import TransactionList from '@/components/transactions/TransactionList';
import { CARD, EmptyState, LoadError, PageColumns, QuietButton, Skeleton, StatRows } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import type { Category, TransactionWithCategory } from '@/types';

const NO_CATEGORIES: Category[] = [];

interface TransactionsTabProps {
  onTransactionClick: (tx: TransactionWithCategory) => void;
}

/** '₩10,000 ~ ₩50,000', '₩10,000 이상'. 아직 적지 않았으면 이름만 */
function amountRangeLabel({ minAmount, maxAmount }: { minAmount: number | null; maxAmount: number | null }): string {
  if (minAmount !== null && maxAmount !== null) return `${formatCurrency(minAmount)} ~ ${formatCurrency(maxAmount)}`;
  if (minAmount !== null) return `${formatCurrency(minAmount)} 이상`;
  return maxAmount !== null ? `${formatCurrency(maxAmount)} 이하` : '금액 범위';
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
  const openTransactionModal = useModalStore((state) => state.openTransactionModal);
  const transactionsEndRef = useRef<HTMLDivElement>(null);

  const {
    transactions: allTransactions,
    totals: serverTotals,
    isLoading: isLoadingAllTransactions,
    hasMore: hasMoreTransactions,
    loadMore: loadMoreTransactions,
    refresh: refreshAllTransactions,
    isStale,
    error,
  } = useTransactions({
    userId,
    filterType,
    filterCategories,
    searchKeyword,
    sortOrder,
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
      // 바닥에 닿기 전에 미리 받아 두면 스크롤이 끊기지 않는다
      { rootMargin: '800px 0px' }
    );

    observer.observe(transactionsEndRef.current);
    return () => observer.disconnect();
  }, [hasMoreTransactions, isLoadingAllTransactions, loadMoreTransactions]);

  // 거래 변경 시 자동 갱신
  const refreshRef = useRef(refreshAllTransactions);
  const seenVersionRef = useRef(transactionVersion);
  useEffect(() => {
    refreshRef.current = refreshAllTransactions;
  });
  useEffect(() => {
    if (seenVersionRef.current === transactionVersion) return;
    seenVersionRef.current = transactionVersion;
    refreshRef.current();
  }, [transactionVersion]);

  // 홈을 거치지 않고 바로 들어왔을 때: 필터가 쓸 카테고리와 기간 시작점
  const fetchCategories = useCategoryStore((state) => state.fetchCategories);
  const { data: oldest } = useApi<{ year: number | null; month: number | null }>(
    userId && !oldestTransactionDate ? '/api/transactions/oldest-date' : null
  );
  const oldestDate =
    oldestTransactionDate ?? (oldest?.year && oldest.month ? { year: oldest.year, month: oldest.month } : null);
  useEffect(() => {
    if (userId && categories.length === 0) void fetchCategories(userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어올 때 한 번
  }, [userId]);

  // 지운 카테고리로 적은 내역도 골라 볼 수 있게. 모바일은 필터를 열거나 이미 걸려 있을 때만 받는다
  const isMobile = useAppStore((state) => state.isMobile);
  const hasUnlisted = filterCategories.some((id) => id !== UNCATEGORIZED_ID && !categories.some((c) => c.id === id));
  const { data: deletedCategories = NO_CATEGORIES } = useApi<Category[]>(
    userId && (!isMobile || isFilterOpen || hasUnlisted) ? '/api/categories?deleted=true' : null
  );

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
  // 합계와 같은 숫자를 되풀이하거나 ₩0만 말하는 줄은 뺀다 — 두 가지 이상 섞여 있을 때만 나눠 보여 준다
  const breakdown = [
    { label: '수입', amount: allTransactionsSummary.totalIncome, value: formatSignedCurrency(allTransactionsSummary.totalIncome), tone: 'text-accent-mint', dot: 'bg-accent-mint' },
    { label: '지출', amount: allTransactionsSummary.totalExpense, value: formatSignedCurrency(-allTransactionsSummary.totalExpense), tone: 'text-accent-coral', dot: 'bg-accent-coral' },
    { label: '저축', amount: allTransactionsSummary.totalSavings, value: formatCurrency(allTransactionsSummary.totalSavings), tone: 'text-accent-blue', dot: 'bg-accent-blue' },
  ].filter((item) => item.amount !== 0);
  // 한 가지뿐이면 그 값 그대로 — 저축만 모아 보면 홈과 날짜 머리글은 부호가 없는데 합계만 마이너스였다
  const total = breakdown.length === 1 ? breakdown[0].value : formatSignedCurrency(allTransactionsSummary.balance);
  /** 목록이 한 번도 오지 않았다 — ₩0이라고 말하지 않는다 */
  const isFirstLoad = isLoadingAllTransactions && allTransactions.length === 0 && serverTotals === null;
  const totalCount = serverTotals?.count ?? allTransactions.length;
  const hasCondition =
    filterType !== 'ALL' || filterCategories.length > 0 || amountRange !== null || dateRange !== null || recurringFilter !== 'all';
  const hasFilter = searchKeyword !== '' || hasCondition;
  const monthText = (year: number, month: number) => `${year}.${month + 1}`;
  const categoryLabel = (id: string) =>
    id === UNCATEGORIZED_ID
      ? '미분류'
      : categories.find((c) => c.id === id)?.name ??
        deletedCategories.find((c) => c.id === id)?.name ??
        allTransactions.find((tx) => tx.categoryId === id)?.category?.name ??
        '카테고리';
  const activeFilters: ActiveFilter[] = [
    // 한 달만 볼 때는 머리글의 달 고르기가 이미 말해 준다
    ...(dateRange && (dateRange.startYear !== dateRange.endYear || dateRange.startMonth !== dateRange.endMonth)
      ? [{
          key: 'date',
          label: `${monthText(dateRange.startYear, dateRange.startMonth)}~${monthText(dateRange.endYear, dateRange.endMonth)}`,
          onRemove: () => setDateRange(null),
        }]
      : []),
    ...filterCategories.map((id) => ({
      key: id,
      label: categoryLabel(id),
      onRemove: () => setFilterCategories(filterCategories.filter((c) => c !== id)),
    })),
    ...(amountRange ? [{ key: 'amount', label: amountRangeLabel(amountRange), onRemove: () => setAmountRange(null) }] : []),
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
  /** 검색어는 두고 나머지 조건만 푼다 */
  const resetConditions = () => {
    setFilterType('ALL');
    setFilterCategories([]);
    setDateRange(null);
    setAmountRange(null);
    setRecurringFilter('all');
    setFilterResetKey((k) => k + 1);
  };
  const resetFilters = () => {
    resetConditions();
    setSearchKeyword('');
  };

  // 아무것도 안 나왔을 때: 왜 없는지와 다음에 누를 것. 달을 고른 채 찾다가 없으면 검색어까지 지우지 않고 넓혀 찾는다
  const keyword = searchKeyword.trim();
  const isOnlyDate = dateRange !== null && filterType === 'ALL' && filterCategories.length === 0 && amountRange === null && recurringFilter === 'all';
  const empty = keyword && !hasCondition
    ? { message: `'${keyword}'에 맞는 내역이 없습니다`, action: { label: '검색어 지우기', onClick: () => setSearchKeyword('') } }
    : keyword && isOnlyDate
      ? { message: `고른 기간에는 '${keyword}'에 맞는 내역이 없습니다`, action: { label: '전체 기간에서 찾기', onClick: resetConditions } }
      : keyword
        ? { message: `'${keyword}'에 맞고 다른 조건에도 맞는 내역이 없습니다`, action: { label: '검색어만으로 찾기', onClick: resetConditions } }
        : hasFilter
          ? { message: '조건에 맞는 내역이 없습니다', action: { label: '필터 초기화', onClick: resetFilters } }
          : { message: '수입과 지출을 적으면 날짜별로 모아 보여줍니다', action: { label: '내역 추가', onClick: openTransactionModal } };

  // 기록이 하나도 없으면 거를 것도 더할 것도 없다 — ₩0 합계와 필터 대신 시작하는 방법 하나
  // (검색어를 지우는 순간의 빈 목록과 헷갈리지 않게 '가장 오래된 기록'이 없는지로 가린다)
  const hasNoRecords = oldest?.year === null && !oldestTransactionDate && !isLoadingAllTransactions && !error;
  if (hasNoRecords && !hasFilter && allTransactions.length === 0) {
    return (
      <section className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
        <EmptyState title="첫 내역을 기록해보세요" action={{ label: '내역 추가', onClick: openTransactionModal }}>
          수입과 지출을 적으면 날짜별로 모아 보여줍니다
        </EmptyState>
      </section>
    );
  }

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={
          <>
            <TransactionsToolbar
              searchKeyword={searchKeyword}
              onSearch={setSearchKeyword}
              filterType={filterType}
              onFilterType={(type) => {
                setFilterType(type);
                // 종류를 바꾸면 반대편 카테고리 조건은 결과가 늘 0건이다
                if (type !== 'ALL') setFilterCategories(filterCategories.filter((id) => id === UNCATEGORIZED_ID || [...categories, ...deletedCategories].find((c) => c.id === id)?.type === type));
              }}
              filterCount={activeFilters.length}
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
              deletedCategories={deletedCategories}
              categoryLabel={categoryLabel}
              isFilterOpen={isFilterOpen}
              setIsFilterOpen={setIsFilterOpen}
              dateRange={dateRange}
              setDateRange={setDateRange}
              oldestDate={oldestDate}
              amountRange={amountRange}
              setAmountRange={setAmountRange}
              recurringFilter={recurringFilter}
              setRecurringFilter={setRecurringFilter}
              resultCount={totalCount}
            />
          </>
        }
      >
        <ActiveFilters filters={activeFilters} />
        <div data-print-split className={CARD}>
          {/* 찾은 것이 없으면 ₩0 합계는 알려 주는 게 없다 */}
          {(isFirstLoad || totalCount > 0) && <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
            <h2 className="text-base font-semibold lg:text-lg">
              합계
              {totalCount > 0 && <>{'\u00a0'}<span className="ml-0.5 text-sm font-normal text-text-muted">{totalCount.toLocaleString()}건</span></>}
            </h2>
            <span className="ml-auto whitespace-nowrap text-lg font-bold tabular-nums lg:text-xl">
              {isFirstLoad ? <Skeleton className="h-6 w-28 lg:h-7" /> : total}
            </span>
          </div>

          {/* 기록 전체를 볼 때의 몇 년 치 수입·지출은 쓸 데가 없다 — 그 자리에 내역이 더 보이게 */}
          {hasFilter && breakdown.length > 1 && <StatRows isCompact items={breakdown} />}
          {isFirstLoad && hasFilter && filterType === 'ALL' && (
            <div aria-hidden>
              {['수입', '지출', '저축'].map((label) => (
                <div key={label} className="flex h-7 items-center justify-between">
                  <Skeleton className="h-3 w-8" />
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          )}

          {/* Divider */}
          <div className={`border-t border-[var(--border)] ${hasFilter && (isFirstLoad || breakdown.length > 1) ? 'my-4' : 'mb-4 mt-3'}`} />
          </>}

          {error && allTransactions.length === 0 ? (
            <LoadError inCard message={error} onRetry={refreshAllTransactions} />
          ) : (
          <div className={isStale && allTransactions.length > 0 ? 'opacity-50 transition-opacity' : undefined} aria-busy={isStale}>
          <TransactionList
            ref={transactionsEndRef}
            transactions={allTransactions}
            isLoading={isLoadingAllTransactions}
            hasMore={hasMoreTransactions}
            emptyMessage={empty.message}
            emptyAction={empty.action}
            onTransactionClick={onTransactionClick}
            // 날짜순일 때만 날짜별로 묶는다(금액순이면 날짜가 섞여 머리글이 의미 없음)
            showDateHeaders={sortOrder === 'recent' || sortOrder === 'oldest'}
          />
          </div>
          )}
          {error && allTransactions.length > 0 && (
            <div role="alert" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm text-text-muted">
              {error}
              <QuietButton onClick={refreshAllTransactions}>다시 시도</QuietButton>
            </div>
          )}
        </div>
      </PageColumns>
    </div>
  );
}
