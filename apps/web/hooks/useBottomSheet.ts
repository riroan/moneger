'use client';

import { useEffect, useRef } from 'react';
import { useDialogFocus } from './useDialogFocus';
import { useKeepInput } from './useKeepInput';

/** 이만큼(px) 끌어내리면 닫는다. 덜 끌면 제자리로 */
const SWIPE_CLOSE_PX = 100;
/** 시트 위쪽 이 높이 안(손잡이·제목 줄)에서 시작한 끌기만 닫기로 본다 — 본문은 스크롤해야 하므로 */
const DRAG_ZONE_PX = 72;

/**
 * 모바일 바텀시트 공통 동작: 초점 관리(useDialogFocus) + 위쪽을 아래로 끌어 닫기 + 적던 내용 지키기(useKeepInput).
 * 고르는 즉시 적용돼 잃을 것이 없는 시트는 keepInput: false.
 * 패널 요소에 ref를 붙이고 tabIndex={-1}을 준다.
 *
 * 끌기는 네이티브 touch 리스너(passive: false)로 받는다 — pointer 이벤트는 브라우저 스크롤을 막을 수 없어
 * 손가락으로 끌면 pointercancel로 끊긴다. sm(640px) 이상, 시트가 스크롤된 상태, 버튼·입력칸 위에서
 * 시작한 터치는 끌기로 보지 않는다.
 */
export function useBottomSheet<T extends HTMLElement = HTMLDivElement>(
  onClose: () => void,
  { trapActive = true, open = true, keepInput = true }: { trapActive?: boolean; open?: boolean; keepInput?: boolean } = {}
) {
  const ref = useRef<T>(null);
  useDialogFocus(ref, trapActive, open);
  useKeepInput(ref, open && keepInput);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const node = ref.current;
    if (!open || !node) return;
    let startY: number | null = null;
    let dy = 0;

    const onStart = (e: TouchEvent) => {
      if (window.innerWidth >= 640 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement;
      if (target.closest('button, input, select, textarea, a, [role=listbox]')) return;
      if (node.scrollTop > 0) return;
      if (e.touches[0].clientY - node.getBoundingClientRect().top > DRAG_ZONE_PX) return;
      startY = e.touches[0].clientY;
      dy = 0;
      node.style.transition = 'none';
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      dy = Math.max(0, e.touches[0].clientY - startY);
      if (dy > 0) e.preventDefault(); // 아래로 끄는 동안 페이지·시트 스크롤 대신 시트를 움직인다
      node.style.transform = `translateY(${dy}px)`;
    };
    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      if (dy > SWIPE_CLOSE_PX) {
        onCloseRef.current();
        return;
      }
      node.style.transition = 'transform 0.2s ease-out';
      node.style.transform = '';
    };

    node.addEventListener('touchstart', onStart, { passive: true });
    node.addEventListener('touchmove', onMove, { passive: false });
    node.addEventListener('touchend', onEnd);
    node.addEventListener('touchcancel', onEnd);
    return () => {
      node.removeEventListener('touchstart', onStart);
      node.removeEventListener('touchmove', onMove);
      node.removeEventListener('touchend', onEnd);
      node.removeEventListener('touchcancel', onEnd);
    };
  }, [open]);

  return ref;
}
