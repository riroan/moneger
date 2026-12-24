import { fireEvent, render, screen } from '@testing-library/react';
import MonthNav from '../MonthNav';

describe('MonthNav', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2026, 0, 15, 12)));
  afterEach(() => jest.useRealTimers());

  it('해를 넘겨 앞뒤 달로 옮긴다', () => {
    const onSelect = jest.fn();
    render(<MonthNav currentDate={new Date(2026, 0, 1)} onSelect={onSelect} latest={{ year: 2026, month: 2 }} />);
    fireEvent.click(screen.getByRole('button', { name: '이전 달' }));
    expect(onSelect).toHaveBeenLastCalledWith(2025, 11);
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }));
    expect(onSelect).toHaveBeenLastCalledWith(2026, 1);
  });

  it('첫 기록 앞과 이번 달 뒤로는 넘기지 않는다', () => {
    render(<MonthNav currentDate={new Date(2026, 0, 1)} onSelect={jest.fn()} oldestDate={{ year: 2026, month: 1 }} />);
    expect(screen.getByRole('button', { name: '이전 달' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '다음 달' })).toBeDisabled();
  });

  it('목록에서 달을 고르면 닫힌다', () => {
    const onSelect = jest.fn();
    render(<MonthNav currentDate={new Date(2025, 10, 1)} onSelect={onSelect} oldestDate={{ year: 2025, month: 3 }} />);
    fireEvent.click(screen.getByRole('button', { name: /2025년 11월/ }));
    expect(screen.getByRole('button', { name: '2월' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '5월' }));
    expect(onSelect).toHaveBeenCalledWith(2025, 4);
    expect(screen.queryByRole('button', { name: '5월' })).toBeNull();
  });
});
