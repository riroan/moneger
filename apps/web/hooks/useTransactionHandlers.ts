'use client';

import { useCallback } from 'react';
import { formatCurrency, getKSTDateParts } from '@moneger/shared';
import { useAuthStore, useModalStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { postOnce } from '@/lib/client/post-once';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import type { TransactionFormData } from './useTransactionForm';
import { errorText } from '@/lib/client/error-text';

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

interface SavedTransaction {
  date?: string;
  budgetLeft?: number | null;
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
  const {
    editingTransaction,
    setSubmitting,
    closeTransactionModal,
    closeEditModal,
    closeDeleteConfirm,
    closeSavingsTransactionModal,
    notifyTransactionChange,
  } = useModalStore();

  // 성공 여부를 돌려준다 — 폼은 false일 때 입력을 지우지 않는다(실패했는데 다시 다 쳐야 하던 문제).
  const handleSubmitTransaction = useCallback(async (data: TransactionFormData): Promise<boolean> => {
    if (!userId) return false;

    setSubmitting(true);
    try {
      const response = await postOnce('/api/transactions', data);

      const json = await response.json();
      if (!response.ok) throw new Error(json.error);

      const groupId = useModalStore.getState().preset?.groupId;
      closeTransactionModal();
      notifyTransactionChange();
      // 검색·필터를 걸어 둔 화면에서는 새 내역이 목록에 안 보일 수 있다
      showToast('내역을 추가했습니다', 'success', {
        detail: savedText(json.data),
        // 오늘이 아니면 밀린 날을 몰아 적는 중일 때가 많다. +로 다시 열면 날짜가 오늘로 돌아가 매번 바꿔야 했다
        action: data.date
          ? { label: '이날 하나 더', onClick: () => useModalStore.getState().openTransactionModalWith({ date: data.date, groupId }) }
          : undefined,
      });
      if (onSuccess) await onSuccess();
      if (onAllTransactionsRefresh) onAllTransactionsRefresh();
      return true;
    } catch (error) {
      showToast(errorText(error, '내역을 추가하지 못했습니다'), 'error');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [userId, setSubmitting, closeTransactionModal, notifyTransactionChange, onSuccess, onAllTransactionsRefresh, showToast]);

  const handleEditTransaction = useCallback(async (data: TransactionFormData): Promise<boolean> => {
    if (!userId || !editingTransaction) return false;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: withTimeLimit(SAVE_LIMIT_MS),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error);
      }

      closeEditModal();
      notifyTransactionChange();
      // 날짜를 다른 달로 옮기면 보고 있던 목록에서 사라진다
      const moved = monthMoved(new Date(editingTransaction.date), data.date);
      showToast('내역을 수정했습니다', 'success', { detail: moved ? `${moved.month} ${moved.day}일로 옮겼습니다` : undefined });
      if (onSuccess) await onSuccess();
      if (onAllTransactionsRefresh) onAllTransactionsRefresh();
      return true;
    } catch (error) {
      showToast(errorText(error, '내역을 수정하지 못했습니다'), 'error');
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [userId, editingTransaction, setSubmitting, closeEditModal, notifyTransactionChange, onSuccess, onAllTransactionsRefresh, showToast]);

  const handleDeleteTransaction = useCallback(async () => {
    if (!userId || !editingTransaction) return;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: 'DELETE',
        signal: withTimeLimit(SAVE_LIMIT_MS),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error);
      }

      closeDeleteConfirm();
      closeEditModal();
      notifyTransactionChange();
      if (onSuccess) await onSuccess();
      if (onAllTransactionsRefresh) onAllTransactionsRefresh();

      // 실수 삭제 되돌리기(KRDS 스낵바) — 서버는 삭제 후 10분 안에만 복구를 받는다
      const deletedId = editingTransaction.id;
      showToast('내역을 삭제했습니다', 'info', {
        action: {
          label: '되돌리기',
          onClick: async () => {
            try {
              const res = await fetch(`/api/transactions/${deletedId}/restore`, { method: 'POST', signal: withTimeLimit(SAVE_LIMIT_MS) });
              if (!res.ok) throw new Error((await res.json()).error);
              notifyTransactionChange();
              if (onSuccess) await onSuccess();
              if (onAllTransactionsRefresh) onAllTransactionsRefresh();
              showToast('삭제를 되돌렸습니다', 'success');
            } catch (e) {
              showToast(errorText(e, '되돌리지 못했습니다'), 'error');
            }
          },
        },
      });
    } catch (error) {
      showToast(errorText(error, '내역을 삭제하지 못했습니다'), 'error');
    } finally {
      setSubmitting(false);
    }
  }, [userId, editingTransaction, setSubmitting, closeDeleteConfirm, closeEditModal, notifyTransactionChange, onSuccess, onAllTransactionsRefresh, showToast]);

  const handleDeleteSavingsTransaction = useCallback(async () => {
    if (!userId || !editingTransaction) return;

    setSubmitting(true);
    try {
      const response = await fetch(`/api/transactions/${editingTransaction.id}`, {
        method: 'DELETE',
        signal: withTimeLimit(SAVE_LIMIT_MS),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error);
      }

      closeSavingsTransactionModal();
      notifyTransactionChange();
      if (onSuccess) await onSuccess();
      if (onAllTransactionsRefresh) onAllTransactionsRefresh();
      showToast('저축 내역을 삭제했습니다', 'success');
    } catch (error) {
      showToast(errorText(error, '저축 내역을 삭제하지 못했습니다'), 'error');
    } finally {
      setSubmitting(false);
    }
  }, [userId, editingTransaction, setSubmitting, closeSavingsTransactionModal, notifyTransactionChange, onSuccess, onAllTransactionsRefresh, showToast]);

  return {
    handleSubmitTransaction,
    handleEditTransaction,
    handleDeleteTransaction,
    handleDeleteSavingsTransaction,
  };
}
