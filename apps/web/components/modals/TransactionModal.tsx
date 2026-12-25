'use client';

import ModalOverlay from './ModalOverlay';
import TransactionForm from '@/components/forms/TransactionForm';
import type { TransactionPreset } from '@/stores/useModalStore';
import type { Category } from '@/types';
import type { TransactionFormData } from '@/hooks/useTransactionForm';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 저장하지 못했으면 던진다 — 입력을 그대로 두고 이유를 보인다 */
  onSubmit: (data: TransactionFormData) => Promise<void>;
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
