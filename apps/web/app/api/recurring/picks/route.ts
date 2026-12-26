import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { getMonthlyPicks } from '@/lib/services/monthly-pick.service';

// GET /api/recurring/picks - 매달 손으로 적어 온 지출. '고정비 추가'에서 눌러 채운다
export const GET = authenticatedHandler('fetch monthly picks', async (_request, { userId }) => {
  const featureError = await requireFeature(userId, 'RECURRING');
  if (featureError) return featureError;

  return successResponse(await getMonthlyPicks(userId));
});
