import { prisma } from '@/lib/prisma';
import { TransactionType, Prisma } from '@prisma/client';
import { lockUser } from '@/lib/user-lock';
import { updateDailyBalanceInTransaction } from './daily-balance.service';
import { createOnce } from './create-once';
import { addToGoal, assertEnoughSaved } from './savings.service';
import { keepGoalAccountPositive } from './account.service';
import { Refusal } from '@/lib/refusal';
import { CATEGORY_SELECT } from '@/lib/prisma-selects';
import { getDayRangeKST, getMonthRangeKST, getKSTDayStartUTC, getKSTDayEndUTC, getKSTDateParts } from '@/lib/date-utils';
import { PAGINATION, UNCATEGORIZED_ID } from '@/lib/constants';

interface CreateTransactionInput {
  /** 앱이 붙인 번호. 같은 번호로 다시 오면 새로 만들지 않는다 */
  id?: string;
  userId: string;
  type: TransactionType;
  amount: number;
  description?: string | null;
  categoryId?: string | null;
  groupId?: string | null;
  recurringExpenseId?: string | null;
  date?: Date;
}

interface UpdateTransactionInput {
  type?: TransactionType;
  amount?: number;
  description?: string | null;
  categoryId?: string | null;
  groupId?: string | null;
  date?: Date;
}

interface GetTransactionsInput {
  userId: string;
  year?: number;
  month?: number;
  /** year·month와 함께 쓰면 그날 하루만(홈 달력) */
  day?: number;
  type?: TransactionType;
  categoryIds?: string[];
  search?: string;
  sort?: 'recent' | 'oldest' | 'expensive' | 'cheapest';
  cursor?: string;
  limit?: number;
  startYear?: number;
  startMonth?: number;
  endYear?: number;
  endMonth?: number;
  minAmount?: number;
  maxAmount?: number;
  savingsOnly?: boolean;
  /** 저축 목표에 넣은 저축하기도 함께(전체 내역 화면). 기본은 제외 */
  includeSavings?: boolean;
  savingsGoalId?: string;
  recurringExpenseId?: string;
  groupId?: string;
  /** 아직 어느 그룹에도 넣지 않은 것만 */
  ungrouped?: boolean;
  recurring?: 'all' | 'only' | 'none';
}

// 정렬 옵션 매핑 (모듈 레벨 상수)
// 지난 날짜로 적은 것은 시각이 모두 같다 — 적은 순서(createdAt)로 둔다. 앱이 붙인 id는 무작위라 영수증 다섯 장이 뒤섞였다.
// id를 마지막 기준으로 붙인다: 순서가 정해지지 않으면 커서로 다음 쪽을 부를 때 빠지거나 겹친다.
const TRANSACTION_ORDER_BY: Record<string, Prisma.TransactionOrderByWithRelationInput[]> = {
  recent: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ date: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
  expensive: [{ amount: 'desc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  cheapest: [{ amount: 'asc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
};

const CREATED = { category: { select: CATEGORY_SELECT } };

/** 이미 사용자를 잠근 트랜잭션 안에서 내역 한 건을 적는다 */
export async function addTransaction(tx: Prisma.TransactionClient, input: CreateTransactionInput) {
  const { id, userId, type, amount, description, categoryId, groupId, recurringExpenseId, date } = input;
  const transaction = await tx.transaction.create({
    data: {
      ...(id && { id }),
      userId,
      type,
      amount,
      description: description || null,
      categoryId: categoryId || null,
      groupId: groupId || null,
      recurringExpenseId: recurringExpenseId || null,
      date: date || new Date(),
    },
    include: CREATED,
  });

  await updateDailyBalanceInTransaction(tx, userId, transaction.date);

  return transaction;
}

/**
 * 거래 생성
 */
export async function createTransaction(input: CreateTransactionInput) {
  const { id: onceId, userId } = input;
  const create = (id?: string) => prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    return addTransaction(tx, { ...input, id });
  });
  return createOnce(onceId, create, (id) => prisma.transaction.findFirst({ where: { id, userId, deletedAt: null }, include: CREATED }));
}

