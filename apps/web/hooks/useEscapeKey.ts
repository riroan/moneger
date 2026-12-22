'use client';

import { useEffect, useRef } from 'react';

// 열린 순서대로 쌓인다. 시트 위에 확인창이 떠 있으면 Esc는 확인창만 닫는다 —
// 전에는 둘 다 닫혀 입력하던 내용까지 사라졌다.
const layers: { current: () => void }[] = [];

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') layers[layers.length - 1]?.current();
}

/**
 * 모달이 활성화된 동안 Escape 키를 누르면 onClose를 호출합니다.
 * WCAG 2.1: 모달은 키보드만으로 닫을 수 있어야 합니다.
 */
export function useEscapeKey(active: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!active) return;
    const layer = { current: () => latest.current() };
    if (layers.length === 0) window.addEventListener('keydown', handleKeyDown);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener('keydown', handleKeyDown);
    };
  }, [active]);
}
