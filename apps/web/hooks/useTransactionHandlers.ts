'use client';

import { useCallback } from 'react';
import { formatCurrency, getKSTDateParts } from '@moneger/shared';
import { useAuthStore, useModalStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { changedFields, isRefusedError, postOnce, send, unwrap } from '@/lib/client/post-once';
import { toDateInputValue, type TransactionFormData } from './useTransactionForm';
import { useUndo } from './useUndo';
import type { TransactionWithCategory } from '@/types';

interface UseTransactionHandlersOptions {
  onSuccess?: () => Promise<void>;
  onAllTransactionsRefresh?: () => void;
}

/** 달이 달라졌으면 새 날짜의 이름('11월', 해가 다르면 '2025년 11월')과 일. 같은 달이면 null */
function monthMoved(from: Date, to?: string): { month: string; day: number } | null {
  const a = getKSTDateParts(from);
  const b = to ? getKSTDateParts(new Date(to)) : a;
  if (a.year === b.year && a.month === b.month) return null;
  const thisYear = getKSTDateParts(new Date()).year;
  return { month: `${b.year === thisYear ? '' : `${b.year}년 `}${b.month}월`, day: b.day };
}

/**
 * 창을 연 뒤 바꾼 것만. 다 보내면 휴대폰에서 방금 고친 금액을, 내용만 바꾼 컴퓨터 화면이 옛 금액으로 되돌렸다.
 * 종류와 카테고리는 서로 맞아야 해서 종류를 바꿨으면 함께 보낸다. 꺼낸 내역은 음수인데 창에서는 크기만 고친다.
 * 바꾸지 않은 날짜를 보내면 적은 시각이 사라진다
 */
export function changedOnly(before: TransactionWithCategory, data: Partial<TransactionFormData>): Partial<TransactionFormData> {
  const isTypeChanged = data.type !== undefined && data.type !== before.type;
  return {
    ...changedFields({ ...before, amount: Math.abs(before.amount), date: toDateInputValue(new Date(before.date)) }, data),
    // 수입과 지출은 카테고리가 다르다
    ...(isTypeChanged && { categoryId: data.categoryId }),
  };
}

/** 잔액만 안 움직이면 고장처럼 보인다 */
export const BEFORE_RECONCILED = '잔액을 맞추기 전 날짜라 잔액에는 반영하지 않습니다';

interface SavedTransaction {
  id?: string;
  date?: string;
  budgetLeft?: number | null;
  beforeReconciled?: boolean;
  category?: { name: string } | null;
}

/**
 * '식비 예산 ₩112,000 남음'. 예산이 없는 카테고리면 없다.
 * 이번 달이 아닌 날짜면 달을 밝힌다 — 보고 있는 목록에 안 나와 빠진 것처럼 보였고, 예산도 이번 달 것으로 읽혔다
 */
function savedText(saved?: SavedTransaction): string | undefined {
  const { month, day } = monthMoved(new Date(), saved?.date) ?? {};
  const left = saved?.budgetLeft;
  if (left == null || !saved?.category) return month && `${month} ${day}일 내역입니다`;
  return `${month ? `${month} ` : ''}${saved.category.name} 예산 ${formatCurrency(Math.abs(left))}\u00a0${left < 0 ? '초과' : '남음'}`;
}

export function useTransactionHandlers(options: UseTransactionHandlersOptions = {}) {
  const { onSuccess, onAllTransactionsRefresh } = options;

  const userId = useAuthStore((state) => state.userId);
  const { showToast } = useToast();
  const undo = useUndo();
  const {
    editingTransaction,
    closeEditModal,
    closeDeleteConfirm,
    closeSavingsTransactionModal,
    notifyTransactionChange,
  } = useModalStore();

  const refresh = useCallback(async () => {
    notifyTransactionChange();
    if (onSuccess) await onSuccess();
    if (onAllTransactionsRefresh) onAllTransactionsRefresh();
  }, [notifyTransactionChange, onSuccess, onAllTransactionsRefresh]);

  /** 위시리스트에서 사서 적은 것을 되돌린다: 내역과 위시리스트를 함께 */
  const undoPurchase = useCallback((transactionId: string, wishlistItemId: string) =>
    undo(async () => {
      try {
        // 위시리스트부터 — 내역을 먼저 지우고 여기서 끊기면 산 것도 살 것도 사라졌다
        await unwrap(await send(`/api/wishlist/${wishlistItemId}/resolve`, 'DELETE'));
        const deleted = await send(`/api/transactions/${transactionId}`, 'DELETE');
        // 답만 끊겨 다시 눌렀거나 그사이 직접 지웠다
        if (deleted.status !== 404) await unwrap(deleted);
      } finally {
        // 반만 됐어도 위시리스트에는 다시 담겨 있다
        void refresh();
      }
      return '내역을 지우고 위시리스트에 다시 담았습니다';
    }), [refresh, undo]);

  // 실패하면 던진다 — 폼이 입력을 그대로 두고 버튼 위에 이유를 보인다. 됐으면 폼이 제 창을 닫는다(useSave).
  // 새로 받기는 기다리지 않는다 — 기다리면 그만큼 창이 늦게 닫힌다
  const handleSubmitTransaction = useCallback(async (data: TransactionFormData): Promise<void> => {
    if (!userId) throw new Error('Unauthorized');

    const { groupId, wishlistItemId } = useModalStore.getState().preset ?? {};
    const saved = await unwrap<SavedTransaction | undefined>(await postOnce('/api/transactions', data));

    // 수입으로 바꿔 적었으면 산 것이 아니다
    if (wishlistItemId && data.type === 'EXPENSE' && saved?.id) {
      const transactionId = saved.id;
      // 내역은 이미 적혔다 — 여기서 실패를 던지면 다시 눌러 두 번 적는다
      const isResolved = await send(`/api/wishlist/${wishlistItemId}/resolve`, 'POST', { as: 'BOUGHT' }).then((res) => res.ok, () => false);
      showToast('내역을 추가했습니다', 'success', {
        detail: isResolved ? '위시리스트에서도 정리했습니다' : '위시리스트에는 그대로 남아 있습니다',
        action: isResolved ? { label: '되돌리기', onClick: () => void undoPurchase(transactionId, wishlistItemId) } : undefined,
      });
      void refresh();
      return;
    }

    // 검색·필터를 걸어 둔 화면에서는 새 내역이 목록에 안 보일 수 있다
    showToast('내역을 추가했습니다', 'success', {
      // 둘 다 적으면 작은 화면에서 네 줄이 된다. 뜻밖의 일(잔액 그대로)이 남은 예산보다 먼저다
      detail: saved?.beforeReconciled ? BEFORE_RECONCILED : savedText(saved),
      // 오늘이 아니면 밀린 날을 몰아 적는 중일 때가 많다. +로 다시 열면 날짜가 오늘로 돌아가 매번 바꿔야 했다
      action: data.date
        ? { label: '이날 하나 더', isShortcut: true, onClick: () => useModalStore.getState().openTransactionModalWith({ date: data.date, groupId }) }
        : undefined,
    });
    void refresh();
  }, [userId, refresh, showToast, undoPurchase]);

  const handleEditTransaction = useCallback(async (data: Partial<TransactionFormData>): Promise<void> => {
    if (!userId || !editingTransaction) throw new Error('Unauthorized');

    const saved = await unwrap<SavedTransaction | undefined>(await send(`/api/transactions/${editingTransaction.id}`, 'PATCH', changedOnly(editingTransaction, data)));

    // 날짜를 다른 달로 옮기면 보고 있던 목록에서 사라진다
    const moved = monthMoved(new Date(editingTransaction.date), data.date);
    showToast('내역을 수정했습니다', 'success', {
      detail: saved?.beforeReconciled ? BEFORE_RECONCILED : moved ? `${moved.month} ${moved.day}일로 옮겼습니다` : undefined,
    });
    void refresh();
  }, [userId, editingTransaction, refresh, showToast]);

  /** 지우고, 잘못 지웠으면 되돌릴 수 있게 한다(KRDS 스낵바). 서버는 삭제 후 10분 안에만 복구를 받는다 */
  const removeTransaction = useCallback(async (close: () => void, noun: '내역' | '저축 내역') => {
    if (!userId || !editingTransaction) throw new Error('Unauthorized');

    await unwrap(await send(`/api/transactions/${editingTransaction.id}`, 'DELETE'));

    close();
    void refresh();
    showToast(`${noun}을 삭제했습니다`, 'info', {
      action: {
        label: '되돌리기',
        ids: [editingTransaction.id],
        together: (count) => `내역 ${count}건을 삭제했습니다`,
        onClick: (ids) => {
          let left = ids;
          void undo(async () => {
            const failed: string[] = [];
            let failure: unknown;
            for (const id of left) {
              try {
                await unwrap(await send(`/api/transactions/${id}/restore`, 'POST'));
              } catch (e) {
                failed.push(id);
                // 하나라도 신호가 끊긴 것이면 '다시 시도'를 붙인다
                if (!failure || !isRefusedError(e)) failure = e;
              }
            }
            if (failed.length < left.length) await refresh();
            left = failed;
            if (failed.length === 0) return '삭제를 되돌렸습니다';
            if (failed.length === ids.length) throw failure;
            throw Object.assign(new Error(`${ids.length}건 중 ${ids.length - failed.length}건만 되돌렸습니다`), { status: (failure as { status?: number }).status });
          });
        },
      },
    });
  }, [userId, editingTransaction, refresh, showToast, undo]);

  const handleDeleteTransaction = useCallback(
    () => removeTransaction(() => {
      closeDeleteConfirm();
      closeEditModal();
    }, '내역'),
    [removeTransaction, closeDeleteConfirm, closeEditModal]
  );

  const handleDeleteSavingsTransaction = useCallback(
    () => removeTransaction(closeSavingsTransactionModal, '저축 내역'),
    [removeTransaction, closeSavingsTransactionModal]
  );

  return {
    handleSubmitTransaction,
    handleEditTransaction,
    handleDeleteTransaction,
    handleDeleteSavingsTransaction,
  };
}
