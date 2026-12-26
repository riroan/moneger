import {
  successResponse,
  errorResponse,
  isErrorResponse,
  parseRequiredText,
  validateAmount,
} from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { findCategory } from '@/lib/services/category.service';
import {
  findRecurringExpense,
  updateRecurringExpense,
  deleteRecurringExpense,
} from '@/lib/services/recurring.service';

// PUT /api/recurring/[id] - 정기 지출 수정
export const PUT = authenticatedHandlerWithParams<{ id: string }>(
  'update recurring expense',
  async (request, { id }, { userId }) => {
    const body = await request.json();
    const { amount, categoryId, dayOfMonth, isActive, skipMonth, seenDueDate } = body;

    const featureError = await requireFeature(userId, 'RECURRING');
    if (featureError) return featureError;

    if (amount !== undefined) {
      const amountError = validateAmount(amount);
      if (amountError) return amountError;
    }

    if (dayOfMonth !== undefined && (!/^\d{1,2}$/.test(String(dayOfMonth)) || dayOfMonth < 1 || dayOfMonth > 31)) {
      return errorResponse('dayOfMonth must be between 1 and 31', 400);
    }

    if (isActive !== undefined && typeof isActive !== 'boolean') return errorResponse('isActive must be a boolean', 400);
    if (skipMonth !== undefined && typeof skipMonth !== 'boolean') return errorResponse('skipMonth must be a boolean', 400);
    if (seenDueDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(seenDueDate))) return errorResponse('seenDueDate must be YYYY-MM-DD', 400);

    const description = body.description === undefined ? undefined : parseRequiredText(body.description, '이름을');
    if (isErrorResponse(description)) return description;

    // 남의 카테고리 id로 연결하지 못하게 소유 확인. 지운 카테고리를 그대로 둔 수정은 받는다
    if (categoryId && !(await findCategory(categoryId, userId))) {
      const current = await findRecurringExpense(id, userId);
      if (current?.categoryId !== categoryId) return errorResponse('이미 삭제된 카테고리입니다. 다른 카테고리를 골라주세요', 404);
    }

    const result = await updateRecurringExpense(id, userId, {
      amount: amount !== undefined ? parseFloat(amount) : undefined,
      description,
      categoryId,
      dayOfMonth: dayOfMonth !== undefined ? parseInt(dayOfMonth) : undefined,
      isActive,
      skipMonth,
      seenDueDate,
    });

    if (!result) {
      return errorResponse('Recurring expense not found', 404);
    }

    return successResponse(result);
  }
);

// DELETE /api/recurring/[id] - 정기 지출 삭제
export const DELETE = authenticatedHandlerWithParams<{ id: string }>(
  'delete recurring expense',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'RECURRING');
    if (featureError) return featureError;

    const result = await deleteRecurringExpense(id, userId);

    if (!result) {
      return errorResponse('Recurring expense not found', 404);
    }

    return successResponse({ message: '고정비를 삭제했습니다' });
  }
);
