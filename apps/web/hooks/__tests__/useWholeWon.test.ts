import { act, renderHook } from '@testing-library/react';
import { useWholeWon } from '@/hooks/useWholeWon';

const read = (text: string) => {
  const { result } = renderHook(() => useWholeWon(''));
  let value = '';
  act(() => {
    value = result.current.read(text);
  });
  return value;
};

describe('금액 칸에 붙여 넣기', () => {
  it.each([
    ['35,100원', '35,100'],
    ['-35,100 원', '35,100'],
    ['₩4,500', '4,500'],
    [' 4500 ', '4500'],
    ['[12/24] 스타벅스 4,500원 승인', '4,500'],
    ['12.5', '12'],
    ['12000', '12000'],
  ])('%s → %s', (text, value) => {
    expect(read(text)).toBe(value);
  });

  it('금액을 알 수 없는 글은 그대로 넘겨 이유를 보이게 한다', () => {
    expect(read('abc')).toBe('abc');
  });
});
