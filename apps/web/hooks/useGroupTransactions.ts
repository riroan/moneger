import { useState } from 'react';
import { peekApi, useApi } from '@/lib/client/api';
import type { TransactionWithCategory } from '@/types';

const PAGE = 100;
const urlFor = (groupId: string, pages: number) => `/api/transactions?groupId=${groupId}&limit=${PAGE * pages}`;

/** 그룹에 묶인 내역. 100건씩 — 그 뒤는 loadMore로 */
export function useGroupTransactions(groupId: string | null) {
  const [more, setMore] = useState({ groupId, pages: 1 });
  const pages = more.groupId === groupId ? more.pages : 1;
  const { data, isLoading, error, refetch } = useApi<TransactionWithCategory[]>(groupId ? urlFor(groupId, pages) : null);
  const [isRetrying, setIsRetrying] = useState(false);
  // 더 받는 동안에도, 더 받지 못했을 때도 이미 보던 것을 그대로 둔다
  let shown = data;
  for (let page = pages - 1; !shown && groupId && page >= 1; page--) shown = peekApi<TransactionWithCategory[]>(urlFor(groupId, page));

  const loadMore = async () => {
    if (!error) return setMore({ groupId, pages: pages + 1 });
    // 받지 못한 쪽부터 다시. 쪽수를 올리면 두 번 실패했을 때 목록이 통째로 사라졌다
    setIsRetrying(true);
    await refetch();
    setIsRetrying(false);
  };

  return {
    transactions: shown ?? [],
    isLoading: isLoading && !shown,
    isLoadingMore: (isLoading || isRetrying) && !!shown,
    error,
    refetch,
    loadMore,
  };
}
