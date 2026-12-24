import { fireEvent, render, screen } from '@testing-library/react';
import YearReviewNotice from '../dashboard/YearReviewNotice';
import { useTransactionStore } from '@/stores';

const at = (iso: string) => jest.useFakeTimers().setSystemTime(new Date(iso));
const link = () => screen.queryByRole('link', { name: /2026년 연말 결산/ });

beforeEach(() => {
  localStorage.clear();
  useTransactionStore.setState({ oldestTransactionDate: { year: 2026, month: 7 } });
});
afterEach(() => jest.useRealTimers());

describe('YearReviewNotice', () => {
  it('1월에만, 지난해 기록이 있을 때 낸다', () => {
    at('2027-01-15T12:00:00+09:00');
    const { unmount } = render(<YearReviewNotice />);
    expect(link()).toHaveAttribute('href', '/analytics/year');
    unmount();

    at('2027-02-01T12:00:00+09:00');
    render(<YearReviewNotice />).unmount();
    expect(link()).toBeNull();

    at('2027-01-15T12:00:00+09:00');
    useTransactionStore.setState({ oldestTransactionDate: { year: 2027, month: 1 } });
    render(<YearReviewNotice />);
    expect(link()).toBeNull();
  });

  it('기록 날짜가 오기 전에는 지난번에 알던 대로 그린다', () => {
    at('2027-01-15T12:00:00+09:00');
    render(<YearReviewNotice />).unmount();
    useTransactionStore.setState({ oldestTransactionDate: null });
    render(<YearReviewNotice />);
    expect(link()).toBeInTheDocument();
  });

  it('닫거나 열어 보면 그해에는 다시 내지 않는다', () => {
    at('2027-01-15T12:00:00+09:00');
    const { unmount } = render(<YearReviewNotice />);
    fireEvent.click(screen.getByRole('button', { name: '연말 결산 알림 닫기' }));
    expect(link()).toBeNull();
    unmount();
    render(<YearReviewNotice />);
    expect(link()).toBeNull();
  });
});
