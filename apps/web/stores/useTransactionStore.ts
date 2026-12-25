import { create } from 'zustand';
import type { TransactionWithCategory, TransactionSummary, TodaySummary, DateRange, AmountRange } from '@/types';

export type FilterType = 'ALL' | 'INCOME' | 'EXPENSE' | 'SAVINGS';
export type SortOrder = 'recent' | 'oldest' | 'expensive' | 'cheapest';
export type RecurringFilter = 'all' | 'only' | 'none';

interface TransactionState {
  // 데이터
  recentTransactions: TransactionWithCategory[];
  summary: TransactionSummary | null;
  todaySummary: TodaySummary | null;
  oldestTransactionDate: { year: number; month: number } | null;

  // 필터 상태
  filterType: FilterType;
  filterCategories: string[];
  searchKeyword: string;
  sortOrder: SortOrder;
  dateRange: DateRange | null;
  amountRange: AmountRange | null;
  recurringFilter: RecurringFilter;
  isFilterOpen: boolean;

  // 로딩 상태
  isLoadingTransactions: boolean;
  isLoadingSummary: boolean;
  /** 홈의 숫자를 새로 받지 못해 옛 값을 보여 주는 중 */
  isOutdated: boolean;
  isLoadingTodaySummary: boolean;
}

interface TransactionActions {
  // 데이터 설정
  setRecentTransactions: (transactions: TransactionWithCategory[]) => void;
  setSummary: (summary: TransactionSummary | null) => void;
  setTodaySummary: (summary: TodaySummary | null) => void;
  setOldestTransactionDate: (date: { year: number; month: number } | null) => void;
  /** 로그아웃·계정 전환 */
  resetData: () => void;

  // 필터 설정
  setFilterType: (type: FilterType) => void;
  setFilterCategories: (categories: string[] | ((prev: string[]) => string[])) => void;
  setSearchKeyword: (keyword: string) => void;
  setSortOrder: (order: SortOrder) => void;
  setDateRange: (range: DateRange | null) => void;
  setAmountRange: (range: AmountRange | null) => void;
  setRecurringFilter: (filter: RecurringFilter) => void;
  setIsFilterOpen: (isOpen: boolean) => void;
  setFilters: (filters: Partial<Pick<TransactionState, 'filterType' | 'filterCategories' | 'searchKeyword' | 'sortOrder' | 'dateRange' | 'amountRange' | 'recurringFilter'>>) => void;
  resetFilters: () => void;

  // 로딩 상태 설정
  setIsLoadingTransactions: (isLoading: boolean) => void;
  setIsLoadingSummary: (isLoading: boolean) => void;
  setIsOutdated: (isOutdated: boolean) => void;
  setIsLoadingTodaySummary: (isLoading: boolean) => void;
}

type TransactionStore = TransactionState & TransactionActions;

const initialFilterState = {
  filterType: 'ALL' as FilterType,
  filterCategories: [] as string[],
  searchKeyword: '',
  sortOrder: 'recent' as SortOrder,
  dateRange: null,
  amountRange: null,
  recurringFilter: 'all' as RecurringFilter,
  isFilterOpen: false,
};

const initialLoadingState = {
  isLoadingTransactions: true,
  isLoadingSummary: true,
  isLoadingTodaySummary: true,
  isOutdated: false,
};

export const useTransactionStore = create<TransactionStore>((set) => ({
  // 초기 데이터 상태
  recentTransactions: [],
  summary: null,
  todaySummary: null,
  oldestTransactionDate: null,

  // 초기 필터 상태
  ...initialFilterState,

  // 받기 전까지는 '로딩 중' — false로 시작하면 첫 화면이 ₩0이나 빈 목록으로 잠깐 보인다
  ...initialLoadingState,

  // 데이터 설정 액션
  setRecentTransactions: (transactions) => set({ recentTransactions: transactions }),
  setSummary: (summary) => set({ summary }),
  setTodaySummary: (summary) => set({ todaySummary: summary }),
  setOldestTransactionDate: (date) => set({ oldestTransactionDate: date }),
  resetData: () => set({ recentTransactions: [], summary: null, todaySummary: null, oldestTransactionDate: null, ...initialFilterState, ...initialLoadingState }),

  // 필터 설정 액션
  setFilterType: (type) => set({ filterType: type }),
  setFilterCategories: (categories) => set((state) => ({
    filterCategories: typeof categories === 'function' ? categories(state.filterCategories) : categories,
  })),
  setSearchKeyword: (keyword) => set({ searchKeyword: keyword }),
  setSortOrder: (order) => set({ sortOrder: order }),
  setDateRange: (range) => set({ dateRange: range }),
  setAmountRange: (range) => set({ amountRange: range }),
  setRecurringFilter: (filter) => set({ recurringFilter: filter }),
  setIsFilterOpen: (isOpen) => set({ isFilterOpen: isOpen }),

  setFilters: (filters) => set((state) => ({ ...state, ...filters })),

  resetFilters: () => set(initialFilterState),

  // 로딩 상태 설정 액션
  setIsLoadingTransactions: (isLoading) => set({ isLoadingTransactions: isLoading }),
  setIsLoadingSummary: (isLoading) => set({ isLoadingSummary: isLoading }),
  setIsLoadingTodaySummary: (isLoading) => set({ isLoadingTodaySummary: isLoading }),
  setIsOutdated: (isOutdated) => set({ isOutdated }),
}));
