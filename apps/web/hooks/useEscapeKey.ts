'use client';

import { useEffect, useRef } from 'react';
import { pushDialogLayer } from '@/lib/client/dialog-layers';

/**
 * 창이 떠 있는 동안 Esc나 기기의 '뒤로'를 누르면 onClose를 호출합니다. 여러 겹이면 맨 위 것만 닫습니다.
 * WCAG 2.1: 모달은 키보드만으로 닫을 수 있어야 합니다.
 */
export function useEscapeKey(active: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active) return;
    return pushDialogLayer(() => latest.current());
  }, [active]);
}
