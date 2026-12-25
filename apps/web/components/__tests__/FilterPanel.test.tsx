import { fireEvent, render, screen } from '@testing-library/react';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import FilterPanel from '../transactions/FilterPanel';

jest.mock('@/lib/client/api', () => ({ useApi: () => ({ data: null }) }));

const categories = [
  { id: 'food', name: '식비', type: 'EXPENSE' as const, icon: null },
  { id: 'pay', name: '급여', type: 'INCOME' as const, icon: null },
];
const names: Record<string, string> = { gone: '강아지', [UNCATEGORIZED_ID]: '미분류' };

function open(filterCategories: string[], filterType: 'ALL' | 'INCOME' = 'ALL') {
  const setFilterCategories = jest.fn();
  const noop = jest.fn();
  render(
    <FilterPanel
      resultCount={0} filterType={filterType} setFilterType={noop} filterCategories={filterCategories} setFilterCategories={setFilterCategories}
      searchKeyword="" setSearchKeyword={noop} sortOrder="recent" setSortOrder={noop} categories={categories} categoryLabel={(id) => names[id]}
      isFilterOpen={false} setIsFilterOpen={noop} dateRange={null} setDateRange={noop} oldestDate={null} amountRange={null} setAmountRange={noop}
      recurringFilter="all" setRecurringFilter={noop}
    />
  );
  return setFilterCategories;
}
const chips = (group: string) => [...screen.getByRole('group', { name: group }).querySelectorAll('button')].map((el) => el.textContent);

describe('필터의 카테고리 칩', () => {
  it('미분류는 첫 묶음의 끝에 한 번만', () => {
    open([]);
    expect(chips('지출 카테고리')).toEqual(['식비', '미분류']);
    expect(chips('수입 카테고리')).toEqual(['급여']);
  });

  it('수입만 볼 때도 고를 수 있다', () => {
    const setFilterCategories = open([], 'INCOME');
    expect(chips('수입 카테고리')).toEqual(['급여', '미분류']);
    fireEvent.click(screen.getByRole('button', { name: '미분류' }));
    expect(setFilterCategories.mock.calls[0][0]([])).toEqual([UNCATEGORIZED_ID]);
  });

  it('걸려 있는 지운 카테고리도 켜진 채로 보인다', () => {
    open(['gone']);
    expect(chips('지출 카테고리')).toEqual(['식비', '강아지', '미분류']);
    expect(screen.getByRole('button', { name: '강아지' })).toHaveAttribute('aria-pressed', 'true');
  });
});
