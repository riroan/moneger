import { successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { recordBalance } from '@/lib/services/account.service';
import { accountErrorResponse } from '../../_handle';

// POST /api/accounts/[id]/balance - 실제 잔액 입력 { amount, note? }. 생활 계좌면 잔액 맞추기
export const POST = authenticatedHandlerWithParams<{ id: string }>('record account balance', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    const { amount, note } = (await request.json()) ?? {};
    return successResponse(await recordBalance(userId, id, { amount, note }), 201);
  } catch (err) {
    return accountErrorResponse(err);
  }
});
