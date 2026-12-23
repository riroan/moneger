import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { OAUTH_STATE_COOKIE, appOrigin, exchangeCode, modeOf } from '@/lib/google-oauth';
import { clientIp } from '@/lib/request-guard';
import { buildSessionCookie, createSession, getTokenFromRequest, verifySessionToken } from '@/lib/session';

// GET /api/auth/google/callback - Google에서 돌아오는 곳
// 로그인: Google 계정이 연결된 사용자로 로그인. 없으면 새로 가입.
//   같은 이메일의 기존 계정은 자동으로 합치지 않는다 — 이메일 확인 없이 가입된 계정일 수 있어서.
//   그 경우 비밀번호로 로그인한 뒤 설정에서 연결하게 안내.
// 연결: 지금 로그인한 계정에 Google 계정을 붙인다.
export async function GET(request: NextRequest) {
  const origin = appOrigin(request);
  const go = (path: string) => {
    const response = NextResponse.redirect(`${origin}${path}`);
    response.cookies.set({ name: OAUTH_STATE_COOKIE, value: '', path: '/api/auth/google', maxAge: 0 });
    return response;
  };

  const state = request.nextUrl.searchParams.get('state');
  const code = request.nextUrl.searchParams.get('code');
  if (!state || !code || state !== request.cookies.get(OAUTH_STATE_COOKIE)?.value) {
    return go('/login?error=google_state');
  }

  try {
    const google = await exchangeCode(request, code);
    if (!google) return go('/login?error=google_failed');

    const linked = await prisma.user.findUnique({ where: { googleSub: google.sub } });

    if (modeOf(state) === 'link') {
      const session = await verifySessionToken(getTokenFromRequest(request));
      if (!session) return go('/login');
      if (linked && linked.id !== session.userId) return go('/settings?google=taken');
      await prisma.user.update({ where: { id: session.userId }, data: { googleSub: google.sub } });
      return go('/settings?google=linked');
    }

    let userId = linked && !linked.deletedAt ? linked.id : null;
    if (!userId) {
      // 탈퇴 계정도 이메일을 쥐고 있어서(unique) 같이 본다
      if (linked || (await prisma.user.findUnique({ where: { email: google.email } }))) {
        return go('/login?error=google_email_exists');
      }
      const user = await prisma.user.create({
        data: { email: google.email, name: google.name, googleSub: google.sub },
      });
      userId = user.id;
    }

    const { token, expiresAt } = await createSession(userId, {
      userAgent: request.headers.get('user-agent'),
      ipAddress: clientIp(request),
    });
    const response = go('/');
    response.cookies.set(buildSessionCookie(token, expiresAt));
    return response;
  } catch (error) {
    logger.error('Failed to google callback', error);
    return go('/login?error=google_failed');
  }
}
