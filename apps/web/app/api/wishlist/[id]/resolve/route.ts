import { successResponse, errorResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { reopenWishlistItem, resolveWishlistItem } from '@/lib/services/wishlist.service';

// POST /api/wishlist/[id]/resolve - 항목 상태를 닫는다.
// 거래를 만들지 않는다 — 원장(Transaction·DailyBalance)은 건드리지 않고 목록 상태만 바꾼다.
export const POST = authenticatedHandlerWithParams<{ id: string }>(
  'resolve wishlist item',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'WISHLIST');
    if (featureError) return featureError;

    const { as } = await request.json();
    if (as !== 'BOUGHT' && as !== 'SKIPPED') {
      return errorResponse('as must be BOUGHT or SKIPPED', 400);
    }

    const item = await resolveWishlistItem(id, userId, as);
    if (!item) return errorResponse('이미 정리된 항목입니다', 409);

    // baseline은 위시리스트가 바꿀 수 없으므로 다시 싣지 않는다.
    return successResponse({ item });
  }
);

// DELETE /api/wishlist/[id]/resolve - 방금 닫은 항목을 되돌린다(10분 안).
export const DELETE = authenticatedHandlerWithParams<{ id: string }>(
  'reopen wishlist item',
  async (_request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'WISHLIST');
    if (featureError) return featureError;

    if (!(await reopenWishlistItem(id, userId))) return errorResponse('되돌릴 수 있는 시간이 지났습니다', 409);
    return successResponse({ id });
  }
);
