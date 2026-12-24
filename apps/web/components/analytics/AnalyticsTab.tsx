'use client';

import { useState } from 'react';
import { useAuthStore } from '@/stores';
import AnalyticsChart from '@/components/analytics/AnalyticsChart';
import type { AnalyticsResult } from '@/lib/services/analytics.service';
import { useApi } from '@/lib/client/api';
import { LoadError, PageBar, PageLink, PageSkeleton, Segmented } from '@/components/common';

const PERIODS = [3, 6, 12].map((value) => ({ value, label: `${value}개월` }));

export default function AnalyticsTab() {
  const userId = useAuthStore((state) => state.userId);
  const [months, setMonths] = useState(6);
  const { data, isLoading, isStale, error, refetch } = useApi<AnalyticsResult>(userId ? `/api/analytics?months=${months}` : null, { keepPrevious: true });

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageBar title="소비 분석">
        <Segmented label="기간" options={PERIODS} value={months} onChange={setMonths} className="flex-1 sm:max-w-xs" />
        {/* 글자가 큰 좁은 화면에서는 기간 버튼이 눌리지 않게 줄인다 */}
        <PageLink href="/analytics/year" label="연말 결산" short="결산" />
      </PageBar>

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
