import { act, renderHook } from '@testing-library/react';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import { useMoreHistory } from '../useMoreHistory';

const showToast = jest.fn();
jest.mock('@/contexts/ToastContext', () => ({ useToast: () => ({ showToast }) }));

const rows = (...ids: string[]) => ids.map((id) => ({ id })) as TransactionWithCategory[];
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as Response;
const recent = rows('a', 'b');

beforeEach(() => showToast.mockClear());

describe('useMoreHistory', () => {
  it('받는 동안 보이던 줄을 그대로 두고, 받으면 이어 붙인다', async () => {
    let finish: (res: Response) => void = () => {};
    global.fetch = jest.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
    const { result } = renderHook(() => useMoreHistory('savingsGoalId'));
    expect(result.current.historyOf('g', recent, 4)).toEqual({ items: recent, hasMore: true, isLoading: false });

    let done: Promise<void> = Promise.resolve();
    act(() => void (done = result.current.loadMore('g')));
    expect(result.current.historyOf('g', recent, 4)).toEqual({ items: recent, hasMore: true, isLoading: true });

    await act(async () => {
      finish(reply(200, { data: rows('a', 'b', 'c'), nextCursor: 'next', hasMore: true }));
      await done;
    });
    expect(result.current.historyOf('g', recent, 4)).toEqual({ items: rows('a', 'b', 'c'), hasMore: true, isLoading: false });

    global.fetch = jest.fn().mockResolvedValue(reply(200, { data: rows('d'), nextCursor: null, hasMore: false }));
    await act(() => result.current.loadMore('g'));
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('cursor=next'), expect.anything());
    expect(result.current.historyOf('g', recent, 4)).toEqual({ items: rows('a', 'b', 'c', 'd'), hasMore: false, isLoading: false });
  });

  it('못 받으면 알리고, 보이던 줄과 버튼을 남긴다', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(500, { error: 'Internal' }));
    const { result } = renderHook(() => useMoreHistory('recurringExpenseId'));
    await act(() => result.current.loadMore('r'));
    expect(showToast).toHaveBeenCalledWith('내역을 더 불러오지 못했습니다', 'error');
    expect(result.current.historyOf('r', recent, 9)).toEqual({ items: recent, hasMore: true, isLoading: false });
  });

  it('내역이 바뀌면 더 받아 둔 쪽을 버린다. 딱 최근 것만 있으면 버튼이 없다', async () => {
    global.fetch = jest.fn().mockResolvedValue(reply(200, { data: rows('a', 'b', 'c'), nextCursor: null, hasMore: false }));
    const { result } = renderHook(() => useMoreHistory('savingsGoalId'));
    await act(() => result.current.loadMore('g'));
    expect(result.current.historyOf('g', recent, 3).items).toHaveLength(3);
    act(() => useModalStore.setState((state) => ({ transactionVersion: state.transactionVersion + 1 })));
    expect(result.current.historyOf('g', recent, 2)).toEqual({ items: recent, hasMore: false, isLoading: false });
  });
});
