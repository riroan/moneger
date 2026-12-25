import { successResponse, errorResponse, validateAmount } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { dateFromInput, isValidDateInput } from '@/lib/date-utils';
import { requireFeature } from '@/lib/entitlements-server';
import { prisma } from '@/lib/prisma';
import { lockUser } from '@/lib/user-lock';
import { updateDailyBalanceInTransaction } from '@/lib/services/daily-balance.service';
import { assertGoalAccountHolds, isBeforeReconciled } from '@/lib/services/account.service';
import { createOnce, onceId } from '@/lib/services/create-once';
import { FUTURE_SAVING, findSavingsGoal, depositToSavingsGoal } from '@/lib/services/savings.service';

// POST /api/savings/[id]/deposit - 저축하기, withdraw면 꺼내기 (저축 내역도 함께 생성)
export const POST = authenticatedHandlerWithParams<{ id: string }>('deposit to savings goal', async (request, { id }, { userId }) => {
  const body = await request.json();
  const { amount, date, withdraw } = body;

  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return errorResponse('Amount must be greater than 0', 400);
  }

  const amountError = validateAmount(amount);
  if (amountError) return amountError;

  if (date && !isValidDateInput(date)) {
    return errorResponse('날짜를 확인해주세요', 400);
  }

  const savingsGoal = await findSavingsGoal(id, userId);
  if (!savingsGoal) {
    return errorResponse('Savings goal not found', 404);
  }

  const transactionDate = date ? dateFromInput(date) : new Date();
  // 저축한 금액은 오늘 늘고 잔액은 그날 줄어, 그동안 같은 돈이 두 번 잡힌다(이체와 같은 규칙)
  if (transactionDate > new Date()) return errorResponse(FUTURE_SAVING, 400);
  const deposit = async (transactionId?: string) => {
    if (withdraw === true) await assertGoalAccountHolds(userId, savingsGoal, amount, transactionDate);
    return prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const result = await depositToSavingsGoal(tx, id, userId, withdraw === true ? -amount : amount, savingsGoal.name, transactionDate, transactionId);
      await updateDailyBalanceInTransaction(tx, userId, transactionDate);
      return result;
    });
  };
  const { updatedGoal, transaction } = await createOnce(onceId(request), deposit, async (transactionId) => {
    const saved = await prisma.transaction.findFirst({ where: { id: transactionId, userId, savingsGoalId: id, deletedAt: null } });
    // 이미 더해진 뒤의 목표
    return saved && { updatedGoal: savingsGoal, transaction: saved };
  });

  return successResponse({ savingsGoal: updatedGoal, transaction, beforeReconciled: !!date && (await isBeforeReconciled(userId, transactionDate)) });
});
