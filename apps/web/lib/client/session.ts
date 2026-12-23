import type { Plan } from '@prisma/client';
import type { Feature } from '@/lib/entitlements';

/**
 * '지난번에 로그인돼 있었다'는 표시. 다음에 열 때 세션 확인을 기다리지 않고 화면과 데이터를 바로 부른다.
 * 권한은 여전히 서버 쿠키가 정한다 — 여기 값은 화면을 먼저 그리는 데만 쓰고, 금액·이메일은 넣지 않는다.
 * layout.tsx의 첫 스크립트도 같은 키를 읽는다.
 */
export const SESSION_HINT_KEY = 'moneger.session';

export interface SessionHint {
  userId: string;
  userName: string;
  plan?: Plan | null;
  features?: Feature[];
}

export function readSessionHint(): SessionHint | null {
  try {
    const hint = JSON.parse(localStorage.getItem(SESSION_HINT_KEY) ?? 'null');
    return hint && typeof hint.userId === 'string' ? hint : null;
  } catch {
    return null;
  }
}

export function writeSessionHint(hint: SessionHint) {
  try {
    const prev = readSessionHint();
    const base = prev?.userId === hint.userId ? prev : {};
    localStorage.setItem(SESSION_HINT_KEY, JSON.stringify({ ...base, ...hint }));
  } catch {
    // 저장소가 막힌 브라우저에선 매번 확인을 기다린다
  }
}

export function clearSessionHint() {
  try {
    localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // 위와 같다
  }
  document.documentElement.removeAttribute('data-signed-in');
}

/** 탈퇴했을 때: 이 기기에 남은 앱 기록(로그인 표시·홈 배치·닫은 알림 등)을 모두 지운다. 화면 테마만 남긴다 */
export function clearDeviceData() {
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('moneger.'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    // 위와 같다
  }
  clearSessionHint();
}
