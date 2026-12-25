import type { FocusEvent, MouseEvent } from 'react';

/** 초점이 왔을 때의 값. 첫 번째 누름이 지나면 지운다 */
const valueAtFocus = new WeakMap<HTMLInputElement, string>();

/** 누른 자리에 커서가 놓인 다음에 선택해야 남는다 */
function selectSoon(input: HTMLInputElement, isWanted = () => true) {
  if (!input.value) return;
  window.setTimeout(() => {
    if (document.activeElement === input && isWanted()) input.select();
  });
}

/**
 * 채워진 금액 칸을 누르면 전체를 선택한다 — 고칠 때는 대개 통째로 새 금액이라, 폰에서 여덟 자리를 하나씩 지워야 했다.
 * 한 번 더 누르면 그 자리에 커서가 놓인다.
 *
 * 창이 열리며 이미 초점이 온 칸은 눌러도 focus가 다시 오지 않는다. 아이폰은 그때 화면 자판이 올라오지 않기도 해 한 번 누르게 되는데,
 * 커서만 놓여 새로 친 금액이 지금 금액 뒤에 이어 붙었다. 그래서 초점이 온 뒤의 첫 누름까지 전체 선택으로 본다.
 * 끌어서 일부를 고른 것은 그대로 둔다.
 */
export const selectAllProps = {
  onFocus({ currentTarget }: FocusEvent<HTMLInputElement>) {
    valueAtFocus.set(currentTarget, currentTarget.value);
    selectSoon(currentTarget);
  },
  onClick({ currentTarget }: MouseEvent<HTMLInputElement>) {
    const isUntouched = valueAtFocus.get(currentTarget) === currentTarget.value;
    valueAtFocus.delete(currentTarget);
    if (isUntouched) selectSoon(currentTarget, () => currentTarget.selectionStart === currentTarget.selectionEnd);
  },
};
