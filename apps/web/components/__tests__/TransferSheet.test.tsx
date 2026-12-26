import { fireEvent, render, screen } from '@testing-library/react';
import TransferSheet from '@/components/accounts/TransferSheet';
import { ToastProvider } from '@/contexts/ToastContext';
import type { Account } from '@/components/accounts/types';

const account = (id: string, isLiving: boolean, goals: string[] = []) =>
  ({ id, name: id, isLiving, balance: 100_000, confirmedAt: null, linkedGoals: goals.map((name) => ({ id: name, name, currentAmount: 0 })) }) as unknown as Account;

it('목표를 연결한 계좌로 옮기면 그 목표에 적던 금액과 날짜로 저축하거나 꺼낼 수 있다', () => {
  const onGoal = jest.fn();
  render(<TransferSheet accounts={[account('월급', true), account('적금', false, ['여행'])]} onClose={jest.fn()} onSaved={jest.fn()} onGoal={onGoal} />, { wrapper: ToastProvider });
  fireEvent.change(screen.getByLabelText('날짜'), { target: { value: '2026-11-30' } });
  fireEvent.change(screen.getByLabelText('금액'), { target: { value: '50000' } });
  fireEvent.click(screen.getByRole('button', { name: "'여행'에 저축하기" }));
  expect(onGoal).toHaveBeenLastCalledWith({ goalId: '여행', withdraw: false, amount: '50000', date: '2026-11-30' });
  fireEvent.click(screen.getByRole('button', { name: '보내는 계좌와 받는 계좌 바꾸기' }));
  fireEvent.click(screen.getByRole('button', { name: "'여행'에서 꺼내기" }));
  expect(onGoal).toHaveBeenLastCalledWith({ goalId: '여행', withdraw: true, amount: '50000', date: '2026-11-30' });
});
