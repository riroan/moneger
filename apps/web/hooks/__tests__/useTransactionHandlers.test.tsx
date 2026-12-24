import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/contexts/ToastContext';
import { ToastContainer } from '@/components/Toast';
import { useAuthStore } from '@/stores';
import { useTransactionHandlers } from '../useTransactionHandlers';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    {children}
    <ToastContainer />
  </ToastProvider>
);

async function save(budgetLeft: number | null) {
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ success: true, data: { id: 't1', budgetLeft, category: { name: '식비' } } }),
  });
  const { result } = renderHook(() => useTransactionHandlers(), { wrapper });
  await act(async () => {
    await result.current.handleSubmitTransaction({ type: 'EXPENSE', amount: 8000, description: '', categoryId: 'c', groupId: '' });
  });
}

describe('내역을 추가한 뒤 알림', () => {
  beforeEach(() => useAuthStore.setState({ userId: 'user-1' }));

  it('그 카테고리 예산이 얼마 남았는지 같이 알린다', async () => {
    await save(112000);
    expect(screen.getByRole('status')).toHaveTextContent('내역을 추가했습니다식비 예산 ₩112,000 남음');
  });

  it('넘겼으면 넘긴 만큼', async () => {
    await save(-12000);
    expect(screen.getByRole('status')).toHaveTextContent('식비 예산 ₩12,000 초과');
  });

  it('예산이 없으면 추가했다고만 한다', async () => {
    await save(null);
    expect(screen.getByRole('status')).toHaveTextContent(/^내역을 추가했습니다$/);
  });
});
