import { successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { deleteTransfer } from '@/lib/services/account.service';
import { accountErrorResponse } from '../../_handle';

// DELETE /api/accounts/transfers/[id] - 이체 기록 삭제
export const DELETE = authenticatedHandlerWithParams<{ id: string }>('delete account transfer', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    await deleteTransfer(userId, id);
    return successResponse({ id });
  } catch (err) {
    return accountErrorResponse(err);
  }
});
