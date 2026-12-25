const digitsIn = (text: string) => text.replace(/\D/g, '');
const commasIn = (text: string) => text.split(',').length - 1;

/**
 * 쉼표가 있는 금액을 가운데서 고칠 때. change 처리 중에 부르고, 돌려받은 글자로 금액을 읽는다.
 * - 쉼표를 다시 찍으면 커서가 맨 뒤로 튄다 — 123,456의 4를 지우고 7을 치면 123,567이 됐다. 커서 오른쪽 숫자 개수를 세어 제자리에 놓는다.
 * - 쉼표만 지웠으면 그 옆 숫자를 지운다 — 쉼표는 다시 생기므로 지우기를 눌러도 아무 일이 없었다.
 * shown: 고치기 전에 보이던 글자
 */
export function readAmountEdit(input: HTMLInputElement, shown: string, inputType?: string): string {
  let before = input.value.slice(0, input.selectionStart ?? input.value.length);
  let after = input.value.slice(before.length);
  // 끝의 소수점만 지웠거나('12,000.') 쉼표 없는 같은 금액을 붙여 넣은 것은 쉼표를 지운 것이 아니다
  const isCommaDeleted =
    inputType?.startsWith('delete') && input.value.length === shown.length - 1 && commasIn(input.value) < commasIn(shown) && digitsIn(input.value) === digitsIn(shown);
  if (isCommaDeleted) {
    if (inputType === 'deleteContentForward') after = after.replace(/\d/, '');
    else before = before.replace(/\d$/, '');
  }

  const digitsAfter = digitsIn(after).length;
  if (digitsAfter > 0) {
    // React가 값을 되돌려 놓는 것까지 끝난 뒤
    queueMicrotask(() => {
      if (document.activeElement !== input) return;
      let at = input.value.length;
      for (let left = digitsAfter; left > 0 && at > 0; at -= 1) {
        if (/\d/.test(input.value[at - 1])) left -= 1;
      }
      if (input.value[at - 1] === ',') at -= 1;
      input.setSelectionRange(at, at);
    });
  }
  return before + after;
}