/** 잠근 뒤에 읽은 값이어야 한다 — 먼저 읽은 금액으로 셈하면, 다른 기기가 그사이 고친 만큼 저축 목표가 어긋난 채 남는다 */
const MONEY_SELECT = { date: true, amount: true, savingsGoalId: true } as const;

/**
 * 거래 수정. 그사이 지웠으면 null
 */
export async function updateTransaction(id: string, userId: string, input: UpdateTransactionInput) {
  const updateData: Prisma.TransactionUpdateInput = {};

  if (input.type !== undefined) updateData.type = input.type;
  if (input.description !== undefined) updateData.description = input.description || null;
  if (input.categoryId !== undefined) {
    updateData.category = input.categoryId ? { connect: { id: input.categoryId } } : { disconnect: true };
  }
  if (input.groupId !== undefined) {
    updateData.group = input.groupId ? { connect: { id: input.groupId } } : { disconnect: true };
  }
  if (input.date !== undefined) updateData.date = input.date;

  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const before = await tx.transaction.findFirst({ where: { id, userId, deletedAt: null }, select: MONEY_SELECT });
    if (!before) return null;
    // 저축은 지출로 적은 돈을 목표에 더한 것이라, 수입으로 바꾸면 잔액만 두 번 늘고 목표는 그대로다
    if (before.savingsGoalId && input.type === 'INCOME') throw new Refusal('저축 내역은 수입으로 바꿀 수 없습니다');

    // 저축 목표에서 꺼낸 내역은 음수다. 고치는 창은 크기만 보낸다
    const amount = input.amount !== undefined && before.amount < 0 ? -input.amount : input.amount;
    if (amount !== undefined) updateData.amount = amount;
    const goalChange = before.savingsGoalId && amount !== undefined ? amount - before.amount : 0;

    const transaction = await keepGoalAccountPositive(tx, userId, before.savingsGoalId, [before.date, input.date ?? before.date], () =>
      tx.transaction.update({
        where: { id },
        data: updateData,
        include: { category: { select: CATEGORY_SELECT } },
      })
    );

    // 기존 날짜 업데이트
    await updateDailyBalanceInTransaction(tx, userId, before.date);

    // 날짜가 변경된 경우 새 날짜도 업데이트
    if (input.date && getKSTDayStartUTC(input.date).getTime() !== getKSTDayStartUTC(before.date).getTime()) {
      await updateDailyBalanceInTransaction(tx, userId, input.date);
    }

    // 저축 목표가 연결된 거래인 경우 저축 목표 금액 업데이트
    if (before.savingsGoalId && goalChange !== 0) {
      // 더 꺼내는 것으로 고칠 때 '꺼낸 내역을 먼저 삭제해주세요'라고 하면 고치던 그 내역을 지우라는 말이 된다
      if (before.amount < 0 && goalChange < 0) {
        await assertEnoughSaved(tx, before.savingsGoalId, Math.abs(amount!), -before.amount);
      }
      await addToGoal(tx, before.savingsGoalId, goalChange);
    }

    return transaction;
  });
}

/**
 * 거래 삭제 (Soft Delete). 이미 지웠으면 false — 두 기기에서 동시에 지워도 저축 목표에서 한 번만 뺀다
 */
export async function deleteTransaction(id: string, userId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const transaction = await tx.transaction.findFirst({ where: { id, userId, deletedAt: null }, select: MONEY_SELECT });
    if (!transaction) return false;

    await keepGoalAccountPositive(tx, userId, transaction.savingsGoalId, [transaction.date], () =>
      tx.transaction.update({ where: { id }, data: { deletedAt: new Date() } })
    );
    await updateDailyBalanceInTransaction(tx, userId, transaction.date);

    // 저축 목표가 연결된 거래인 경우 저축 목표 금액 차감
    if (transaction.savingsGoalId) await addToGoal(tx, transaction.savingsGoalId, -transaction.amount);
    return true;
  });
}

/** 삭제 직후 '되돌리기'를 허용하는 시간. 휴지통이 아니라 실수 취소용이다. */
export const RESTORE_WINDOW_MS = 10 * 60 * 1000;

