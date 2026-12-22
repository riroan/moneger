'use client';

import ConfirmModal from '@/components/settings/ConfirmModal';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isSubmitting: boolean;
}

export default function DeleteConfirmModal({ isOpen, onClose, onConfirm, isSubmitting }: DeleteConfirmModalProps) {
  return (
    <ConfirmModal
      isOpen={isOpen}
      title="내역을 삭제할까요?"
      message="삭제 직후 알림의 '되돌리기'로 되살릴 수 있습니다."
      confirmText="삭제"
      isLoading={isSubmitting}
      onConfirm={onConfirm}
      onCancel={onClose}
    />
  );
}
