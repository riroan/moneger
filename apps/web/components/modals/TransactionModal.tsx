'use client';

import ModalOverlay from './ModalOverlay';
import TransactionForm from '@/components/forms/TransactionForm';
import type { Category } from '@/types';
import type { TransactionFormData } from '@/hooks/useTransactionForm';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** false를 돌려주면 저장 실패 — 추가 폼은 입력을 지우지 않는다 */
  onSubmit: (data: TransactionFormData) => Promise<boolean | void>;
  categories: Category[];
  userId: string;
  isSubmitting: boolean;
  /** 달력에서 고른 날에 추가할 때(YYYY-MM-DD) */
  presetDate?: string | null;
}

export default function TransactionModal({
  isOpen,
  onClose,
  onSubmit,
  categories,
  userId,
  isSubmitting,
  presetDate,
}: TransactionModalProps) {
  if (!isOpen) return null;

  return (
    <ModalOverlay onClose={onClose} title="내역 추가">
      <TransactionForm
        mode="add"
        categories={categories}
        userId={userId}
        isSubmitting={isSubmitting}
        onSubmit={onSubmit}
        onCancel={onClose}
        presetDate={presetDate}
      />
    </ModalOverlay>
  );
}
