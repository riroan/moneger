import { fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency } from '@moneger/shared';
import { ToastProvider } from '@/contexts/ToastContext';
import DepositModal from '@/components/savings/DepositModal';

const goal = {
  id: 'g1',
  name: '여행',
  icon: 'savings',
  targetDate: '2027-06',
  currentAmount: 1_350_000,
  targetAmount: 3_000_000,
  progressPercent: 45,
  monthlyRequired: 85_715,
};

describe('DepositModal', () => {
  it('이번 달 필요한 금액을 눌러 채우고 저축한다', () => {
    const onDeposit = jest.fn().mockResolvedValue(undefined);
    render(<DepositModal goal={goal} onClose={jest.fn()} onDeposit={onDeposit} />, { wrapper: ToastProvider });
    fireEvent.click(screen.getByRole('button', { name: `이번 달 필요한 ${formatCurrency(85_715)} 채우기` }));
    fireEvent.click(screen.getByRole('button', { name: '저축하기' }));
    expect(onDeposit).toHaveBeenCalledWith('g1', 85_715, undefined);
  });

  it.each([
    ['이번 달 몫을 다 넣었으면', 0],
    ['마지막 달이라 남은 돈과 같으면', 1_650_000],
  ])('%s 이번 달 버튼은 없다', (_, monthlyRequired) => {
    render(<DepositModal goal={{ ...goal, monthlyRequired }} onClose={jest.fn()} onDeposit={jest.fn()} />, { wrapper: ToastProvider });
    expect(screen.queryByText(/이번 달 필요한/)).toBeNull();
    expect(screen.getByText(`남은 ${formatCurrency(1_650_000)} 모두 채우기`)).toBeInTheDocument();
  });
});
