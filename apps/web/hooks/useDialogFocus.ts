'use client';

import { useEffect, useState, type RefObject } from 'react';
import { hasKeyboard } from '@/lib/client/has-keyboard';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 비어 있는 첫 글자 칸. 이미 값이 있으면(수정) 열자마자 친 글자가 값을 바꾸지 않게 건드리지 않는다 */
function firstEmptyField(node: HTMLElement): HTMLInputElement | null {
  const field = node.querySelector<HTMLInputElement>('input[type=text]:not([role=combobox])');
  return field && !field.value && !field.disabled ? field : null;
}

/**
 * 대화상자 초점 관리(KRDS 모달 접근성).
 * - 열리면 대화상자 자체로 초점을 옮긴다. 첫 입력칸이 아니라 컨테이너인 이유: 모바일에서 키보드가 바로 올라오지 않게.
 *   자판이 늘 있는 기기는 빈 첫 칸으로 — 금액 칸까지 Tab을 열세 번 눌러야 했고, 열자마자 친 숫자는 사라졌다.
 * - trapActive 동안 Tab/Shift+Tab이 대화상자 안에서만 돈다(위에 확인 모달이 떠 있으면 false로 넘겨 양보).
 * - 닫히면(open=false 또는 언마운트) 열기 전 초점(보통 FAB·목록 항목)으로 돌려놓는다. 그 버튼이 사라졌으면 본문으로.
 * open: 닫혀 있어도 마운트돼 있는 모달(isOpen으로 null을 렌더)은 열림 상태를 넘긴다.
 * 안쪽 입력칸에 autoFocus가 있으면 그 초점은 그대로 둔다.
 */
export function useDialogFocus(ref: RefObject<HTMLElement | null>, trapActive = true, open = true) {
  // 열기 전 초점은 렌더 중에 잡는다 — effect 시점엔 autoFocus가 이미 안쪽 입력칸으로 초점을 옮겨 놓았다
  const activeNow = () => (typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null));
  const [opener, setOpener] = useState<HTMLElement | null>(() => (open ? activeNow() : null));
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setOpener(activeNow());
  }

  useEffect(() => {
    if (!open) return;
    // 패널이 이번 렌더에 막 생겼을 수 있어 다음 프레임에 옮긴다
    const raf = requestAnimationFrame(() => {
      const node = ref.current;
      if (!node || node.contains(document.activeElement)) return;
      ((hasKeyboard() && firstEmptyField(node)) || node).focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(raf);
      // 줄을 지웠거나 첫 항목을 추가해 연 버튼이 사라졌으면 본문으로 — 그대로 두면 다음 Tab이 메뉴 처음부터 돈다
      const back = opener?.isConnected ? opener : document.querySelector<HTMLElement>('main');
      back?.focus?.({ preventScroll: true });
    };
  }, [ref, open, opener]);

  useEffect(() => {
    if (!open || !trapActive) return;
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
  }, [ref, trapActive, open]);
}
