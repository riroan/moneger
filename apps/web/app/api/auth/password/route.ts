import { prisma } from '@/lib/prisma';
import { successResponseWithMessage, errorResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { findUserById, verifyPassword, hashPassword } from '@/lib/services/auth.service';
import { passwordProblem } from '@/lib/password-rule';
import { clearLimit, consume, tooManyRequests } from '@/lib/rate-limit';
import { deleteOtherSessionsForUser } from '@/lib/session';

// PATCH /api/auth/password - 비밀번호 변경
export const PATCH = authenticatedHandler('change password', async (request, { userId, sessionToken }) => {
  const body = await request.json();
  const { currentPassword, newPassword } = body ?? {};

  if (!newPassword) {
    return errorResponse('모든 필드를 입력해주세요', 400);
  }

  const problem = passwordProblem(newPassword);
  if (problem) return errorResponse(problem, 400);

  const user = await findUserById(userId);
  if (!user) {
    return errorResponse('사용자를 찾을 수 없습니다', 404);
  }

  // Google로만 가입한 계정은 비밀번호가 없어 현재 비밀번호 없이 새로 만든다
  if (user.password && !currentPassword) {
    return errorResponse('모든 필드를 입력해주세요', 400);
  }
  if (user.password) {
    const waitSec = consume('PASSWORD_CHECK', userId);
    if (waitSec > 0) return tooManyRequests(waitSec, '비밀번호 확인');
    if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword, user.password))) {
      return errorResponse('현재 비밀번호가 일치하지 않습니다', 401);
    }
    clearLimit('PASSWORD_CHECK', userId);
  }

  if (user.password && currentPassword === newPassword) {
    return errorResponse('현재 비밀번호와 다른 비밀번호를 입력해주세요', 400);
  }

  const hashedNewPassword = await hashPassword(newPassword);

  await prisma.user.update({
    where: { id: userId },
    data: { password: hashedNewPassword },
  });

  // 비밀번호 변경 시 다른 기기/세션은 전부 로그아웃(현재 세션은 유지)
  await deleteOtherSessionsForUser(userId, sessionToken);

  return successResponseWithMessage(null, '비밀번호가 변경되었습니다');
});
