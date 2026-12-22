import { render, screen } from '@testing-library/react';
import { formatSignedCurrency } from '@moneger/shared';
import HomeHero from '../dashboard/HomeHero';

const base = {
  balance: 1_450_000,
  lastMonthBalance: 1_004_700,
  totalIncome: 4_520_000,
  incomeCount: 1,
  totalExpense: 924_700,
  expenseCount: 31,
  totalSavings: 0,
  savingsCount: 0,
  budget: 2_500_000,
};

describe('HomeHero (모바일 홈 요약)', () => {
  it('잔액·지난달 차이·예산 진행을 보여준다', () => {
    render(<HomeHero {...base} />);
    expect(screen.getByText('₩1,450,000')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(445_300))).toBeInTheDocument();
    expect(screen.getByText('예산 37% 사용')).toBeInTheDocument();
    expect(screen.getByText('₩1,575,300 남음')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-924_700))).toBeInTheDocument();
  });

  it('예산을 안 정했으면 예산 줄이 없다', () => {
    render(<HomeHero {...base} budget={0} />);
    expect(screen.queryByText(/예산/)).not.toBeInTheDocument();
  });

  it('예산을 넘으면 초과 금액', () => {
    render(<HomeHero {...base} totalExpense={2_600_000} />);
    expect(screen.getByText('₩100,000 초과')).toBeInTheDocument();
  });
});
