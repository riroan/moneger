import {
  successResponseWithMessage,
  errorResponse,
  validateTransactionType,
  validateAmount,
} from '@/lib/api-utils';
import { editedDate, isValidDateInput } from '@/lib/date-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { isBeforeReconciled } from '@/lib/services/account.service';
import { findGroup } from '@/lib/services/group.service';
import {
  findTransaction,
  updateTransaction,
  deleteTransaction,
  validateCategory,
} from '@/lib/services/transaction.service';

// PATCH /api/transactions/[id] - 거래 수정
export const PATCH = authenticatedHandlerWithParams<{ id: string }>('update transaction', async (request, { id }, { userId }) => {
  const body = await request.json();
  const { type, amount, description, categoryId, groupId, date } = body;

  // 거래가 존재하는지 확인
  const existingTransaction = await findTransaction(id, userId);
  if (!existingTransaction) {
    return errorResponse('Transaction not found', 404);
  }

  // 타입 유효성 검사
  if (type !== undefined) {
    const typeError = validateTransactionType(type);
    if (typeError) return typeError;
  }

  // 금액 유효성 검사
  if (amount !== undefined) {
    const amountError = validateAmount(amount);
    if (amountError) return amountError;
  }

  // 카테고리 검증. 지운 카테고리의 내역도 금액·내용은 고칠 수 있게, 그대로 둔 카테고리는 다시 묻지 않는다
  const targetType = type || existingTransaction.type;
  const categoryKept = categoryId === existingTransaction.categoryId && targetType === existingTransaction.type;
  // 종류만 바꾸면 원래 카테고리도 새 종류에 맞는지 본다 — 수입에 지출 카테고리가 남는다
  const targetCategory = categoryId === undefined && targetType !== existingTransaction.type ? existingTransaction.categoryId : categoryId;
  if (targetCategory && !categoryKept) {
    const category = await validateCategory(targetCategory, userId, targetType);
    if (!category) {
      return errorResponse('이미 삭제된 카테고리입니다. 다른 카테고리를 골라주세요', 404);
    }
  }

  // 남의 그룹 id로 연결하지 못하게 소유 확인
  if (groupId && !(await findGroup(groupId, userId))) {
    return errorResponse('이미 삭제된 그룹입니다. 다른 그룹을 골라주세요', 404);
  }

  if (typeof description === 'string' && description.length > 191) {
    return errorResponse('내용이 너무 깁니다', 400);
  }

  if (date && !isValidDateInput(date)) {
    return errorResponse('날짜를 확인해주세요', 400);
  }

  // 거래 수정
  const transaction = await updateTransaction(
    id,
    userId,
    {
      type,
      amount: amount !== undefined ? parseFloat(amount) : undefined,
      description: typeof description === 'string' ? description.trim() : description,
      categoryId,
      groupId,
      date: date ? editedDate(date, existingTransaction.date) : undefined,
    },
    {
      date: existingTransaction.date,
      amount: existingTransaction.amount,
      savingsGoalId: existingTransaction.savingsGoalId,
    }
  );

  if (!transaction) return errorResponse('다른 곳에서 방금 바뀐 내역입니다. 닫고 다시 열어 확인해주세요', 409);

  // 금액이나 날짜를 고쳤는데 잔액이 그대로인 까닭. 수정 창은 고치지 않은 값도 함께 보낸다
  const isMoneyChanged = transaction.amount !== existingTransaction.amount || transaction.date.getTime() !== existingTransaction.date.getTime();
  const beforeReconciled = isMoneyChanged && (await isBeforeReconciled(userId, transaction.date));
  return successResponseWithMessage({ ...transaction, beforeReconciled }, 'Transaction updated successfully');
});

// DELETE /api/transactions/[id] - 거래 삭제 (Soft Delete)
export const DELETE = authenticatedHandlerWithParams<{ id: string }>('delete transaction', async (request, { id }, { userId }) => {
  // 거래가 존재하는지 확인
  const existingTransaction = await findTransaction(id, userId);
  if (!existingTransaction) {
    return errorResponse('Transaction not found', 404);
  }

  // 거래 삭제
  await deleteTransaction(id, userId, {
    date: existingTransaction.date,
    amount: existingTransaction.amount,
    savingsGoalId: existingTransaction.savingsGoalId,
  });

  return successResponseWithMessage(null, 'Transaction deleted successfully');
});
