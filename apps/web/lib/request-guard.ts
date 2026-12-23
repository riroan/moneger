import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';

const MAX_BODY_BYTES = 1_000_000;

/**
 * 모든 API가 처리 전에 거치는 검사. 문제가 있으면 응답, 없으면 null.
 * - 다른 사이트(같은 도메인의 다른 하위 주소 포함)에서 보낸 변경 요청을 막는다. SameSite=Lax 쿠키는 하위 주소끼리는 실린다.
 *   Sec-Fetch-Site는 브라우저가 붙이고 스크립트로 바꿀 수 없다. 모바일 앱과 서버 호출에는 없으므로 통과한다.
 * - 터무니없이 큰 본문을 읽기 전에 거절한다.
 */
export function rejectUnsafeRequest(request: NextRequest): NextResponse | null {
  if (request.method === 'GET' || request.method === 'HEAD') return null;
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') {
    return NextResponse.json({ error: '다른 사이트에서 보낸 요청은 처리하지 않습니다' }, { status: 403 });
  }
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: '요청이 너무 큽니다' }, { status: 413 });
  }
  return null;
}

/**
 * 로그인 전에 열려 있는 API용 본문 읽기. 크기를 세면서 읽고, 너무 크거나 JSON 객체가 아니면 null.
 */
export async function readSmallJson(request: NextRequest, maxBytes = 10_000): Promise<Record<string, unknown> | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body: unknown = JSON.parse(text + decoder.decode());
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 요청을 보낸 주소. 마지막 값이 우리 프록시가 붙인 것 — 앞쪽은 보내는 쪽이 지어낼 수 있다 */
export function clientIp(request: NextRequest): string | null {
  const last = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return last ? last.slice(0, 64) : null;
}

const INTERNAL_IP = /^(::ffff:)?(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$|^f[cd][0-9a-f]{2}:/i;

/**
 * 사람을 가를 수 있는 주소만. 앞단 설정에 따라 모든 사람이 서버 내부 주소 하나로 보일 수 있는데,
 * 그 주소로 횟수를 세면 한 사람이 모두의 로그인을 막게 된다.
 */
export function distinctIp(request: NextRequest): string | null {
  const ip = clientIp(request);
  return ip && !INTERNAL_IP.test(ip) ? ip : null;
}

/** Authorization: Bearer <비밀값> 확인(크론·내부 API). 걸린 시간으로 비밀값을 짐작하지 못하게 해시끼리 비교한다 */
export function hasBearerSecret(request: NextRequest, secret: string | undefined): boolean {
  const given = request.headers.get('authorization');
  if (!secret || !given) return false;
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(given), digest(`Bearer ${secret}`));
}
