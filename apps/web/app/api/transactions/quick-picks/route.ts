import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getQuickPicks } from '@/lib/services/quick-pick.service';

// GET /api/transactions/quick-picks - 거래 추가 폼의 '최근 기록' 원터치 입력 후보
export const GET = authenticatedHandler('fetch quick picks', async (_request, { userId }) => {
  const picks = await getQuickPicks(userId);
  return successResponse(picks);
});
