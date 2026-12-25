import type { Prisma } from '@prisma/client';

/**
 * 한 사람의 저장을 한 줄로 세운다. 두 기기에서 동시에 적으면 서로의 내역을 못 본 채 합계를 내서 일별 잔액이 어긋난 채 남는다.
 * 트랜잭션의 첫 문장이어야 한다 — 먼저 읽거나 적으면 이미 옛 값을 보고 있고, 서로 기다리다 멈출 수 있다.
 */
export const lockUser = (tx: Prisma.TransactionClient, userId: string) => tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
