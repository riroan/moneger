'use client';

import { useEffect } from 'react';
import StatusPage from '@/components/common/StatusPage';

/** 화면을 그리다 난 오류. 전에는 영어 안내만 있는 흰 화면이라 새로고침밖에 할 수 없었다 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Failed to render page:', error);
  }, [error]);

  return (
    <StatusPage title="화면을 열지 못했습니다" description="기록한 내역은 그대로 있습니다. 다시 시도해주세요.">
      <button
        type="button"
        onClick={reset}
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
