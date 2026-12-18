import { randomBytes } from 'crypto';
import type { NextRequest } from 'next/server';

// Google 로그인 (OAuth 코드 방식). 라이브러리 없이 Google 엔드포인트 두 개만 쓴다.
// 환경변수: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET

export const OAUTH_STATE_COOKIE = 'moneger_google_state';

export type GoogleMode = 'login' | 'link';

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string | null;
}

function clientId(): string {
  const id = process.env.GOOGLE_CLIENT_ID;
  if (!id) throw new Error('GOOGLE_CLIENT_ID missing');
  return id;
}

// Google 콘솔에 등록한 리디렉션 URI와 글자 하나까지 같아야 한다.
// 리버스 프록시(Traefik) 뒤에서는 원래 주소가 X-Forwarded-* 에 있다.
export function appOrigin(request: NextRequest): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host;
  const proto = request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(':', '');
  return `${proto}://${host}`;
}

export function redirectUri(request: NextRequest): string {
  return `${appOrigin(request)}/api/auth/google/callback`;
}

// state = "<mode>.<랜덤>" — 쿠키에 같은 값을 두고 콜백에서 비교 (CSRF 방지)
export function newState(mode: GoogleMode): string {
  return `${mode}.${randomBytes(16).toString('base64url')}`;
}

export function modeOf(state: string): GoogleMode {
  return state.startsWith('link.') ? 'link' : 'login';
}

export function authUrl(request: NextRequest, state: string): string {
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: redirectUri(request),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

// 코드 → ID 토큰. 토큰을 Google에서 HTTPS로 직접 받으므로 서명 검증 대신 TLS를 믿는다 (OIDC Core 3.1.3.7).
// 이메일이 Google에서 확인되지 않았으면 null.
export async function exchangeCode(request: NextRequest, code: string): Promise<GoogleIdentity | null> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: redirectUri(request),
      grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) return null;
  const { id_token } = (await res.json()) as { id_token?: string };
  const payload = id_token?.split('.')[1];
  if (!payload) return null;
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>;
  const issuerOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!issuerOk || claims.aud !== clientId() || typeof claims.sub !== 'string') return null;
  if (claims.email_verified !== true || typeof claims.email !== 'string') return null;
  return {
    sub: claims.sub,
    email: claims.email.toLowerCase(),
    name: typeof claims.name === 'string' ? claims.name : null,
  };
}
