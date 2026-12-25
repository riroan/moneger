import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getPastSpending } from '@/lib/services/past-spending.service';

// GET /api/budgets/spending - 예산을 정할 때 견줄 지난 석 달의 지출
export const GET = authenticatedHandler('fetch past spending', async (_request, { userId }) => {
  return successResponse(await getPastSpending(userId));
});
