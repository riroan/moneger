import type { FocusEvent } from 'react';

/**
 * 채워진 금액 칸을 누르면 전체를 선택한다 — 고칠 때는 대개 통째로 새 금액이라, 폰에서 여덟 자리를 하나씩 지워야 했다.
 * 누른 자리에 커서가 놓인 다음에 선택해야 남는다. 한 번 더 누르면(이미 초점이 있으면) 그 자리에 커서가 놓인다.
 */
export function selectAllOnFocus(event: FocusEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  if (!input.value) return;
  window.setTimeout(() => {
    if (document.activeElement === input) input.select();
  });
}
