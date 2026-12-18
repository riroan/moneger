'use client';

import { useEffect, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 대화상자 초점 관리(KRDS 모달 접근성).
 * - 열리면 대화상자 자체로 초점을 옮긴다. 첫 입력칸이 아니라 컨테이너인 이유: 모바일에서 키보드가 바로 올라오지 않게.
 * - trapActive 동안 Tab/Shift+Tab이 대화상자 안에서만 돈다(위에 확인 모달이 떠 있으면 false로 넘겨 양보).
 * - 닫히면(언마운트) 열기 전 초점(보통 FAB·목록 항목)으로 돌려놓는다.
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, trapActive = true) {
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => {
      previous?.focus?.({ preventScroll: true });
    };
  }, [ref]);

  useEffect(() => {
    if (!trapActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const node = ref.current;
      if (e.key !== 'Tab' || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || current === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (current === last || !node.contains(current))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [ref, trapActive]);
}
