import { fireEvent, render, screen } from '@testing-library/react';
import { UNCATEGORIZED_ID } from '@/lib/constants';
import FilterPanel from '../transactions/FilterPanel';

jest.mock('@/lib/client/api', () => ({ useApi: () => ({ data: null }) }));

const categories = [
  { id: 'food', name: '식비', type: 'EXPENSE' as const, icon: null },
  { id: 'pay', name: '급여', type: 'INCOME' as const, icon: null },
];
const names: Record<string, string> = { gone: '강아지', [UNCATEGORIZED_ID]: '미분류' };

const dog = { id: 'gone', name: '강아지', type: 'EXPENSE' as const, icon: null };

function open(filterCategories: string[], filterType: 'ALL' | 'INCOME' = 'ALL', deletedCategories: (typeof dog)[] = []) {
  const setFilterCategories = jest.fn();
  const noop = jest.fn();
  render(
    <FilterPanel
      resultCount={0} filterType={filterType} setFilterType={noop} filterCategories={filterCategories} setFilterCategories={setFilterCategories}
      searchKeyword="" setSearchKeyword={noop} sortOrder="recent" setSortOrder={noop} categories={categories} deletedCategories={deletedCategories} categoryLabel={(id) => names[id]}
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

  it.each([[[]], [[dog]]])('걸려 있는 지운 카테고리는 목록이 오기 전에도, 유형을 바꿔도 켜진 채로 보인다', (deleted) => {
    open(['gone'], 'INCOME', deleted);
    expect(chips('지운 카테고리')).toEqual(['강아지']);
    expect(screen.getByRole('button', { name: '강아지' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('내역이 남은 지운 카테고리를 골라 볼 수 있다', () => {
    open([], 'ALL', [dog]);
    expect(chips('지운 카테고리')).toEqual(['강아지']);
  });

  it('고른 유형과 다르거나 지운 것이 없으면 묶음을 두지 않는다', () => {
    open([], 'INCOME', [dog]);
    expect(screen.queryByRole('group', { name: '지운 카테고리' })).toBeNull();
  });
});
