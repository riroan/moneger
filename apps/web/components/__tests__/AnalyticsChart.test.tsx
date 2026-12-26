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
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/hooks', () => ({ usePlan: () => ({ features: [] }) }));

/** 1월부터 지출액을 늘어놓는다 */
const analytics = (expenses: number[]): AnalyticsResult => ({
  months: expenses.map((expense, i) => ({ year: 2026, month: i + 1, income: 0, expense, savingsDeposit: 0, net: -expense })),
  averages: { income: 0, expense: 0, expenseByToday: null },
  expenseSoFar: 0,
  monthlyTarget: null,
  categoryTrends: {
    uncategorized: 0,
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

  it('아직 월급 전인 이번 달은 마이너스 달로 세지 않는다', () => {
    // 끝난 달 둘 가운데 하나만 마이너스, 이번 달도 지금은 마이너스
    const data = analytics([1000, 2000, 3000]);
    data.months[0] = { ...data.months[0], income: 5000, net: 4000 };
    const { container } = render(<AnalyticsChart data={data} months={3} userId="u1" />);
    expect(container).toHaveTextContent('지난 2개월 중 1개월은 남은 돈이 마이너스였습니다');
    expect(container).toHaveTextContent('3월은 아직 진행 중입니다');
  });

  it('미분류가 가장 많으면 그것을 말하고, 요일은 고정비를 뺀 지출로 센다', () => {
    const data = analytics([10000, 10000]);
    data.categoryTrends.data.forEach((row) => Object.assign(row, { c1: 2000, others: 8000 }));
    data.categoryTrends.uncategorized = 14000;
    data.dowPattern[1].amount = 3000;
    data.dowPattern[5].amount = 9000;
    const { container } = render(<AnalyticsChart data={data} months={2} userId="u1" />);
    expect(container).toHaveTextContent('지출의 70%가 미분류입니다');
    expect(container).toHaveTextContent('고정비를 뺀 지출의 75%를 금요일에 썼습니다');
  });
});
