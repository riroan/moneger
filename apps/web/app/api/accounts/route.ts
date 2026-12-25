import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { createAccount, getCashOverview, listAccounts } from '@/lib/services/account.service';
import { onceId } from '@/lib/services/create-once';
import { accountErrorResponse } from './_handle';

// GET /api/accounts - { accounts: 계좌 목록(지금 잔액·마지막 확인일), cash: 지금·월말·기록만 잔액 }
export const GET = authenticatedHandler('list accounts', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  const [accounts, cash] = await Promise.all([listAccounts(userId), getCashOverview(userId)]);
  return successResponse({ accounts, cash });
});

// POST /api/accounts - 계좌 추가 { name, institution?, kind, isLiving?, balance }
export const POST = authenticatedHandler('create account', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    const account = await createAccount(userId, (await request.json()) ?? {}, new Date(), onceId(request));
    return successResponse(account, 201);
  } catch (err) {
    return accountErrorResponse(err);
  }
});
