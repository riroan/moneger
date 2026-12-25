'use client';

import { useEffect } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { SIGNED_OUT_ERROR } from '@/lib/client/error-text';
import { onSignedOut } from '@/lib/client/signed-out';
import { useAuthStore } from '@/stores';

/**
 * 로그인이 풀렸는데 '다시 시도'만 보이던 것 — 세션을 다시 확인하고, 정말 풀렸으면 이유를 알린다(내보내는 것은 화면이 userId를 보고 한다).
 * 시트에 적던 것이 있으면 내보내지 않는다(저장할 때 시트 안에서 알려 준다)
 */
export function useSignedOutNotice() {
  const fetchSession = useAuthStore((state) => state.fetchSession);
  const { showToast } = useToast();

  useEffect(() => {
    let checking = false;
    return onSignedOut(() => {
      if (checking || document.querySelector('[role=dialog]')) return;
      checking = true;
      void fetchSession({ force: true }).then((isSignedIn) => {
        checking = false;
        if (!isSignedIn) showToast(SIGNED_OUT_ERROR, 'error');
      });
    });
  }, [fetchSession, showToast]);
}
