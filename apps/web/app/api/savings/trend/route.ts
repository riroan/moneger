import { successResponse } from '@/lib/api-utils';
import { authenticatedHandler } from '@/lib/auth-handler';
import { requireFeature } from '@/lib/entitlements-server';
import { prisma } from '@/lib/prisma';
import { getDateKey, toKSTDateForDB } from '@/lib/date-utils';
import { buildSavingsTrend } from '@/lib/utils/savings-trend';

// GET /api/savings/trend - 월별 저축 추세 조회
export const GET = authenticatedHandler('fetch savings trend', async (request, { userId }) => {
  const featureError = await requireFeature(userId, 'SAVINGS');
  if (featureError) return featureError;

  const monthlyData = await prisma.$queryRaw<{ month: string; amount: number }[]>`
    SELECT
      DATE_FORMAT(date, '%Y-%m') as month,
      SUM(savings) as amount
    FROM DailyBalance
    WHERE userId = ${userId}
    GROUP BY DATE_FORMAT(date, '%Y-%m')
    HAVING SUM(savings) <> 0
    ORDER BY month ASC
  `;

  const rows = monthlyData.map((row) => ({ month: row.month, amount: Number(row.amount) }));
  return successResponse(buildSavingsTrend(rows, getDateKey(toKSTDateForDB(new Date())).slice(0, 7)));
});
