import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { formatCurrency } from '@moneger/shared';
import BudgetTab from '../settings/BudgetTab';

const renderAt = (budgetDate: Date, props: Partial<ComponentProps<typeof BudgetTab>> = {}) => {
  const onBudgetDateChange = jest.fn();
  render(
    <BudgetTab
      categories={[]}
      budgets={[]}
      defaultExpenseBudget={null}
      isLoadingCategories={false}
      isLoadingBudgets={false}
      budgetDate={budgetDate}
      oldestTransactionDate={{ year: 2026, month: 7 }}
      onBudgetDateChange={onBudgetDateChange}
      onOpenTotalBudgetModal={jest.fn()}
      onOpenDefaultBudgetModal={jest.fn()}
      onOpenBudgetModal={jest.fn()}
      {...props}
    />
  );
  return onBudgetDateChange;
};

describe('BudgetTab 달 이동', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2026, 11, 31, 12)));
  afterEach(() => jest.useRealTimers());

  it('다음 달까지 넘길 수 있다(해가 바뀌어도)', () => {
    const onChange = renderAt(new Date(2026, 11, 1));
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }));
    expect(onChange).toHaveBeenCalledWith(new Date(2027, 0, 1));
  });

  it('그보다 먼 달은 막는다', () => {
    renderAt(new Date(2027, 0, 1));
    expect(screen.getByRole('button', { name: '다음 달' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /2027년 1월/ }));
    expect(screen.getByRole('button', { name: '1월' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '2월' })).toBeDisabled();
  });
});

it('0원으로 정한 이 달 예산을 미설정이라고 하지 않는다', () => {
  const budgets = [{ id: 'b1', categoryId: null, amount: 0 }] as unknown as ComponentProps<typeof BudgetTab>['budgets'];
  renderAt(new Date(2026, 11, 1), { budgets });
  expect(screen.getByRole('button', { name: /이 달 예산/ })).toHaveTextContent(`이 달만 따로 정함${formatCurrency(0)}`);
});
