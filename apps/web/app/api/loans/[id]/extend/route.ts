import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { extendLoan } from '@/lib/services/loan.service';

// POST /api/loans/[id]/extend - 만기 연장 (새 만기 필수, 금리 변경은 선택)
export const POST = authenticatedHandlerWithParams<{ id: string }>(
  'extend loan',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'ASSETS');
    if (featureError) return featureError;

    const { maturityDate, interestRate } = (await request.json()) ?? {};
    if (typeof maturityDate !== 'string') return errorResponse('maturityDate is required', 400);
    if (interestRate !== undefined && typeof interestRate !== 'number') {
      return errorResponse('interestRate must be a number', 400);
    }

    try {
      const loan = await extendLoan(id, userId, { newMaturityDate: maturityDate, newRate: interestRate });
      return successResponse(loan);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'failed to extend';
      return errorResponse(message, message === 'not found' ? 404 : 400);
    }
  }
);
