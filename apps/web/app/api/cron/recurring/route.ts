import { NextRequest, NextResponse } from 'next/server';
import { processRecurringExpenses } from '@/lib/services/recurring.service';
import { logger } from '@/lib/logger';
import { hasBearerSecret } from '@/lib/request-guard';

// POST /api/cron/recurring - Vercel Cron: 정기 지출 자동 처리
export async function POST(request: NextRequest) {
  // CRON_SECRET 인증
  if (!hasBearerSecret(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await processRecurringExpenses();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error('Cron job failed', error as Error);
    return NextResponse.json(
      { error: 'Cron job failed' },
      { status: 500 }
    );
  }
}
