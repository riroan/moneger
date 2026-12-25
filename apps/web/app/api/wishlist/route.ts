import { successResponse, successResponseWithMessage, errorResponse, validateAmount } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { AMOUNT_LIMITS, WISHLIST_LIMITS } from '@/lib/constants';
import { createOnce, onceId } from '@/lib/services/create-once';
import { createWishlistItem, findOpenWishlistItem, getWishlist } from '@/lib/services/wishlist.service';

// GET /api/wishlist - 열린 항목 + 기준선 + 통계
export const GET = authenticatedHandler('fetch wishlist', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'WISHLIST');
  if (featureError) return featureError;

  return successResponse(await getWishlist(userId));
});

// POST /api/wishlist - 항목 생성 (readyAt은 서버가 계산한다)
export const POST = authenticatedHandler('create wishlist item', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'WISHLIST');
  if (featureError) return featureError;

  const { name, amount, note } = await request.json();

  const amountError = validateAmount(amount);
  if (amountError) return amountError;
  if (amount > AMOUNT_LIMITS.TRANSACTION_MAX) {
    return errorResponse('금액이 너무 큽니다', 400);
  }

  if (!name || typeof name !== 'string' || !name.trim()) {
    return errorResponse('name is required', 400);
  }
  if (name.trim().length > WISHLIST_LIMITS.NAME_MAX) {
    return errorResponse(`이름은 최대 ${WISHLIST_LIMITS.NAME_MAX}자까지 입력할 수 있습니다`, 400);
  }
  if (note != null && (typeof note !== 'string' || note.length > WISHLIST_LIMITS.NOTE_MAX)) {
    return errorResponse(`메모는 최대 ${WISHLIST_LIMITS.NOTE_MAX}자까지 입력할 수 있습니다`, 400);
  }

  const data = { name: name.trim(), amount: parseFloat(amount), note: note?.trim() || null };
  const item = await createOnce(
    onceId(request),
    (id) => createWishlistItem(userId, data, id),
    (id) => findOpenWishlistItem(userId, id)
  );

  if (!item) {
    return errorResponse(`위시리스트는 최대 ${WISHLIST_LIMITS.MAX_COUNT}개까지 담을 수 있습니다`, 400);
  }

  return successResponseWithMessage({ item }, '위시리스트에 담았습니다', 201);
});
