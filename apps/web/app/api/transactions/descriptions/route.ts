import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getUsualDescriptions } from '@/lib/services/quick-pick.service';

// GET /api/transactions/descriptions - 카테고리마다 자주 적은 내용
export const GET = authenticatedHandler('fetch usual descriptions', async (_request, { userId }) => {
  return successResponse(await getUsualDescriptions(userId));
});
