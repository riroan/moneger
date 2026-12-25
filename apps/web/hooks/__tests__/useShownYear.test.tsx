import { renderHook, waitFor } from '@testing-library/react';
import { clearApiCache } from '@/lib/client/api';
import { useShownYear } from '../useShownYear';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  usePathname: () => '/analytics/year',
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const answer = (year: number | null) =>
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { year } }) });

describe('useShownYear', () => {
  beforeEach(() => {
    clearApiCache();
    window.history.replaceState(null, '', '/analytics/year?year=2024');
  });

  it('기록을 시작한 해에서 멈춘다 — 빈 해로 끝없이 넘어가던 것', async () => {
    answer(2024);
    const { result } = renderHook(() => useShownYear());
    expect(result.current.isFirstYear).toBe(false); // 아직 모른다
    await waitFor(() => expect(result.current.isFirstYear).toBe(true));
  });

  it('더 오래된 기록이 있으면 앞 해로 갈 수 있다', async () => {
    answer(2023);
    const { result } = renderHook(() => useShownYear());
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(result.current.isFirstYear).toBe(false);
  });
});
