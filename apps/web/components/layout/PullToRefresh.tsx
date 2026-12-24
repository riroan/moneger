'use client';

import { useEffect, useEffectEvent, useState } from 'react';

/** 이만큼 당겨 내리면 새로 받는다(px) */
const THRESHOLD = 72;
const MIN_BUSY_MS = 600;

/**
 * 홈 화면에 설치한 iPhone 앱의 당겨서 새로고침. 브라우저와 안드로이드 앱에는 원래 있고 여기에만 없다.
 * iPhone은 맨 위에서 더 당기면 scrollY가 음수가 되므로 손가락 움직임을 가로채지 않고 그 값만 본다.
 */
export default function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [state, setState] = useState<'idle' | 'ready' | 'busy'>('idle');

  const refresh = useEffectEvent(async () => {
    setState('busy');
    await Promise.allSettled([onRefresh(), new Promise((resolve) => setTimeout(resolve, MIN_BUSY_MS))]);
    setState('idle');
  });

  useEffect(() => {
    if (!(navigator as Navigator & { standalone?: boolean }).standalone) return;
    let isTouching = false;
    let isReady = false;
    const onStart = () => {
      isTouching = true;
    };
    const onScroll = () => {
      const next = isTouching && window.scrollY < -THRESHOLD;
      // 손을 떼고 제자리로 돌아가는 동안에는 onEnd가 이미 정했다
      if (!isTouching || next === isReady) return;
      isReady = next;
      setState(next ? 'ready' : 'idle');
    };
    const onEnd = () => {
      isTouching = false;
      if (!isReady) return;
      isReady = false;
      void refresh();
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <div role="status">
      {state !== 'idle' && (
        <p className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+0.5rem)] z-[140] -translate-x-1/2 whitespace-nowrap rounded-full border border-[var(--border)] bg-bg-card px-4 py-2 text-sm font-medium text-text-secondary shadow-lg">
          {state === 'ready' ? '놓으면 새로고침' : '새로고침 중…'}
        </p>
      )}
    </div>
  );
}
