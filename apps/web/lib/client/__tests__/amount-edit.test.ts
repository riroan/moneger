import { formatNumber } from '@/utils/formatters';
import { readAmountEdit } from '../amount-edit';

/** 고치기 전 글자 → 브라우저가 고친 글자(|는 커서) → 다시 찍힌 글자와 커서 */
async function edit(shown: string, raw: string, inputType?: string) {
  const input = document.body.appendChild(document.createElement('input'));
  input.focus();
  const at = raw.indexOf('|');
  input.value = raw.replace('|', '');
  input.setSelectionRange(at, at);
  input.value = formatNumber(parseInt(readAmountEdit(input, shown, inputType).replace(/\D/g, ''), 10));
  await Promise.resolve();
  const caret = input.selectionStart!;
  return `${input.value.slice(0, caret)}|${input.value.slice(caret)}`;
}

describe('금액을 가운데서 고칠 때', () => {
  it.each([
    ['123,456', '123,|56', '12,3|56'],
    ['12,356', '12,37|56', '123,7|56'],
    ['123,456', '1239|,456', '1,239|,456'],
  ])('%s → %s 이면 %s', async (shown, raw, expected) => {
    expect(await edit(shown, raw)).toBe(expected);
  });

  it('쉼표를 지우면 옆 숫자가 지워진다', async () => {
    expect(await edit('130,000', '130|000', 'deleteContentBackward')).toBe('13|,000');
    expect(await edit('130,456', '130|456', 'deleteContentForward')).toBe('13,0|56');
  });

  it('맨 뒤에서 칠 때는 그대로다', async () => {
    expect(await edit('123', '1234|')).toBe('1,234|');
  });
});
