'use client';

import { useRef } from 'react';
import { CONFIRM_DANGER_BTN, DIALOG, SECONDARY_BTN } from '@/components/common';
import { useDialogFocus, useEscapeKey } from '@/hooks';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** 아직 누를 수 없을 때(비밀번호를 안 적음) */
  isDisabled?: boolean;
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmText = '확인',
  cancelText = '취소',
  isDisabled = false,
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEscapeKey(isOpen, onCancel);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, isOpen, isOpen);
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-[300] animate-[fadeIn_0.2s_ease-out]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`${DIALOG} max-w-sm animate-[fadeIn_0.2s_ease-out]`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold leading-7 text-text-primary [overflow-wrap:anywhere] [word-break:keep-all]">{title}</h2>
        <div className="mt-2 mb-6 text-sm leading-6 text-text-secondary [overflow-wrap:anywhere] [word-break:keep-all]">{message}</div>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className={SECONDARY_BTN}
            disabled={isLoading}
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading || isDisabled}
            className={CONFIRM_DANGER_BTN}
          >
            {isLoading ? '처리 중…' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
