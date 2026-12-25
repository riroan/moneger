'use client';

import { useRef } from 'react';
import { CONFIRM_DANGER_BTN, DIALOG, SaveError, SECONDARY_BTN } from '@/components/common';
import { useDialogFocus, useEscapeKey } from '@/hooks';
import { useSave } from '@/hooks/useSave';

interface ConfirmModalProps {
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  /** 아직 누를 수 없을 때(비밀번호를 안 적음) */
  isDisabled?: boolean;
  /** 됐으면 창을 닫는다. 하지 못했으면 던진다 — 창을 그대로 두고 이유를 보인다 */
  onConfirm: () => Promise<void>;
  /** 이유를 모를 때의 안내 */
  failure?: string;
  onCancel: () => void;
}

/** 되돌리기 어려운 일을 한 번 더 묻는다. 묻는 동안에만 그린다 */
export default function ConfirmModal({
  title,
  message,
  confirmText = '삭제',
  isDisabled = false,
  onConfirm,
  failure = '삭제하지 못했습니다',
  onCancel,
}: ConfirmModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, true, true);
  const { isSaving, error, save } = useSave();
  // 지우는 중에는 바깥을 눌러도 닫히지 않는다 — '취소'도 이때는 누를 수 없다
  const cancel = () => {
    if (!isSaving) onCancel();
  };
  useEscapeKey(true, cancel);

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center z-[300] animate-[fadeIn_0.2s_ease-out]"
      onClick={cancel}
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

        <div className="flex flex-wrap gap-3">
          <SaveError>{error}</SaveError>
          <button type="button" onClick={cancel} className={SECONDARY_BTN} disabled={isSaving}>
            취소
          </button>
          <button type="button" onClick={() => void save(onConfirm, failure)} disabled={isSaving || isDisabled} className={CONFIRM_DANGER_BTN}>
            {isSaving ? '처리 중…' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
