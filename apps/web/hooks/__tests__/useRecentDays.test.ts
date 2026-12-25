import { act, renderHook } from '@testing-library/react';
import { useRecentDays } from '../useRecentDays';
import { useTransactionForm } from '../useTransactionForm';

describe('창을 연 채 자정을 넘기면', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-25T14:59:50Z') })); // 23:59:50 KST
  afterEach(() => jest.useRealTimers());

  it("'오늘' 버튼이 새 날짜를 가리킨다", () => {
    const { result } = renderHook(() => useRecentDays());
    expect(result.current.map((day) => day.value)).toEqual(['2026-12-25', '2026-12-24']);
    act(() => { jest.advanceTimersByTime(30_000); });
    expect(result.current.map((day) => day.value)).toEqual(['2026-12-26', '2026-12-25']);
  });

  it('내역은 화면에 보이던 날짜로 적는다', () => {
    const { result } = renderHook(() => useTransactionForm());
    expect(result.current.getFormData().date).toBeUndefined();
    jest.setSystemTime(new Date('2026-12-25T15:00:05Z'));
    expect(result.current.getFormData().date).toBe('2026-12-25');
  });
});
