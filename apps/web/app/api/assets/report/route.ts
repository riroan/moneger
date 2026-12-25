import {
  errorResponse,
  successResponse,
} from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { getAssetReport } from '@/lib/services/asset.service';
import { parseMonthKey } from '@/lib/utils/asset-month';
import { MONTH_KEY } from '@/lib/utils/month-key';

const DEFAULT_RANGE = 5;
const MAX_RANGE = 12;

export const GET = authenticatedHandler('fetch asset report', async (request, { userId }) => {
  const monthStr = request.nextUrl.searchParams.get('month');
  const rangeStr = request.nextUrl.searchParams.get('range');

  const featureError = await requireFeature(userId, 'ASSETS');
  if (featureError) return featureError;

  if (!monthStr || !MONTH_KEY.test(monthStr)) {
    return errorResponse('month must be YYYY-MM', 400);
  }

  let range = rangeStr ? parseInt(rangeStr, 10) : DEFAULT_RANGE;
  if (isNaN(range) || range < 1) range = DEFAULT_RANGE;
  if (range > MAX_RANGE) range = MAX_RANGE;

  const endMonthKey = parseMonthKey(monthStr);
  if (isNaN(endMonthKey.getTime())) {
    return errorResponse('invalid month', 400);
  }

  const report = await getAssetReport(userId, endMonthKey, range);
  return successResponse(report);
});
