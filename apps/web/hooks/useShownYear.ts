'use client';

import { useCallback, useState } from 'react';
import { useApi } from '@/lib/client/api';
import { useUrlState } from './useUrlState';
import { seoulTime } from '@moneger/shared';

const isShownYear = (value: string) => /^20\d{2}$/.test(value) && Number(value) <= seoulTime().getFullYear();

/**
 * 연 단위 화면(연말 결산·연간 자산)이 보여 줄 해. 1월에는 막 끝난 지난해부터 — 새해 첫 주에 열면 볼 것이 없었다.
 * 지난해 기록이 없는 사람은 `isEmpty`로 알려 주면 올해로 넘어간다. 직접 고른 해는 비어 있어도 그대로 둔다.
 * 고른 해는 주소의 ?year=에 남는다.
 * 첫 HTML이 미리 부르는 주소(lib/client/boot.ts의 {ry})와 같은 규칙이다.
 */
export function useShownYear() {
  const now = seoulTime();
  const thisYear = now.getFullYear();
  const [param, setParam] = useUrlState('year', isShownYear);
  const picked = param === null ? null : Number(param);
  const setYear = useCallback((next: number) => setParam(String(next)), [setParam]);
  const [skipLastYear, setSkipLastYear] = useState(now.getMonth() > 0);
  const year = picked ?? (skipLastYear ? thisYear : thisYear - 1);

  const { data: oldest } = useApi<{ year: number | null }>('/api/transactions/oldest-date');
  /** 이 해보다 앞에는 적은 내역이 없다. 아직 모르면 false — 빈 해로 끝없이 넘어가던 것 */
  const isFirstYear = oldest != null && year <= (oldest.year ?? thisYear);

  /** 그리는 중에 부른다: 받은 답이 이 해의 것이고 비어 있는지 */
  const skipIfEmpty = (isEmpty: boolean) => {
    if (isEmpty && picked === null && !skipLastYear) setSkipLastYear(true);
  };
  return { year, thisYear, setYear, skipIfEmpty, isFirstYear };
}
