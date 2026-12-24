'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { formatDate } from '@/utils/formatters';
import { DANGER_BTN, DetailRows, SECONDARY_BTN, Sheet } from '@/components/common';
import type { TransactionWithCategory } from '@/types';
import ConfirmModal from '@/components/settings/ConfirmModal';

interface EditSavingsTransactionModalProps {
  isOpen: boolean;
  transaction: TransactionWithCategory | null;
  onClose: () => void;
  onDelete: () => void;
  isSubmitting?: boolean;
}

export default function EditSavingsTransactionModal({
  isOpen,
  transaction,
  onClose,
  onDelete,
  isSubmitting = false,
}: EditSavingsTransactionModalProps) {
  if (!isOpen || !transaction) return null;
  return (
    <EditSavingsTransactionModalContent
      transaction={transaction}
      onClose={onClose}
      onDelete={onDelete}
      isSubmitting={isSubmitting}
    />
  );
}

function EditSavingsTransactionModalContent({
  transaction,
  onClose,
  onDelete,
  isSubmitting,
}: {
  transaction: TransactionWithCategory;
  onClose: () => void;
  onDelete: () => void;
  isSubmitting: boolean;
}) {
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const handleDeleteConfirm = () => {
    onDelete();
    setIsDeleteConfirmOpen(false);
  };

  return (
    <Sheet
      title="저축 내역"
      onClose={onClose}
      trapActive={!isDeleteConfirmOpen}
      footer={
        <>
          <button type="button" onClick={() => setIsDeleteConfirmOpen(true)} disabled={isSubmitting} className={DANGER_BTN}>
            삭제
          </button>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={SECONDARY_BTN}>
            닫기
          </button>
        </>
      }
      after={
        <ConfirmModal
          isOpen={isDeleteConfirmOpen}
          title="이 저축 내역을 삭제할까요?"
          message={`저축 목표의 금액에서 ${formatCurrency(transaction.amount)}이 빠집니다.`}
          confirmText="삭제"
          isLoading={isSubmitting}
          onCancel={() => setIsDeleteConfirmOpen(false)}
          onConfirm={handleDeleteConfirm}
        />
      }
    >
      <p className="text-3xl font-bold tabular-nums text-accent-blue">{formatCurrency(transaction.amount)}</p>
      <div className="mt-3">
        <DetailRows
          rows={[
            { key: 'goal', label: '내용', value: transaction.description || '저축' },
            { key: 'date', label: '날짜', value: formatDate(transaction.date) },
          ]}
        />
      </div>
      <p className="mt-3 text-sm text-text-muted [word-break:keep-all]">저축 내역은 고칠 수 없습니다. 삭제하면 저축 목표의 금액에서 빠집니다.</p>
    </Sheet>
  );
}
