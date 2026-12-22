import { getOldestTransactionDate } from '@/lib/services/transaction.service';
import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getKSTDateParts } from '@/lib/date-utils';

// GET /api/transactions/oldest-date - 가장 오래된 거래 날짜 조회
export const GET = authenticatedHandler('fetch oldest transaction date', async (request, { userId }) => {
  const oldestDate = await getOldestTransactionDate(userId);
  const parts = oldestDate ? getKSTDateParts(oldestDate) : null;

  return successResponse({
    date: oldestDate?.toISOString() || null,
    year: parts?.year ?? null,
    month: parts?.month ?? null, // 1-based
  });
});
