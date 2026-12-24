'use client';

import { useEffect, useState } from 'react';
import StatusPage from '@/components/common/StatusPage';
import { isMissingChunk, reloadOnce, shouldReload } from '@/lib/client/stale-build';

/** 화면을 그리다 난 오류. 전에는 영어 안내만 있는 흰 화면이라 새로고침밖에 할 수 없었다 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // 앱을 켜 둔 사이 새 버전이 올라가면 옛 화면 조각이 없다. 안내 대신 새 버전으로 한 번 다시 연다
  const [isReloading] = useState(() => shouldReload(error));
  useEffect(() => {
    console.error('Failed to render page:', error);
    if (isReloading) reloadOnce();
  }, [error, isReloading]);

  if (isReloading) return null;

  const isOffline = isMissingChunk(error) && !navigator.onLine;
  return (
    <StatusPage
      title={isOffline ? '인터넷 연결이 끊겼습니다' : '화면을 열지 못했습니다'}
      description={isOffline ? '연결된 뒤 다시 시도해주세요' : '기록한 내역은 그대로 있습니다. 다시 시도해주세요.'}
    >
      <button
        type="button"
        // 없는 조각은 몇 번을 다시 그려도 없다 — 새로 연다
        onClick={() => (isMissingChunk(error) && navigator.onLine ? window.location.reload() : reset())}
        className="min-h-12 w-full rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue px-5 font-semibold text-bg-primary cursor-pointer"
      >
        다시 시도
      </button>
      {/* 앱 상태까지 새로 시작하도록 일부러 전체를 다시 연다 */}
      <button
        type="button"
        onClick={() => window.location.assign('/')}
        className="min-h-12 w-full rounded-[12px] bg-bg-secondary px-5 font-medium text-text-primary cursor-pointer"
      >
        홈으로
      </button>
    </StatusPage>
  );
}
