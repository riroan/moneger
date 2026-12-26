import { fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import HomeHero from '../dashboard/HomeHero';

const base = {
  balance: 1_450_000,
  monthChange: 445_300,
  totalIncome: 4_520_000,
  incomeCount: 1,
  totalExpense: 924_700,
  expenseCount: 31,
  totalSavings: 0,
  savingsCount: 0,
  budget: 2_500_000,
  budgetSpent: 924_700,
};

describe('HomeHero (홈 요약)', () => {
  it('잔액·이번 달 변화·예산 진행을 보여준다', () => {
    render(<HomeHero {...base} />);
    expect(screen.getByText('₩1,450,000')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(445_300))).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '예산 37% 사용' })).toBeInTheDocument();
    expect(screen.getByText('예산 ₩1,575,300 남음')).toBeInTheDocument();
    expect(screen.getByText('37% 사용')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-924_700))).toBeInTheDocument();
  });

  it('이번 달이면 남은 예산의 하루 몫, 하루 남았거나 다 썼으면 쓴 비율', () => {
    const { rerender } = render(<HomeHero {...base} dailyBudget={196_912} />);
    expect(screen.getByText('₩196,912')).toBeInTheDocument();
    expect(screen.queryByText('37% 사용')).not.toBeInTheDocument();
    rerender(<HomeHero {...base} dailyBudget={1_575_300} />);
    expect(screen.getByText('37% 사용')).toBeInTheDocument();
    rerender(<HomeHero {...base} budgetSpent={2_600_000} dailyBudget={0} />);
    expect(screen.getByText('104% 사용')).toBeInTheDocument();
  });

  it('예산을 안 정했으면 예산 줄이 없다', () => {
    render(<HomeHero {...base} budget={0} />);
    expect(screen.queryByText(/예산/)).not.toBeInTheDocument();
  });

  it('예산을 넘으면 초과 금액', () => {
    render(<HomeHero {...base} budgetSpent={2_600_000} />);
    expect(screen.getByText('예산 ₩100,000 초과')).toBeInTheDocument();
  });

  it('식비에만 예산을 정했으면 월세를 내도 예산은 남아 있다', () => {
    render(<HomeHero {...base} totalExpense={812_800} budget={200_000} budgetSpent={12_800} isCategoryBudget />);
    // 무슨 예산인지 말한다 — 옆의 총 지출을 뺀 돈으로 읽힌다
    expect(screen.getByText('카테고리 예산 ₩187,200 남음')).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-812_800))).toBeInTheDocument();
  });

  it('저축을 못 쓰는 요금제에서는 저축 줄이 눌리지 않는다 — 따라가면 잠긴 화면이다', () => {
    const noop = jest.fn();
    const { rerender } = render(<HomeHero {...base} onIncomeClick={noop} onExpenseClick={noop} />);
    expect(screen.getByText('저축').closest('button')).toBeNull();
    expect(screen.getByText('지출').closest('button')).not.toBeNull();
    rerender(<HomeHero {...base} onSavingsClick={noop} />);
    expect(screen.getByText('저축').closest('button')).not.toBeNull();
  });

  it('수입·지출·저축의 금액과 건수', () => {
    render(<HomeHero {...base} totalSavings={500_000} savingsCount={3} />);
    expect(screen.getByText(formatSignedCurrency(4_520_000))).toBeInTheDocument();
    expect(screen.getByText('1건')).toBeInTheDocument();
    expect(screen.getByText('31건')).toBeInTheDocument();
    expect(screen.getByText('₩500,000')).toBeInTheDocument();
    expect(screen.getByText('3건')).toBeInTheDocument();
  });

  it('잔액이 음수이고 이번 달에 줄었을 때', () => {
    render(<HomeHero {...base} balance={-300_000} monthChange={-500_000} />);
    expect(screen.getByText(formatCurrency(-300_000))).toBeInTheDocument();
    expect(screen.getByText(formatSignedCurrency(-500_000))).toBeInTheDocument();
  });

  it('기록이 없어도 0건으로 그린다', () => {
    render(<HomeHero {...base} balance={0} monthChange={0} totalIncome={0} incomeCount={0} totalExpense={0} expenseCount={0} budget={0} />);
    expect(screen.getByText('이번 달 변화 없음')).toBeInTheDocument();
    expect(screen.getAllByText('0건')).toHaveLength(3);
  });

  it.each([
    ['잔액', 'onBalanceClick'],
    ['수입', 'onIncomeClick'],
    ['지출', 'onExpenseClick'],
    ['저축', 'onSavingsClick'],
  ] as const)('%s 을(를) 누르면 해당 내역으로 간다', (label, handler) => {
    const onClick = jest.fn();
    render(<HomeHero {...base} {...{ [handler]: onClick }} />);
    fireEvent.click(screen.getByText(label));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('예산이 없는 새 사용자에게만 예산을 권한다', () => {
    const { rerender } = render(<HomeHero {...base} budget={0} canSuggestBudget />);
    expect(screen.getByRole('link', { name: /예산 정하기/ })).toHaveAttribute('href', '/settings?tab=budget');
    rerender(<HomeHero {...base} budget={0} />);
    expect(screen.queryByRole('link', { name: /예산 정하기/ })).not.toBeInTheDocument();
    rerender(<HomeHero {...base} budget={100000} canSuggestBudget />);
    expect(screen.queryByRole('link', { name: /예산 정하기/ })).not.toBeInTheDocument();
  });
});
