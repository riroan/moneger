'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ensureGuard, leaveDialogGuard } from '@/lib/client/dialog-layers';

/**
 * 보고 있는 달·해처럼 '어디를 보는지'를 주소의 `?name=값`에 남긴다(고르지 않았으면 null이고 주소에도 없다).
 * 내역을 보고 '뒤로' 오거나 새로고침해도 보던 자리 그대로고, 메뉴에서 새로 열면 처음부터다.
 * 값은 상태가 들고 주소는 뒤따라간다 — 빠르게 여러 번 눌러도 밀리지 않는다. 세션을 확인한 뒤에 그리는 화면에서만 쓴다.
 * `isValid`는 컴포넌트 밖에 두어 늘 같은 함수로 준다.
 */
export function useUrlState(name: string, isValid: (value: string) => boolean) {
  const param = useSearchParams()?.get(name) ?? null;
  const [value, setValue] = useState(() => (param !== null && isValid(param) ? param : null));

  const seen = useRef(param);
  /** 우리가 주소에 적었지만 아직 돌아오지 않은 값 */
  const written = useRef<(string | null)[]>([]);

  useEffect(() => {
    if (param !== seen.current) {
      seen.current = param;
      const mine = written.current.lastIndexOf(param);
      written.current.splice(0, mine + 1);
      if (mine < 0) {
        // 같은 화면에서 메뉴를 눌렀거나 뒤로 왔다 — 우리가 적은 값이 아니면 주소를 따른다
        const next = param !== null && isValid(param) ? param : null;
        if (next !== value) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- 바깥(주소)의 변화를 따라가는 자리
          setValue(next);
          return;
        }
      }
    }
    if (param === value) return;
    let isGone = false;
    void leaveDialogGuard().then(() => {
      if (isGone) return;
      const url = new URL(window.location.href);
      if (value === null) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
      written.current.push(value);
      window.history.replaceState(null, '', url);
      ensureGuard();
    });
    return () => {
      isGone = true;
    };
  }, [name, param, value, isValid]);

  return [value, setValue] as const;
}
