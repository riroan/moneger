import { NextRequest } from 'next/server';
import { successResponse, errorResponse, apiHandler, isErrorResponse, parseRequiredText } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getTokenFromRequest, verifySessionToken } from '@/lib/session';
import { findUserById, publicUser, renameUser } from '@/lib/services/auth.service';

// GET /api/auth/me - 현재 세션의 사용자 조회 (웹 클라이언트 세션 부트스트랩용)
export const GET = apiHandler('get current user', async (request: NextRequest) => {
  const session = await verifySessionToken(getTokenFromRequest(request));
  if (!session) {
    return errorResponse('Unauthorized', 401);
  }

  const user = await findUserById(session.userId);
  if (!user) {
    return errorResponse('User not found', 404);
  }

  return successResponse({
    user: { ...publicUser(user), hasPassword: !!user.password, googleLinked: !!user.googleSub },
  });
});

// PATCH /api/auth/me - 닉네임 바꾸기
export const PATCH = authenticatedHandler('rename current user', async (request, { userId }) => {
  const body = await request.json();
  const name = parseRequiredText(body?.name, '닉네임을', 100);
  if (isErrorResponse(name)) return name;

  return successResponse({ user: publicUser(await renameUser(userId, name)) });
});
