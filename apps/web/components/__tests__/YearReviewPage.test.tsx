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

it('총 지출은 그 해 지출로, 가장 큰 지출은 그 달에 많이 쓴 순으로 간다', async () => {
  clearApiCache();
  const data = { ...review(2025, 5), startMonth: 3 };
  data.highlights = { ...data.highlights, largestExpense: { amount: 900, description: '중고차', date: '2025-10-31T15:30:00Z', categoryName: null } as never };
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data }) });
  render(<YearReviewPage userId="u1" />);

  fireEvent.click(await screen.findByRole('button', { name: '총 지출 내역 보기' }));
  expect(useTransactionStore.getState()).toMatchObject({ filterType: 'EXPENSE', filterCategories: [], sortOrder: 'recent', dateRange: { startMonth: 2, endMonth: 11 } });

  // 한국 시각으로는 11월 1일
  fireEvent.click(screen.getByRole('button', { name: '그 달에 많이 쓴 순으로 보기' }));
  expect(useTransactionStore.getState()).toMatchObject({ filterType: 'EXPENSE', sortOrder: 'expensive', dateRange: { startMonth: 10, endMonth: 10 } });

  // 0원인 줄은 보여 줄 내역이 없다
  expect(screen.queryByRole('button', { name: '저축 내역 보기' })).not.toBeInTheDocument();
});

describe('무엇과 견줬는지', () => {
  const show = (year: number, isCurrentYear: boolean) => {
    clearApiCache();
    const prevTotals = { income: 80, expense: 50, savings: 0, net: 30 };
    const expenseCategories = [{ id: 'c1', name: '식비', icon: null, color: null, amount: 50, amountSoFar: 50, share: 100, prevAmount: 0 }];
    const data = { ...review(year, 5), isCurrentYear, prevTotals, expenseCategories };
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data }) });
    render(<YearReviewPage userId="u1" />);
  };

  it("지난해의 결산에서 '작년'은 그 해로 읽히므로 해를 적는다", async () => {
    show(2025, false);
    expect(await screen.findAllByText('2024년보다')).not.toHaveLength(0);
    expect(screen.getByText('2024년과')).toBeInTheDocument();
    expect(screen.getByText('2024년엔 없음')).toBeInTheDocument();
    expect(screen.queryByText(/작년/)).not.toBeInTheDocument();
  });

  it("올해는 '작년 이맘때'", async () => {
    show(2027, true);
    expect(await screen.findAllByText('작년 이맘때보다')).not.toHaveLength(0);
    expect(screen.getByText('작년엔 없음')).toBeInTheDocument();
  });
});
