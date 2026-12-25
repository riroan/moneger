import { render } from '@testing-library/react';
import AnalyticsChart from '@/components/analytics/AnalyticsChart';
import type { AnalyticsResult } from '@/lib/services/analytics.service';

const mockFlow = jest.fn();
const mockTrends = jest.fn();
jest.mock('@/components/charts', () => ({
  MonthlyFlowChart: (props: { data: { label: string }[] }) => (mockFlow(props.data.map((d) => d.label)), null),
  CategoryTrendsChart: (props: { trends: { data: { label: string }[] } }) => (mockTrends(props.trends.data.map((d) => d.label)), null),
  WeekdayChart: () => null,
}));
jest.mock('@/components/analytics/AssetTrendCard', () => () => null);
jest.mock('@/hooks', () => ({ usePlan: () => ({ features: [] }) }));

/** 1월부터 지출액을 늘어놓는다 */
const analytics = (expenses: number[]): AnalyticsResult => ({
  months: expenses.map((expense, i) => ({ year: 2026, month: i + 1, income: 0, expense, savingsDeposit: 0, net: -expense })),
  averages: { income: 0, expense: 0, expenseByToday: null },
  expenseSoFar: 0,
  monthlyTarget: null,
  categoryTrends: {
    categories: [{ id: 'c1', name: '식비', color: null }],
    data: expenses.map((expense, i) => ({ label: `2026년 ${i + 1}월`, c1: expense })),
  },
  dowPattern: ['일', '월', '화', '수', '목', '금', '토'].map((day) => ({ day, amount: 0 })),
});
const show = (expenses: number[]) => render(<AnalyticsChart data={analytics(expenses)} months={expenses.length} userId="u1" />);

describe('분석 그래프', () => {
  beforeEach(() => jest.clearAllMocks());

  it('기록을 시작한 달부터 그리고, 중간의 빈 달은 남긴다', () => {
    show([0, 0, 0, 5000, 0, 7000]);
    const labels = ['2026년 4월', '2026년 5월', '2026년 6월'];
    expect(mockFlow).toHaveBeenLastCalledWith(labels);
    expect(mockTrends).toHaveBeenLastCalledWith(labels);
  });

  it('첫 달부터 기록이 있으면 모두 그린다', () => {
    show([1000, 0, 3000]);
    expect(mockFlow).toHaveBeenLastCalledWith(['2026년 1월', '2026년 2월', '2026년 3월']);
  });
});
