import { useState } from 'react';

/** 은행 앱에서 복사해 붙인 글에서 금액만 뗀다: '-35,100원', '₩ 4,500', '스타벅스 4,500원 승인'. 친 숫자는 그대로다 */
const amountIn = (text: string) => /(\d[\d,]*)\s*원/.exec(text)?.[1] ?? text.replace(/[₩\s+-]/g, '');

/**
 * 원 단위 금액 칸에서 소수점을 다룬다. 점만 지우면 '12.5'를 한 글자씩 칠 때 125가 되어 열 배로 저장된다.
 * 점은 화면에 남겨 두고 그 뒤 숫자는 받지 않는다. 칸을 벗어나면 점도 사라진다.
 */
export function useWholeWon(display: string) {
  const [hasDot, setHasDot] = useState(false);
  return {
    value: hasDot ? `${display}.` : display,
    /** 입력값에서 금액이 아닌 것과 점 뒤를 뗀 글자 */
    read: (text: string): string => {
      const raw = amountIn(text);
      const dot = raw.indexOf('.');
      setHasDot(dot >= 0);
      return dot >= 0 ? raw.slice(0, dot) : raw;
    },
    clearDot: () => setHasDot(false),
  };
}
