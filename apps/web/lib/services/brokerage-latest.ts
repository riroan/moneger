import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * 조건에 맞는 스냅샷 중 계좌별 최신 행만 고르는 where. 고를 것이 없으면 null.
 * 스냅샷은 날마다 쌓이므로 이력을 다 읽고 코드에서 최신을 고르면(보유 종목까지) 해가 갈수록 느려진다.
 * (accountId, date)가 유니크라 '계좌별 최신 날짜 → 그 행'은 항상 한 행이다.
 */
export async function latestSnapshotWhere(
  where: Prisma.BrokerageSnapshotWhereInput
): Promise<Prisma.BrokerageSnapshotWhereInput | null> {
  const latest = await prisma.brokerageSnapshot.groupBy({ by: ['accountId'], where, _max: { date: true } });
  const keys = latest.flatMap((row) => (row._max.date ? [{ accountId: row.accountId, date: row._max.date }] : []));
  return keys.length > 0 ? { OR: keys } : null;
}
