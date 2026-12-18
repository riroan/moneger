import { NextRequest, NextResponse } from 'next/server';
import { OAUTH_STATE_COOKIE, authUrl, newState } from '@/lib/google-oauth';

// GET /api/auth/google            - Google로 로그인/가입
// GET /api/auth/google?mode=link  - 로그인한 계정에 Google 계정 연결 (설정 화면)
export async function GET(request: NextRequest) {
  const state = newState(request.nextUrl.searchParams.get('mode') === 'link' ? 'link' : 'login');
  const response = NextResponse.redirect(authUrl(request, state));
  response.cookies.set({
    name: OAUTH_STATE_COOKIE,
    value: state,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', // Google에서 돌아오는 최상위 GET에는 실린다
    path: '/api/auth/google',
    maxAge: 10 * 60,
  });
  return response;
}
