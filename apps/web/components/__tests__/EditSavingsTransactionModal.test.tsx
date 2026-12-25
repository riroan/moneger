import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import type { TransactionWithCategory } from '@/types';
import { clearApiCache } from '@/lib/client/api';
import EditSavingsTransactionModal from '../savings/EditSavingsTransactionModal';

const open = (amount: number, goals: { id: string }[]) => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: goals }) });
  const transaction = { id: 't1', type: 'EXPENSE', amount, description: '비상금', date: '2026-12-01T00:00:00.000Z', savingsGoalId: 'g1' } as unknown as TransactionWithCategory;
  render(
    <ToastProvider>
      <EditSavingsTransactionModal isOpen transaction={transaction} onClose={jest.fn()} onSave={jest.fn()} onDelete={jest.fn()} />
    </ToastProvider>
  );
};

describe('저축 내역 수정', () => {
  beforeEach(() => clearApiCache());

  it('목표가 있으면 목표의 금액이 달라진다고 말한다', async () => {
    open(-100_000, [{ id: 'g1' }]);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(await screen.findByText('바꾼 만큼 저축 목표의 금액도 달라집니다')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(screen.getByText('₩100,000이 저축 목표로 돌아갑니다.')).toBeInTheDocument();
  });

  it.each([
    [-100_000, '줄어듭니다'],
    [100_000, '늘어납니다'],
  ])('지운 목표면 잔액이 달라진다고 말한다 (%p)', async (amount, change) => {
    open(amount, [{ id: 'other' }]);
    expect(await screen.findByText('이미 삭제한 저축 목표라 바꾼 만큼 잔액만 달라집니다')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '삭제' }));
    expect(screen.getByText(`이 저축 목표는 이미 삭제했습니다. 내역을 삭제하면 잔액이 ₩100,000 ${change}.`)).toBeInTheDocument();
  });
});
