import { fireEvent, render, screen } from '@testing-library/react';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import type { Category } from '@/types';

const cat = (id: string, name: string, recentCount: number, type: 'INCOME' | 'EXPENSE' = 'EXPENSE') =>
  ({ id, name, type, recentCount, icon: null, color: null }) as Category;

const categories = [cat('a', '교통비', 2), cat('b', '식비', 30), cat('c', '의료', 0), cat('d', '급여', 1, 'INCOME')];

describe('CategoryDropdown', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });

  it('자주 쓰는 카테고리를 바로 누를 수 있고, 목록도 자주 쓰는 것부터', () => {
    const onSelect = jest.fn();
    render(<CategoryDropdown byUse categories={categories} selectedId="a" onSelect={onSelect} type="EXPENSE" />);

    const chips = screen.getByRole('group', { name: '자주 쓰는 카테고리' }).querySelectorAll('button');
    expect([...chips].map((b) => b.textContent)).toEqual(['식비', '교통비']);
    expect(chips[1]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(chips[0]);
    expect(onSelect).toHaveBeenCalledWith('b');

    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['식비', '교통비', '의료']);
  });

  it('고정비처럼 직접 적지 않는 곳에서는 가나다순 목록만', () => {
    render(<CategoryDropdown categories={categories} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);
    expect(screen.queryByRole('group', { name: '자주 쓰는 카테고리' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['교통비', '식비', '의료']);
  });

  it('쓴 적이 하나뿐이면 버튼 줄을 만들지 않는다', () => {
    render(<CategoryDropdown byUse categories={categories} selectedId="" onSelect={jest.fn()} type="INCOME" />);
    expect(screen.queryByRole('group', { name: '자주 쓰는 카테고리' })).not.toBeInTheDocument();
  });
});
