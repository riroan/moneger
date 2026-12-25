import { act, renderHook, waitFor } from '@testing-library/react';
import { useUrlState } from '../useUrlState';

jest.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

const isMonth = (value: string) => /^20\d{2}-\d{2}$/.test(value);
const open = (search: string) => {
  window.history.replaceState(null, '', `/assets${search}`);
  return renderHook(() => useUrlState('month', isMonth));
};

describe('useUrlState', () => {
  it('주소에 있는 값에서 시작한다(뒤로 가기·새로고침)', () => {
    expect(open('?month=2026-08').result.current[0]).toBe('2026-08');
  });

  it('고르면 주소에 남기고, 처음 상태로 돌아가면 지운다. 다른 값은 건드리지 않는다', async () => {
    const { result } = open('?tab=a');
    act(() => result.current[1]('2026-07'));
    await waitFor(() => expect(window.location.search).toBe('?tab=a&month=2026-07'));
    act(() => result.current[1](null));
    await waitFor(() => expect(window.location.search).toBe('?tab=a'));
  });

  it('잘못된 값은 버리고 주소에서도 지운다', async () => {
    expect(open('?month=abc').result.current[0]).toBeNull();
    await waitFor(() => expect(window.location.search).toBe(''));
  });
});
