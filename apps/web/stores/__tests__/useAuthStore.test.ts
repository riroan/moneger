import { useAuthStore } from '../useAuthStore';

describe('useAuthStore', () => {
  beforeEach(() => {
    // Reset store state before each test
    useAuthStore.setState({
      userId: null,
      userName: '',
      userEmail: '',
      isLoading: true,
    });
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('setAuth', () => {
    it('should update auth state partially', () => {
      useAuthStore.getState().setAuth({ userId: 'user-1', userName: '테스트' });

      const state = useAuthStore.getState();
      expect(state.userId).toBe('user-1');
      expect(state.userName).toBe('테스트');
      expect(state.userEmail).toBe(''); // unchanged
    });

    it('should update all auth fields', () => {
      useAuthStore.getState().setAuth({
        userId: 'user-1',
        userName: '테스트',
        userEmail: 'test@example.com',
        isLoading: false,
      });

      const state = useAuthStore.getState();
      expect(state.userId).toBe('user-1');
      expect(state.userName).toBe('테스트');
      expect(state.userEmail).toBe('test@example.com');
      expect(state.isLoading).toBe(false);
    });
  });

  describe('fetchSession', () => {
    it('should return false when no valid session exists', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false });

      const result = await useAuthStore.getState().fetchSession();

      expect(result).toBe(false);
      expect((global.fetch as jest.Mock).mock.calls.map(([url]) => url)).toContain('/api/auth/me');
      expect(useAuthStore.getState().isLoading).toBe(false);
      expect(useAuthStore.getState().userId).toBeNull();
    });

    it('should populate auth state from a valid session', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { user: { id: 'user-1', name: '테스트', email: 'test@example.com' } },
        }),
      });

      const result = await useAuthStore.getState().fetchSession();

      expect(result).toBe(true);
      const state = useAuthStore.getState();
      expect(state.userId).toBe('user-1');
      expect(state.userName).toBe('테스트');
      expect(state.userEmail).toBe('test@example.com');
      expect(state.isLoading).toBe(false);
    });

    it('should handle missing name gracefully', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          success: true,
          data: { user: { id: 'user-1', name: null, email: 'test@example.com' } },
        }),
      });

      const result = await useAuthStore.getState().fetchSession();

      expect(result).toBe(true);
      const state = useAuthStore.getState();
      expect(state.userId).toBe('user-1');
      expect(state.userName).toBe('');
    });

    it('인터넷이 끊겼고 로그인한 적도 없으면 로그아웃 상태로 둔다', async () => {
      localStorage.removeItem('moneger.session');
      useAuthStore.setState({ userId: null });
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network error'));

      const result = await useAuthStore.getState().fetchSession();

      expect(result).toBe(false);
      const state = useAuthStore.getState();
      expect(state.userId).toBeNull();
      expect(state.isLoading).toBe(false);
    });
  });

  describe('logout', () => {
    it('should call the logout endpoint and clear auth state', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: true });
      useAuthStore.setState({
        userId: 'user-1',
        userName: '테스트',
        userEmail: 'test@example.com',
        isLoading: false,
      });

      await useAuthStore.getState().logout();

      expect(global.fetch).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST' }));
      const state = useAuthStore.getState();
      expect(state.userId).toBeNull();
      expect(state.userName).toBe('');
      expect(state.userEmail).toBe('');
      expect(state.isLoading).toBe(false);
    });

    it('서버가 세션을 지우지 못하면 로그인한 채로 두고 false — 첫 화면만 보이면 나간 줄 안다', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network error'));
      useAuthStore.setState({
        userId: 'user-1',
        userName: '테스트',
        userEmail: 'test@example.com',
        isLoading: false,
      });

      expect(await useAuthStore.getState().logout()).toBe(false);
      expect(useAuthStore.getState().userId).toBe('user-1');

      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 500 });
      expect(await useAuthStore.getState().logout()).toBe(false);
      expect(useAuthStore.getState().userId).toBe('user-1');
    });
  });
});
