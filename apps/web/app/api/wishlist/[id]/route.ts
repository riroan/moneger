import { successResponse, errorResponse } from '@/lib/api-utils';
import { authenticatedHandlerWithParams } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { AMOUNT_LIMITS, WISHLIST_LIMITS } from '@/lib/constants';
import { updateWishlistItem, deleteWishlistItem } from '@/lib/services/wishlist.service';

// 해결된 항목은 수정·삭제되지 않는다. 서비스의 조건부 updateMany가 count 0을 내면 409.
const RESOLVED = '이미 정리된 항목은 수정하거나 삭제할 수 없습니다';

// PATCH /api/wishlist/[id] - 이름·금액·메모 수정 (열린 항목만)
export const PATCH = authenticatedHandlerWithParams<{ id: string }>(
  'update wishlist item',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'WISHLIST');
    if (featureError) return featureError;

    const { name, amount, note } = await request.json();

    if (amount !== undefined) {
      if (isNaN(amount) || amount <= 0) return errorResponse('amount must be greater than 0', 400);
      if (amount > AMOUNT_LIMITS.TRANSACTION_MAX) return errorResponse('금액이 너무 큽니다', 400);
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return errorResponse('name is required', 400);
    }
    if (name !== undefined && name.trim().length > WISHLIST_LIMITS.NAME_MAX) {
      return errorResponse(`이름은 최대 ${WISHLIST_LIMITS.NAME_MAX}자까지 입력할 수 있습니다`, 400);
    }
    if (note != null && (typeof note !== 'string' || note.length > WISHLIST_LIMITS.NOTE_MAX)) {
      return errorResponse(`메모는 최대 ${WISHLIST_LIMITS.NOTE_MAX}자까지 입력할 수 있습니다`, 400);
    }

    const item = await updateWishlistItem(id, userId, {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(amount !== undefined ? { amount: parseFloat(amount) } : {}),
      ...(note !== undefined ? { note: note?.trim() || null } : {}),
    });

    if (!item) return errorResponse(RESOLVED, 409);

    return successResponse({ item });
  }
);

// DELETE /api/wishlist/[id] - soft delete (열린 항목만)
export const DELETE = authenticatedHandlerWithParams<{ id: string }>(
  'delete wishlist item',
  async (request, { id }, { userId }) => {
    const featureError = await requireFeature(userId, 'WISHLIST');
    if (featureError) return featureError;

    const deleted = await deleteWishlistItem(id, userId);
    if (!deleted) return errorResponse(RESOLVED, 409);

    return successResponse({ message: '위시리스트에서 삭제했습니다' });
  }
);
