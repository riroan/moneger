import { fireEvent, render, screen } from '@testing-library/react';
import DailyCalendarView from '@/components/dashboard/DailyCalendarView';
import TransactionForm from '@/components/forms/TransactionForm';
import { clearApiCache } from '@/lib/client/api';
import type { Category } from '@/types';

describe('달력에서 고른 날에 추가', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = jest.fn();
  });

  beforeEach(() => {
    clearApiCache();
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) });
  });

  it('받는 중에도 달력은 바로 보이고, 고른 날을 넘긴다', () => {
    const onAddOn = jest.fn();
    render(<DailyCalendarView data={[]} year={2026} month={3} isLoading onAddOn={onAddOn} />);
    fireEvent.click(screen.getByRole('button', { name: '3월 5일' }));
    fireEvent.click(screen.getByRole('button', { name: '3월 5일 내역 추가' }));
    expect(onAddOn).toHaveBeenCalledWith('2026-03-05');
  });

  it('정해진 날은 맨 위에 보이고, 바꾸지 않아도 그 날로 저장한다', () => {
    const onSubmit = jest.fn().mockResolvedValue(true);
    const categories = [{ id: 'c1', name: '식비', type: 'EXPENSE', icon: null, color: null, recentCount: 3 }] as Category[];
    render(
      <TransactionForm mode="add" categories={categories} userId="u1" isSubmitting={false} onSubmit={onSubmit} onCancel={jest.fn()} preset={{ date: '2026-03-05' }} />
    );
    const date = screen.getByLabelText('날짜');
    expect(date).toHaveValue('2026-03-05');
    expect(date.compareDocumentPosition(screen.getByLabelText('금액')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.change(screen.getByLabelText('금액'), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: '카테고리 목록 열기' }));
    fireEvent.click(screen.getByRole('option', { name: '식비' }));
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: 5000, date: '2026-03-05' }));
  });
});