/**
 * 방금 삭제한 거래 되돌리기 — deleteTransaction의 역순(삭제 표시 해제 · 일별 잔액 재계산 · 저축 목표 금액 복구).
 * RESTORE_WINDOW_MS 안에 삭제된 본인 거래만 대상. 없으면 null.
 */
export async function restoreTransaction(id: string, userId: string, now: Date = new Date()) {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    // 두 번 눌러 동시에 들어와도 나중 것은 이미 되살아난 것을 보고 멈춘다(저축 목표 금액이 두 번 더해지지 않게)
    const deleted = await tx.transaction.findFirst({
      where: { id, userId, deletedAt: { not: null, gte: new Date(now.getTime() - RESTORE_WINDOW_MS) } },
      select: MONEY_SELECT,
    });
    if (!deleted) return null;

    await keepGoalAccountPositive(tx, userId, deleted.savingsGoalId, [deleted.date], () =>
      tx.transaction.update({ where: { id }, data: { deletedAt: null } })
    );
    await updateDailyBalanceInTransaction(tx, userId, deleted.date);

    if (deleted.savingsGoalId) await addToGoal(tx, deleted.savingsGoalId, deleted.amount);
    return { id };
  });
}

/**
 * 거래 조회 (존재 확인용)
 */
export async function findTransaction(id: string, userId: string) {
  return prisma.transaction.findFirst({
    where: { id, userId, deletedAt: null },
    select: {
      id: true,
      amount: true,
      type: true,
      description: true,
      date: true,
      categoryId: true,
      savingsGoalId: true,
      userId: true,
    },
  });
}

/** Prisma contains는 LIKE로 나가면서 %·_를 그대로 둔다 — '100%'나 '_'를 찾으면 전부 걸렸다 */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** 한 번에 견줄 낱말 수. 긴 글을 붙여 넣어도 조건이 끝없이 늘지 않게 */
const MAX_SEARCH_WORDS = 6;

/**
 * 내용·카테고리·그룹 이름과 금액('12,000')으로 찾는다. 띄어 쓴 낱말은 저마다 맞으면 된다 —
 * 통째로 견주면 '마트 장보기'로 '동네 마트에서 장보기'를, '택시 3800'으로 그 택시비를 찾지 못했다.
 */
function searchWhere(search: string): Prisma.TransactionWhereInput {
  const amountOf = (text: string) => {
    const digits = text.replace(/[,\s₩원]/g, '');
    // 저축에서 꺼낸 돈은 음수로 적혀 있다
    return /^\d{1,12}$/.test(digits) ? [{ amount: { in: [Number(digits), -Number(digits)] } }] : [];
  };
  const words = search
    .trim()
    .split(/\s+/)
    .slice(0, MAX_SEARCH_WORDS)
    // 한글을 치는 중간의 낱자('장ㅂ')는 아직 글자가 아니다
    .map((word) => word.replace(/(?<=.)[ㄱ-ㅎㅏ-ㅣ]+$/, ''));
  const everyWord = words.map((word) => {
    const contains = escapeLike(word);
    // 카테고리 이름처럼 화면에 보이는 말로도 찾아진다. 저축도 카테고리가 없지만 '미분류'로 보이지는 않는다
    const uncategorized = word.length >= 2 && '미분류'.startsWith(word) ? [{ categoryId: null, savingsGoalId: null }] : [];
    return { OR: [{ description: { contains } }, { category: { name: { contains } } }, { group: { name: { contains } } }, ...uncategorized, ...amountOf(word)] };
  });
  // '12 000원'처럼 띄어 쓴 금액
  const spacedAmount = words.length > 1 ? amountOf(search) : [];
  return spacedAmount.length > 0 ? { OR: [{ AND: everyWord }, ...spacedAmount] } : { AND: everyWord };
}

/**
 * 거래 필터 WHERE 절 빌드
 */
