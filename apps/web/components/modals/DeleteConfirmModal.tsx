'use client';

import ConfirmModal from '@/components/settings/ConfirmModal';

interface DeleteConfirmModalProps {
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export default function DeleteConfirmModal({ onClose, onConfirm }: DeleteConfirmModalProps) {
  return (
    <ConfirmModal
      title="내역을 삭제할까요?"
      message="삭제 직후 알림의 '되돌리기'로 되살릴 수 있습니다."
      failure="내역을 삭제하지 못했습니다"
      onConfirm={onConfirm}
      onCancel={onClose}
    />
  );
}
