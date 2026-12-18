'use client';

import { useState } from 'react';
import { formatNumber, formatDate } from '@/utils/formatters';
import { MdSavings } from 'react-icons/md';
import { useEscapeKey, useBottomSheet } from '@/hooks';
import type { TransactionWithCategory } from '@/types';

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
  useEscapeKey(!isDeleteConfirmOpen, onClose);
  useEscapeKey(isDeleteConfirmOpen, () => setIsDeleteConfirmOpen(false));
  const sheetRef = useBottomSheet(onClose, { trapActive: !isDeleteConfirmOpen });

  const handleDelete = () => {
    setIsDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = () => {
    onDelete();
    setIsDeleteConfirmOpen(false);
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center z-[200] animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl sm:text-2xl font-bold text-text-primary">
            저축 내역
          </h2>
          <button aria-label="닫기"
            type="button"
            onClick={onClose}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* 저축 아이콘 */}
        <div className="flex justify-center mb-6">
          <div
            className="w-16 h-16 rounded-[16px] flex items-center justify-center text-3xl bg-blue-500/15 text-accent-blue"
          >
            <MdSavings />
          </div>
        </div>

        {/* 금액 */}
        <div className="text-center mb-6">
          <p className="text-3xl font-bold text-accent-blue">
            <span className="mr-0.5">₩</span>{formatNumber(transaction.amount)}
          </p>
          <p className="text-sm text-text-muted mt-2">
            {formatDate(transaction.date)}
          </p>
        </div>

        {/* 내용 */}
        <div
          className="bg-bg-secondary rounded-[12px] p-4 mb-6"
        >
          <p className="text-sm text-text-muted mb-1">내용</p>
          <p className="text-base text-text-primary font-medium">
            {transaction.description || '저축'}
          </p>
        </div>

        {/* 안내 문구 */}
        <div
          className="bg-accent-blue/10 rounded-[12px] text-center p-4 mb-6"
        >
          <p className="text-sm text-text-secondary">
            저축 내역은 수정할 수 없습니다.<br />
            삭제 시 저축 목표의 금액이 차감됩니다.
          </p>
        </div>

        {/* 버튼 */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
            disabled={isSubmitting}
          >
            닫기
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isSubmitting}
            className="flex-1 bg-bg-secondary text-accent-coral border border-accent-coral rounded-[12px] font-medium hover:bg-accent-coral hover:text-bg-primary transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            삭제
          </button>
        </div>
      </div>

      {/* 삭제 확인 모달 */}
      {isDeleteConfirmOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[250] animate-[fadeIn_0.2s_ease-out]"
          onClick={() => setIsDeleteConfirmOpen(false)}
        >
          <div
            className="bg-bg-card border border-[var(--border)] rounded-[20px] w-full max-w-sm animate-[fadeInUp_0.3s_ease-out] p-6 m-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-text-primary mb-3">
              저축 내역 삭제
            </h3>
            <p className="text-sm text-text-secondary mb-5">
              이 저축 내역을 삭제하시겠습니까?<br />
              저축 목표의 금액에서 {formatNumber(transaction.amount)}원이 차감됩니다.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3"
                disabled={isSubmitting}
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isSubmitting}
                className="flex-1 bg-accent-coral text-white rounded-[12px] font-medium hover:opacity-90 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3"
              >
                {isSubmitting ? '삭제 중...' : '삭제'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
