import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import YearReviewPage from '@/components/analytics/YearReviewPage';
import { clearApiCache } from '@/lib/client/api';
import { useTransactionStore } from '@/stores';

const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/analytics/year' }));

const review = (year: number, transactionCount: number) => ({
  year,
  endMonth: 12,
  isCurrentYear: year === 2027,
  totals: { income: 100, expense: 50, savings: 0, net: 50 },
  totalsSoFar: { income: 100, expense: 50, savings: 0, net: 50 },
  prevTotals: null,
  savingsRate: 0,
  months: [],
  expenseCategories: [],
  incomeCategories: [],
  savingsGoals: [],
  highlights: { transactionCount, activeDays: 1, dailyAverageExpense: 1, peakExpenseMonth: null, lowestExpenseMonth: null, largestExpense: null },
});

const respond = (counts: Record<number, number>) =>
  (global.fetch as jest.Mock).mockImplementation((url: string) => {
    const year = Number(/year=(\d+)/.exec(url)?.[1]);
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: review(year, counts[year] ?? 0) }) });
  });

describe('연말 결산이 처음 여는 해', () => {
  beforeEach(() => clearApiCache());
  afterEach(() => jest.useRealTimers());
  const at = (now: string) => jest.useFakeTimers({ now: new Date(now), advanceTimers: true });

  it('1월에는 막 끝난 지난해부터', async () => {
    at('2027-01-03T03:00:00Z');
    respond({ 2026: 300, 2027: 2 });
    render(<YearReviewPage userId="u1" />);
    expect(await screen.findByText('2026년 1–12월 남은 돈')).toBeInTheDocument();
  });

  it('지난해 기록이 없으면 올해', async () => {
    at('2027-01-03T03:00:00Z');
    respond({ 2027: 2 });
    render(<YearReviewPage userId="u1" />);
    await waitFor(() => expect(screen.getByText('2027년 1–12월 남은 돈')).toBeInTheDocument());
  });

  it('2월부터는 올해', async () => {
    at('2027-02-01T03:00:00Z');
    respond({ 2026: 300, 2027: 2 });
    render(<YearReviewPage userId="u1" />);
    expect(await screen.findByText('2027년 1–12월 남은 돈')).toBeInTheDocument();
  });
});

it('카테고리를 누르면 그 해 그 카테고리의 내역으로 간다', async () => {
  clearApiCache();
  const data = {
    ...review(2025, 5),
    startMonth: 3,
    expenseCategories: [{ id: 'c1', name: '식비', icon: null, color: null, amount: 1000, amountSoFar: 1000, share: 100, prevAmount: null }],
  };
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data }) });
  render(<YearReviewPage userId="u1" />);
  fireEvent.click(await screen.findByRole('button', { name: /식비/ }));
  const { filterType, filterCategories, dateRange } = useTransactionStore.getState();
  expect({ filterType, filterCategories, dateRange }).toEqual({
    filterType: 'EXPENSE',
    filterCategories: ['c1'],
    dateRange: { startYear: 2025, startMonth: 2, endYear: 2025, endMonth: 11 },
  });
  expect(push).toHaveBeenCalledWith('/transactions');
});
