import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { successResponseWithMessage, errorResponse, apiHandler } from '@/lib/api-utils';
import { passwordProblem } from '@/lib/password-rule';
import { consume, tooManyRequests } from '@/lib/rate-limit';
import { distinctIp, readSmallJson } from '@/lib/request-guard';
import { findUserByEmail, hashPassword, publicUser } from '@/lib/services/auth.service';

// POST /api/auth/signup - 회원가입
export const POST = apiHandler('signup', async (request: NextRequest) => {
  const { email, password, name } = (await readSmallJson(request)) ?? {};

  if (!email || !password) {
    return errorResponse('이메일과 비밀번호를 입력해주세요', 400);
  }

  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191) {
    return errorResponse('올바른 이메일 형식이 아닙니다', 400);
  }

  const problem = passwordProblem(password);
  if (problem) return errorResponse(problem, 400);

  if (name != null && (typeof name !== 'string' || name.length > 100)) {
    return errorResponse('이름은 100자까지 입력할 수 있습니다', 400);
  }

  // 이미 있는 이메일인지 되풀이해 물어보는 것과 가입 남발을 막는다
  const ip = distinctIp(request);
  const waitSec = ip ? consume('SIGNUP_IP', ip) : consume('SIGNUP_ALL', 'all');
  if (waitSec > 0) return tooManyRequests(waitSec, '가입 시도');

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return errorResponse('이미 사용 중인 이메일입니다', 409);
  }

  const hashedPassword = await hashPassword(password as string);

  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      name: name || null,
    },
  });

  return successResponseWithMessage({ user: publicUser(user) }, '회원가입 성공', 201);
});
