import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CurrencyInput from '@/components/common/CurrencyInput';

function Harness({ onValue }: { onValue: (value: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <CurrencyInput
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

describe('CurrencyInput 소수점', () => {
  it("'12.5'를 한 글자씩 쳐도 125가 되지 않는다", () => {
    const onValue = jest.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByRole('textbox') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.change(input, { target: { value: '12.' } });
    expect(input.value).toBe('12.');
    fireEvent.change(input, { target: { value: '12.5' } });
    expect(input.value).toBe('12.');
    expect(onValue).toHaveBeenLastCalledWith('12');

    fireEvent.blur(input);
    expect(input.value).toBe('12');
  });

  it('붙여 넣은 소수점 금액은 원 단위까지만 받는다', () => {
    const onValue = jest.fn();
    render(<Harness onValue={onValue} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '12,500.00' } });
    expect(onValue).toHaveBeenLastCalledWith('12500');
  });
});
