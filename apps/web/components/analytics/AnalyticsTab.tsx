'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MdEmojiEvents } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import AnalyticsChart from '@/components/analytics/AnalyticsChart';
import type { AnalyticsResult } from '@/lib/services/analytics.service';
import { useApi } from '@/lib/client/api';
import { LoadError, PageSkeleton, Segmented } from '@/components/common';

const PERIODS = [3, 6, 12].map((value) => ({ value, label: `${value}개월` }));

export default function AnalyticsTab() {
  const userId = useAuthStore((state) => state.userId);
  const [months, setMonths] = useState(6);
  const { data, isLoading, isStale, error, refetch } = useApi<AnalyticsResult>(userId ? `/api/analytics?months=${months}` : null, { keepPrevious: true });

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      {/* 기간 선택 */}
      <div className="mb-4 flex items-center gap-2">
        <Segmented label="기간" options={PERIODS} value={months} onChange={setMonths} className="flex-1 sm:max-w-xs" />
        <Link
          href="/analytics/year"
          className="ml-auto inline-flex min-h-11 self-stretch items-center gap-1 whitespace-nowrap rounded-[12px] border border-[var(--border)] bg-bg-card px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary"
        >
          <MdEmojiEvents aria-hidden className="hidden text-base text-accent-yellow min-[360px]:inline" />
          {/* 글자가 큰 좁은 화면에서는 기간 버튼이 눌리지 않게 줄인다 */}
          <span className="hidden min-[360px]:inline">연말 결산</span>
          <span className="min-[360px]:hidden" aria-hidden>결산</span>
          <span className="sr-only min-[360px]:hidden">연말 결산</span>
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
