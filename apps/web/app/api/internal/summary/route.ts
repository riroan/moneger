import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hasBearerSecret } from '@/lib/request-guard';
import { listLoans } from '@/lib/services/loan.service';
import { getMonthlyFlows, upsertMonthlyAssetSnapshot } from '@/lib/services/monthly-asset.service';
import { formatMonthKey, kstMonthKey } from '@/lib/utils/asset-month';

export const dynamic = 'force-dynamic';

// GET /api/internal/summary?sub=<Google sub>
// 테라호밍(같은 Google 로그인)이 "moneger에서 불러오기"로 부른다. 공유 비밀값이 있어야 하고,
// Google 을 연결한 계정만 찾는다. 자산은 이번 달을 저장하지 않고 계산만 하고(dryRun),
// 월 수입은 다 끝난 달(저장된 월간 스냅샷, 최근 12개)의 평균이다.
export async function GET(request: NextRequest) {
  if (!hasBearerSecret(request, process.env.INTERNAL_API_TOKEN)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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
      select: { month: true },
    }),
    listLoans(user.id),
  ]);
  // 저장된 금액이 아니라 내역에서 다시 더한다(마감 뒤에 적은 수입도 자산 화면과 같게)
  const months = past.map((p) => p.month).reverse();
  const flows = months.length ? await getMonthlyFlows(user.id, months) : null;
  const avgIncome = flows ? months.reduce((s, m) => s + (flows.get(formatMonthKey(m))?.income ?? 0), 0) / months.length : null;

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
