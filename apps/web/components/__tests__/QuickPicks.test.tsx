import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import TransactionForm from '../forms/TransactionForm';
import { clearApiCache } from '@/lib/client/api';
import type { Category } from '@/types';

function category(id: string, name: string, type: 'INCOME' | 'EXPENSE'): Category {
  return {
    id,
    name,
    type,
    color: '#EF4444',
    icon: null,
    defaultBudget: null,
    userId: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };
}

const categories = [category('c-food', '식비', 'EXPENSE'), category('c-sal', '월급', 'INCOME')];

const picks = [
  {
    type: 'EXPENSE',
    description: '도시락',
    amount: 6500,
    categoryId: 'c-food',
    categoryName: '식비',
    categoryColor: '#EF4444',
    groupId: 'g-work',
    count: 3,
    lastUsedAt: '2026-12-15T03:00:00.000Z',
  },
  {
    type: 'EXPENSE',
    description: '',
    amount: 1500,
    categoryId: 'c-food',
    categoryName: '식비',
    categoryColor: '#EF4444',
    groupId: null,
    count: 2,
    lastUsedAt: '2026-12-15T02:00:00.000Z',
  },
  {
    type: 'INCOME',
    description: '용돈',
    amount: 50000,
    categoryId: 'c-sal',
    categoryName: '월급',
    categoryColor: '#10B981',
    groupId: null,
    count: 1,
    lastUsedAt: '2026-12-14T03:00:00.000Z',
  },
];

function mockFetch(quickPicks: unknown[]) {
  (global.fetch as jest.Mock).mockImplementation((url: string) =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve(
          url.includes('quick-picks') ? { success: true, data: quickPicks } : { success: true, data: [] }
        ),
    })
  );
}

function renderForm(mode: 'add' | 'edit' = 'add') {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  render(
    <TransactionForm
      mode={mode}
      categories={categories}
      userId="user-1"
      isSubmitting={false}
      onSubmit={onSubmit}
      onCancel={jest.fn()}
    />,
    { wrapper: ToastProvider }
  );
  return onSubmit;
}

describe('QuickPicks (거래 추가 폼의 최근 기록)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearApiCache();
  });

  it('칩을 누르면 내용·금액·카테고리·그룹이 채워지고 그대로 추가된다', async () => {
    mockFetch(picks);
    const onSubmit = renderForm();

    fireEvent.click(await screen.findByRole('button', { name: /도시락/ }));
    // 화면에도 채워져야 한다(사용자가 확인하고 추가를 누른다)
    expect(screen.getByDisplayValue('도시락')).toBeInTheDocument();
    expect(screen.getByDisplayValue('6,500')).toBeInTheDocument();
    expect(screen.getByDisplayValue('식비')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'EXPENSE',
      amount: 6500,
      description: '도시락',
      categoryId: 'c-food',
      groupId: 'g-work',
      date: undefined, // 날짜는 오늘 그대로
    });
  });

  it('수입 기록을 고르면 유형이 바뀌어도 카테고리가 비워지지 않는다', async () => {
    mockFetch(picks);
    const onSubmit = renderForm();

    fireEvent.click(await screen.findByRole('button', { name: /용돈/ }));
    expect(screen.getByRole('button', { name: /용돈/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ type: 'INCOME', categoryId: 'c-sal', groupId: '' });
  });

  it('내용을 비운 기록은 카테고리 이름으로 보이고, 고르면 내용이 비워진다', async () => {
    mockFetch(picks);
    const onSubmit = renderForm();

    fireEvent.click(await screen.findByRole('button', { name: /도시락/ }));
    const blank = screen.getByRole('button', { name: /식비.*1,500/ });
    fireEvent.click(blank);
    expect(blank).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByDisplayValue('도시락')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ amount: 1500, description: '', categoryId: 'c-food' });
  });

  it('저장이 실패하면 입력한 내용을 그대로 두고 버튼 위에 이유를 보인다', async () => {
    mockFetch(picks);
    const onSubmit = renderForm();
    onSubmit.mockRejectedValue(new Error('Internal server error'));

    fireEvent.click(await screen.findByRole('button', { name: /도시락/ }));
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('내역을 추가하지 못했습니다');
    expect(screen.getByDisplayValue('도시락')).toBeInTheDocument();
    expect(screen.getByDisplayValue('6,500')).toBeInTheDocument();
  });

  it('후보가 없으면 영역을 그리지 않는다', async () => {
    mockFetch([]);
    renderForm();

    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.queryByText('최근 기록')).not.toBeInTheDocument();
  });

  it('수정 폼에는 보이지 않는다', async () => {
    mockFetch(picks);
    renderForm('edit');

    await waitFor(() => expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).toContain('/api/user/entitlements'));
    expect(screen.queryByText('최근 기록')).not.toBeInTheDocument();
    expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).not.toContain('/api/transactions/quick-picks');
  });
});
