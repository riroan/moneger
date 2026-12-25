import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { addTransactionsToGroup, findGroup, removeTransactionsFromGroup } from '@/lib/services/group.service';

const MAX_IDS = 1000;

const change = (name: string, apply: (id: string, userId: string, transactionIds: string[]) => Promise<number>) =>
  authenticatedHandlerWithParams<{ id: string }>(name, async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'GROUPS');
    if (featureError) return featureError;

    const { transactionIds } = (await request.json()) ?? {};
    if (!Array.isArray(transactionIds) || transactionIds.length === 0 || !transactionIds.every((v) => typeof v === 'string')) {
      return errorResponse('내역을 골라주세요', 400);
    }
    if (transactionIds.length > MAX_IDS) return errorResponse(`한 번에 ${MAX_IDS}건까지 고를 수 있습니다`, 400);
    if (!(await findGroup(id, userId))) return errorResponse('그룹을 찾을 수 없습니다', 404);

    return successResponse({ count: await apply(id, userId, transactionIds) });
  });

// POST /api/groups/[id]/transactions - 이미 적은 내역을 그룹에 넣기 { transactionIds }
export const POST = change('add transactions to group', addTransactionsToGroup);

// DELETE /api/groups/[id]/transactions - 방금 넣은 내역을 도로 빼기 { transactionIds }
export const DELETE = change('remove transactions from group', removeTransactionsFromGroup);
