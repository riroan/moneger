import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { createTransfer } from '@/lib/services/account.service';
import { onceId } from '@/lib/services/create-once';
import { accountErrorResponse } from '../_handle';

// POST /api/accounts/transfers - 계좌 이체 { fromAccountId, toAccountId, amount, date?, note? }
export const POST = authenticatedHandler('create account transfer', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    return successResponse(await createTransfer(userId, (await request.json()) ?? {}, onceId(request)), 201);
  } catch (err) {
    return accountErrorResponse(err);
  }
});
