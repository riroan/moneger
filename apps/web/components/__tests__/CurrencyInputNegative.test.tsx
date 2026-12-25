import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CurrencyInput from '@/components/common/CurrencyInput';

function Field({ allowNegative = true }: { allowNegative?: boolean }) {
  const [value, setValue] = useState('');
  return (
    <>
      <CurrencyInput value={value} onChange={setValue} allowNegative={allowNegative} />
      <output>{value}</output>
    </>
  );
}
const saved = () => screen.getByRole('status').textContent;
const type = (value: string, inputType = 'insertText') => fireEvent.input(screen.getByRole('textbox'), { target: { value }, inputType });

describe('마이너스가 될 수 있는 금액 칸', () => {
  it('폰: 숫자를 치고 단추로 부호를 바꾼다', () => {
    render(<Field />);
    type('500000');
    fireEvent.click(screen.getByRole('button', { name: '마이너스 잔액', pressed: false }));
    expect(saved()).toBe('-500000');
    type('300000'); // 전부 선택된 채 다시 쳐도 부호는 남는다
    expect(saved()).toBe('-300000');
    fireEvent.click(screen.getByRole('button', { name: '마이너스 잔액', pressed: true }));
    expect(saved()).toBe('300000');
  });

  it('자판과 붙여넣기의 빼기를 받는다', () => {
    render(<Field />);
    type('-');
    expect(saved()).toBe('');
    type('7000');
    expect(saved()).toBe('-7000');
    type('-1,200원', 'insertFromPaste');
    expect(saved()).toBe('-1200');
    type('1,300원', 'insertFromPaste');
    expect(saved()).toBe('1300');
  });

  it('0에는 부호를 붙이지 않고, 다른 금액 칸은 빼기를 뗀다', () => {
    const { unmount } = render(<Field />);
    type('-0');
    expect(saved()).toBe('0');
    unmount();
    render(<Field allowNegative={false} />);
    type('-35,100원', 'insertFromPaste');
    expect(saved()).toBe('35100');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
