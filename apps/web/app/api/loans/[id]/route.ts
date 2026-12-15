import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { deleteLoan, updateLoan } from '@/lib/services/loan.service';

// PATCH /api/loans/[id] - 이름·잔액·금리·메모 수정 (만기는 /extend로만 바꾼다)
export const PATCH = authenticatedHandlerWithParams<{ id: string }>(
  'update loan',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'ASSETS');
    if (featureError) return featureError;

    const { name, balance, interestRate, note } = (await request.json()) ?? {};
    if (name !== undefined && typeof name !== 'string') return errorResponse('name must be a string', 400);
    if (balance !== undefined && typeof balance !== 'number') return errorResponse('balance must be a number', 400);
    if (interestRate !== undefined && typeof interestRate !== 'number') {
      return errorResponse('interestRate must be a number', 400);
    }
    if (note != null && typeof note !== 'string') return errorResponse('note must be a string', 400);

    try {
      const loan = await updateLoan(id, userId, { name, balance, interestRate, note });
      return successResponse(loan);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'failed to update';
      return errorResponse(message, message === 'not found' ? 404 : 400);
    }
  }
);

// DELETE /api/loans/[id] - soft delete
export const DELETE = authenticatedHandlerWithParams<{ id: string }>(
  'delete loan',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'ASSETS');
    if (featureError) return featureError;

    const deleted = await deleteLoan(id, userId);
    if (!deleted) return errorResponse('not found', 404);
    return successResponse({ id });
  }
);
