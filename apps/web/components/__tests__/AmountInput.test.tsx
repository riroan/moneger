import { render, screen, fireEvent } from '@testing-library/react';
import AmountInput from '../forms/AmountInput';

describe('AmountInput', () => {
  it('should render with label', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);

    expect(screen.getByText('금액')).toBeInTheDocument();
  });

  it('should render currency symbol', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);

    expect(screen.getByText('₩')).toBeInTheDocument();
  });

  it('should display value in input', () => {
    render(<AmountInput value="10,000" onChange={jest.fn()} />);

    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('10,000');
  });

  it('should call onChange when input changes', () => {
    const handleChange = jest.fn();
    render(<AmountInput value="" onChange={handleChange} />);

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '5000' } });

    expect(handleChange).toHaveBeenCalledWith('5000');
  });

  it('should display error message when error prop is provided', () => {
    render(<AmountInput value="" onChange={jest.fn()} error="금액을 입력해주세요" />);

    expect(screen.getByText('금액을 입력해주세요')).toBeInTheDocument();
  });

  it('should not display error message when no error', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);

    expect(screen.queryByText('금액을 입력해주세요')).not.toBeInTheDocument();
  });

  it('should have error styling when error is present', () => {
    render(<AmountInput value="" onChange={jest.fn()} error="에러" />);

    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('should use custom placeholder', () => {
    render(<AmountInput value="" onChange={jest.fn()} placeholder="금액 입력" />);

    const input = screen.getByPlaceholderText('금액 입력');
    expect(input).toBeInTheDocument();
  });

  it('should use default placeholder when not provided', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);

    const input = screen.getByPlaceholderText('0');
    expect(input).toBeInTheDocument();
  });

  it('should have numeric input mode', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);

    const input = screen.getByRole('textbox');
    expect(input).toHaveAttribute('inputMode', 'numeric');
  });

  it('quickAdd 버튼은 현재 금액에 더한다', () => {
    const handleChange = jest.fn();
    render(<AmountInput value="12,000" onChange={handleChange} quickAdd />);
    fireEvent.click(screen.getByRole('button', { name: '+1만 원 더하기' }));
    expect(handleChange).toHaveBeenCalledWith('22000');
  });

  it('quickAdd 버튼은 빈 칸이면 그 금액으로 채운다', () => {
    const handleChange = jest.fn();
    render(<AmountInput value="" onChange={handleChange} quickAdd />);
    fireEvent.click(screen.getByRole('button', { name: '+1천 원 더하기' }));
    expect(handleChange).toHaveBeenCalledWith('1000');
  });

  it('quickAdd 없으면 버튼을 그리지 않는다', () => {
    render(<AmountInput value="" onChange={jest.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
