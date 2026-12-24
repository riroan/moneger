import { errorResponse } from '@/lib/api-utils';
import { requireFeature } from '@/lib/entitlements-server';
import { assertGoalAccount } from '@/lib/services/account.service';
import { accountErrorResponse } from '../accounts/_handle';

/** 저축 목표에 이을 수 없는 계좌면 그 이유를 담은 응답, 괜찮으면 null */
export async function goalAccountError(userId: string, accountId: unknown) {
  if (typeof accountId !== 'string') return errorResponse('계좌를 다시 골라주세요', 400);
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  try {
    await assertGoalAccount(userId, accountId);
    return null;
  } catch (err) {
    return accountErrorResponse(err);
  }
}
