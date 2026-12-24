import { isErrorResponse, parseYearMonth, successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getKSTDateParts } from '@/lib/date-utils';
import { getOrSeedCategories, withRecentCount } from '@/lib/services/category.service';
import { getTransactionSummary } from '@/lib/services/summary.service';
import { getOldestTransactionDate, getRecentTransactions, getTodaySummary } from '@/lib/services/transaction.service';

function normalizeLimit(value: string | null) {
  const parsed = value ? parseInt(value, 10) : 10;
  if (!Number.isFinite(parsed)) return 10;
  return Math.min(Math.max(parsed, 1), 100);
}

export const GET = authenticatedHandler('fetch dashboard bootstrap', async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;

  const parsed = parseYearMonth(searchParams);
  if (isErrorResponse(parsed)) return parsed;

  const limit = normalizeLimit(searchParams.get('recentLimit'));

  const [categories, oldestDate, recentTransactions, todaySummary, summary] = await Promise.all([
    withRecentCount(userId, getOrSeedCategories(userId)),
    getOldestTransactionDate(userId),
    getRecentTransactions(userId, limit),
    getTodaySummary(userId),
    getTransactionSummary(userId, parsed.year, parsed.month),
  ]);

  const oldest = oldestDate ? getKSTDateParts(oldestDate) : null;

  return successResponse({
    categories,
    oldestTransactionDate: {
      date: oldestDate?.toISOString() ?? null,
      year: oldest?.year ?? null,
      month: oldest?.month ?? null,
    },
    recentTransactions,
    todaySummary,
    summary,
  });
});
