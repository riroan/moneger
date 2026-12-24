import { render, screen, waitFor } from '@testing-library/react';
import YearReviewPage from '@/components/analytics/YearReviewPage';
import { clearApiCache } from '@/lib/client/api';

const review = (year: number, transactionCount: number) => ({
  year,
  endMonth: 12,
  isCurrentYear: year === 2027,
  totals: { income: 100, expense: 50, savings: 0, net: 50 },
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
