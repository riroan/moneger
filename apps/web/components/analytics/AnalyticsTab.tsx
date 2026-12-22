'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MdEmojiEvents } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import AnalyticsChart from '@/components/analytics/AnalyticsChart';
import type { AnalyticsResult } from '@/lib/services/analytics.service';
import { useApi } from '@/lib/client/api';
import { LoadError, PageSkeleton } from '@/components/common';

export default function AnalyticsTab() {
  const userId = useAuthStore((state) => state.userId);
  const [months, setMonths] = useState(6);
  const { data, isLoading, isStale, error, refetch } = useApi<AnalyticsResult>(userId ? `/api/analytics?months=${months}` : null, { keepPrevious: true });

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      {/* 기간 선택 */}
      <div className="flex flex-wrap items-center gap-1.5 mb-6">
        {[3, 6, 12].map((n) => (
          <button
            key={n}
            onClick={() => setMonths(n)}
            aria-pressed={months === n}
            // 44px 터치 영역 + 선택 상태를 색만이 아니라 테두리·굵기로도(KRDS 탭: 색상만으로 구분 금지)
            className={`min-h-11 text-sm px-3 min-[360px]:px-3.5 rounded-lg transition-colors cursor-pointer ${
              months === n
                ? 'bg-accent-blue/20 text-accent-blue font-semibold ring-1 ring-inset ring-accent-blue/50'
                : 'bg-bg-secondary text-text-muted hover:bg-bg-card-hover'
            }`}
          >
            {n}개월
          </button>
        ))}
        <Link
          href="/analytics/year"
          className="ml-auto inline-flex min-h-11 items-center gap-1 whitespace-nowrap text-sm px-3 min-[360px]:px-3.5 rounded-lg bg-accent-yellow/15 text-accent-yellow font-medium hover:bg-accent-yellow/25 transition-colors"
        >
          <MdEmojiEvents className="hidden text-sm min-[360px]:inline" />
          연말 결산
        </Link>
      </div>

      {/* 콘텐츠 */}
      {data ? (
        <div className={isStale ? 'opacity-60 transition-opacity' : undefined} aria-busy={isStale}>
          {/* 막대 수는 받은 데이터가 정한다 — 기간을 바꾸는 사이에 제목만 먼저 바뀌지 않게 */}
          <AnalyticsChart data={data} months={isStale ? data.months.length : months} userId={userId ?? ''} />
        </div>
      ) : isLoading ? (
        <PageSkeleton heroRows={3} rows={3} />
      ) : error ? (
        <LoadError message={error} onRetry={refetch} />
      ) : null}
    </div>
  );
}
