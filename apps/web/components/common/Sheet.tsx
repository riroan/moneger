'use client';

import type { FormEvent, ReactNode } from 'react';
import { useBottomSheet, useEscapeKey } from '@/hooks';

export const INPUT =
  'w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3 px-4';
export const INPUT_ERROR = INPUT.replace('border-[var(--border)]', 'border-accent-coral');
export const LABEL = 'block text-sm font-medium text-text-secondary mb-2';
const BTN = 'min-h-11 rounded-[12px] font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
export const SECONDARY_BTN = `${BTN} flex-1 bg-bg-secondary p-3.5 text-text-primary hover:bg-bg-card-hover`;
export const PRIMARY_BTN = `${BTN} flex-1 bg-gradient-to-br from-accent-mint to-accent-blue p-3.5 text-bg-primary hover:shadow-lg`;
/** 되돌릴 수 없는 동작. 글자색으로만 알린다 — 테두리까지 빨가면 저장 버튼보다 눈에 띈다 */
export const DANGER_BTN = `${BTN} bg-bg-secondary px-4 py-3.5 text-accent-coral hover:bg-accent-coral/15`;

/**
 * 입력 시트의 뼈대는 이것 하나다(모바일 바텀시트, sm 이상은 가운데 모달). 끌어 닫기·초점 가두기·Esc·적던 내용 지키기 포함.
 * 전에는 시트마다 같은 틀을 베껴 써서 제목 높이와 안쪽 여백이 조금씩 달랐다. '내역 추가/수정'만 ModalOverlay를 쓴다.
 */
export default function Sheet({
  title,
  sub,
  onClose,
  children,
  footer,
  error,
  trapActive = true,
  onSubmit,
  after,
}: {
  title: string;
  /** 제목 아래 한 줄 — 무엇에 대한 시트인지 */
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  /** 저장 실패 이유 — 늘 보이는 버튼 줄 위에 */
  error?: string;
  /** 위에 확인 모달이 떠 있으면 false — Esc와 초점 가두기를 그쪽에 양보한다 */
  trapActive?: boolean;
  /** 주면 <form>으로 감싼다(Enter로 저장) */
  onSubmit?: (e: FormEvent) => void;
  /** 시트 위에 뜨는 확인 모달 */
  after?: ReactNode;
}) {
  useEscapeKey(trapActive, onClose);
  const sheetRef = useBottomSheet(onClose, { trapActive });

  const body = (
    <>
      {children}
      <div className="sheet-footer mt-6">
        {error && (
          <p role="alert" className="basis-full text-sm text-accent-coral">
            {error}
          </p>
        )}
        {footer}
      </div>
    </>
  );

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
        onKeyDown={(e) => {
          // 폼이 아닌 시트에서 키보드의 '완료'는 아무 일도 하지 않아 키보드가 그대로 화면을 가렸다
          const field = e.target as HTMLInputElement;
          if (e.key !== 'Enter' || onSubmit || e.nativeEvent.isComposing || field.getAttribute('enterkeyhint') !== 'done') return;
          if (window.matchMedia?.('(hover: none)').matches) field.blur();
        }}
      >
        <div className="flex items-center justify-between gap-3 max-sm:sticky max-sm:-top-5 max-sm:z-10 max-sm:-mx-5 max-sm:-mt-2 max-sm:mb-2 max-sm:px-5 max-sm:py-2 max-sm:bg-bg-card sm:mb-5">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-text-primary [overflow-wrap:anywhere] [word-break:keep-all]">{title}</h2>
            {sub && <p className="mt-1 text-sm text-text-muted tabular-nums [overflow-wrap:anywhere]">{sub}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap-target shrink-0 self-start text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>
        {onSubmit ? <form onSubmit={onSubmit}>{body}</form> : body}
      </div>
      {/* 바깥 오버레이의 '눌러서 닫기'로 번지지 않게 감싼다 */}
      {after && <div onClick={(e) => e.stopPropagation()}>{after}</div>}
    </div>
  );
}

/** 시트의 저장 버튼 글자. 새로 만들 때는 '추가', 고칠 때는 '저장' */
export const saveLabel = (busy: boolean, isNew = false) => {
  const verb = isNew ? '추가' : '저장';
  return busy ? `${verb} 중…` : verb;
};
