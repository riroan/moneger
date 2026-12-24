import { render, screen, fireEvent } from '@testing-library/react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import TodaySummaryCard from '../dashboard/TodaySummaryCard';

describe('TodaySummaryCard', () => {
  const mockData = {
    date: '2024-01-15',
    year: 2024,
    month: 1,
    day: 15,
    dayOfWeek: 1, // Monday
    expense: { total: 30000, count: 2 },
    income: { total: 100000, count: 1 },
    savings: { total: 50000, count: 1 },
  };

  it('should render loading state', () => {
    render(<TodaySummaryCard data={null} isLoading={true} />);

    // Check for loading skeleton
    const loadingElements = document.querySelectorAll('.animate-pulse');
    expect(loadingElements.length).toBeGreaterThan(0);
  });

  it('should return null when no data and not loading', () => {
    const { container } = render(<TodaySummaryCard data={null} isLoading={false} />);

    expect(container.firstChild).toBeNull();
  });

  it('should display today date correctly', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    expect(screen.getByText(/오늘/)).toBeInTheDocument();
    expect(screen.getByText(/1월 15일 월/)).toBeInTheDocument();
  });

  it('should display income data', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    expect(screen.getByText('수입')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(100_000))).toBeInTheDocument();
  });

  it('should display expense data', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    expect(screen.getByText('지출')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-30_000))).toBeInTheDocument();
    expect(screen.getByText('2건')).toBeInTheDocument();
  });

  it('should display savings data', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    expect(screen.getByText('저축')).toBeInTheDocument();
    expect(screen.getByText(formatCurrency(50_000))).toBeInTheDocument();
  });

  it('should display transaction counts', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    // income and savings both have 1 count
    const oneCountElements = screen.getAllByText('1건');
    expect(oneCountElements.length).toBe(2);
  });

  it('0건인 종류는 줄을 내지 않는다', () => {
    render(<TodaySummaryCard data={{ ...mockData, income: { total: 0, count: 0 } }} isLoading={false} />);

    expect(screen.queryByText('수입')).not.toBeInTheDocument();
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['지출 2건', '저축 1건']);
  });

  it('부호는 잔액 카드와 같다: 수입 +, 지출 -, 저축은 없음', () => {
    render(<TodaySummaryCard data={mockData} isLoading={false} />);

    expect(screen.getAllByRole('definition').map((value) => value.textContent?.[0])).toEqual(['+', '-', '₩']);
  });

  it('should show no transactions message when all are zero', () => {
    const emptyData = {
      ...mockData,
      expense: { total: 0, count: 0 },
      income: { total: 0, count: 0 },
      savings: { total: 0, count: 0 },
    };

    render(<TodaySummaryCard data={emptyData} isLoading={false} />);

    expect(screen.getByText('오늘 내역이 없습니다')).toBeInTheDocument();
  });

  it('빈 상태에서 onAdd가 있으면 바로 추가 버튼', () => {
    const onAdd = jest.fn();
    const emptyData = {
      ...mockData,
      expense: { total: 0, count: 0 },
      income: { total: 0, count: 0 },
      savings: { total: 0, count: 0 },
    };
    render(<TodaySummaryCard data={emptyData} isLoading={false} onAdd={onAdd} />);
    fireEvent.click(screen.getByRole('button', { name: '오늘 내역 추가' }));
    expect(onAdd).toHaveBeenCalled();
  });

  it('should display correct day of week', () => {
    const sundayData = { ...mockData, dayOfWeek: 0 };
    const { rerender } = render(<TodaySummaryCard data={sundayData} isLoading={false} />);
    expect(screen.getByText(/15일 일/)).toBeInTheDocument();

    const saturdayData = { ...mockData, dayOfWeek: 6 };
    rerender(<TodaySummaryCard data={saturdayData} isLoading={false} />);
    expect(screen.getByText(/15일 토/)).toBeInTheDocument();
  });
});
