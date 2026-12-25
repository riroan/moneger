import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import TransactionForm from '@/components/forms/TransactionForm';
import { clearApiCache } from '@/lib/client/api';
import type { Category } from '@/types';

const categories = [{ id: 'c1', name: '식비', type: 'EXPENSE', icon: null, color: null, recentCount: 3 }] as Category[];
const pick = { type: 'EXPENSE', description: '도시락', amount: 6500, categoryId: 'c1', categoryName: '식비', categoryColor: null, groupId: 'g-work', count: 3, lastUsedAt: '' };

describe('그룹을 보다가 내역 추가', () => {
  beforeEach(() => {
    clearApiCache();
    (global.fetch as jest.Mock).mockImplementation((url: string) => {
      const data = url.includes('quick-picks')
        ? [pick]
        : url.includes('entitlements')
          ? { plan: 'ULTIMATE', features: ['GROUPS'] }
          : [{ id: 'g-trip', name: '제주 여행', icon: null, color: null }, { id: 'g-work', name: '회사 점심', icon: null, color: null }];
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data }) });
    });
  });

  it('그 그룹이 골라져 있고, 최근 기록을 눌러도 바뀌지 않는다', async () => {
    const onSubmit = jest.fn().mockResolvedValue(true);
    render(
      <TransactionForm mode="add" categories={categories} userId="u1" onSubmit={onSubmit} onCancel={jest.fn()} preset={{ groupId: 'g-trip' }} />,
      { wrapper: ToastProvider }
    );
    expect(await screen.findByDisplayValue('제주 여행')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /도시락/ }));
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: 6500, groupId: 'g-trip' })));
  });

  it('위시리스트에서 산 것을 적을 때는 다른 기록으로 채우는 단추를 내지 않는다', async () => {
    render(
      <TransactionForm mode="add" categories={categories} userId="u1" onSubmit={jest.fn()} onCancel={jest.fn()} preset={{ description: '키보드', amount: 120000, wishlistItemId: 'w1' }} />,
      { wrapper: ToastProvider }
    );
    expect(await screen.findByDisplayValue('키보드')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /도시락/ })).toBeNull();
  });
});
