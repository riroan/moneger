'use client';

import type { ReactNode } from 'react';
import { useBottomSheet, useEscapeKey } from '@/hooks';

export const INPUT =
  'w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3 px-4';
export const LABEL = 'block text-sm font-medium text-text-secondary mb-2';
export const SECONDARY_BTN =
  'flex-1 min-h-11 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 p-3.5';
export const PRIMARY_BTN =
  'flex-1 min-h-11 bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5';

/** 계좌 화면의 입력 시트 — 다른 입력 모달과 같은 모양(모바일 바텀시트, 위쪽 끌어 닫기, 초점 가두기) */
export default function Sheet({
  title,
  onClose,
  children,
  footer,
  error,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  /** 저장 실패 이유 — 늘 보이는 버튼 줄 위에 */
  error?: string;
}) {
  useEscapeKey(true, onClose);
  const sheetRef = useBottomSheet(onClose);
  return (
    <div
      className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5 max-sm:sticky max-sm:-top-5 max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:py-2 max-sm:bg-bg-card">
          <h2 className="text-xl font-bold text-text-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>
        {children}
        <div className="sheet-footer mt-6">
          {error && (
            <p role="alert" className="basis-full text-sm text-accent-coral">
              {error}
            </p>
          )}
          {footer}
        </div>
      </div>
    </div>
  );
}
