import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { ToastProvider } from '@/contexts/ToastContext';
import BudgetEditModal from '@/components/settings/BudgetEditModal';
import type { Category } from '@/types';

const category = (defaultBudget: number | null) => ({ id: 'c1', name: '교통비', type: 'EXPENSE', defaultBudget }) as Category;

const open = (props: Partial<ComponentProps<typeof BudgetEditModal>>) => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  render(
    <ToastProvider>
      <BudgetEditModal isOpen category={category(null)} budgetDate={new Date(2026, 11, 1)} onClose={jest.fn()} onSave={onSave} {...props} />
    </ToastProvider>
  );
  return onSave;
};
const save = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: '저장' })));
const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');

describe('카테고리 예산 시트', () => {
  it('처음 정하면 매달 적용이다 — 이 달만 정하면 다음 달에 사라진다', async () => {
    const onSave = open({});
    expect(pressed('매달')).toBe('true');
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '300000' } });
    await save();
    expect(onSave).toHaveBeenCalledWith(300000, true);
  });

  it('매달 예산이 있으면 그 금액에서 시작하고, 이 달만 다르게 정할 수 있다', async () => {
    const onSave = open({ category: category(200000) });
    expect(screen.getByLabelText('금액')).toHaveValue('200,000');
    fireEvent.click(screen.getByRole('button', { name: '이 달만' }));
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '250000' } });
    await save();
    expect(onSave).toHaveBeenCalledWith(250000, false);
  });

  it('이 달에 따로 정한 값이 있으면 그것을 고치는 것으로 연다', () => {
    open({ category: category(200000), initialAmount: 250000, hasOverride: true });
    expect(pressed('이 달만')).toBe('true');
    expect(screen.getByLabelText('금액')).toHaveValue('250,000');
  });

  it('전체 소비예산 시트에는 고르는 칸이 없다', () => {
    open({ mode: 'total' });
    expect(screen.queryByRole('button', { name: '매달' })).not.toBeInTheDocument();
  });

  it.each([
    ['이 달 예산', { mode: 'total' as const }, null],
    ['카테고리의 이 달만', {}, '이 달만'],
  ])('%s은 비운 채 저장하지 않는다 — 0원짜리 예산이 기본 예산을 가린다', async (_, props, span) => {
    const onSave = open(props);
    if (span) fireEvent.click(screen.getByRole('button', { name: span }));
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText('금액을 입력해주세요')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '0' } });
    await save();
    expect(onSave).toHaveBeenCalledWith(0, false);
  });

  it('매달 예산은 비우면 없앤다', async () => {
    const onSave = open({ category: category(200000) });
    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '' } });
    await save();
    expect(onSave).toHaveBeenCalledWith(0, true);
  });
});
