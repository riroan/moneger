'use client';

import { lazyClient } from '@/lib/client/lazy-client';
import { Skeleton } from '@/components/common';
import { loadCharts, preloadCharts } from './load';

/**
 * 차트는 숫자가 보인 뒤에 따라온다. 부모가 높이를 정하고, 그림이 오기 전까지 그 자리를 채워 화면이 밀리지 않는다.
 */
const loading = <Skeleton className="h-full w-full rounded-xl" />;

export const MonthlyFlowChart = lazyClient(async () => ({ default: (await loadCharts()).MonthlyFlowChart }), loading);
export const WeekdayChart = lazyClient(async () => ({ default: (await loadCharts()).WeekdayChart }), loading);
export const CategoryTrendsChart = lazyClient(async () => ({ default: (await loadCharts()).CategoryTrendsChart }), loading);
export const SavingsFlowChart = lazyClient(async () => ({ default: (await loadCharts()).SavingsFlowChart }), loading);
export const YearFlowChart = lazyClient(async () => ({ default: (await loadCharts()).YearFlowChart }), loading);
export const AssetDeltaChart = lazyClient(async () => ({ default: (await loadCharts()).AssetDeltaChart }), loading);
export const AssetTrendChart = lazyClient(async () => ({ default: (await loadCharts()).AssetTrendChart }), loading);
export const ExpenseCumulativeChart = lazyClient(async () => ({ default: (await loadCharts()).ExpenseCumulativeChart }), loading);
export const InvestmentBalanceChart = lazyClient(async () => ({ default: (await loadCharts()).InvestmentBalanceChart }), loading);

// 그래프가 있는 화면만 이 파일을 부른다. 데이터가 온 뒤에 받기 시작하면 처음 방문에서 그래프가 1~2초 늦는다
if (typeof window !== 'undefined') preloadCharts();

export type { AssetTrendSnapshot } from './charts';
