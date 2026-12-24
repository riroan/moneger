import { render, screen, fireEvent } from '@testing-library/react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import TransactionItem from '../transactions/TransactionItem';
import type { TransactionWithCategory } from '@/types';

describe('TransactionItem', () => {
  const mockExpenseTransaction: TransactionWithCategory = {
    id: '1',
    type: 'EXPENSE',
    amount: 15000,
    description: '점심 식사',
    date: '2024-01-15T12:00:00.000Z',
    categoryId: 'cat-1',
    savingsGoalId: null,
    category: {
      id: 'cat-1',
      name: '식비',
      icon: 'restaurant',
      color: '#EF4444',
      type: 'EXPENSE',
    },
  };

  const mockIncomeTransaction: TransactionWithCategory = {
    id: '2',
    type: 'INCOME',
    amount: 3000000,
    description: '월급',
    date: '2024-01-25T09:00:00.000Z',
    categoryId: 'cat-2',
    savingsGoalId: null,
    category: {
      id: 'cat-2',
      name: '급여',
      icon: 'money',
      color: '#10B981',
      type: 'INCOME',
    },
  };

  const mockSavingsTransaction: TransactionWithCategory = {
    id: '3',
    type: 'EXPENSE',
    amount: 500000,
    description: '비상금 저축',
    date: '2024-01-20T10:00:00.000Z',
    categoryId: null,
    savingsGoalId: 'savings-1',
    category: null,
  };

  it('should render expense transaction correctly', () => {
    render(<TransactionItem transaction={mockExpenseTransaction} />);

    expect(screen.getByText('점심 식사')).toBeInTheDocument();
    expect(screen.getByText('식비')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-15000))).toBeInTheDocument();
  });

  it('should render income transaction correctly', () => {
    render(<TransactionItem transaction={mockIncomeTransaction} />);

    expect(screen.getByText('월급')).toBeInTheDocument();
    expect(screen.getByText('급여')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(3000000))).toBeInTheDocument();
  });

  it('should render savings transaction correctly', () => {
    render(<TransactionItem transaction={mockSavingsTransaction} />);

    expect(screen.getByText('비상금 저축')).toBeInTheDocument();
    expect(screen.getByText('저축')).toBeInTheDocument();
    // 저축은 옮긴 돈이라 부호를 붙이지 않는다
    expect(screen.getByText(formatCurrency(500000))).toBeInTheDocument();
  });

  it('should call onClick when clicked', () => {
    const handleClick = jest.fn();
    render(<TransactionItem transaction={mockExpenseTransaction} onClick={handleClick} />);

    fireEvent.click(screen.getByText('점심 식사'));

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('should show category name when no description', () => {
    const transactionWithoutDescription: TransactionWithCategory = {
      ...mockExpenseTransaction,
      description: '',
    };

    render(<TransactionItem transaction={transactionWithoutDescription} />);

    // Should show category name as the main text
    const categoryNames = screen.getAllByText('식비');
    expect(categoryNames.length).toBeGreaterThan(0);
  });

  it('should show expense with minus sign styling', () => {
    render(<TransactionItem transaction={mockExpenseTransaction} />);

    // Check that minus sign exists
    expect(screen.getByText(formatSignedCurrency(-15000))).toHaveClass('text-accent-coral');
  });

  it('should show income with plus sign styling', () => {
    render(<TransactionItem transaction={mockIncomeTransaction} />);

    // Check that plus sign exists
    expect(screen.getByText(formatSignedCurrency(3000000))).toHaveClass('text-accent-mint');
  });

  it('onClick이 있으면 키보드(Enter·Space)로도 연다', () => {
    const handleClick = jest.fn();
    render(<TransactionItem transaction={mockExpenseTransaction} onClick={handleClick} />);
    const row = screen.getByRole('button');
    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.keyDown(row, { key: ' ' });
    expect(handleClick).toHaveBeenCalledTimes(2);
  });

  it('onClick이 없으면 버튼 역할을 주지 않는다', () => {
    render(<TransactionItem transaction={mockExpenseTransaction} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('timeOnly면 날짜 없이 시각만', () => {
    render(<TransactionItem transaction={{ ...mockExpenseTransaction, date: '2024-01-15T12:34:56.789Z' }} timeOnly />);
    expect(screen.queryByText(/2024\./)).not.toBeInTheDocument();
    expect(screen.getByText(/^\d{2}:34$/)).toBeInTheDocument();
  });

  it('날짜만 고른 기록에는 시각을 지어내지 않는다', () => {
    // 'YYYY-MM-DD'로 저장하면 UTC 자정, 한국 시각 09:00이 된다
    const dateOnly = { ...mockExpenseTransaction, date: '2024-01-15T00:00:00.000Z' };
    const { rerender } = render(<TransactionItem transaction={dateOnly} timeOnly />);
    expect(screen.queryByText(/\d{2}:\d{2}/)).not.toBeInTheDocument();
    rerender(<TransactionItem transaction={dateOnly} />);
    expect(screen.getByText('2024.1.15')).toBeInTheDocument();
  });
});
