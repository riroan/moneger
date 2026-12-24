'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import { lazyClient } from '@/lib/client/lazy-client';
import { Skeleton } from '@/components/common';
import { loadCharts, preloadCharts } from './load';

type Charts = Awaited<ReturnType<typeof loadCharts>>;

/** 화면 아래로 이만큼까지는 미리 그린다 — 보통 속도로 내리면 빈자리가 보이지 않는다 */
const AHEAD = '500px 0px';

/**
 * 차트는 숫자가 보인 뒤에, 가까워진 것만 그린다. 부모가 높이를 정하므로 그림이 늦게 와도 화면이 밀리지 않는다.
 * 느린 휴대폰에서 그래프 네 개를 한꺼번에 그리느라 받아 둔 숫자까지 0.6초 늦게 나왔다.
 */
function chart<P extends object>(pick: (charts: Charts) => ComponentType<P>) {
  const Chart = lazyClient<P>(async () => ({ default: pick(await loadCharts()) }), <Skeleton className="h-full w-full rounded-[12px]" />);

  return function NearbyChart(props: P) {
    const ref = useRef<HTMLDivElement>(null);
    const [isNear, setIsNear] = useState(typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined');
    useEffect(() => {
      if (!ref.current) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer.disconnect();
          setIsNear(true);
        },
        { rootMargin: AHEAD }
      );
      observer.observe(ref.current);
      return () => observer.disconnect();
    }, []);

    // 멀리 있는 자리는 깜빡이지 않는다 — 보이지 않는 곳의 움직임도 배터리를 쓴다
    return isNear ? <Chart {...props} /> : <div ref={ref} aria-hidden className="h-full w-full rounded-[12px] bg-bg-secondary" />;
  };
}

export const MonthlyFlowChart = chart((c) => c.MonthlyFlowChart);
export const WeekdayChart = chart((c) => c.WeekdayChart);
export const CategoryTrendsChart = chart((c) => c.CategoryTrendsChart);
export const SavingsFlowChart = chart((c) => c.SavingsFlowChart);
export const YearFlowChart = chart((c) => c.YearFlowChart);
export const AssetDeltaChart = chart((c) => c.AssetDeltaChart);
export const AssetTrendChart = chart((c) => c.AssetTrendChart);
export const ExpenseCumulativeChart = chart((c) => c.ExpenseCumulativeChart);
export const InvestmentBalanceChart = chart((c) => c.InvestmentBalanceChart);

// 그래프가 있는 화면만 이 파일을 부른다. 데이터가 온 뒤에 받기 시작하면 처음 방문에서 그래프가 1~2초 늦는다
if (typeof window !== 'undefined') preloadCharts();

export type { AssetTrendSnapshot } from './charts';
