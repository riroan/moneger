'use client';

import { useRef } from 'react';
import { useEscapeKey } from '@/hooks';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useKeepInput } from '@/hooks/useKeepInput';

interface ModalOverlayProps {
  children: React.ReactNode;
  onClose: () => void;
  title: string;
  /** When false, the Escape key does not close this overlay. Useful when a child confirmation modal is open. */
  escapeActive?: boolean;
}

/** 손잡이를 이만큼(px) 끌어내리면 닫는다. 덜 끌면 제자리로 */
const SWIPE_CLOSE_PX = 100;

export default function ModalOverlay({
  children,
  onClose,
  title,
  escapeActive = true,
}: ModalOverlayProps) {
  useEscapeKey(escapeActive, onClose);
  const sheetRef = useRef<HTMLDivElement>(null);
  // 위에 삭제 확인 모달이 떠 있으면(escapeActive=false) 초점 가두기를 그쪽에 양보한다
  useDialogFocus(sheetRef, escapeActive);
  useKeepInput(sheetRef, true);

  // 모바일 바텀시트: 손잡이·제목 줄을 아래로 끌어 닫기. 본문은 스크롤해야 하므로 끌기 영역은 위쪽 줄로 한정.
  const drag = useRef<{ startY: number; dy: number } | null>(null);
  const onDragStart = (e: React.PointerEvent) => {
    if (window.innerWidth >= 640 || (e.target as HTMLElement).closest('button')) return;
    drag.current = { startY: e.clientY, dy: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    if (sheetRef.current) sheetRef.current.style.transition = 'none';
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.startY);
    sheetRef.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onDragEnd = () => {
    if (!drag.current || !sheetRef.current) return;
    const { dy } = drag.current;
    drag.current = null;
    if (dy > SWIPE_CLOSE_PX) {
      onClose();
      return;
    }
    sheetRef.current.style.transition = 'transform 0.2s ease-out';
    sheetRef.current.style.transform = '';
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-black/70 sm:items-center"
      onClick={onClose}
    >
      {/* 모바일은 아래에서 올라오는 바텀시트(전체 폭), sm 이상은 가운데 모달.
          좁은 화면에서 가운데 모달은 좌우 여백 때문에 입력 칸이 홀쭉해진다.
          overflow-y-auto는 overflow-x도 auto로 만들어, 1px만 넘쳐도 시트가 가로로 밀린다 → x는 숨김. */}
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto overflow-x-hidden bg-bg-card border border-b-0 border-[var(--border)] rounded-t-[24px] px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl outline-none animate-[slideUp_0.25s_ease-out] sm:m-5 sm:border-b sm:rounded-[24px] sm:p-6 sm:animate-[fadeIn_0.2s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 끌기 영역: 손잡이 + 제목 줄 (모바일만 동작) */}
        <div
          className="-mx-5 -mt-3 touch-none px-5 pt-3 sm:m-0 sm:touch-auto sm:p-0"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          {/* 시트 손잡이: 아래에서 올라온 화면 + 끌어서 닫을 수 있다는 신호 (모바일만) */}
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-text-muted/40 sm:hidden" aria-hidden="true" />

          {/* Modal Header — 닫기 버튼은 자리만 비워 두고 마크업 맨 끝에 둔다(KRDS: 본문을 먼저 읽게) */}
          <div className="flex min-h-8 items-center mb-4 pr-10 sm:mb-5">
            <h2 className="text-xl font-bold">{title}</h2>
          </div>
        </div>

        {children}

        <button
          onClick={onClose}
          aria-label="닫기"
          className="absolute right-3.5 top-[1.375rem] inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary transition-colors hover:text-text-primary cursor-pointer sm:right-[1.125rem] sm:top-[1.125rem]"
        >
          ×
        </button>
      </div>
    </div>
  );
}
