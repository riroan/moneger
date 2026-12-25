import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { linkGoalToAccount } from '@/lib/services/account.service';
import { accountErrorResponse } from '../_handle';

// POST /api/accounts/goal-link - 저축 목표를 보관 계좌에 연결 { goalId, accountId | null }
export const POST = authenticatedHandler('link savings goal to account', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  const { goalId, accountId } = (await request.json()) ?? {};
  if (typeof goalId !== 'string') return errorResponse('goalId is required', 400);
  if (accountId !== null && typeof accountId !== 'string') return errorResponse('accountId must be a string or null', 400);
  try {
    const goal = await linkGoalToAccount(userId, goalId, accountId);
    return successResponse({ id: goal.id, accountId: goal.accountId, movedAccounts: goal.movedAccounts });
  } catch (err) {
    return accountErrorResponse(err);
  }
});
