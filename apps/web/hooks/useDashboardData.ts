'use client';

import { useEffect, useCallback } from 'react';
import { useAuthStore, useAppStore, useTransactionStore, useCategoryStore } from '@/stores';
import { loadApi, peekApi } from '@/lib/client/api';
import { bootFetch } from '@/lib/client/boot';
import { reportSignedOut } from '@/lib/client/signed-out';
import type { TransactionSummary } from '@/types';

const summaryUrl = (year: number, month: number) => `/api/transactions/summary?year=${year}&month=${month}`;

function isShowingMonth(year: number, month: number) {
  const shown = useAppStore.getState().currentDate;
  return shown.getFullYear() === year && shown.getMonth() + 1 === month;
}

/**
 * 홈 데이터. load가 false면 불러오지 않고 refreshData만 준다 — 홈이 아닌 화면에서도 매번 홈 데이터를 받아 오고 있었다.
 * 이미 받은 것이 있으면 그대로 보여 주면서 뒤에서 새로 받는다(로딩 표시는 처음 한 번만).
 */
export function useDashboardData({ load = true }: { load?: boolean } = {}) {
  const userId = useAuthStore((state) => state.userId);
  const currentDate = useAppStore((state) => state.currentDate);
  const setCategories = useCategoryStore((state) => state.setCategories);

  // 홈에 들어올 때
  useEffect(() => {
    if (!userId || !load) return;

    const store = useTransactionStore.getState();
    const isFirst = store.todaySummary === null;
    if (isFirst) {
      store.setIsLoadingTransactions(true);
      store.setIsLoadingTodaySummary(true);
    }
    if (isFirst || store.summary === null) store.setIsLoadingSummary(true);

    const initialDate = useAppStore.getState().currentDate;
    const year = initialDate.getFullYear();
    const month = initialDate.getMonth() + 1;
    let cancelled = false;

    const fetchInitialData = async () => {
      try {
        const response = await bootFetch(`/api/dashboard/bootstrap?year=${year}&month=${month}&recentLimit=10`);
        reportSignedOut(response);
        const bootstrapData = response.ok ? await response.json() : null;
        if (cancelled || !bootstrapData?.success) return;

        const { categories, oldestTransactionDate, recentTransactions, todaySummary, summary } = bootstrapData.data;
        const s = useTransactionStore.getState();
        setCategories(categories);
        if (oldestTransactionDate?.year && oldestTransactionDate?.month) {
          s.setOldestTransactionDate({ year: oldestTransactionDate.year, month: oldestTransactionDate.month });
        }
        s.setRecentTransactions(recentTransactions);
        s.setTodaySummary(todaySummary);
        if (isShowingMonth(year, month)) s.setSummary(summary);
      } catch (error) {
        console.error('Failed to fetch initial data:', error instanceof Error ? error.message : 'Unknown error');
      } finally {
        if (cancelled) return;
        const s = useTransactionStore.getState();
        s.setIsLoadingTransactions(false);
        s.setIsLoadingTodaySummary(false);
        if (isShowingMonth(year, month)) s.setIsLoadingSummary(false);
      }
    };

    fetchInitialData();
    return () => {
      cancelled = true;
    };
  }, [userId, load, setCategories]);

  // 달을 바꿀 때. 본 적 있는 달은 바로 보여 주고 뒤에서 갱신한다.
  useEffect(() => {
    if (!userId || !load) return;

    let shownDate = useAppStore.getState().currentDate;
    const showMonth = async (date: Date) => {
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const url = summaryUrl(year, month);
      const cached = peekApi<TransactionSummary>(url);
      const s = useTransactionStore.getState();
      // 앞 달 숫자를 새 달 이름 아래 남겨 두지 않는다
      s.setSummary(cached ?? null);
      s.setIsLoadingSummary(!cached);

      await loadApi(url, { force: true });
      if (!isShowingMonth(year, month)) return;
      const fresh = peekApi<TransactionSummary>(url);
      if (fresh) useTransactionStore.getState().setSummary(fresh);
      useTransactionStore.getState().setIsLoadingSummary(false);
    };

    return useAppStore.subscribe(({ currentDate: next }) => {
      if (next.getTime() === shownDate.getTime()) return;
      shownDate = next;
      void showMonth(next);
    });
  }, [userId, load]);

  // 내역을 더하고 고친 뒤
  const refreshData = useCallback(async () => {
    if (!userId) return;

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth() + 1;

    try {
      const [recentRes, summaryRes, todayRes, oldestRes] = await Promise.all([
        fetch(`/api/transactions/recent?limit=10`),
        fetch(summaryUrl(year, month)),
        fetch(`/api/transactions/today`),
        // 지금까지보다 앞선 달을 적으면 '이전 달'로 갈 수 있는 범위도 늘어난다
        fetch(`/api/transactions/oldest-date`),
      ]);

      // Skip parsing failed responses; an HTML error page would throw inside .json()
      const [recentData, summaryData, todayData, oldestData] = await Promise.all([
        recentRes.ok ? recentRes.json() : null,
        summaryRes.ok ? summaryRes.json() : null,
        todayRes.ok ? todayRes.json() : null,
        oldestRes.ok ? oldestRes.json() : null,
      ]);

      const s = useTransactionStore.getState();
      if (recentData?.success) {
        s.setRecentTransactions(recentData.data);
      }

      if (summaryData?.success && isShowingMonth(year, month)) {
        s.setSummary(summaryData.data);
      }

      if (todayData?.success) {
        s.setTodaySummary(todayData.data);
      }

      if (oldestData?.success) {
        const { year: oldestYear, month: oldestMonth } = oldestData.data;
        s.setOldestTransactionDate(oldestYear && oldestMonth ? { year: oldestYear, month: oldestMonth } : null);
      }
    } catch (error) {
      console.error('Failed to refresh dashboard data:', error instanceof Error ? error.message : 'Unknown error');
    }
  }, [userId, currentDate]);

  return { refreshData };
}
