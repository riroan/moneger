import { fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '@/contexts/ToastContext';
import AddSavingsGoalModal from '@/components/savings/AddSavingsGoalModal';

describe('저축 목표 추가', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-24T03:00:00Z')));
  afterEach(() => jest.useRealTimers());

  const open = () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(<AddSavingsGoalModal onClose={jest.fn()} onSave={onSave} />, { wrapper: ToastProvider });
    return onSave;
  };

  it('저장하기 전에 매달 얼마인지 보여 준다', () => {
    open();
    fireEvent.change(screen.getByLabelText('목표 금액'), { target: { value: '1300000' } });
    expect(screen.getByText(/13개월 동안 매달/)).toHaveTextContent('13개월 동안 매달 ₩100,000');
    fireEvent.change(screen.getByLabelText(/현재 저축액/), { target: { value: '650000' } });
    expect(screen.getByText(/13개월 동안 매달/)).toHaveTextContent('₩50,000');
  });

  it('올해를 고르면 지난 달은 고를 수 없고 이번 달로 맞춘다', () => {
    const onSave = open();
    fireEvent.change(screen.getByLabelText('목표 이름'), { target: { value: '노트북' } });
    fireEvent.change(screen.getByLabelText('목표 금액'), { target: { value: '500000' } });
    fireEvent.change(screen.getByLabelText('목표 날짜 월'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('목표 날짜 연도'), { target: { value: '2026' } });
    expect(screen.getByLabelText('목표 날짜 월')).toHaveValue('12');
    expect(screen.queryByRole('option', { name: '11월' })).toBeNull();
    expect(screen.getByText(/이번 달에/)).toHaveTextContent('₩500,000');

    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(onSave).toHaveBeenCalledWith({ name: '노트북', icon: 'home', targetAmount: 500000, currentAmount: 0, targetYear: 2026, targetMonth: 12, accountId: null });
  });
});
