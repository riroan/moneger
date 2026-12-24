'use client';

import { useSyncExternalStore } from 'react';
import { hasSlowLoad, onSlowLoad } from '@/lib/client/slow-load';

function subscribe(notify: () => void) {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}

/** 신호가 끊기거나 답이 늦는 동안 하단 탭 바 위에 붙는 한 줄. 화면을 밀지 않는다 — 지하철에서는 몇 초마다 끊겼다 붙는다 */
export default function ConnectionNotice() {
  const isOnline = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const isSlow = useSyncExternalStore(onSlowLoad, hasSlowLoad, () => false);
  return (
    <div role="status">
      {(!isOnline || isSlow) && (
        <p className="fab fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[101] border-t border-[var(--border)] bg-bg-card px-4 py-2.5 text-center text-sm text-text-secondary lg:inset-x-auto lg:bottom-6 lg:left-6 lg:rounded-[12px] lg:border">
          {isOnline ? '연결이 느립니다' : '인터넷 연결이 끊겼습니다'}
        </p>
      )}
    </div>
  );
}
