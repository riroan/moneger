'use client';

import { useCallback } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { useAuthStore } from '@/stores';

/** 로그아웃. 되면 true, 안 되면 아직 로그인돼 있다고 알리고 false */
export function useLogout() {
  const logout = useAuthStore((state) => state.logout);
  const { showToast } = useToast();
  return useCallback(async () => {
    const isDone = await logout();
    if (!isDone) showToast('로그아웃하지 못했습니다. 다시 눌러주세요', 'error');
    return isDone;
  }, [logout, showToast]);
}
