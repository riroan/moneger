import { useEffect, useRef } from 'react';

const GAP = 16;

/**
 * 화면보다 긴 기둥도 끝까지 보이게 붙인다. 짧으면 위에, 길면 아래 끝이 보일 때 멈춘다.
 * CSS의 고정 top만 쓰면 긴 기둥의 아랫부분은 목록을 끝까지 내려야만 보인다.
 */
export function useStickyTop<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const place = () => {
      el.style.top = `${Math.min(GAP, window.innerHeight - el.offsetHeight - GAP)}px`;
    };
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, []);
  return ref;
}
