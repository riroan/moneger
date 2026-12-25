import { successResponse, errorResponse, isErrorResponse, isNonNegativeAmount, isShortText, isYearMonth, parseRequiredText } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { trackLinkedBalances } from '@/lib/services/account.service';
import { goalAccountError } from '../_account';
import {
  findSavingsGoal,
  updateSavingsGoalWithPrimary,
  togglePrimarySavingsGoal,
  deleteSavingsGoal,
  setSavingsGoalLinkedAccounts,
} from '@/lib/services/savings.service';

// PUT /api/savings/[id] - 저축 목표 수정 (+ 증권 계좌 연결)
export const PUT = authenticatedHandlerWithParams<{ id: string }>('update savings goal', async (request, { id }, { userId }) => {
  const body = await request.json();
  const { icon, targetAmount, targetYear, targetMonth, isPrimary, brokerageAccountIds, startAmount, accountId } = body;

  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const existingGoal = await findSavingsGoal(id, userId);
  if (!existingGoal) {
    return errorResponse('Savings goal not found', 404);
  }

  const name = body.name === undefined ? undefined : parseRequiredText(body.name, '목표 이름을', 100);
  if (isErrorResponse(name)) return name;
  if (targetAmount !== undefined && (!isNonNegativeAmount(targetAmount) || Number(targetAmount) === 0)) {
    return errorResponse('금액을 확인해주세요', 400);
  }
  if ((targetYear !== undefined || targetMonth !== undefined) && !isYearMonth(targetYear ?? existingGoal.targetYear, targetMonth ?? existingGoal.targetMonth)) {
    return errorResponse('목표 날짜를 확인해주세요', 400);
  }
  if (!isShortText(icon)) return errorResponse('아이콘을 확인해주세요', 400);
  if (startAmount !== undefined && (typeof startAmount !== 'number' || !isNonNegativeAmount(startAmount))) {
    return errorResponse('금액을 확인해주세요', 400);
  }

  if (accountId) {
    const accountError = await goalAccountError(userId, accountId);
    if (accountError) return accountError;
  }

  // 증권 계좌 연결 변경이 포함된 경우: 소유권 검증 후 적용. 실패 시 목표 수정도 막는다.
  if (Array.isArray(brokerageAccountIds)) {
    const linkResult = await setSavingsGoalLinkedAccounts(id, userId, brokerageAccountIds);
    if (!linkResult.ok) {
      return errorResponse(linkResult.reason, 400);
    }
  }

  const save = () =>
    updateSavingsGoalWithPrimary(id, userId, {
      name, icon, isPrimary, startAmount,
      targetAmount: targetAmount === undefined ? undefined : Number(targetAmount),
      targetYear: targetYear === undefined ? undefined : Number(targetYear),
      targetMonth: targetMonth === undefined ? undefined : Number(targetMonth),
      ...(accountId !== undefined && { accountId: accountId || null }),
    });
  if (accountId === undefined) return successResponse(await save());
  const { result, movedAccounts } = await trackLinkedBalances(userId, [existingGoal.accountId, accountId], save);
  return successResponse({ ...result, movedAccounts });
});

// PATCH /api/savings/[id] - 대표 저축 목표 설정/해제
export const PATCH = authenticatedHandlerWithParams<{ id: string }>('update primary savings goal', async (request, { id }, { userId }) => {
  const body = await request.json();
  const { isPrimary } = body;

  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const existingGoal = await findSavingsGoal(id, userId);
  if (!existingGoal) {
    return errorResponse('Savings goal not found', 404);
  }

  const updatedGoal = await togglePrimarySavingsGoal(id, userId, isPrimary);

  return successResponse(updatedGoal);
});

// DELETE /api/savings/[id] - 저축 목표 삭제 (soft delete)
export const DELETE = authenticatedHandlerWithParams<{ id: string }>('delete savings goal', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const existingGoal = await findSavingsGoal(id, userId);
  if (!existingGoal) {
    return errorResponse('Savings goal not found', 404);
  }

  await deleteSavingsGoal(id);

  return successResponse({ message: 'Savings goal deleted successfully' });
});
