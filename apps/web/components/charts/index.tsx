'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/common';

/**
 * 차트는 숫자가 보인 뒤에 따라온다. 부모가 높이를 정하고, 그림이 오기 전까지 그 자리를 채워 화면이 밀리지 않는다.
 */
const load = () => import('./charts');
const loading = () => <Skeleton className="h-full w-full rounded-xl" />;

export const MonthlyFlowChart = dynamic(() => load().then((m) => m.MonthlyFlowChart), { ssr: false, loading });
export const WeekdayChart = dynamic(() => load().then((m) => m.WeekdayChart), { ssr: false, loading });
export const CategoryTrendsChart = dynamic(() => load().then((m) => m.CategoryTrendsChart), { ssr: false, loading });
export const SavingsFlowChart = dynamic(() => load().then((m) => m.SavingsFlowChart), { ssr: false, loading });
export const YearFlowChart = dynamic(() => load().then((m) => m.YearFlowChart), { ssr: false, loading });
export const AssetDeltaChart = dynamic(() => load().then((m) => m.AssetDeltaChart), { ssr: false, loading });
export const AssetTrendChart = dynamic(() => load().then((m) => m.AssetTrendChart), { ssr: false, loading });
export const ExpenseCumulativeChart = dynamic(() => load().then((m) => m.ExpenseCumulativeChart), { ssr: false, loading });
export const InvestmentBalanceChart = dynamic(() => load().then((m) => m.InvestmentBalanceChart), { ssr: false, loading });

/** 첫 화면이 끝나고 손이 빌 때 차트 코드를 미리 받는다. 데이터 절약을 켠 사람에게는 하지 않는다. */
export function preloadCharts() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!connection?.saveData) void load().catch(() => {});
}

export type { AssetTrendSnapshot } from './charts';
