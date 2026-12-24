import type { FocusEvent } from 'react';

/** 검색 칸의 onFocus에 준다. 결과 목록을 손가락으로 밀면 자판을 내린다 — 자판이 화면 절반을 덮어 결과가 몇 줄 안 보였다 */
export function hideKeyboardOnDrag(e: FocusEvent<HTMLInputElement>) {
  const input = e.currentTarget;
  const onDrag = (move: TouchEvent) => {
    // 칸 안에서 미는 것은 글자 사이로 커서를 옮기는 중이다
    if (move.target !== input) input.blur();
  };
  document.addEventListener('touchmove', onDrag, { passive: true });
  input.addEventListener('blur', () => document.removeEventListener('touchmove', onDrag), { once: true });
}
