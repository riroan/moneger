import { act, renderHook, waitFor } from '@testing-library/react';
import { clearApiCache } from '@/lib/client/api';
import { useGroupTransactions } from '../useGroupTransactions';

const many = Array.from({ length: 250 }, (_, i) => ({ id: `t${i}` }));

describe('useGroupTransactions', () => {
  it('더 받지 못해도 보던 줄은 남고, 다시 누르면 못 받은 쪽부터 받는다', async () => {
    clearApiCache();
    let isDown = false;
    global.fetch = jest.fn(async (url) => {
      if (isDown) throw new TypeError('network');
      const limit = Number(new URL(String(url), 'http://x').searchParams.get('limit'));
      return { ok: true, status: 200, json: async () => ({ success: true, data: many.slice(0, limit) }) } as Response;
    });
    const { result } = renderHook(() => useGroupTransactions('g'));
    await waitFor(() => expect(result.current.transactions).toHaveLength(100));

    isDown = true;
    for (let tries = 0; tries < 3; tries++) {
      await act(() => result.current.loadMore());
      await waitFor(() => expect(result.current.error).toBeTruthy());
      expect(result.current.transactions).toHaveLength(100);
      expect(result.current.isLoadingMore).toBe(false);
    }

    isDown = false;
    await act(() => result.current.loadMore());
    expect(result.current.transactions).toHaveLength(200);
    expect(result.current.error).toBeNull();
  });
});
