import type { KeyboardEvent } from 'react';

/**
 * 버튼으로 바꾸기 어려운(안에 블록 요소가 많은) 클릭 가능한 카드·행에 붙이는 속성.
 * KRDS: 누를 수 있는 요소는 Tab으로 초점이 가고 Enter·Space로 동작해야 한다.
 */
export function pressable(onPress: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget) return; // 안쪽 버튼·입력칸의 Enter는 그쪽 몫
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPress();
      }
    },
  };
}