function buildTransactionWhere(input: GetTransactionsInput): Prisma.TransactionWhereInput {
  const { userId, year, month, type, categoryIds, search } = input;
  const where: Prisma.TransactionWhereInput = { userId, deletedAt: null };

  // 날짜 범위 필터
  if (input.startYear !== undefined && input.startMonth !== undefined &&
      input.endYear !== undefined && input.endMonth !== undefined) {
    where.date = {
      gte: getMonthRangeKST(input.startYear, input.startMonth).startDate,
      lte: getMonthRangeKST(input.endYear, input.endMonth).endDate,
    };
  } else if (year && month) {
    const { startDate, endDate } = input.day ? getDayRangeKST(year, month, input.day) : getMonthRangeKST(year, month);
    where.date = { gte: startDate, lte: endDate };
  }

  // 타입 필터
  if (type) {
    where.type = type;
    if (type === 'EXPENSE') {
      where.savingsGoalId = null;
    }
  }

  if (categoryIds?.length) {
    const ids = categoryIds.filter((id) => id !== UNCATEGORIZED_ID);
    if (ids.length === categoryIds.length) where.categoryId = { in: ids };
    else if (ids.length === 0) where.categoryId = null;
    else where.OR = [{ categoryId: { in: ids } }, { categoryId: null }];
  }
  if (search?.trim()) where.AND = [searchWhere(search)];
  if (input.groupId) where.groupId = input.groupId;
  else if (input.ungrouped) where.groupId = null;

  // 저축 필터 (우선순위 순):
  // 1) 특정 목표 입금("더보기" 페이징) → 그 목표로 한정 + 입금은 EXPENSE
  // 2) savingsOnly → 모든 저축 입금
  // 3) includeSavings → 저축까지 전부. 지출이나 카테고리로 거르면 저축은 뺀다(저축은 카테고리가 없어 '미분류'에 딸려 나온다)
  // 4) 기본 → 저축 제외(savingsGoalId=null)
  if (input.savingsGoalId) {
    where.savingsGoalId = input.savingsGoalId;
    where.type = 'EXPENSE';
  } else if (input.savingsOnly) {
    where.savingsGoalId = { not: null };
  } else if (!input.includeSavings || type === 'EXPENSE' || categoryIds?.length) {
    where.savingsGoalId = null;
  }

  // 금액 범위 필터
  if (input.minAmount !== undefined || input.maxAmount !== undefined) {
    // 얼마짜리인지로 거른다. 저축에서 꺼낸 돈은 음수라 '1만 이하'에 50만원이 섞이고 '10만 이상'에서는 빠졌다
    const { minAmount: min = 0, maxAmount: max } = input;
    const inRange = { OR: [{ amount: { gte: min, lte: max } }, { amount: { lte: -min, ...(max !== undefined && { gte: -max }) } }] };
    where.AND = [...(Array.isArray(where.AND) ? where.AND : []), inRange];
  }

  // 정기 지출 필터
  if (input.recurringExpenseId) {
    where.recurringExpenseId = input.recurringExpenseId;
  } else if (input.recurring === 'only') {
    where.recurringExpenseId = { not: null };
  } else if (input.recurring === 'none') {
    where.recurringExpenseId = null;
  }

  return where;
}

/**
 * 거래 목록 조회 (페이지네이션)
 */
export async function getTransactions(input: GetTransactionsInput) {
  const { sort = 'recent', cursor, limit = PAGINATION.DEFAULT_LIMIT } = input;

  const where = buildTransactionWhere(input);
  const orderBy = TRANSACTION_ORDER_BY[sort];

  const queryOptions: Prisma.TransactionFindManyArgs = {
    where,
    include: {
      category: { select: CATEGORY_SELECT },
      // 그룹 이름으로도 찾으므로, 찾는 동안에는 왜 나왔는지 보이게 이름을 함께 준다
      ...(input.search?.trim() && !input.groupId && { group: { select: { name: true } } }),
    },
    orderBy,
    take: limit + 1,
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1;
  }

  const transactions = await prisma.transaction.findMany(queryOptions);

  const hasMore = transactions.length > limit;
  const data = hasMore ? transactions.slice(0, limit) : transactions;
  const nextCursor = hasMore ? data[data.length - 1].id : null;

  return { data, count: data.length, nextCursor, hasMore };
}

/**
 * 필터에 걸리는 거래 전체의 건수·합계 (목록은 20건씩 불러오므로 화면에서 더하면 불러온 만큼만 잡힌다).
 * 저축 = 저축 목표에 넣은 돈만. '저축' 카테고리 지출은 홈·분석·연말 결산과 같이 지출로 센다.
 */
