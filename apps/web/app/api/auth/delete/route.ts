import { prisma } from '@/lib/prisma';
import { successResponse, errorResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { findUserById, verifyPassword } from '@/lib/services/auth.service';
import { clearLimit, consume, tooManyRequests } from '@/lib/rate-limit';
import { buildClearedSessionCookie } from '@/lib/session';

// DELETE /api/auth/delete - 계정과 모든 데이터를 완전히 삭제
export const DELETE = authenticatedHandler('delete account', async (request, { userId }) => {
  const body = await request.json();
  const { password } = body ?? {};

  const user = await findUserById(userId);
  if (!user) {
    return errorResponse('사용자를 찾을 수 없습니다', 404);
  }

  // Google로만 가입한 계정은 비밀번호가 없어 로그인 세션만으로 삭제
  if (user.password && !password) {
    return errorResponse('비밀번호를 입력해주세요', 400);
  }
  if (user.password) {
    const waitSec = consume('PASSWORD_CHECK', userId);
    if (waitSec > 0) return tooManyRequests(waitSec, '비밀번호 확인');
    if (typeof password !== 'string' || !(await verifyPassword(password, user.password))) {
      return errorResponse('비밀번호가 일치하지 않습니다', 401);
    }
    clearLimit('PASSWORD_CHECK', userId);
  }

  // 회원에 딸린 모든 표가 onDelete: Cascade라 한 문장으로 전부 지워진다(중간에 실패하면 아무것도 지워지지 않는다).
  // 약관·처리방침이 '즉시 삭제'를 약속하므로 표시만 남기지 않는다. 동시에 두 번 눌러도 오류가 나지 않게 deleteMany.
  await prisma.user.deleteMany({ where: { id: userId } });

  const response = successResponse({ message: '계정이 삭제되었습니다' });
  response.cookies.set(buildClearedSessionCookie());
  return response;
});
