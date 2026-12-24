import { fireEvent, render, screen } from '@testing-library/react';
import TransactionsToolbar from '@/components/transactions/TransactionsToolbar';

const props = {
  searchKeyword: '커피',
  onSearch: jest.fn(),
  filterType: 'ALL' as const,
  onFilterType: jest.fn(),
  activeFilters: [],
  onOpenFilters: jest.fn(),
};

it('검색한 뒤 목록을 밀면 자판이 내려간다. 칸 안에서 커서를 옮길 때는 그대로', () => {
  render(<TransactionsToolbar {...props} />);
  const search = screen.getByRole('searchbox');
  search.focus();
  fireEvent.touchMove(search);
  expect(search).toHaveFocus();
  fireEvent.touchMove(document.body);
  expect(search).not.toHaveFocus();
});
