import { prisma } from '@/lib/prisma';
import {
  successResponse,
  successResponseWithMessage,
  errorResponse,
  isNonNegativeAmount,
  isYearMonth,
} from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getMonthRangeKST } from '@/lib/date-utils';
import { findCategory } from '@/lib/services/category.service';

// GET /api/budgets - 예산 목록 조회
export const GET = authenticatedHandler('fetch budgets', async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const scope = searchParams.get('scope');
  const year = searchParams.get('year');
  const month = searchParams.get('month');

  if (scope === 'default') {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { defaultExpenseBudget: true },
    });
    return successResponse({ amount: user?.defaultExpenseBudget ?? null });
  }

  // 월별 조회 시 해당 월의 예산만 반환
  if (year && month) {
    if (!isYearMonth(year, month)) return errorResponse('기간을 확인해주세요', 400);
    const { startDate, endDate } = getMonthRangeKST(parseInt(year), parseInt(month));

    const budgets = await prisma.budget.findMany({
      where: {
        userId,
        month: { gte: startDate, lt: new Date(endDate.getTime() + 1) },
        deletedAt: null,
      },
      include: {
        category: {
          select: { id: true, name: true, icon: true, color: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return successResponse(budgets);
  }

  // 전체 예산 조회
  const budgets = await prisma.budget.findMany({
    where: {
      userId,
      deletedAt: null,
    },
    include: {
      category: {
        select: { id: true, name: true, icon: true, color: true },
      },
    },
    orderBy: { month: 'desc' },
  });

  return successResponse(budgets);
});

// POST /api/budgets - 예산 생성/업데이트
export const POST = authenticatedHandler('save budget', async (request, { userId }) => {
  const body = await request.json();
  const { categoryId, year, month, scope } = body;

  if (!isNonNegativeAmount(body.amount)) {
    return errorResponse('amount must be 0 or greater', 400);
  }
  const amount = Number(body.amount);

  if (scope === 'default') {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { defaultExpenseBudget: amount > 0 ? amount : null },
      select: { defaultExpenseBudget: true },
    });
    return successResponseWithMessage({ amount: user.defaultExpenseBudget }, 'Default budget saved successfully', 201);
  }

  if (!Object.prototype.hasOwnProperty.call(body, 'categoryId')) {
    return errorResponse('categoryId is required', 400);
  }

  if (!isYearMonth(year, month)) {
    return errorResponse('year and month are required', 400);
  }

  const monthDate = new Date(year, month - 1, 1);
  const budgetCategoryId = categoryId ?? null;
  if (budgetCategoryId !== null && !(await findCategory(budgetCategoryId, userId))) {
    return errorResponse('Category not found', 404);
  }

  // 매달: 카테고리의 기본 예산을 바꾸고, 보고 있는 달에만 따로 정한 값은 지운다 — 남아 있으면 이 달에는 적용되지 않는다
  if (body.everyMonth === true && budgetCategoryId !== null) {
    const { startDate, endDate } = getMonthRangeKST(Number(year), Number(month));
    await prisma.$transaction([
      prisma.category.update({ where: { id: budgetCategoryId }, data: { defaultBudget: amount > 0 ? amount : null } }),
      prisma.budget.updateMany({
        where: { userId, categoryId: budgetCategoryId, month: { gte: startDate, lt: new Date(endDate.getTime() + 1) }, deletedAt: null },
        data: { deletedAt: new Date() },
      }),
    ]);
    return successResponseWithMessage({ categoryId: budgetCategoryId, amount }, 'Budget saved successfully', 201);
  }

  const existingBudget = await prisma.budget.findFirst({
    where: {
      userId,
      categoryId: budgetCategoryId,
      month: monthDate,
    },
    orderBy: { updatedAt: 'desc' },
  });

  const budgetPayload = {
    amount,
    deletedAt: null,
  };

  const budget = existingBudget
    ? await prisma.budget.update({
      where: { id: existingBudget.id },
      data: budgetPayload,
      include: {
        category: {
          select: { id: true, name: true, icon: true, color: true },
        },
      },
    })
    : await prisma.budget.create({
      data: {
        userId,
        categoryId: budgetCategoryId,
        amount,
        month: monthDate,
      },
      include: {
        category: {
          select: { id: true, name: true, icon: true, color: true },
        },
      },
    });

  if (budgetCategoryId == null) {
    await prisma.budget.updateMany({
      where: {
        userId,
        categoryId: null,
        month: monthDate,
        deletedAt: null,
        id: { not: budget.id },
      },
      data: { deletedAt: new Date() },
    });
  }

  return successResponseWithMessage(budget, 'Budget saved successfully', 201);
});

// DELETE /api/budgets - 예산 삭제
export const DELETE = authenticatedHandler('delete budget', async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const categoryId = searchParams.get('categoryId');
  const scope = searchParams.get('scope');
  const year = searchParams.get('year');
  const month = searchParams.get('month');

  const isTotalBudget = scope === 'total';
  if (scope === 'default') {
    await prisma.user.update({
      where: { id: userId },
      data: { defaultExpenseBudget: null },
    });
    return successResponseWithMessage(null, 'Default budget deleted successfully');
  }

  if ((!isTotalBudget && !categoryId) || !year || !month || !isYearMonth(year, month)) {
    return errorResponse('categoryId or scope=total, year, and month are required', 400);
  }

  const { startDate, endDate } = getMonthRangeKST(parseInt(year), parseInt(month));

  // Soft delete로 변경 (다른 테이블과 일관성 유지)
  await prisma.budget.updateMany({
    where: {
      userId,
      categoryId: isTotalBudget ? null : categoryId,
      month: { gte: startDate, lt: new Date(endDate.getTime() + 1) },
      deletedAt: null,
    },
    data: {
      deletedAt: new Date(),
    },
  });

  return successResponseWithMessage(null, 'Budget deleted successfully');
});
