'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';

/**
 * 보고 있는 달·해처럼 '어디를 보는지'를 주소의 `?name=값`에 남긴다(고르지 않았으면 null이고 주소에도 없다).
 * 내역을 보고 '뒤로' 오거나 새로고침해도 보던 자리 그대로고, 메뉴에서 새로 열면 처음부터다.
 * 값은 상태가 들고 주소는 뒤따라간다 — 빠르게 여러 번 눌러도 밀리지 않는다. 세션을 확인한 뒤에 그리는 화면에서만 쓴다.
 */
export function useUrlState(name: string, isValid: (value: string) => boolean) {
  const param = useSearchParams()?.get(name) ?? null;
  const [value, setValue] = useState(() => (param !== null && isValid(param) ? param : null));

  useEffect(() => {
    if (param === value) return;
    let isGone = false;
    void leaveDialogGuard().then(() => {
      if (isGone) return;
      const url = new URL(window.location.href);
      if (value === null) url.searchParams.delete(name);
      else url.searchParams.set(name, value);
      window.history.replaceState(null, '', url);
    });
    return () => {
      isGone = true;
    };
  }, [name, param, value]);

  return [value, setValue] as const;
}
