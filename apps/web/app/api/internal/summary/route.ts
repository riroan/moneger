import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { listLoans } from '@/lib/services/loan.service';
import { upsertMonthlyAssetSnapshot } from '@/lib/services/monthly-asset.service';
import { kstMonthKey } from '@/lib/utils/asset-month';

export const dynamic = 'force-dynamic';

/** 공유 비밀값 비교 (길이가 다르면 바로 거절, 같으면 시간 일정하게) */
function authorized(request: NextRequest): boolean {
  const token = process.env.INTERNAL_API_TOKEN;
  const given = request.headers.get('authorization');
  if (!token || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${token}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// GET /api/internal/summary?sub=<Google sub>
// 테라호밍(같은 Google 로그인)이 "moneger에서 불러오기"로 부른다. 공유 비밀값이 있어야 하고,
// Google 을 연결한 계정만 찾는다. 자산은 이번 달을 저장하지 않고 계산만 하고(dryRun),
// 월 수입은 다 끝난 달(저장된 월간 스냅샷, 최근 12개)의 평균이다.
export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const sub = request.nextUrl.searchParams.get('sub');
  if (!sub) return NextResponse.json({ error: 'sub required' }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { googleSub: sub }, select: { id: true, deletedAt: true } });
  if (!user || user.deletedAt) return NextResponse.json({ error: 'not_linked' }, { status: 404 });

  const [now, past, loans] = await Promise.all([
    upsertMonthlyAssetSnapshot(user.id, kstMonthKey(new Date()), 'live', true),
    prisma.monthlyAssetSnapshot.findMany({
      where: { userId: user.id, month: { lt: kstMonthKey(new Date()) } },
      orderBy: { month: 'desc' },
      take: 12,
      select: { monthlyIncomeKrw: true },
    }),
    listLoans(user.id),
  ]);
  const avgIncome = past.length ? past.reduce((s, p) => s + p.monthlyIncomeKrw, 0) / past.length : null;

  return NextResponse.json({
    cashKrw: now.cashKrw,
    savingsKrw: now.savingsKrw,
    investmentKrw: now.investmentKrw,
    otherKrw: now.otherKrw,
    monthlyIncomeKrw: avgIncome == null ? null : Math.round(avgIncome),
    incomeMonths: past.length,
    loans: loans.map((l) => ({ name: l.name, balanceKrw: l.balance, interestRatePct: l.interestRate })),
  });
}
