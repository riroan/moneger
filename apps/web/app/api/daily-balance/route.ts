import {
  successResponse,
  intParam,
  parseYearMonth,
  isErrorResponse,
} from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import {
  getRecentDailyBalances,
  getMonthlyDailyBalances,
} from '@/lib/services/daily-balance.service';

// GET /api/daily-balance?days=5 - 최근 N일 잔액 조회
// GET /api/daily-balance?year=2024&month=1 - 특정 월의 일별 잔액 조회
export const GET = authenticatedHandler('fetch daily balance', async (request, { userId }) => {
  const { searchParams } = new URL(request.url);
  const year = searchParams.get('year');
  const month = searchParams.get('month');
  const days = Math.min(Math.max(intParam(searchParams, 'days') ?? 5, 1), 366);

  // 월별 조회 모드
  if (year && month) {
    const parsed = parseYearMonth(searchParams);
    if (isErrorResponse(parsed)) return parsed;

    const monthlyBalances = await getMonthlyDailyBalances(userId, parsed.year, parsed.month);
    return successResponse(monthlyBalances);
  }

  // 최근 N일 데이터 조회 - DailyBalance 테이블에서 직접 조회
  const dailyBalances = await getRecentDailyBalances(userId, days);
  return successResponse(dailyBalances);
});
