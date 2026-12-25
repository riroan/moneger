import { useEffect } from 'react';
import type { Plan } from '@prisma/client';
import type { Feature } from '@/lib/entitlements';
import { primeApi, useApi } from '@/lib/client/api';
import { readSessionHint, writeSessionHint } from '@/lib/client/session';

interface Entitlements {
  plan: Plan | null;
  features: Feature[];
}

interface UsePlanResult extends Entitlements {
  isLoading: boolean;
  /** 요금제를 받아 오지 못했다. '기능 없음'이 아니다 — 결제한 사람에게 잠금 화면을 보이지 않는다 */
  isUnknown: boolean;
  refetch: () => Promise<void>;
}

const URL = '/api/user/entitlements';
const PLAN_MAX_AGE = 5 * 60 * 1000;
const NO_FEATURES: Feature[] = [];

/** 지난번 요금제를 먼저 쓴다 — 메뉴·탭이 늦게 튀어나오거나 화면이 잠깐 비지 않게. 서버 값이 오면 바뀐다. */
function primeFromHint(userId: string) {
  const hint = readSessionHint();
  if (hint?.userId === userId && hint.features) primeApi(URL, { plan: hint.plan ?? null, features: hint.features });
}

// 유저의 요금제(만료 반영)와 사용 가능 기능을 가져온다.
export function usePlan(userId: string | null): UsePlanResult {
  const { data, isLoading, error, refetch } = useApi<Entitlements>(userId ? URL : null, { maxAge: PLAN_MAX_AGE });

  useEffect(() => {
    if (userId) primeFromHint(userId);
  }, [userId]);

  useEffect(() => {
    if (userId && data) writeSessionHint({ userId, userName: readSessionHint()?.userName ?? '', ...data });
  }, [userId, data]);

  return { plan: data?.plan ?? null, features: data?.features ?? NO_FEATURES, isLoading, isUnknown: !data && !!error, refetch };
}
