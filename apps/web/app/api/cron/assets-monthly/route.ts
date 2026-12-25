import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { hasBearerSecret } from '@/lib/request-guard';
import { toKST } from '@/lib/date-utils';
import { upsertMonthlyAssetSnapshot } from '@/lib/services/monthly-asset.service';
import { formatMonthKey, kstMonthKeyFromYM, parseMonthKey } from '@/lib/utils/asset-month';
import { MONTH_KEY } from '@/lib/utils/month-key';

function currentKstMonth() {
  const kst = toKST(new Date());
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const day = kst.getUTCDate();
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day, lastDay };
}

// POST /api/cron/assets-monthly
// 월말 KST 기준으로 모든 활성 사용자의 월간 자산 스냅샷을 멱등 저장한다.
// 테스트/수동 보정은 ?force=true 로 실행할 수 있다.
// 과거 달 백필은 ?month=YYYY-MM (sourceStatus='backfill'로 구분 저장). ?dryRun=true면
// 저장하지 않고 저장될 값만 돌려준다 — 실행 전 확인용.
export async function POST(request: NextRequest) {
  if (!hasBearerSecret(request, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const force = request.nextUrl.searchParams.get('force') === 'true';
  const monthParam = request.nextUrl.searchParams.get('month');
  const dryRun = request.nextUrl.searchParams.get('dryRun') === 'true';
  if (monthParam && !MONTH_KEY.test(monthParam)) {
    return NextResponse.json({ error: 'month must be YYYY-MM' }, { status: 400 });
  }

  const current = currentKstMonth();
  // month를 명시한 백필은 의도된 실행이므로 월말 가드를 적용하지 않는다.
  if (!monthParam && !force && current.day !== current.lastDay) {
    return NextResponse.json({
      success: true,
      skipped: true,
      reason: 'not month end in KST',
      date: `${current.year}-${String(current.month).padStart(2, '0')}-${String(current.day).padStart(2, '0')}`,
    });
  }

  const monthKey = monthParam
    ? parseMonthKey(monthParam)
    : kstMonthKeyFromYM(current.year, current.month);
  const sourceStatus = monthParam ? 'backfill' : force ? 'manual' : 'cron';

  try {
    const users = await prisma.user.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });

    const results = [];
    for (const user of users) {
      try {
        const snapshot = await upsertMonthlyAssetSnapshot(user.id, monthKey, sourceStatus, dryRun);
        // 금액은 사람이 직접 부른 백필·미리보기에만 — 정기 실행의 응답은 크론 작업 로그에 그대로 남는다
        results.push({ userId: user.id, ok: true, ...((monthParam || dryRun) && { snapshot }) });
      } catch (error) {
        logger.error(`[cron/assets-monthly] snapshot failed for user ${user.id}`, error as Error);
        results.push({ userId: user.id, ok: false, error: 'snapshot failed' });
      }
    }

    return NextResponse.json({
      success: true,
      month: formatMonthKey(monthKey),
      sourceStatus,
      dryRun,
      users: users.length,
      results,
    });
  } catch (error) {
    logger.error('Monthly asset cron failed', error as Error);
    return NextResponse.json({ error: 'Cron job failed' }, { status: 500 });
  }
}
