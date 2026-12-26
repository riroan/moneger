import { prisma } from '@/lib/prisma';
import type { WishlistResolution } from '@prisma/client';
import { getKSTDayStartUTC } from '@/lib/date-utils';
import { WISHLIST_LIMITS } from '@/lib/constants';
import { getRecurringSummary } from './recurring.service';
import { getLivingAccount } from './account.service';

// 냉각기간. readyAt 계산 한 곳에서만 쓴다(사용자 설정 UI는 없다).
const WISHLIST_COOLING_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

// 열린 항목 = 아직 사지도 안 사기로 하지도 않은 것.
const OPEN = { deletedAt: null, resolvedAs: null } as const;

/**
 * 담은 날의 KST 자정 + 냉각일수. 단순 ms 덧셈이 아니라 KST 자정 기준이라
 * D-n이 서버·클라이언트에서 갈리지 않는다. KST는 DST가 없어 자정 + n일은 정확히 자정이다.
 */
function computeReadyAt(now = new Date()): Date {
  return new Date(getKSTDayStartUTC(now).getTime() + WISHLIST_COOLING_DAYS * DAY_MS);
}

/**
 * 통계 — 모집단은 해결된 항목 전체, 두 지표 모두 금액 기준.
 * 해결된 항목이 0건이면 buyRate는 null(표시하지 않는다).
 */
export async function getWishlistStats(userId: string) {
  const grouped = await prisma.wishlistItem.groupBy({
    by: ['resolvedAs'],
    where: { userId, deletedAt: null, resolvedAs: { not: null } },
    _sum: { amount: true },
  });

  const sumOf = (as: WishlistResolution) =>
    grouped.find((g) => g.resolvedAs === as)?._sum.amount ?? 0;

  const skippedTotal = sumOf('SKIPPED');
  const boughtTotal = sumOf('BOUGHT');
  const resolvedTotal = skippedTotal + boughtTotal;

  return {
    skippedTotal,
    boughtTotal,
    buyRate: resolvedTotal > 0 ? boughtTotal / resolvedTotal : null,
  };
}

/**
 * 위시리스트 화면 데이터 — 열린 항목 + 기준선 + 통계.
 *
 * 기준선은 `getRecurringSummary`를 그대로 쓴다(새 집계 없음).
 * hasDailyBalance는 빈 상태 판별용 — DailyBalance가 없으면 balance가 0으로 떨어져
 * 고정비가 있을 때 가짜 적자로 보이므로, 그때는 숫자 대신 안내를 띄운다.
 */
export async function getWishlist(userId: string) {
  const [items, summary, stats, dailyBalance, living] = await Promise.all([
    prisma.wishlistItem.findMany({
      where: { userId, ...OPEN },
      orderBy: { createdAt: 'desc' },
    }),
    getRecurringSummary(userId),
    getWishlistStats(userId),
    prisma.dailyBalance.findFirst({ where: { userId }, select: { id: true } }),
    getLivingAccount(userId),
  ]);

  return {
    items,
    baseline: {
      balance: summary.balance,
      remainingTotal: summary.remainingTotal,
      disposableAmount: summary.disposableAmount,
      // 생활 계좌를 등록했으면 거래가 없어도 잔액이 있다
      hasDailyBalance: dailyBalance !== null || living !== null,
    },
    stats,
  };
}

/**
 * 항목 생성. 열린 항목이 MAX_COUNT 이상이면 null(라우트가 400으로 바꾼다).
 */
export async function createWishlistItem(
  userId: string,
  data: { name: string; amount: number; note: string | null },
  id?: string
) {
  const openCount = await prisma.wishlistItem.count({ where: { userId, ...OPEN } });
  if (openCount >= WISHLIST_LIMITS.MAX_COUNT) return null;

  return prisma.wishlistItem.create({
    data: { ...data, id, userId, readyAt: computeReadyAt() },
  });
}

export const findOpenWishlistItem = (userId: string, id: string) => prisma.wishlistItem.findFirst({ where: { id, userId, ...OPEN } });

/**
 * 이름·금액·메모 수정. 열린 항목만 — 해결된 기록은 사후 편집되지 않는다.
 * 조건부 updateMany 한 번으로 끝낸다(findFirst 후 update면 resolve와 경합한다).
 * amount를 수정해도 readyAt은 재계산하지 않는다(알고 수용한 우회).
 */
export async function updateWishlistItem(
  id: string,
  userId: string,
  data: { name?: string; amount?: number; note?: string | null }
) {
  const { count } = await prisma.wishlistItem.updateMany({
    where: { id, userId, ...OPEN },
    // 바꾼 것 없이 저장하면 data가 비고, 빈 updateMany는 세어 보지도 않고 0을 준다 — 그러면 '이미 정리된 항목'이 된다
    data: { ...data, updatedAt: new Date() },
  });
  if (count === 0) return null;

  return prisma.wishlistItem.findFirst({ where: { id, userId } });
}

/**
 * 소프트 삭제. 열린 항목만 — 해결된 항목을 지울 수 있으면 불리한 기록을 지워
 * 구매율을 높이는 버튼이 생긴다.
 */
export async function deleteWishlistItem(id: string, userId: string) {
  const { count } = await prisma.wishlistItem.updateMany({
    where: { id, userId, ...OPEN },
    data: { deletedAt: new Date() },
  });
  return count > 0;
}

/**
 * 상태 전환 한 번이 전부다 — 거래를 만들지 않고 잔액을 건드리지 않는다.
 * 조건부 where가 이미 닫힌 항목의 resolvedAs·resolvedAt이 나중 요청으로 덮이는 것을 막는다.
 */
export async function resolveWishlistItem(
  id: string,
  userId: string,
  as: WishlistResolution
) {
  const { count } = await prisma.wishlistItem.updateMany({
    where: { id, userId, ...OPEN },
    data: { resolvedAs: as, resolvedAt: new Date() },
  });
  if (count === 0) return null;

  return prisma.wishlistItem.findFirst({ where: { id, userId } });
}

/** 잘못 누른 '구매 안 함'·'구매 완료'를 되돌릴 수 있는 시간. 지나면 기록은 바뀌지 않는다 */
const REOPEN_WINDOW_MS = 10 * 60 * 1000;

/** 방금 닫은 항목을 다시 연다. 담은 날과 고민할 날수는 그대로다. 이미 열려 있으면(답만 끊겨 다시 눌렀다) 된 것이다 */
export async function reopenWishlistItem(id: string, userId: string): Promise<boolean> {
  const { count } = await prisma.wishlistItem.updateMany({
    where: { id, userId, deletedAt: null, OR: [{ resolvedAt: { gte: new Date(Date.now() - REOPEN_WINDOW_MS) } }, { resolvedAt: null }] },
    data: { resolvedAs: null, resolvedAt: null },
  });
  return count > 0;
}
