import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { TransactionType, Prisma } from '@prisma/client';
import { authenticatedHandler } from '@/lib/auth-handler';
import { getKSTDayEndUTC } from '@/lib/date-utils';

// GET /api/transactions/recent - 최근 거래 목록 조회
export const GET = authenticatedHandler('fetch recent transactions', async (request, { userId }) => {
  const searchParams = request.nextUrl.searchParams;
  const limitParam = searchParams.get('limit');
  const offsetParam = searchParams.get('offset');
  const type = searchParams.get('type') as TransactionType | null;

  // 기본값 10개, 최대 100개
  const limit = limitParam ? Math.min(parseInt(limitParam), 100) : 10;
  const offset = offsetParam ? parseInt(offsetParam) : 0;

  // 필터 조건 구성
  const where: Prisma.TransactionWhereInput = {
    userId,
    deletedAt: null,
    // '최근'이라 앞날로 미리 적어 둔 내역은 뺀다 — 홈의 첫 로딩(getRecentTransactions)과 같은 기준
    date: { lte: getKSTDayEndUTC(new Date()) },
  };

  // 타입 필터링 (선택사항)
  if (type && (type === 'INCOME' || type === 'EXPENSE')) {
    where.type = type;
  }

  // 전체 개수 조회 (무한스크롤에서 더 불러올 데이터가 있는지 확인용)
  const totalCount = await prisma.transaction.count({ where });

  const transactions = await prisma.transaction.findMany({
    where,
    include: {
      category: {
        select: {
          id: true,
          name: true,
          type: true,
          color: true,
          icon: true,
        },
      },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: limit,
    skip: offset,
  });

  return NextResponse.json({
    success: true,
    data: transactions,
    count: transactions.length,
    totalCount,
    limit,
    offset,
    hasMore: offset + transactions.length < totalCount,
  });
});
