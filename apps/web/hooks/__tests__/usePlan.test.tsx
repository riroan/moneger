import { act, renderHook, waitFor } from '@testing-library/react';
import { clearApiCache } from '@/lib/client/api';
import { usePlan } from '../usePlan';

const respond = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as Response;

beforeEach(() => {
  clearApiCache();
  localStorage.clear();
});

describe('usePlan', () => {
  it('못 받아 온 요금제를 기능 없음으로 읽지 않고, 다시 받으면 풀린다', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(500, { success: false, error: '서버 오류' }));
    const { result } = renderHook(() => usePlan('u1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isUnknown).toBe(true);

    global.fetch = jest.fn().mockResolvedValue(respond(200, { success: true, data: { plan: 'ULTIMATE', features: ['ASSETS'] } }));
    await act(() => result.current.refetch());
    expect(result.current).toMatchObject({ isUnknown: false, plan: 'ULTIMATE', features: ['ASSETS'] });
  });

  it('무료 요금제는 모르는 것이 아니다', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, { success: true, data: { plan: null, features: [] } }));
    const { result } = renderHook(() => usePlan('u1'));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isUnknown).toBe(false);
  });
});
