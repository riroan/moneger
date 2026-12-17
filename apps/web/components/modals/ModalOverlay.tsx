'use client';

import { useEscapeKey } from '@/hooks';

interface ModalOverlayProps {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
  /** When false, the Escape key does not close this overlay. Useful when a child confirmation modal is open. */
  escapeActive?: boolean;
}

export default function ModalOverlay({
  children,
  onClose,
  title,
  escapeActive = true,
}: ModalOverlayProps) {
  useEscapeKey(escapeActive, onClose);
  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* 모바일은 아래에서 올라오는 바텀시트(전체 폭), sm 이상은 가운데 모달.
          좁은 화면에서 가운데 모달은 좌우 여백 때문에 입력 칸이 홀쭉해진다.
          overflow-y-auto는 overflow-x도 auto로 만들어, 1px만 넘쳐도 시트가 가로로 밀린다 → x는 숨김. */}
      <div
        className="w-full max-w-[520px] max-h-[92dvh] overflow-y-auto overflow-x-hidden bg-bg-card border border-b-0 border-[var(--border)] rounded-t-[24px] px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl animate-[slideUp_0.25s_ease-out] sm:w-[90%] sm:border-b sm:rounded-[24px] sm:p-8 sm:animate-[fadeIn_0.3s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 시트 손잡이: 아래에서 올라온 화면이라는 신호 (모바일만) */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-text-muted/40 sm:hidden" aria-hidden="true" />

        {/* Modal Header */}
        <div className="flex justify-between items-center mb-4 sm:mb-6">
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
