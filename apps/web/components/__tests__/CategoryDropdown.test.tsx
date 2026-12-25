import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import { lookFor } from '@/components/settings/constants';
import { useAuthStore, useCategoryStore } from '@/stores';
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
    expect([...chips].map((b) => b.textContent)).toEqual(['식비', '교통비', '의료']);
    expect(chips[1]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(chips[0]);
    expect(onSelect).toHaveBeenCalledWith('b');

    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['식비', '교통비', '의료', '새 카테고리 만들기']);
  });

  it('목록을 못 받았으면 새로 만들기 대신 다시 받기를 보인다', () => {
    const fetchCategories = jest.fn();
    useCategoryStore.setState({ hasFailed: true, fetchCategories });
    useAuthStore.setState({ userId: 'u1' });
    render(<CategoryDropdown categories={[]} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);

    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    expect(screen.queryByText('새 카테고리 만들기')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /다시 시도/ }));
    expect(fetchCategories).toHaveBeenCalledWith('u1');
    useCategoryStore.setState({ hasFailed: false });
  });

  it('고정비처럼 직접 적지 않는 곳에서는 가나다순 목록만', () => {
    render(<CategoryDropdown categories={categories} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);
    expect(screen.queryByRole('group', { name: '자주 쓰는 카테고리' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['교통비', '식비', '의료', '새 카테고리 만들기']);
  });

  it('아직 적은 것이 없으면 흔히 쓰는 것부터 여섯', () => {
    const fresh = ['교통비', '기타지출', '대출이자', '문화생활', '쇼핑', '식비', '의료', '저축', '주거비', '통신비'].map((name) => cat(name, name, 0));
    render(<CategoryDropdown byUse categories={fresh} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);
    const chips = screen.getByRole('group', { name: '자주 쓰는 카테고리' }).querySelectorAll('button');
    expect([...chips].map((b) => b.textContent)).toEqual(['식비', '교통비', '쇼핑', '문화생활', '의료', '통신비']);
  });

  it('카테고리가 하나뿐이면 버튼 줄을 만들지 않는다', () => {
    render(<CategoryDropdown byUse categories={categories} selectedId="" onSelect={jest.fn()} type="INCOME" />);
    expect(screen.queryByRole('group', { name: '자주 쓰는 카테고리' })).not.toBeInTheDocument();
  });

  describe('찾는 이름이 없으면 바로 만든다', () => {
    const search = (text: string) => {
      fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
      fireEvent.change(screen.getByRole('combobox', { name: '카테고리' }), { target: { value: text } });
    };
    const respond = (ok: boolean, body: object) =>
      (global.fetch as jest.Mock).mockResolvedValue({ ok, json: () => Promise.resolve(body) });

    it('만들고 나면 목록에 넣고 고른다', async () => {
      useCategoryStore.setState({ categories });
      respond(true, { success: true, data: cat('new', '반려동물', 0) });
      const onSelect = jest.fn();
      render(<CategoryDropdown categories={categories} selectedId="" onSelect={onSelect} type="EXPENSE" />);
      search(' 반려동물 ');
      fireEvent.click(screen.getByRole('option', { name: "'반려동물' 카테고리 만들기" }));

      await waitFor(() => expect(onSelect).toHaveBeenCalledWith('new'));
      const [url, init] = (global.fetch as jest.Mock).mock.calls.at(-1);
      expect(url).toBe('/api/categories');
      expect(JSON.parse(init.body)).toEqual({ name: '반려동물', type: 'EXPENSE', icon: 'pet', color: '#EF4444', defaultBudget: null });
      expect(useCategoryStore.getState().categories.map((c) => c.id)).toContain('new');
    });

    it('같은 이름이 있거나 한글을 치는 중이면 권하지 않고, Enter로는 만들지 않는다', () => {
      render(<CategoryDropdown categories={categories} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);
      search('식비');
      expect(screen.queryByRole('option', { name: /만들기/ })).not.toBeInTheDocument();
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ㅂ' } });
      expect(screen.queryByRole('option', { name: /만들기/ })).not.toBeInTheDocument();
      (global.fetch as jest.Mock).mockClear();
      fireEvent.change(screen.getByRole('combobox'), { target: { value: '경조사' } });
      fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' });
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('못 만들면 이유를 칸 아래에 보여 준다', async () => {
      respond(false, { success: false, error: '지출 카테고리는 최대 20개까지만 추가할 수 있습니다' });
      render(<CategoryDropdown categories={categories} selectedId="" onSelect={jest.fn()} type="EXPENSE" />);
      search('경조사');
      fireEvent.click(screen.getByRole('option', { name: /만들기/ }));
      expect(await screen.findByText('지출 카테고리는 최대 20개까지만 추가할 수 있습니다')).toBeInTheDocument();
    });

    it('색은 가장 덜 쓴 것, 아이콘은 이름과 맞는 것', () => {
      const used = [{ id: '1', name: 'x', color: '#EF4444' }, { id: '2', name: 'y', color: '#f97316' }];
      expect(lookFor('운동용품', used)).toEqual({ icon: 'fitness', color: '#FBBF24' });
      expect(lookFor('경조사', []).icon).toBe('star');
    });
  });
});
