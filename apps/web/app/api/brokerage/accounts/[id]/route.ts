import { errorResponse, successResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { renameAccount } from '@/lib/services/brokerage.service';

const MAX_NICKNAME = 30;

// PATCH /api/brokerage/accounts/[id] — 계좌 별명 설정. 빈 문자열이면 계좌번호로 되돌린다.
export const PATCH = authenticatedHandlerWithParams<{ id: string }>(
  'rename brokerage account',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'BROKERAGE');
    if (featureError) return featureError;

    const body = await request.json().catch(() => null);
    const nickname = (body as { nickname?: unknown } | null)?.nickname;
    if (typeof nickname !== 'string') {
      return errorResponse('nickname must be a string', 400);
    }
    if (nickname.trim().length > MAX_NICKNAME) {
      return errorResponse(`별명은 ${MAX_NICKNAME}자까지 가능합니다`, 400);
    }

    // 남의 계좌면 renameAccount가 null — 존재 여부를 흘리지 않도록 404로 통일한다.
    const updated = await renameAccount(userId, id, nickname);
    if (!updated) return errorResponse('account not found', 404);
    return successResponse(updated);
  }
);
