'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { peekApi, putApi } from '@/lib/client/api';
import { isComingBack } from '@/lib/client/dialog-layers';
import { bootFetch } from '@/lib/client/boot';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSettled } from './useSettled';
import type { TransactionWithCategory } from '@/types';
import { errorText } from '@/lib/client/error-text';
import { reportSignedOut } from '@/lib/client/signed-out';

interface DateRange {
  startYear: number;
  startMonth: number;
  endYear: number;
  endMonth: number;
}

interface AmountRange {
  minAmount: number | null;
  maxAmount: number | null;
}

interface UseTransactionsProps {
  userId: string | null;
  filterType: 'ALL' | 'INCOME' | 'EXPENSE' | 'SAVINGS';
  filterCategories: string[];
  searchKeyword: string;
  sortOrder: 'recent' | 'oldest' | 'expensive' | 'cheapest';
  dateRange: DateRange | null;
  amountRange: AmountRange | null;
  recurringFilter?: 'all' | 'only' | 'none';
}

export interface TransactionTotals {
  count: number;
  totalIncome: number;
  totalExpense: number;
  totalSavings: number;
  balance: number;
}

const NO_TRANSACTIONS: TransactionWithCategory[] = [];
const PAGE_SIZE = 20;
/** 저장 뒤 새로 받을 때 한 번에 되살리는 최대 건수 */
const MAX_REFRESH = 1000;

interface TransactionPage {
  data: TransactionWithCategory[];
  nextCursor: string | null;
  hasMore: boolean;
  totals: TransactionTotals | null;
}

const toPage = (json: Partial<TransactionPage> & Pick<TransactionPage, 'data'>): TransactionPage => ({
  data: json.data,
  nextCursor: json.nextCursor ?? null,
  hasMore: !!json.hasMore,
  totals: json.totals ?? null,
});

/** 더 불러온 데까지는 따로 둔다 — '뒤로'로 오면 보던 자리까지 있어야 하고, 메뉴로 오면 맨 위 한 쪽이면 된다 */
const SCROLLED = '#scrolled';
const cachedPage = (query: string) =>
  (isComingBack() ? peekApi<TransactionPage>(query + SCROLLED) : undefined) ?? peekApi<TransactionPage>(query);

/** 필터를 건드리지 않은 첫 화면의 주소. 아래 params가 만드는 것과 같아야 한다 */
const DEFAULT_QUERY = '/api/transactions?sort=recent&includeSavings=true';

/** 홈이 다 뜬 뒤 미리 받아 두면 '내역' 탭이 누르자마자 채워진다. 실패해도 들어갈 때 다시 받는다 */
export async function prefetchTransactions(userId: string) {
  if (peekApi(DEFAULT_QUERY)) return;
  try {
    const json = await (await fetch(`${DEFAULT_QUERY}&limit=${PAGE_SIZE}&withTotals=true`)).json();
    // 받는 사이 로그아웃하거나 계정을 바꿨으면 앞 사람 내역이다
    if (!json.success || useAuthStore.getState().userId !== userId || peekApi(DEFAULT_QUERY)) return;
    putApi(DEFAULT_QUERY, toPage(json));
  } catch {
    // 미리 받기는 덤이다
  }
}

