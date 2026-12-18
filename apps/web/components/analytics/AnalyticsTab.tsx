'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { MdEmojiEvents } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import AnalyticsChart from '@/components/analytics/AnalyticsChart';
import type { AnalyticsResult } from '@/lib/services/analytics.service';

export default function AnalyticsTab() {
  const userId = useAuthStore((state) => state.userId);
  const [months, setMonths] = useState(6);
  const [data, setData] = useState<AnalyticsResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading/error reset for fetch
    setIsLoading(true);
    setError(null);

    fetch(`/api/analytics?months=${months}`)
      .then((res) => res.json())
      .then((res) => {
        if (!cancelled) {
          if (res.success) {
            setData(res.data);
          } else {
            setError(res.error ?? '데이터를 불러오지 못했습니다');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError('데이터를 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => { cancelled = true; };
  }, [userId, months]);

  return (
    <div className="animate-[fadeIn_0.5s_ease-out]">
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
      {isLoading ? (
        <div className="text-center text-text-muted py-16">로딩 중...</div>
      ) : error ? (
        <div className="text-center text-accent-coral py-16">{error}</div>
      ) : data ? (
        <AnalyticsChart data={data} months={months} userId={userId ?? ''} />
      ) : null}
    </div>
  );
}
