import { NextResponse } from 'next/server';
import { TransactionType } from '@prisma/client';
import { PAGINATION } from '@/lib/constants';
import {
  successResponseWithMessage,
  errorResponse,
  paginatedResponse,
  validateTransactionType,
  validateAmount,
} from '@/lib/api-utils';
import { dateFromInput, isValidDateInput } from '@/lib/date-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { onceId } from '@/lib/services/create-once';
import { getCategoryBudgetLeft } from '@/lib/services/category-budget.service';
import { findGroup } from '@/lib/services/group.service';
import {
  createTransaction,
  getTransactions,
  getTransactionTotals,
  validateCategory,
} from '@/lib/services/transaction.service';

const SORTS = ['recent', 'oldest', 'expensive', 'cheapest'] as const;
// 그룹 내역의 '더 보기'는 처음부터 다시 받아 limit이 계속 커진다 — 너무 낮으면 그 뒤를 볼 수 없다
const MAX_LIMIT = 10_000;

/** 주소에 이상한 값이 와도 500이 아니라 기본값으로 */
function parseLimit(raw: string | null): number {
  const n = parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_LIMIT) : PAGINATION.DEFAULT_LIMIT;
}

// GET /api/transactions - 거래 목록 조회
export const GET = authenticatedHandler('fetch transactions', async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;

  const type = searchParams.get('type');
  const sort = SORTS.find((s) => s === searchParams.get('sort')) ?? 'recent';

  const input = {
    userId,
    year: searchParams.get('year') ? parseInt(searchParams.get('year')!) : undefined,
    month: searchParams.get('month') ? parseInt(searchParams.get('month')!) : undefined,
    day: searchParams.get('day') ? parseInt(searchParams.get('day')!) : undefined,
    type: type === 'INCOME' || type === 'EXPENSE' ? (type as TransactionType) : undefined,
    categoryIds: searchParams.getAll('categoryId'),
    search: searchParams.get('search') || undefined,
    sort,
    cursor: searchParams.get('cursor') || undefined,
    limit: parseLimit(searchParams.get('limit')),
    startYear: searchParams.get('startYear') ? parseInt(searchParams.get('startYear')!) : undefined,
    startMonth: searchParams.get('startMonth') ? parseInt(searchParams.get('startMonth')!) : undefined,
    endYear: searchParams.get('endYear') ? parseInt(searchParams.get('endYear')!) : undefined,
    endMonth: searchParams.get('endMonth') ? parseInt(searchParams.get('endMonth')!) : undefined,
    minAmount: searchParams.get('minAmount') ? parseInt(searchParams.get('minAmount')!) : undefined,
    maxAmount: searchParams.get('maxAmount') ? parseInt(searchParams.get('maxAmount')!) : undefined,
    savingsOnly: searchParams.get('savingsOnly') === 'true',
    includeSavings: searchParams.get('includeSavings') === 'true',
    savingsGoalId: searchParams.get('savingsGoalId') || undefined,
    recurringExpenseId: searchParams.get('recurringExpenseId') || undefined,
    groupId: searchParams.get('groupId') || undefined,
    ungrouped: searchParams.get('ungrouped') === 'true',
    recurring: (searchParams.get('recurring') as 'all' | 'only' | 'none' | null) || undefined,
  };
  // 첫 페이지 요청에 withTotals=true면 필터 전체의 건수·합계를 같이 준다(전체 내역 화면 요약용)
  const [result, totals] = await Promise.all([
    getTransactions(input),
    searchParams.get('withTotals') === 'true' ? getTransactionTotals(input) : Promise.resolve(undefined),
  ]);

  if (!totals) return paginatedResponse(result.data, result.count, result.nextCursor, result.hasMore);
  return NextResponse.json({
    success: true,
    data: result.data,
    count: result.count,
    nextCursor: result.nextCursor,
    hasMore: result.hasMore,
    totals,
  });
});

// POST /api/transactions - 거래 생성
export const POST = authenticatedHandler('create transaction', async (request, { userId }) => {
  const body = await request.json();
  const { type, amount, description, categoryId, groupId, date } = body;

  // 유효성 검사
  const typeError = validateTransactionType(type);
  if (typeError) return typeError;

  const amountError = validateAmount(amount);
  if (amountError) return amountError;

  // 카테고리 검증
  if (categoryId) {
    const category = await validateCategory(categoryId, userId, type);
    if (!category) {
      return errorResponse('Invalid category or category type mismatch', 400);
    }
  }

  // 남의 그룹 id로 연결하지 못하게 소유 확인
  if (groupId && !(await findGroup(groupId, userId))) {
    return errorResponse('Invalid group', 400);
  }

  if (typeof description === 'string' && description.length > 191) {
    return errorResponse('내용이 너무 깁니다', 400);
  }

  if (date && !isValidDateInput(date)) {
    return errorResponse('날짜를 확인해주세요', 400);
  }

  const transaction = await createTransaction({
    id: onceId(request),
    userId,
    type,
    amount: parseFloat(amount),
    description: typeof description === 'string' ? description.trim() || undefined : undefined,
    categoryId,
    groupId: groupId || null,
    date: date ? dateFromInput(date) : undefined,
  });

  // 방금 적은 돈으로 그 카테고리 예산이 얼마 남았는지 — 알림에 같이 보인다
  const budgetLeft = type === 'EXPENSE' && categoryId ? await getCategoryBudgetLeft(userId, categoryId, transaction.date) : null;

  return successResponseWithMessage({ ...transaction, budgetLeft }, 'Transaction created successfully', 201);
});
