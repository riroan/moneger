import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { bootFetch } from '@/lib/client/boot';
import { errorText } from '@/lib/client/error-text';
import { reportSignedOut } from '@/lib/client/signed-out';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';

interface Page {
  items: TransactionWithCategory[];
  cursor: string | null;
  hasMore: boolean;
}

const FAILED = '내역을 더 불러오지 못했습니다';

/**
 * 펼친 줄의 '더 보기'(고정비의 지출 내역·저축의 저축 내역). 첫 쪽은 목록에 딸려 온 최근 것을 갈아 끼우고, 다음부터 이어 붙인다.
 * 받는 동안과 못 받았을 때는 보이던 줄을 그대로 둔다 — 전에는 누르는 순간 다섯 줄이 사라졌고, 실패하면 버튼까지 없어졌다.
 */
export function useMoreHistory(param: 'recurringExpenseId' | 'savingsGoalId') {
  const { showToast } = useToast();
  const [pages, setPages] = useState<Record<string, Page>>({});
  const [loadingIds, setLoadingIds] = useState<string[]>([]);

  // 내역을 고치거나 지우면 더 불러온 쪽은 버리고 최근 것부터 다시
  const version = useModalStore((state) => state.transactionVersion);
  const [seenVersion, setSeenVersion] = useState(version);
  if (seenVersion !== version) {
    setSeenVersion(version);
    setPages({});
  }

  const busy = useRef(new Set<string>());
  const loadMore = useCallback(
    async (id: string) => {
      if (busy.current.has(id)) return;
      busy.current.add(id);
      setLoadingIds([...busy.current]);
      const page = pages[id];
      const askedAt = useModalStore.getState().transactionVersion;
      try {
        const query = new URLSearchParams({ [param]: id, limit: '20' });
        if (page?.cursor) query.set('cursor', page.cursor);
        const res = await bootFetch(`/api/transactions?${query}`);
        reportSignedOut(res);
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) throw new Error(errorText(json?.error, FAILED));
        // 받는 사이에 내역이 바뀌었으면 옛 쪽을 붙이지 않는다
        if (useModalStore.getState().transactionVersion !== askedAt) return;
        setPages((all) => ({
          ...all,
          [id]: { items: [...(page?.items ?? []), ...(json.data ?? [])], cursor: json.nextCursor ?? null, hasMore: !!json.hasMore },
        }));
      } catch (error) {
        showToast(errorText(error, FAILED), 'error');
      } finally {
        busy.current.delete(id);
        setLoadingIds([...busy.current]);
      }
    },
    [pages, param, showToast]
  );

  /** recent: 목록에 딸려 온 최근 내역, count: 전체 건수 */
  const historyOf = (id: string, recent: TransactionWithCategory[], count: number) => {
    const page = pages[id];
    return {
      items: page?.items ?? recent,
      hasMore: page ? page.hasMore : count > recent.length,
      isLoading: loadingIds.includes(id),
    };
  };

  return { historyOf, loadMore };
}
