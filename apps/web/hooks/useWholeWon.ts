import { useState } from 'react';

/**
 * 원 단위 금액 칸에서 소수점을 다룬다. 점만 지우면 '12.5'를 한 글자씩 칠 때 125가 되어 열 배로 저장된다.
 * 점은 화면에 남겨 두고 그 뒤 숫자는 받지 않는다. 칸을 벗어나면 점도 사라진다.
 */
export function useWholeWon(display: string) {
  const [hasDot, setHasDot] = useState(false);
  return {
    value: hasDot ? `${display}.` : display,
    /** 입력값에서 점 뒤를 뗀 글자 */
    read: (raw: string): string => {
      const dot = raw.indexOf('.');
      setHasDot(dot >= 0);
      return dot >= 0 ? raw.slice(0, dot) : raw;
    },
    clearDot: () => setHasDot(false),
  };
}
