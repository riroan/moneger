import { act, fireEvent, render, screen } from '@testing-library/react';
import { CurrencyInput } from '@/components/common';

const selected = (input: HTMLInputElement) => input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);

describe('금액 칸을 누르면', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('채워져 있으면 전체를 선택해 바로 새 금액을 칠 수 있다', () => {
    render(<CurrencyInput id="a" value="3750000" onChange={jest.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('textbox');
    act(() => input.focus());
    act(() => jest.runAllTimers());
    expect(selected(input)).toBe('3,750,000');
  });

  it('그사이 다른 칸으로 옮겼으면 건드리지 않는다', () => {
    render(<CurrencyInput id="a" value="3750000" onChange={jest.fn()} />);
    const input = screen.getByRole<HTMLInputElement>('textbox');
    act(() => input.focus());
    input.setSelectionRange(0, 0);
    act(() => input.blur());
    fireEvent.blur(input);
    act(() => jest.runAllTimers());
    expect(selected(input)).toBe('');
  });
});
