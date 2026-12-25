import { render, screen } from '@testing-library/react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import TransactionsTab from '../tabs/TransactionsTab';

const totals = { totalIncome: 0, totalExpense: 0, totalSavings: 0, balance: 0, count: 2 };
let current = totals;
jest.mock('@/hooks/useTransactions', () => ({
  useTransactions: () => ({ transactions: [], totals: current, isLoading: false, hasMore: false, loadMore: jest.fn(), refresh: jest.fn(), isStale: false, error: null }),
}));
jest.mock('@/lib/client/api', () => ({ useApi: () => ({ data: null }) }));
jest.mock('../transactions/FilterPanel', () => ({ __esModule: true, default: () => null }));

const headline = () => screen.getByRole('heading', { name: /합계/ }).nextSibling;

describe('내역 목록의 합계', () => {
  it('저축뿐이면 홈·날짜 머리글처럼 부호가 없다', () => {
    current = { ...totals, totalSavings: 3_150_000, balance: -3_150_000 };
    render(<TransactionsTab onTransactionClick={jest.fn()} />);
    expect(headline()).toHaveTextContent(formatCurrency(3_150_000));
    expect(headline()).not.toHaveTextContent(formatSignedCurrency(-3_150_000));
  });

  it('섞여 있으면 수입 − 지출 − 저축', () => {
    current = { ...totals, totalIncome: 100, totalExpense: 300, totalSavings: 50, balance: -250 };
    render(<TransactionsTab onTransactionClick={jest.fn()} />);
    expect(headline()).toHaveTextContent(formatSignedCurrency(-250));
  });
});
