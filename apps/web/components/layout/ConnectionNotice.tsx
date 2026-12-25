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

interface ConnectionNoticeProps {
  /** 새로 받지 못해 옛 숫자가 보이는 중 */
  isOutdated: boolean;
  onRetry: () => void;
}

/** 신호가 끊기거나 답이 늦는 동안 하단 탭 바 위에 붙는 한 줄. 화면을 밀지 않는다 — 지하철에서는 몇 초마다 끊겼다 붙는다 */
export default function ConnectionNotice({ isOutdated, onRetry }: ConnectionNoticeProps) {
  const isOnline = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const isSlow = useSyncExternalStore(onSlowLoad, hasSlowLoad, () => false);
  // 끊겼을 때는 다시 눌러도 소용없고, 이어지면 저절로 새로 받는다
  const canRetry = isOnline && !isSlow && isOutdated;
  return (
    <div role="status">
      {(!isOnline || isSlow || isOutdated) && (
        <div className="fab fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[101] flex min-h-11 flex-wrap items-center justify-center gap-x-3 border-t border-[var(--border)] bg-bg-card px-4 text-sm text-text-secondary lg:inset-x-auto lg:bottom-6 lg:left-6 lg:rounded-[12px] lg:border">
          <p>{!isOnline ? '인터넷 연결이 끊겼습니다' : isSlow ? '연결이 느립니다' : '새로 불러오지 못했습니다'}</p>
          {canRetry && (
            <button type="button" onClick={onRetry} className="min-h-11 cursor-pointer px-1 font-semibold text-accent-blue">
              다시 시도
            </button>
          )}
        </div>
      )}
    </div>
  );
}
