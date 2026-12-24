import { renderHook, waitFor } from '@testing-library/react';
import { useTransactions } from '@/hooks/useTransactions';
import { clearApiCache } from '@/lib/client/api';

const props = (searchKeyword: string) => ({
  userId: 'u1',
  filterType: 'ALL' as const,
  filterCategories: [],
  searchKeyword,
  sortOrder: 'recent' as const,
  dateRange: null,
  amountRange: null,
});

describe('내역 검색어', () => {
  beforeEach(() => {
    clearApiCache();
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ success: true, data: [], pagination: { hasMore: false, nextCursor: null } }) });
  });

  it.each([
    ['스ㅌ', '스'],
    ['ㅅ', null],
    ['스타', '스타'],
    ['ㅋㅋ', 'ㅋㅋ'],
  ])("'%s'를 치면 %s로 찾는다", async (typed, sent) => {
    renderHook(() => useTransactions(props(typed)));
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    const url = new URL((global.fetch as jest.Mock).mock.calls.at(-1)[0], 'http://x');
    expect(url.searchParams.get('search')).toBe(sent);
  });
});
