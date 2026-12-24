import { fireEvent, render, screen } from '@testing-library/react';
import MonthPanel from '@/components/common/MonthPanel';

describe('MonthPanel', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2026, 4, 10)));
  afterEach(() => jest.useRealTimers());

  it('가장 이른 기록 전과 이번 달 뒤는 고를 수 없다', () => {
    const onSelect = jest.fn();
    render(<MonthPanel selected={new Date(2026, 4, 1)} oldest={{ year: 2025, month: 11 }} onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: '5월' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '6월' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '다음 해' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: '이전 해' }));
    expect(screen.getByText('2025년')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '10월' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '이전 해' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '11월' }));
    expect(onSelect).toHaveBeenCalledWith(2025, 10);
  });
});
