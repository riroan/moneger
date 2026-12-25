'use client';

import { useEffect, useCallback } from 'react';
import { useAuthStore, useAppStore, useTransactionStore, useCategoryStore } from '@/stores';
import { isApiFresh, loadApi, peekApi, putApi } from '@/lib/client/api';
import { bootFetch } from '@/lib/client/boot';
import { reportSignedOut } from '@/lib/client/signed-out';
import type { TransactionSummary } from '@/types';

const summaryUrl = (year: number, month: number) => `/api/transactions/summary?year=${year}&month=${month}`;

/**
 * 요청에 매긴 차례. 느린 첫 로딩이 방금 저장한 내역을 옛 목록으로 되돌리지 않게, 더 나중에 물은 답이 이미 왔으면 버린다.
 * 나중 요청이 '시작한' 것만으로 버리지는 않는다 — 그쪽이 실패하면 아무것도 남지 않는다.
 */
let asked = 0;
let answered = 0;
function claim(order: number): boolean {
  if (order < answered) return false;
  answered = order;
  return true;
}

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
    const order = ++asked;

    const fetchInitialData = async () => {
      try {
        const response = await bootFetch(`/api/dashboard/bootstrap?year=${year}&month=${month}&recentLimit=10`);
        reportSignedOut(response);
        const bootstrapData = response.ok ? await response.json() : null;
        if (cancelled) return;
        useTransactionStore.getState().setIsOutdated(!bootstrapData?.success);
        if (!bootstrapData?.success) return;

        const { categories, oldestTransactionDate, recentTransactions, todaySummary, summary } = bootstrapData.data;
        const s = useTransactionStore.getState();
        setCategories(categories);
        const isNewest = claim(order);
        if (isNewest) {
          s.setOldestTransactionDate(
            oldestTransactionDate?.year && oldestTransactionDate?.month ? { year: oldestTransactionDate.year, month: oldestTransactionDate.month } : null
          );
          s.setRecentTransactions(recentTransactions);
          s.setTodaySummary(todaySummary);
          putApi(summaryUrl(year, month), summary);
        }
        if (isShowingMonth(year, month) && (isNewest || s.summary === null)) s.setSummary(summary);
      } catch (error) {
        console.error('Failed to fetch initial data:', error instanceof Error ? error.message : 'Unknown error');
        if (!cancelled) useTransactionStore.getState().setIsOutdated(true);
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
    let hasMonthFailed = false;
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
      // 받아 둔 옛 숫자를 보이고 있으면 그렇다고 알린다. 다른 이유로 뜬 안내는 여기서 거두지 않는다
      const isFailed = !isApiFresh(url);
      if (isFailed || hasMonthFailed) useTransactionStore.getState().setIsOutdated(isFailed);
      hasMonthFailed = isFailed;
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
    useTransactionStore.getState().setIsOutdated(false);

    // 부르는 순간 보고 있는 달 — '되돌리기'는 지울 때의 달이 아니라 지금 달을 고쳐야 한다
    const shown = useAppStore.getState().currentDate;
    const year = shown.getFullYear();
    const month = shown.getMonth() + 1;
    const order = ++asked;

    // 하나가 실패해도 받은 것은 보여 준다
    const get = (url: string) =>
      fetch(url)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
    const [recent, today, oldest] = await Promise.all([
      get(`/api/transactions/recent?limit=10`),
      get(`/api/transactions/today`),
      // 지금까지보다 앞선 달을 적으면 '이전 달'로 갈 수 있는 범위도 늘어난다
      get(`/api/transactions/oldest-date`),
      // 받아 둔 달 요약까지 바꾼다 — 달을 옮겼다 오면 저장 전 잔액이 먼저 보였다
      loadApi(summaryUrl(year, month), { force: true }),
    ]);

    const s = useTransactionStore.getState();
    const summary = peekApi<TransactionSummary>(summaryUrl(year, month));
    if (summary && isShowingMonth(year, month)) s.setSummary(summary);
    if (order === asked) s.setIsOutdated(!recent?.success || !today?.success || !isApiFresh(summaryUrl(year, month)));

    if (!(recent?.success || today?.success) || !claim(order)) return;
    if (recent?.success) s.setRecentTransactions(recent.data);
    if (today?.success) s.setTodaySummary(today.data);
    if (oldest?.success) {
      const { year: oldestYear, month: oldestMonth } = oldest.data;
      s.setOldestTransactionDate(oldestYear && oldestMonth ? { year: oldestYear, month: oldestMonth } : null);
    }
  }, [userId]);

  return { refreshData };
}
