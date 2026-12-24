import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { addTransactionsToGroup, findGroup } from '@/lib/services/group.service';

const MAX_IDS = 1000;

// POST /api/groups/[id]/transactions - 이미 적은 내역을 그룹에 넣기 { transactionIds }
export const POST = authenticatedHandlerWithParams<{ id: string }>('add transactions to group', async (request, { id }, { userId }) => {
  const featureError = await requireFeature(userId, 'GROUPS');
  if (featureError) return featureError;

  const { transactionIds } = (await request.json()) ?? {};
  if (!Array.isArray(transactionIds) || transactionIds.length === 0 || !transactionIds.every((v) => typeof v === 'string')) {
    return errorResponse('넣을 내역을 골라주세요', 400);
  }
  if (transactionIds.length > MAX_IDS) return errorResponse(`한 번에 ${MAX_IDS}건까지 넣을 수 있습니다`, 400);
  if (!(await findGroup(id, userId))) return errorResponse('그룹을 찾을 수 없습니다', 404);

  return successResponse({ count: await addTransactionsToGroup(id, userId, transactionIds) });
});
