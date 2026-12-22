import { clearApiCache, peekApi } from '@/lib/client/api';
import { useAuthStore } from '@/stores/useAuthStore';
import { prefetchTransactions } from '../useTransactions';

const URL = '/api/transactions?sort=recent&includeSavings=true';
const page = { success: true, data: [{ id: 't1' }], nextCursor: null, hasMore: false, totals: null };

describe('prefetchTransactions', () => {
  beforeEach(() => {
    clearApiCache();
    useAuthStore.setState({ userId: 'u1' });
  });

  it('내역 화면이 쓰는 주소로 넣어 둔다', async () => {
    global.fetch = jest.fn().mockResolvedValue({ json: async () => page });
    await prefetchTransactions('u1');
    expect(peekApi(URL)).toMatchObject({ data: [{ id: 't1' }], hasMore: false });
  });

  it('받는 사이 로그아웃했으면 버린다', async () => {
    global.fetch = jest.fn().mockImplementation(async () => {
      useAuthStore.setState({ userId: null });
      return { json: async () => page };
    });
    await prefetchTransactions('u1');
    expect(peekApi(URL)).toBeUndefined();
  });

  it('실패해도 던지지 않는다', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(prefetchTransactions('u1')).resolves.toBeUndefined();
  });
});
