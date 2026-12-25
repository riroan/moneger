import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { recordBalances } from '@/lib/services/account.service';
import { accountErrorResponse } from '../_handle';

// POST /api/accounts/balances - 여러 계좌의 지금 잔액을 한 번에 { balances: [{ accountId, amount }] }
export const POST = authenticatedHandler('record account balances', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    const body = (await request.json()) ?? {};
    return successResponse(await recordBalances(userId, body.balances), 201);
  } catch (err) {
    return accountErrorResponse(err);
  }
});
