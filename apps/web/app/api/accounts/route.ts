import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { createAccount, listAccounts } from '@/lib/services/account.service';
import { accountErrorResponse } from './_handle';

// GET /api/accounts - 계좌 목록(지금 잔액·마지막 확인일 포함)
export const GET = authenticatedHandler('list accounts', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  return successResponse(await listAccounts(userId));
});

// POST /api/accounts - 계좌 추가 { name, institution?, kind, isLiving?, balance }
export const POST = authenticatedHandler('create account', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    const account = await createAccount(userId, (await request.json()) ?? {});
    return successResponse(account, 201);
  } catch (err) {
    return accountErrorResponse(err);
  }
});
