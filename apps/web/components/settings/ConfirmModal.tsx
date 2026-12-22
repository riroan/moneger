'use client';

import { useRef } from 'react';
import { useDialogFocus, useEscapeKey } from '@/hooks';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  confirmButtonClass?: string;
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
  confirmButtonClass = 'bg-accent-coral text-bg-primary',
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
        className="outline-none bg-bg-card border border-[var(--border)] rounded-[20px] w-full max-w-sm animate-[fadeIn_0.2s_ease-out] p-5 sm:p-6 m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold leading-7 text-text-primary [overflow-wrap:anywhere] [word-break:keep-all]">{title}</h2>
        <div className="mt-2 mb-6 text-sm leading-6 text-text-secondary [overflow-wrap:anywhere] [word-break:keep-all]">{message}</div>

        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
            disabled={isLoading}
          >
            {cancelText}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`flex-1 rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5 ${confirmButtonClass}`}
          >
            {isLoading ? '처리 중...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
