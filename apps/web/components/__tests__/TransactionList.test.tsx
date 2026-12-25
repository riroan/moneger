import { render, screen } from '@testing-library/react';
import { formatSignedCurrency } from '@moneger/shared';
import TransactionList from '@/components/transactions/TransactionList';
import type { TransactionWithCategory } from '@/types';

const tx = (id: string, day: number, amount: number) =>
  ({ id, type: 'EXPENSE', amount, description: id, date: new Date(2026, 2, day, 12).toISOString(), category: null }) as unknown as TransactionWithCategory;

describe('날짜별 합계', () => {
  const rows = [tx('a', 5, 1000), tx('b', 5, 2000), tx('c', 4, 300), tx('d', 4, 400)];

  it('아직 다 받지 못했을 수 있는 마지막 날은 합계를 말하지 않는다', () => {
    const { rerender } = render(<TransactionList transactions={rows} isLoading={false} hasMore showDateHeaders onTransactionClick={jest.fn()} />);
    expect(screen.getByText(formatSignedCurrency(-3000))).toBeInTheDocument();
    expect(screen.queryByText(formatSignedCurrency(-700))).not.toBeInTheDocument();

    rerender(<TransactionList transactions={rows} isLoading={false} showDateHeaders onTransactionClick={jest.fn()} />);
    expect(screen.getByText(formatSignedCurrency(-700))).toBeInTheDocument();
  });
});
