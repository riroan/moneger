import { NextRequest } from 'next/server';
import { successResponseWithMessage, errorResponse, apiHandler } from '@/lib/api-utils';
import { clearLimit, consume, refund, tooManyRequests } from '@/lib/rate-limit';
import { clientIp, distinctIp, readSmallJson } from '@/lib/request-guard';
import { findUserByEmail, verifyPassword, publicUser } from '@/lib/services/auth.service';
import { createSession, buildSessionCookie } from '@/lib/session';

// POST /api/auth/login - 로그인
export const POST = apiHandler('login', async (request: NextRequest) => {
  const { email, password } = (await readSmallJson(request)) ?? {};

  // 글자만 받는다. 객체를 그대로 넘기면 DB 조건({ startsWith: 'a' })으로 쓰여 이메일을 몰라도 계정을 찾을 수 있다
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return errorResponse('이메일과 비밀번호를 입력해주세요', 400);
  }

  const ip = distinctIp(request);
  const account = email.trim().toLowerCase().slice(0, 191);
  // 앞에서 막히면 뒤는 세지 않는다 — 막힌 사람이 계속 두드려 그 계정을 모두에게 잠그지 못하게
  const waitSec =
    (ip && (consume('LOGIN_IP', ip) || consume('LOGIN_ACCOUNT_IP', `${account}|${ip}`))) ||
    consume('LOGIN_ACCOUNT', account);
  if (waitSec > 0) return tooManyRequests(waitSec, '로그인 시도');

  const user = await findUserByEmail(email);
  // 없는 계정, 또는 Google로만 가입해 비밀번호가 없는 계정이어도 확인은 똑같이 한다(응답 시간으로 구분되지 않게)
  const isPasswordValid = await verifyPassword(password, user?.password);
  if (!user?.password || !isPasswordValid) {
    return errorResponse('이메일 또는 비밀번호가 올바르지 않습니다', 401);
  }

  refund('LOGIN_ACCOUNT', account);
  if (ip) {
    clearLimit('LOGIN_ACCOUNT_IP', `${account}|${ip}`);
    refund('LOGIN_IP', ip);
  }

  const { token, expiresAt } = await createSession(user.id, {
    userAgent: request.headers.get('user-agent'),
    ipAddress: clientIp(request),
  });

  const response = successResponseWithMessage(
    { user: publicUser(user), accessToken: token },
    '로그인 성공'
  );
  response.cookies.set(buildSessionCookie(token, expiresAt));
  return response;
});
