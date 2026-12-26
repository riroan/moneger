import {
  successResponse,
  successResponseWithMessage,
  errorResponse,
  isErrorResponse,
  parseRequiredText,
  validateAmount,
  validateTransactionType,
} from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { RECURRING_EXPENSE_LIMITS } from '@/lib/constants';
import { onceId } from '@/lib/services/create-once';
import { findCategory } from '@/lib/services/category.service';
import {
  createRecurringExpense,
  getRecurringExpenses,
} from '@/lib/services/recurring.service';

// GET /api/recurring - 정기 지출 목록 조회
export const GET = authenticatedHandler('fetch recurring expenses', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'RECURRING');
  if (featureError) return featureError;

  const data = await getRecurringExpenses(userId);
  return successResponse(data);
});

// POST /api/recurring - 정기 지출 등록
export const POST = authenticatedHandler('create recurring expense', async (request, { userId }) => {
  const body = await request.json();
  const { amount, type, categoryId, dayOfMonth } = body;

  const featureError = await requireFeature(userId, 'RECURRING');
  if (featureError) return featureError;

  const amountError = validateAmount(amount);
  if (amountError) return amountError;

  const description = parseRequiredText(body.description, '이름을');
  if (isErrorResponse(description)) return description;

  // 남의 카테고리 id로 연결하지 못하게 소유 확인
  if (categoryId && !(await findCategory(categoryId, userId))) {
    return errorResponse('이미 삭제된 카테고리입니다. 다른 카테고리를 골라주세요', 404);
  }

  if (type !== undefined) {
    const typeError = validateTransactionType(type);
    if (typeError) return typeError;
  }

  if (!/^\d{1,2}$/.test(String(dayOfMonth)) || dayOfMonth < 1 || dayOfMonth > 31) {
    return errorResponse('dayOfMonth must be between 1 and 31', 400);
  }

  // 최대 개수 제한
  const existing = await getRecurringExpenses(userId);
  if (existing.length >= RECURRING_EXPENSE_LIMITS.MAX_COUNT) {
    return errorResponse(`고정비는 최대 ${RECURRING_EXPENSE_LIMITS.MAX_COUNT}개까지 등록할 수 있습니다`, 400);
  }

  const result = await createRecurringExpense({
    userId,
    amount: parseFloat(amount),
    description,
    type: type || 'EXPENSE',
    categoryId: categoryId || null,
    dayOfMonth: parseInt(dayOfMonth),
    includeThisMonth: body.includeThisMonth === true,
    startNextMonth: body.startNextMonth === true,
    id: onceId(request),
  });

  return successResponseWithMessage(result, '고정비를 등록했습니다', 201);
});
