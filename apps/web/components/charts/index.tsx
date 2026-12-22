'use client';

import { lazyClient } from '@/lib/client/lazy-client';
import { Skeleton } from '@/components/common';

/**
 * 차트는 숫자가 보인 뒤에 따라온다. 부모가 높이를 정하고, 그림이 오기 전까지 그 자리를 채워 화면이 밀리지 않는다.
 */
const load = () => import('./charts');
const loading = <Skeleton className="h-full w-full rounded-xl" />;

export const MonthlyFlowChart = lazyClient(async () => ({ default: (await load()).MonthlyFlowChart }), loading);
export const WeekdayChart = lazyClient(async () => ({ default: (await load()).WeekdayChart }), loading);
export const CategoryTrendsChart = lazyClient(async () => ({ default: (await load()).CategoryTrendsChart }), loading);
export const SavingsFlowChart = lazyClient(async () => ({ default: (await load()).SavingsFlowChart }), loading);
export const YearFlowChart = lazyClient(async () => ({ default: (await load()).YearFlowChart }), loading);
export const AssetDeltaChart = lazyClient(async () => ({ default: (await load()).AssetDeltaChart }), loading);
export const AssetTrendChart = lazyClient(async () => ({ default: (await load()).AssetTrendChart }), loading);
export const ExpenseCumulativeChart = lazyClient(async () => ({ default: (await load()).ExpenseCumulativeChart }), loading);
export const InvestmentBalanceChart = lazyClient(async () => ({ default: (await load()).InvestmentBalanceChart }), loading);

/** 첫 화면이 끝나고 손이 빌 때 차트 코드를 미리 받는다. 데이터 절약을 켠 사람에게는 하지 않는다. */
export function preloadCharts() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!connection?.saveData) void load().catch(() => {});
}

export type { AssetTrendSnapshot } from './charts';
