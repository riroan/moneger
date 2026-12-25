'use client';

import { useEffect } from 'react';
import { onOtherTab } from '@/lib/client/tab-sync';

/**
 * 다른 탭·다른 기기에서 바뀐 것을 따라간다. 홈 화면 앱은 며칠씩 떠 있다 —
 * 1분 넘게 숨어 있다가 돌아오거나, 끊겼던 인터넷이 이어지거나, 다른 탭에서 저장하면 새로 받는다.
 */
export function useFollowChanges(refresh: () => unknown, isOn: boolean) {
  useEffect(() => {
    if (!isOn) return;
    let hiddenAt = 0;
    let isBehind = false;
    // 숨은 탭은 돌아왔을 때 한 번만
    const stopListening = onOtherTab('changed', () => {
      if (document.visibilityState === 'visible') void refresh();
      else isBehind = true;
    });
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      if (isBehind || (hiddenAt && Date.now() - hiddenAt > 60_000)) void refresh();
      isBehind = false;
    };
    const onOnline = () => void refresh();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      stopListening();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [refresh, isOn]);
}
