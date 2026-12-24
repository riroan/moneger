'use client';

import ModalOverlay from './ModalOverlay';
import TransactionForm from '@/components/forms/TransactionForm';
import type { TransactionPreset } from '@/stores/useModalStore';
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
  /** 달력에서 고른 날, 보고 있던 그룹 */
  preset?: TransactionPreset | null;
}

export default function TransactionModal({
  isOpen,
  onClose,
  onSubmit,
  categories,
  userId,
  isSubmitting,
  preset,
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
        preset={preset}
      />
    </ModalOverlay>
  );
}
