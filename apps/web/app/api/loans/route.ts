import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { createLoan, listLoans } from '@/lib/services/loan.service';

// GET /api/loans - 대출 목록(만기 임박순) + 잔액 합
export const GET = authenticatedHandler('list loans', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  const loans = await listLoans(userId);
  return successResponse({
    loans,
    totalBalance: loans.reduce((sum, loan) => sum + loan.balance, 0),
  });
});

// POST /api/loans - 대출 추가
export const POST = authenticatedHandler('create loan', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  const { name, balance, interestRate, startDate, maturityDate, note } = (await request.json()) ?? {};
  if (typeof name !== 'string' || !name.trim()) return errorResponse('name is required', 400);
  if (typeof balance !== 'number') return errorResponse('balance must be a number', 400);
  if (typeof interestRate !== 'number') return errorResponse('interestRate must be a number', 400);
  if (note != null && typeof note !== 'string') return errorResponse('note must be a string', 400);

  try {
    const loan = await createLoan(userId, { name, balance, interestRate, startDate, maturityDate, note });
    return successResponse(loan, 201);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : 'failed to create', 400);
  }
});
