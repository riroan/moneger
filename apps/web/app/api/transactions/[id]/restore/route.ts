import { successResponse, errorResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { restoreTransaction } from '@/lib/services/transaction.service';

// POST /api/transactions/[id]/restore - 방금 삭제한 거래 되돌리기(삭제 후 10분 안)
export const POST = authenticatedHandlerWithParams<{ id: string }>('restore transaction', async (_request, { id }, { userId }) => {
  const restored = await restoreTransaction(id, userId);
  if (!restored) {
    return errorResponse('되돌릴 수 있는 시간이 지났거나 내역을 찾을 수 없습니다', 404);
  }
  return successResponse(restored);
});
