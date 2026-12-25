import { create } from 'zustand';
import { clearApiCache } from '@/lib/client/api';
import { bootFetch } from '@/lib/client/boot';
import { clearSessionHint, readSessionHint, writeSessionHint } from '@/lib/client/session';
import { onOtherTab, tellOtherTabs } from '@/lib/client/tab-sync';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import { useCategoryStore } from './useCategoryStore';
import { useTransactionStore } from './useTransactionStore';

interface AuthState {
  userId: string | null;
  userName: string;
  userEmail: string;
  // Google로만 가입한 계정은 비밀번호가 없다
  hasPassword: boolean;
  googleLinked: boolean;
  isLoading: boolean;
}

interface AuthActions {
  setAuth: (auth: Partial<AuthState>) => void;
  /**
   * 세션 확인. 지난번 로그인 표시가 있으면 화면부터 열고 뒤에서 확인한다.
   * 화면을 옮길 때마다 불려도 5분에 한 번만 서버에 묻는다(force면 항상).
   */
  fetchSession: (options?: { force?: boolean }) => Promise<boolean>;
  /** 서버가 세션을 지웠으면 true. 실패하면 로그인한 채로 둔다 */
  logout: () => Promise<boolean>;
}

type AuthStore = AuthState & AuthActions;

const SIGNED_OUT = { userId: null, userName: '', userEmail: '', isLoading: false } as const;
const REVERIFY_MS = 5 * 60 * 1000;

let verifiedAt = 0;
let inflight: Promise<boolean> | null = null;

/** 화면에 남은 앞 사람의 데이터를 지운다 */
function dropUserData() {
  verifiedAt = 0;
  clearApiCache();
  useTransactionStore.getState().resetData();
  useCategoryStore.getState().setCategories([]);
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  userId: null,
  userName: '',
  userEmail: '',
  hasPassword: true,
  googleLinked: false,
  isLoading: true,

  setAuth: (auth) => {
    if (auth.userId !== undefined && auth.userId !== get().userId) dropUserData();
    if (auth.userId) writeSessionHint({ userId: auth.userId, userName: auth.userName ?? get().userName });
    set((state) => ({ ...state, ...auth }));
  },

  fetchSession: async ({ force = false } = {}) => {
    if (!force) {
      if (get().userId && Date.now() - verifiedAt < REVERIFY_MS) return true;
      if (inflight) return inflight;
    }

    if (!get().userId) {
      const hint = readSessionHint();
      if (hint) set({ userId: hint.userId, userName: hint.userName, isLoading: false });
    }

    const signOut = () => {
      dropUserData();
      clearSessionHint();
      set(SIGNED_OUT);
      return false;
    };

    const request = (async () => {
      try {
        const res = await bootFetch('/api/auth/me');
        if (!res.ok) {
          void res.body?.cancel(); // 읽지 않은 본문을 닫는다 — 저장 금지(no-store) 응답은 그대로 두면 요청이 끝나지 않은 것으로 남는다
          // 서버가 잠깐 아픈 것(5xx)과 로그아웃(401)은 다르다 — 보던 화면을 랜딩으로 바꾸지 않는다
          if (res.status >= 500 && get().userId) return true;
          return signOut();
        }
        const { data } = await res.json();
        get().setAuth({
          userId: data.user.id,
          userName: data.user.name || '',
          userEmail: data.user.email,
          hasPassword: data.user.hasPassword,
          googleLinked: data.user.googleLinked,
          isLoading: false,
        });
        verifiedAt = Date.now();
        return true;
      } catch {
        if (get().userId) return true;
        set(SIGNED_OUT);
        return false;
      }
    })();
    inflight = request;
    try {
      return await request;
    } finally {
      if (inflight === request) inflight = null;
    }
  },

  logout: async () => {
    // 쿠키는 서버만 지울 수 있다. 실패했는데 첫 화면으로 보내면, 함께 쓰는 컴퓨터에서 다음 사람이 그대로 들어온다
    const isDone = await fetch('/api/auth/logout', { method: 'POST', signal: withTimeLimit(SAVE_LIMIT_MS) }).then((res) => res.ok, () => false);
    if (!isDone) return false;
    dropUserData();
    clearSessionHint();
    set(SIGNED_OUT);
    tellOtherTabs('signedOut');
    return true;
  },
}));

// 통째로 새로 열어 메모리에 남은 금액까지 비운다. 로그인이 저절로 풀린 것은 여기 오지 않으므로 적던 것을 잃지 않는다
if (typeof window !== 'undefined') {
  onOtherTab('signedOut', () => {
    if (useAuthStore.getState().userId) window.location.replace('/');
  });
}
