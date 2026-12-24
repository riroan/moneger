import { renderHook, act } from '@testing-library/react';
import { useFilterHandlers } from '../useFilterHandlers';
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
