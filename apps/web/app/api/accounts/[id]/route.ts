import { successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { deleteAccount, updateAccount } from '@/lib/services/account.service';
import { accountErrorResponse } from '../_handle';

// PATCH /api/accounts/[id] - 이름·금융사·종류 수정 (잔액은 /balance로)
export const PATCH = authenticatedHandlerWithParams<{ id: string }>('update account', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    const { name, institution, kind } = (await request.json()) ?? {};
    return successResponse(await updateAccount(userId, id, { name, institution, kind }));
  } catch (err) {
    return accountErrorResponse(err);
  }
});

// DELETE /api/accounts/[id] - 삭제(보관 처리)
export const DELETE = authenticatedHandlerWithParams<{ id: string }>('delete account', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    await deleteAccount(userId, id);
    return successResponse({ id });
  } catch (err) {
    return accountErrorResponse(err);
  }
});
