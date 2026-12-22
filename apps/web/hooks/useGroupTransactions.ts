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
  // 더 받는 동안 이미 보던 것을 그대로 둔다
  const shown = data ?? (groupId && pages > 1 ? peekApi<TransactionWithCategory[]>(urlFor(groupId, pages - 1)) : undefined);

  return {
    transactions: shown ?? [],
    isLoading: isLoading && !shown,
    isLoadingMore: isLoading && !!shown,
    error,
    refetch,
    loadMore: () => setMore({ groupId, pages: pages + 1 }),
  };
}
