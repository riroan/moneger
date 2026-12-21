import { successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { getAccountHistory } from '@/lib/services/account.service';
import { accountErrorResponse } from '../../_handle';

// GET /api/accounts/[id]/history - 확인한 잔액·이체 기록 최근순
export const GET = authenticatedHandlerWithParams<{ id: string }>('account history', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    return successResponse(await getAccountHistory(userId, id));
  } catch (err) {
    return accountErrorResponse(err);
  }
});