export async function getTransactionTotals(input: GetTransactionsInput) {
  const where = buildTransactionWhere(input);
  const savingsWhere: Prisma.TransactionWhereInput = { savingsGoalId: { not: null } };
  const [income, allExpense, savings] = await Promise.all([
    prisma.transaction.aggregate({ where: { AND: [where, { type: 'INCOME' }] }, _sum: { amount: true }, _count: true }),
    prisma.transaction.aggregate({ where: { AND: [where, { type: 'EXPENSE' }] }, _sum: { amount: true }, _count: true }),
    prisma.transaction.aggregate({ where: { AND: [where, { type: 'EXPENSE' }, savingsWhere] }, _sum: { amount: true } }),
  ]);
  const totalIncome = income._sum.amount ?? 0;
  const totalSavings = savings._sum.amount ?? 0;
  const totalExpense = (allExpense._sum.amount ?? 0) - totalSavings;
  return {
    count: income._count + allExpense._count,
    totalIncome,
    totalExpense,
    totalSavings,
    balance: totalIncome - totalExpense - totalSavings,
  };
}

/**
 * 최근 거래 조회
 */
export async function getRecentTransactions(userId: string, limit = 5) {
  return prisma.transaction.findMany({
    // '최근'이라 앞날로 미리 적어 둔 내역은 뺀다(전체 내역에는 나온다)
    where: { userId, deletedAt: null, date: { lte: getKSTDayEndUTC(new Date()) } },
    include: { category: { select: CATEGORY_SELECT } },
    orderBy: TRANSACTION_ORDER_BY.recent,
    take: limit,
  });
}

/**
 * 가장 오래된 거래 날짜 조회
 */
export async function getOldestTransactionDate(userId: string): Promise<Date | null> {
  const oldest = await prisma.transaction.findFirst({
    where: { userId, deletedAt: null },
    orderBy: { date: 'asc' },
    select: { date: true },
  });
  return oldest?.date || null;
}

/** 가장 나중 날짜. 앞날로 적어 둔 내역이 있으면 오늘보다 뒤다 */
export async function getLatestTransactionDate(userId: string): Promise<Date | null> {
  const latest = await prisma.transaction.findFirst({
    where: { userId, deletedAt: null },
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  return latest?.date || null;
}

/**
 * 카테고리 유효성 검증
 */
export async function validateCategory(categoryId: unknown, userId: string, type: TransactionType) {
  if (typeof categoryId !== 'string') return null; // 본문에서 온 객체가 DB 조건으로 쓰이지 않게
  return prisma.category.findFirst({
    where: { id: categoryId, userId, type, deletedAt: null },
  });
}

/**
 * 오늘의 거래 요약 조회 (KST 기준)
 */
export async function getTodaySummary(userId: string) {
  const now = new Date();
  const startOfDay = getKSTDayStartUTC(now);
  const endOfDay = getKSTDayEndUTC(now);
  const kstToday = getKSTDateParts(now);

  const baseWhere = { userId, deletedAt: null, date: { gte: startOfDay, lte: endOfDay } };

  const [expenseAgg, incomeAgg, savingsAgg, expenseCount, incomeCount, savingsCount] = await Promise.all([
    prisma.transaction.aggregate({
      where: { ...baseWhere, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { ...baseWhere, type: 'INCOME' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { ...baseWhere, savingsGoalId: { not: null } },
      _sum: { amount: true },
    }),
    prisma.transaction.count({
      where: { ...baseWhere, type: 'EXPENSE', savingsGoalId: null },
    }),
    prisma.transaction.count({
      where: { ...baseWhere, type: 'INCOME' },
    }),
    prisma.transaction.count({
      where: { ...baseWhere, savingsGoalId: { not: null } },
    }),
  ]);

  return {
    date: now.toISOString(),
    year: kstToday.year,
    month: kstToday.month,
    day: kstToday.day,
    dayOfWeek: kstToday.dayOfWeek,
    expense: { total: expenseAgg._sum.amount || 0, count: expenseCount },
    income: { total: incomeAgg._sum.amount || 0, count: incomeCount },
    savings: { total: savingsAgg._sum.amount || 0, count: savingsCount },
  };
}