export function useTransactions({
  userId,
  filterType,
  filterCategories,
  searchKeyword,
  sortOrder,
  dateRange,
  amountRange,
  recurringFilter = 'all',
}: UseTransactionsProps) {
  // 치는 값(검색어·금액)은 타자가 멈춘 뒤에 반영한다 — 금액은 한 글자마다 찾아 목록이 줄었다 늘며 치던 칸이 화면에서 밀려났다
  const search = useSettled(searchKeyword);
  const minAmount = useSettled(amountRange?.minAmount ?? null);
  const maxAmount = useSettled(amountRange?.maxAmount ?? null);

  const params = new URLSearchParams({ sort: sortOrder });
  if (filterType === 'SAVINGS') params.append('savingsOnly', 'true');
  else if (filterType !== 'ALL') params.append('type', filterType);
  // '전체'는 저축하기까지 — 홈 최근 내역에 보이는 저축이 여기엔 없고 합계에서도 빠져 있었다
  else params.append('includeSavings', 'true');
  filterCategories.forEach((id) => params.append('categoryId', id));
  // 한글을 치다 멈춘 낱자('스ㅌ')는 떼고 찾는다 — 그대로 보내면 아무것도 안 걸려 '맞는 내역이 없습니다'가 번쩍였다
  const searchText = search.trim().replace(/(^|[^ㄱ-ㅎㅏ-ㅣ])[ㄱ-ㅎㅏ-ㅣ]$/, '$1').trim();
  if (searchText) params.append('search', searchText);
  if (dateRange) {
    // 화면은 0부터, 서버는 1부터 센다
    params.append('startYear', String(dateRange.startYear));
    params.append('startMonth', String(dateRange.startMonth + 1));
    params.append('endYear', String(dateRange.endYear));
    params.append('endMonth', String(dateRange.endMonth + 1));
  }
  if (minAmount !== null) params.append('minAmount', String(minAmount));
  if (maxAmount !== null) params.append('maxAmount', String(maxAmount));
  if (recurringFilter !== 'all') params.append('recurring', recurringFilter);
  /** 조건이 같으면 같은 문자열 — 이것이 바뀔 때만 첫 페이지를 다시 받는다 */
  const query = userId ? `/api/transactions?${params.toString()}` : null;

  // 본 적 있는 조건이면 지난 목록으로 바로 시작한다
  const [page, setPage] = useState<TransactionPage | undefined>(() => (query ? cachedPage(query) : undefined));
  const [shownQuery, setShownQuery] = useState(query);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const request = useCallback(async (url: string, onSuccess: (page: TransactionPage) => void) => {
    // 앞 요청의 늦은 답이 새 목록을 덮지 않게 끊는다
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setIsLoading(true);
    try {
      const response = await bootFetch(url, { signal: controller.signal });
      reportSignedOut(response);
      const json = await response.json();
      if (controller.signal.aborted) return;
      if (!json.success) throw new Error(errorText(json.error, '내역을 불러오지 못했습니다'));
      setError(null);
      onSuccess(toPage(json));
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(cause instanceof TypeError || !(cause instanceof Error) ? '인터넷 연결을 확인해주세요' : cause.message);
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setIsLoading(false);
      }
    }
  }, []);

  const loadFirst = useCallback(
    (limit: number) => {
      if (!query) return;
      void request(`${query}&limit=${limit}&withTotals=true`, (first) => {
        putApi(query, first);
        putApi(query + SCROLLED, limit > PAGE_SIZE ? first : undefined);
        setPage(first);
        setShownQuery(query);
      });
    },
    [query, request]
  );

  useEffect(() => {
    if (!query) return;
    const cached = cachedPage(query);
    if (cached) {
      setPage(cached);
      setShownQuery(query);
    }
    loadFirst(Math.min(Math.max(cached?.data.length ?? 0, PAGE_SIZE), MAX_REFRESH));
  }, [query, loadFirst]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const nextCursor = page?.nextCursor ?? null;
  const hasMore = (page?.hasMore ?? false) && !error;
  const isStale = shownQuery !== query;

  const loadMore = useCallback(() => {
    if (!query || !hasMore || isLoading || isStale || !nextCursor) return;
    void request(`${query}&limit=${PAGE_SIZE}&cursor=${encodeURIComponent(nextCursor)}`, (next) => {
      const longer = { ...next, data: [...(page?.data ?? []), ...next.data], totals: page?.totals ?? null };
      putApi(query + SCROLLED, longer);
      setPage(longer);
    });
  }, [query, hasMore, isLoading, isStale, nextCursor, request, page]);

  // 저장·삭제 뒤: 불러와 둔 만큼 다시 받는다 — 20건으로 줄이면 보던 자리에서 위로 튕긴다
  const loadedCount = page?.data.length ?? 0;
  const refresh = useCallback(
    () => loadFirst(Math.min(Math.max(loadedCount, PAGE_SIZE), MAX_REFRESH)),
    [loadFirst, loadedCount]
  );

  return {
    transactions: page?.data ?? NO_TRANSACTIONS,
    totals: page?.totals ?? null,
    isLoading,
    /** 조건을 바꿨고 새 결과를 기다리는 중 — 앞 목록을 흐리게 보여 준다 */
    isStale,
    error,
    hasMore,
    loadMore,
    refresh,
  };
}
