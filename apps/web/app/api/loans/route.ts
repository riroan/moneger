import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { inputErrorResponse } from '@/lib/input-error';
import { requireFeature } from '@/lib/entitlements-server';
import { createOnce, onceId } from '@/lib/services/create-once';
import { createLoan, findLoan, getLoanBalanceAt, listLoans } from '@/lib/services/loan.service';
import { getKSTDateParts, getMonthRangeKST } from '@/lib/date-utils';

// GET /api/loans - 대출 목록(만기 임박순) + 잔액 합
export const GET = authenticatedHandler('list loans', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  // 합계는 자산 화면의 부채와 같은 기준 — 다음 달 이후에 시작하는 대출은 아직 빚이 아니다
  const { year, month } = getKSTDateParts(new Date());
  const [loans, totalBalance] = await Promise.all([
    listLoans(userId),
    getLoanBalanceAt(userId, getMonthRangeKST(year, month).endDate),
  ]);
  return successResponse({ loans, totalBalance });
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
    const loan = await createOnce(
      onceId(request),
      (id) => createLoan(userId, { name, balance, interestRate, startDate, maturityDate, note }, id),
      (id) => findLoan(userId, id)
    );
    return successResponse(loan, 201);
  } catch (err) {
    return inputErrorResponse(err);
  }
});
