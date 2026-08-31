import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { listComparableMonths } from '@/lib/services/asset-compare.service';

export const GET = authenticatedHandler('list comparable months', async (_request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  return successResponse({ months: await listComparableMonths(userId) });
});
