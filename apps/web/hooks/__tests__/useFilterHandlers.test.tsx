import { renderHook, act } from '@testing-library/react';
import { enterByMenu, filterTransactions, useFilterHandlers } from '../useFilterHandlers';
import { useTransactionStore } from '@/stores';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

it('홈에서 누르면 앞서 걸어 둔 금액 범위·고정비 조건이 남지 않는다', () => {
  useTransactionStore.getState().setFilters({
    searchKeyword: '커피',
    amountRange: { minAmount: 1000, maxAmount: 2000 },
    recurringFilter: 'only',
  });
  const { result } = renderHook(() => useFilterHandlers());
  act(() => result.current.handleCategoryClick('c1'));

  const { filterType, filterCategories, searchKeyword, amountRange, recurringFilter } = useTransactionStore.getState();
  expect({ filterType, filterCategories, searchKeyword, amountRange, recurringFilter }).toEqual({
    filterType: 'EXPENSE', filterCategories: ['c1'], searchKeyword: '', amountRange: null, recurringFilter: 'all',
  });
});

it("홈의 '저축 N건'도 수입·지출처럼 그 달 내역으로 간다", () => {
  const { result } = renderHook(() => useFilterHandlers());
  act(() => result.current.handleSavingsClick());
  const { filterType, dateRange } = useTransactionStore.getState();
  expect(filterType).toBe('SAVINGS');
  expect(dateRange?.startMonth).toBe(dateRange?.endMonth);
});

describe("메뉴에서 '내역'을 누르면", () => {
  const filters = () => {
    const { filterType, sortOrder, dateRange } = useTransactionStore.getState();
    return { filterType, sortOrder, dateRange };
  };
  const november = { startYear: 2026, startMonth: 10, endYear: 2026, endMonth: 10 };
  beforeEach(() => filterTransactions('EXPENSE', [], { year: 2026, month: 11 }, 'expensive'));

  it('숫자를 눌러 걸렸던 조건은 푼다', () => {
    enterByMenu('/savings');
    expect(filters()).toEqual({ filterType: 'EXPENSE', sortOrder: 'expensive', dateRange: november });
    enterByMenu('/transactions');
    expect(filters()).toEqual({ filterType: 'ALL', sortOrder: 'recent', dateRange: null });
  });

  it('직접 고친 조건은 남긴다', () => {
    useTransactionStore.getState().setSortOrder('recent');
    enterByMenu('/transactions');
    enterByMenu('/transactions');
    expect(filters()).toEqual({ filterType: 'EXPENSE', sortOrder: 'recent', dateRange: november });
  });
});
