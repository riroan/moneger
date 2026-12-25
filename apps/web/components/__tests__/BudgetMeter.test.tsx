import { render, screen } from '@testing-library/react';
import BudgetMeter from '@/components/common/BudgetMeter';

const bar = () => screen.getByRole('img');

describe('BudgetMeter', () => {
  it('남은 돈과 쓴 비율', () => {
    render(<BudgetMeter spent={30000} budget={100000} />);
    expect(bar()).toHaveAccessibleName('예산 30% 사용');
    expect(screen.getByText('예산 ₩70,000 남음')).toBeInTheDocument();
    expect(screen.getByText('30% 사용')).toBeInTheDocument();
  });

  it('0원으로 정한 달은 쓴 만큼이 넘긴 돈이고, 비율은 말하지 않는다', () => {
    render(<BudgetMeter spent={63350} budget={0} />);
    expect(screen.getByText('예산 ₩63,350 초과')).toHaveClass('text-accent-coral');
    expect(screen.queryByText(/% 사용/)).not.toBeInTheDocument();
    expect(bar()).toHaveAccessibleName('예산 ₩0');
  });
});
