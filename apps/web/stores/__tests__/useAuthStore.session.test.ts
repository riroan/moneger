import { act } from '@testing-library/react';
import { SESSION_HINT_KEY } from '@/lib/client/session';

const me = { user: { id: 'u1', name: '민수', email: 'private@example.com', hasPassword: true, googleLinked: false } };
const mockFetch = jest.fn();
let saved: Record<string, string>;

function freshStore() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('../useAuthStore').useAuthStore as typeof import('../useAuthStore').useAuthStore;
}

beforeEach(() => {
  saved = {};
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => saved[k] ?? null,
      setItem: (k: string, v: string) => { saved[k] = v; },
      removeItem: (k: string) => { delete saved[k]; },
    },
  });
  mockFetch.mockReset();
  global.fetch = mockFetch as unknown as typeof fetch;
});

describe('fetchSession', () => {
  it('로그인 표시에는 이메일이 들어가지 않는다', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: me }) });
    const store = freshStore();
    await act(async () => { await store.getState().fetchSession(); });
    expect(store.getState().userEmail).toBe('private@example.com');
    expect(JSON.parse(saved[SESSION_HINT_KEY])).toMatchObject({ userId: 'u1' });
    expect(saved[SESSION_HINT_KEY]).not.toContain('private@example.com');
  });

  it('지난번 표시가 있으면 서버 답을 기다리지 않고 화면을 연다', () => {
    saved[SESSION_HINT_KEY] = JSON.stringify({ userId: 'u1', userName: '민수' });
    mockFetch.mockReturnValue(new Promise(() => {}));
    const store = freshStore();
    void store.getState().fetchSession();
    expect(store.getState()).toMatchObject({ userId: 'u1', isLoading: false });
  });

  it('401이면 로그아웃하고 표시를 지운다', async () => {
    saved[SESSION_HINT_KEY] = JSON.stringify({ userId: 'u1', userName: '민수' });
    mockFetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ success: false }) });
    const store = freshStore();
    await act(async () => { await store.getState().fetchSession(); });
    expect(store.getState().userId).toBeNull();
    expect(saved[SESSION_HINT_KEY]).toBeUndefined();
  });

  it('서버 오류나 끊긴 인터넷으로는 로그아웃시키지 않는다', async () => {
    saved[SESSION_HINT_KEY] = JSON.stringify({ userId: 'u1', userName: '민수' });
    mockFetch.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) }).mockRejectedValueOnce(new TypeError('x'));
    const store = freshStore();
    await act(async () => { await store.getState().fetchSession(); });
    expect(store.getState().userId).toBe('u1');
    await act(async () => { await store.getState().fetchSession(); });
    expect(store.getState().userId).toBe('u1');
  });

  it('한 번 확인했으면 화면을 옮길 때마다 다시 묻지 않는다', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: me }) });
    const store = freshStore();
    await act(async () => { await store.getState().fetchSession(); });
    await act(async () => { await store.getState().fetchSession(); });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    await act(async () => { await store.getState().fetchSession({ force: true }); });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
