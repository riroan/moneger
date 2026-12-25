import {
  errorResponse,
  successResponse,
} from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { inputErrorResponse } from '@/lib/input-error';
import { requireFeature } from '@/lib/entitlements-server';
import {
  deleteAssetSnapshot,
  upsertAssetSnapshot,
} from '@/lib/services/asset.service';
import { parseMonthKey } from '@/lib/utils/asset-month';
import { MONTH_KEY } from '@/lib/utils/month-key';

export const PUT = authenticatedHandler('upsert asset snapshot', async (request, { userId }) => {
  const body = await request.json();
  const { assetItemId, month, amount, note } = body ?? {};

  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  if (typeof assetItemId !== 'string' || !assetItemId) {
    return errorResponse('assetItemId is required', 400);
  }
  if (typeof month !== 'string' || !MONTH_KEY.test(month)) {
    return errorResponse('month must be YYYY-MM', 400);
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return errorResponse('amount must be a number', 400);
  }

  const monthKey = parseMonthKey(month);

  try {
    const snap = await upsertAssetSnapshot(
      userId,
      assetItemId,
      monthKey,
      amount,
      typeof note === 'string' ? note : null
    );
    return successResponse(snap);
  } catch (err) {
    return inputErrorResponse(err);
  }
});

export const DELETE = authenticatedHandler('delete asset snapshot', async (request, { userId }) => {
  const assetItemId = request.nextUrl.searchParams.get('assetItemId');
  const month = request.nextUrl.searchParams.get('month');

  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;
  if (!assetItemId) return errorResponse('assetItemId is required', 400);
  if (!month || !MONTH_KEY.test(month)) {
    return errorResponse('month must be YYYY-MM', 400);
  }

  const monthKey = parseMonthKey(month);
  const removed = await deleteAssetSnapshot(userId, assetItemId, monthKey);
  return successResponse({ deleted: removed !== null });
});
