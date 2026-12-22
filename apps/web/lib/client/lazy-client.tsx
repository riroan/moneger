'use client';

import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

type LazyClient<P> = ComponentType<P> & { preload: () => Promise<void> };

/**
 * 누른 뒤에 필요한 화면 조각(시트·그래프)을 따로 받는다. next/dynamic과 다른 점은 Suspense를 쓰지 않는 것 —
 * React는 Suspense의 첫 내용을 300ms까지 묶어 두어서, 미리 받아 둔 시트도 처음 열 때 0.3초 늦게 떴다.
 */
export function lazyClient<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
  fallback: ReactNode = null
): LazyClient<P> {
  let Loaded: ComponentType<P> | null = null;
  const preload = async () => {
    Loaded ??= (await load()).default;
  };

  function LazyClientComponent(props: P) {
    const [, setIsLoaded] = useState(false);
    useEffect(() => {
      if (Loaded) return;
      let cancelled = false;
      preload().then(
        () => {
          if (!cancelled) setIsLoaded(true);
        },
        (error) => {
          // 렌더 중에 던져야 오류 화면(app/error.tsx)이 받는다
          if (!cancelled) setIsLoaded(() => { throw error; });
        }
      );
      return () => {
        cancelled = true;
      };
    }, []);

    return Loaded ? <Loaded {...props} /> : fallback;
  }
  LazyClientComponent.preload = preload;
  return LazyClientComponent;
}

/** 화면이 뜨고 손이 빌 때 그 화면의 시트 코드를 받아 둔다. 데이터 절약을 켠 사람에게는 하지 않는다 */
export function usePreload(components: { preload: () => Promise<void> }[]) {
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const id = window.setTimeout(() => components.forEach((c) => void c.preload().catch(() => {})), 1500);
    return () => window.clearTimeout(id);
    // 화면마다 고정된 목록이다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
