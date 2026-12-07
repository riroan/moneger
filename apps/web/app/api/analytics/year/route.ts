import { successResponse, errorResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { getKSTDateParts } from '@/lib/date-utils';
import { getYearReview } from '@/lib/services/year-review.service';

// GET /api/analytics/year?year=2026
export const GET = authenticatedHandler('fetch year review', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'ANALYTICS');
  if (featureError) return featureError;

  const thisYear = getKSTDateParts(new Date()).year;
  const yearStr = request.nextUrl.searchParams.get('year') ?? String(thisYear);
  const year = Number(yearStr);
  if (!Number.isInteger(year) || year < 2000 || year > thisYear) {
    return errorResponse(`year must be between 2000 and ${thisYear}`, 400);
  }

  const result = await getYearReview(userId, year);
  return successResponse(result);
});
