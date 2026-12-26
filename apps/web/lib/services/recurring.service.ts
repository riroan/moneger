import { prisma } from '@/lib/prisma';
import type { Prisma, RecurringExpense, TransactionType } from '@prisma/client';
import { addTransaction } from './transaction.service';
import { lockUser } from '@/lib/user-lock';
import { Refusal } from '@/lib/refusal';
import { getKSTDayStartUTC, getMonthRangeKST, toKSTDateForDB } from '@/lib/date-utils';
import { logger } from '@/lib/logger';
import { CATEGORY_SELECT } from '@/lib/prisma-selects';
import { createOnce } from './create-once';
import { hasFeature } from '@/lib/entitlements';
import { getCashBalanceAt, isBeforeReconciled } from './account.service';

interface CreateRecurringExpenseInput {
  userId: string;
  amount: number;
  description: string;
  type?: TransactionType;
  categoryId?: string | null;
  dayOfMonth: number;
  /** 결제일이 지난 뒤에 등록해도 이번 달 몫을 바로 적는다 */
  includeThisMonth?: boolean;
  /** 이번 달 것은 손으로 적었다. 결제일이 아직 오지 않았거나 오늘이어도 다음 달부터 적는다 */
  startNextMonth?: boolean;
  /** 앱이 붙인 번호 */
  id?: string;
}

interface UpdateRecurringExpenseInput {
  amount?: number;
  description?: string;
  categoryId?: string | null;
  dayOfMonth?: number;
  isActive?: boolean;
  /** 이번 달 몫을 건너뛴다(직접 냈거나 이번 달은 안 나갈 때). false면 건너뛴 것을 되돌린다 */
  skipMonth?: boolean;
  /** 건너뛰기를 누른 화면이 보고 있던 다음 결제일(YYYY-MM-DD). 두 번 눌리거나 띄워 둔 사이 달이 바뀌면 다른 달까지 빠진다 */
  seenDueDate?: string;
}

/**
 * dayOfMonth를 해당 월의 유효한 날짜로 클램핑
 */
function clampDayOfMonth(year: number, month: number, dayOfMonth: number): number {
  const lastDay = new Date(year, month, 0).getDate();
  return Math.min(dayOfMonth, lastDay);
}

/**
 * nextDueDate 계산 (KST 기준, @db.Date 저장용)
 */
function calculateNextDueDate(dayOfMonth: number, fromDate?: Date): Date {
  const now = fromDate || new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + kstOffset);
  const kstYear = kstNow.getUTCFullYear();
  const kstMonth = kstNow.getUTCMonth() + 1; // 1-based
  const kstDay = kstNow.getUTCDate();

  const clampedDay = clampDayOfMonth(kstYear, kstMonth, dayOfMonth);

  // 오늘 이후(당일 포함)면 이번 달, 아니면 다음 달
  if (clampedDay >= kstDay) {
    return new Date(Date.UTC(kstYear, kstMonth - 1, clampedDay));
  }

  // 다음 달
  const nextMonth = kstMonth + 1;
  const nextYear = nextMonth > 12 ? kstYear + 1 : kstYear;
  const actualNextMonth = nextMonth > 12 ? 1 : nextMonth;
  const nextClampedDay = clampDayOfMonth(nextYear, actualNextMonth, dayOfMonth);
  return new Date(Date.UTC(nextYear, actualNextMonth - 1, nextClampedDay));
}

/** 이번 달(KST)의 결제일. 이미 지났을 수 있다 */
function dueThisMonth(dayOfMonth: number): Date {
  const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = kstNow.getUTCFullYear();
  const month = kstNow.getUTCMonth() + 1;
  return new Date(Date.UTC(year, month - 1, clampDayOfMonth(year, month, dayOfMonth)));
}

/**
 * nextDueDate를 다음 달로 이동
 */
function advanceNextDueDate(currentDueDate: Date, dayOfMonth: number): Date {
  const year = currentDueDate.getUTCFullYear();
  const month = currentDueDate.getUTCMonth(); // 0-based
  const nextMonth = month + 1;
  const nextYear = nextMonth > 11 ? year + 1 : year;
  const actualNextMonth = nextMonth > 11 ? 0 : nextMonth;
  const lastDay = new Date(nextYear, actualNextMonth + 1, 0).getDate();
  const clampedDay = Math.min(dayOfMonth, lastDay);
  return new Date(Date.UTC(nextYear, actualNextMonth, clampedDay));
}

/** 그 날이 든 달의 결제일 */
function dueInMonthOf(date: Date, dayOfMonth: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return new Date(Date.UTC(year, month, clampDayOfMonth(year, month + 1, dayOfMonth)));
}

/**
 * 아직 나가지 않은 몫(이번 달이나 그 전)이 있으면 그 달의 새 결제일. 없으면 null.
 * 지난 날로 바꿔도 그 달 몫은 남는다 — 25일에 28일을 20일로 고치면 이번 달 월세가 기록되지 않고 사라졌다.
 */
function unpaidDueDate(expense: { isActive: boolean; nextDueDate: Date }, dayOfMonth: number): Date | null {
  const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = expense.nextDueDate.getUTCFullYear();
  const month = expense.nextDueDate.getUTCMonth();
  if (!expense.isActive || year * 12 + month > kstNow.getUTCFullYear() * 12 + kstNow.getUTCMonth()) return null;
  return dueInMonthOf(expense.nextDueDate, dayOfMonth);
}

/** 그 달(due)을 건너뛰었는지. 손으로 적었거나 내지 않은 달이라, 결제일을 고치거나 멈췄다 재개해도 다시 적으면 안 된다 */
function isSkipped({ skippedMonth }: { skippedMonth: Date | null }, due: Date): boolean {
  return skippedMonth !== null && skippedMonth.getUTCFullYear() === due.getUTCFullYear() && skippedMonth.getUTCMonth() === due.getUTCMonth();
}

/**
 * 이 고정비로 만들어진 내역이 그 달(KST)에 이미 있는지.
 * 지난달 몫을 이 달 날짜로 옮긴 것(31일 → 은행이 받아 간 2일)은 이 달 몫이 아니다 — 세면 이 달 지출이 통째로 빠진다.
 */
function findProcessedInMonth(db: Pick<typeof prisma, 'transaction'>, recurringExpenseId: string, dueDate: Date) {
  // dueDate는 @db.Date(UTC 자정)라 UTC 연·월이 곧 한국 달력의 연·월이다
  const { startDate, endDate } = getMonthRangeKST(dueDate.getUTCFullYear(), dueDate.getUTCMonth() + 1);
  return db.transaction.findFirst({
    where: { recurringExpenseId, date: { gte: startDate, lte: endDate }, createdAt: { gte: startDate }, deletedAt: null },
    select: { id: true },
  });
}

/**
 * 정기 지출 생성
 */
export async function createRecurringExpense(input: CreateRecurringExpenseInput) {
  const { id: onceId, userId, amount, description, type = 'EXPENSE', categoryId, dayOfMonth, includeThisMonth, startNextMonth } = input;

  const nextDueDate = startNextMonth
    ? advanceNextDueDate(dueThisMonth(dayOfMonth), dayOfMonth)
    : includeThisMonth ? dueThisMonth(dayOfMonth) : calculateNextDueDate(dayOfMonth);

  const include = { category: { select: CATEGORY_SELECT } };
  const created = await createOnce(
    onceId,
    (id) =>
      prisma.recurringExpense.create({
        data: {
          id, userId, amount, description, type, categoryId: categoryId || null, dayOfMonth, nextDueDate,
          // 손으로 적은 달은 건너뛴 달이다. 적어 두지 않으면 결제일을 고치거나 멈췄다 재개할 때 이번 달 것이 또 적힌다
          skippedMonth: startNextMonth ? dueThisMonth(dayOfMonth) : null,
        },
        include,
      }),
    (id) => prisma.recurringExpense.findFirst({ where: { id, userId, deletedAt: null }, include })
  );
  if (startNextMonth || !includeThisMonth || !created) return created;
  // 예약 실행을 기다리면 내일까지 '25일 지남'으로 보인다
  await recordDue(created, toKSTDateForDB(new Date()));
  return { ...created, beforeReconciled: await isBeforeReconciled(userId, getKSTDayStartUTC(nextDueDate)) };
}

/**
 * 정기 지출 수정
 */
export async function updateRecurringExpense(
  id: string,
  userId: string,
  input: UpdateRecurringExpenseInput
) {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const existing = await tx.recurringExpense.findFirst({
      where: { id, userId, deletedAt: null },
    });

    if (!existing) return null;

    // 금액 변경 시 이력 저장
    if (input.amount !== undefined && input.amount !== existing.amount) {
      await tx.recurringExpenseHistory.create({
        data: {
          recurringExpenseId: id,
          previousAmount: existing.amount,
          newAmount: input.amount,
        },
      });
    }

    // dayOfMonth 변경 시 nextDueDate 재계산
    const updateData: Record<string, unknown> = {};
    if (input.amount !== undefined) updateData.amount = input.amount;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.categoryId !== undefined) updateData.categoryId = input.categoryId || null;
    if (input.isActive !== undefined) updateData.isActive = input.isActive;
    if (input.dayOfMonth !== undefined) updateData.dayOfMonth = input.dayOfMonth;
    const dayChanged = input.dayOfMonth !== undefined && input.dayOfMonth !== existing.dayOfMonth;
    // 멈춰 있던 동안 지난 결제일이 남아 있으면 재개하자마자 자동 처리가 지출을 만들어 버린다 — 다음 결제일부터 다시 시작
    const resumed = input.isActive === true && !existing.isActive;
    if (dayChanged || resumed) {
      const day = input.dayOfMonth ?? existing.dayOfMonth;
      const owed = resumed ? null : unpaidDueDate(existing, day);
      const next = owed ?? calculateNextDueDate(day);
      // 이번 달 몫이 이미 나갔으면 다음 달부터. 안 그러면 '남은 고정비'에 같은 달 것이 한 번 더 잡힌다
      const isDone = isSkipped(existing, next) || (await findProcessedInMonth(tx, id, next));
      updateData.nextDueDate = isDone ? advanceNextDueDate(next, day) : next;
    }
    if (input.skipMonth !== undefined) {
      const day = existing.dayOfMonth;
      if (input.skipMonth) {
        // 기록하지 못한 지난달 몫이 남아 있으면 그달만 — 이번 달까지 함께 건너뛰면 두 달이 빠진다
        const due = unpaidDueDate(existing, day);
        const seen = input.seenDueDate ? new Date(input.seenDueDate) : existing.nextDueDate;
        const isDone = isSkipped(existing, seen);
        if (!isDone && seen.getTime() !== existing.nextDueDate.getTime()) throw new Refusal('그사이 다음 결제일이 바뀌었습니다. 다시 확인해주세요');
        if (due && !isDone) Object.assign(updateData, { nextDueDate: advanceNextDueDate(due, day), skippedMonth: due });
      } else if (existing.skippedMonth) {
        const due = dueInMonthOf(existing.skippedMonth, day);
        // 건너뛴 바로 다음 결제일을 기다리는 동안만 되돌린다
        const isWaiting = existing.nextDueDate.getTime() === advanceNextDueDate(due, day).getTime();
        if (isWaiting && !(await findProcessedInMonth(tx, id, due))) Object.assign(updateData, { nextDueDate: due, skippedMonth: null });
      }
    }

    return tx.recurringExpense.update({
      where: { id },
      data: updateData,
      include: { category: { select: CATEGORY_SELECT } },
    });
  });
}

/**
 * 정기 지출 삭제 (soft delete)
 */
export async function deleteRecurringExpense(id: string, userId: string) {
  const existing = await prisma.recurringExpense.findFirst({
    where: { id, userId, deletedAt: null },
  });

  if (!existing) return null;

  return prisma.recurringExpense.update({
    where: { id },
    data: { deletedAt: new Date(), isActive: false },
  });
}

/**
 * 정기 지출 목록 조회
 *
 * 각 항목에 이번 달 처리 여부(processedThisMonth)와 마지막 처리 일자(lastProcessedDate)를 부착.
 * 판정 기준: 이번 달(KST) 기간 내에 `recurringExpenseId`로 연결된 거래가 존재하면 처리됨.
 */
export async function getRecurringExpenses(userId: string) {
  const expenses = await prisma.recurringExpense.findMany({
    where: { userId, deletedAt: null },
    include: {
      category: { select: CATEGORY_SELECT },
      history: { orderBy: { changedAt: 'desc' }, take: 5 },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (expenses.length === 0) return [];

  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(Date.now() + kstOffset);
  // UTC로 자르면 1일 0~9시(KST)로 적힌 내역이 지난달로 밀린다
  const { startDate: monthStart, endDate: monthEnd } = getMonthRangeKST(kstNow.getUTCFullYear(), kstNow.getUTCMonth() + 1);

  const processedTxs = await prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      recurringExpenseId: { in: expenses.map((e) => e.id) },
      date: { gte: monthStart, lte: monthEnd },
      createdAt: { gte: monthStart }, // findProcessedInMonth와 같은 기준
    },
    select: { recurringExpenseId: true, date: true },
    orderBy: { date: 'desc' },
  });

  const processedMap = new Map<string, string>();
  for (const tx of processedTxs) {
    if (tx.recurringExpenseId && !processedMap.has(tx.recurringExpenseId)) {
      processedMap.set(tx.recurringExpenseId, tx.date.toISOString());
    }
  }

  // 고정비별 최근 지출 내역 5건(아코디언 embed) + 전체 건수(회차 계산용)
  const expenseIds = expenses.map((e) => e.id);
  const recentLists = await Promise.all(
    expenseIds.map((id) =>
      prisma.transaction.findMany({
        where: { recurringExpenseId: id, deletedAt: null },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: 5,
        select: {
          id: true, amount: true, type: true, description: true, date: true,
          categoryId: true, savingsGoalId: true, groupId: true, recurringExpenseId: true,
          category: { select: { id: true, name: true, type: true, color: true, icon: true } },
        },
      })
    )
  );
  const recentByExpense = new Map(
    expenseIds.map((id, i) => [
      id,
      recentLists[i].map((t) => ({
        id: t.id,
        amount: t.amount,
        type: t.type,
        description: t.description,
        date: t.date.toISOString(),
        categoryId: t.categoryId,
        category: t.category,
        savingsGoalId: t.savingsGoalId,
        groupId: t.groupId,
        recurringExpenseId: t.recurringExpenseId,
      })),
    ])
  );
  const txCounts = await prisma.transaction.groupBy({
    by: ['recurringExpenseId'],
    where: { recurringExpenseId: { in: expenseIds }, deletedAt: null },
    _count: { _all: true },
  });
  const txCountByExpense = new Map(txCounts.map((t) => [t.recurringExpenseId, t._count._all]));

  return expenses.map((e) => ({
    ...e,
    processedThisMonth: processedMap.has(e.id),
    lastProcessedDate: processedMap.get(e.id) ?? null,
    recentTransactions: recentByExpense.get(e.id) ?? [],
    transactionCount: txCountByExpense.get(e.id) ?? 0,
  }));
}

/**
 * 정기 지출 단건 조회
 */
export async function findRecurringExpense(id: string, userId: string) {
  return prisma.recurringExpense.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      category: { select: CATEGORY_SELECT },
      history: { orderBy: { changedAt: 'desc' } },
    },
  });
}

/**
 * 정기 지출 요약 (실제 쓸 수 있는 돈)
 */
export async function getRecurringSummary(userId: string) {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(Date.now() + kstOffset);
  const year = kstNow.getUTCFullYear();
  const month = kstNow.getUTCMonth(); // 0-based
  const { startDate: monthStart, endDate: monthEndKST } = getMonthRangeKST(year, month + 1);
  // nextDueDate(@db.Date)와 견줄 이번 달 말일
  const monthEnd = new Date(Date.UTC(year, month + 1, 0));

  const [balance, remainingExpenses, allActiveExpenses, processedCount] = await Promise.all([
    // 홈 '잔액' 카드와 같은 값(이번 달 말 기준, 생활 계좌 맞추기 반영)
    getCashBalanceAt(userId, monthEndKST),
    // 이번 달 남은 정기 지출. 처리되면 nextDueDate가 다음 달로 넘어가므로,
    // 오늘이 결제일인데 아직 처리 전인 것(과 밀린 것)도 '남은 지출'이다.
    prisma.recurringExpense.findMany({
      where: {
        userId,
        isActive: true,
        deletedAt: null,
        nextDueDate: { lte: monthEnd },
      },
      select: { amount: true },
    }),
    // 전체 활성 정기 지출 (카테고리별 분석용)
    prisma.recurringExpense.findMany({
      where: { userId, isActive: true, deletedAt: null },
      include: { category: { select: CATEGORY_SELECT } },
    }),
    // 이번 달 처리된 정기 지출 수
    prisma.transaction.count({
      where: {
        userId,
        // 지운 고정비는 '남은 것'에도 없으므로 나간 것에서도 뺀다
        recurringExpense: { deletedAt: null },
        date: { gte: monthStart, lte: monthEndKST },
        createdAt: { gte: monthStart },
        deletedAt: null,
      },
    }),
  ]);

  const remainingTotal = remainingExpenses.reduce((sum, e) => sum + e.amount, 0);
  const disposableAmount = balance - remainingTotal;
  const totalMonthly = allActiveExpenses.reduce((sum, e) => sum + e.amount, 0);

  // 카테고리별 분석
  const categoryBreakdown: { name: string; color: string | null; amount: number; percentage: number }[] = [];
  const categoryMap = new Map<string, { name: string; color: string | null; amount: number }>();

  for (const expense of allActiveExpenses) {
    const key = expense.categoryId || '_uncategorized';
    const name = expense.category?.name || '미분류';
    const color = expense.category?.color || null;
    const existing = categoryMap.get(key);
    if (existing) {
      existing.amount += expense.amount;
    } else {
      categoryMap.set(key, { name, color, amount: expense.amount });
    }
  }

  for (const [, value] of categoryMap) {
    categoryBreakdown.push({
      ...value,
      percentage: totalMonthly > 0 ? Math.round((value.amount / totalMonthly) * 100) : 0,
    });
  }
  categoryBreakdown.sort((a, b) => b.amount - a.amount);

  return {
    balance,
    remainingTotal,
    disposableAmount,
    totalMonthly,
    activeCount: allActiveExpenses.length,
    processedThisMonth: processedCount,
    /** 이번 달에 아직 나갈 건수. 다음 달에 처음 나갈 것은 세지 않는다 */
    remainingCount: remainingExpenses.length,
    categoryBreakdown,
  };
}

/** 이번 달에 아직 나갈 고정비. 나가면 nextDueDate가 다음 달로 넘어가므로 오늘 나갈 것과 밀린 것도 든다. month는 1~12 */
export async function getUpcomingFixed(userId: string, year: number, month: number) {
  const rows = await prisma.recurringExpense.findMany({
    where: { userId, isActive: true, deletedAt: null, type: 'EXPENSE', nextDueDate: { lte: new Date(Date.UTC(year, month, 0)) } },
    select: { categoryId: true, amount: true, user: { select: { plan: true, planExpiresAt: true } } },
  });
  // 요금제가 끊기면 저절로 적히지 않아 날짜가 멈춰 있다 — 나갈 돈으로 치면 매달 빼고, 직접 적으면 두 번 빠진다
  return rows.filter((row) => hasFeature(row.user, 'RECURRING'));
}

/**
 * 다가오는 정기 지출 알림 (3일 이내)
 */
export async function getUpcomingAlerts(userId: string) {
  const today = toKSTDateForDB(new Date());
  const threeDaysLater = new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000);

  return prisma.recurringExpense.findMany({
    where: {
      userId,
      isActive: true,
      deletedAt: null,
      nextDueDate: { gte: today, lte: threeDaysLater },
    },
    include: { category: { select: CATEGORY_SELECT } },
    orderBy: { nextDueDate: 'asc' },
  });
}

/** 자동 처리가 밀렸을 때 거슬러 올라가 기록할 한도. 요금제가 끊겼다 돌아온 회원에게 몇 달 치가 쏟아지지 않게 한다 */
const CATCH_UP_MS = 31 * 24 * 60 * 60 * 1000;

/** 결제일이 된 고정비 하나를 내역에 적고 다음 결제일로 넘긴다 */
async function recordDue(listed: RecurringExpense, today: Date) {
  await prisma.$transaction(async (tx) => {
    await lockUser(tx, listed.userId);
    // 목록을 읽은 뒤에 건너뛰거나 멈추거나 고쳤을 수 있다 — 옛 값으로 적으면 건너뛴 달도 적힌다
    const expense = await tx.recurringExpense.findFirst({ where: { id: listed.id, isActive: true, deletedAt: null } });
    if (expense) await recordLocked(tx, expense, today);
  });
}

async function recordLocked(tx: Prisma.TransactionClient, expense: RecurringExpense, today: Date) {
  // 결제일 기준으로 처리한다. 크론이 하루 늦게 돌아 달이 넘어가도(30일 → 1일) 그 달 몫으로 남기고,
  // 다음 달 몫은 '이미 처리됨'으로 건너뛰지 않게 된다.
  let due = expense.nextDueDate;
  while (today.getTime() - due.getTime() > CATCH_UP_MS) due = advanceNextDueDate(due, expense.dayOfMonth);

  // 멱등성: 결제일이 속한 달에 이미 이 고정비로 만든 거래가 있으면 날짜만 넘긴다
  // 번호도 고정비와 달로 정해, 그 달 몫을 다른 달로 옮겨 적었어도 다시 적지 않는다. 지운 것이면 새 번호로 적는다
  const id = `${expense.id}-${due.toISOString().slice(0, 7)}`;
  const sameId = due.getTime() <= today.getTime() ? await tx.transaction.findUnique({ where: { id }, select: { deletedAt: true } }) : null;
  const isRecorded = (sameId && !sameId.deletedAt) || (await findProcessedInMonth(tx, expense.id, due));
  if (due.getTime() <= today.getTime() && !isRecorded) {
    await addTransaction(tx, {
      id: sameId ? undefined : id,
      userId: expense.userId,
      type: expense.type,
      amount: expense.amount,
      description: expense.description,
      categoryId: expense.categoryId,
      recurringExpenseId: expense.id,
      // 그날 0시(KST). 9시로 두면 아침 일찍 맞춘 계좌 잔액에서 이미 나간 돈을 또 뺀다
      date: getKSTDayStartUTC(due),
    });
  }

  await tx.recurringExpense.update({
    where: { id: expense.id },
    data: { nextDueDate: due.getTime() <= today.getTime() ? advanceNextDueDate(due, expense.dayOfMonth) : due },
  });
}

/**
 * Cron: 만기된 정기 지출 처리
 */
export async function processRecurringExpenses() {
  const today = toKSTDateForDB(new Date());

  const dueExpenses = await prisma.recurringExpense.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      nextDueDate: { lte: today },
    },
    include: {
      user: {
        select: { plan: true, planExpiresAt: true },
      },
    },
  });

  const eligibleExpenses = dueExpenses.filter((expense) => hasFeature(expense.user, 'RECURRING'));

  let processed = 0;
  let failed = 0;
  const errors: { id: string; error: string }[] = [];

  for (const expense of eligibleExpenses) {
    try {
      await recordDue(expense, today);
      processed++;
    } catch (error) {
      failed++;
      errors.push({
        id: expense.id,
        error: 'processing failed', // 이유는 로그에. 응답은 크론 작업 로그에 남고, DB 오류 글에는 금액이 들어 있다
      });
      logger.error(`Failed to process recurring expense ${expense.id}`, error as Error, {
        userId: expense.userId,
      });
    }
  }

  logger.info(`Recurring expenses processed`, {
    total: eligibleExpenses.length,
    skippedNotEntitled: dueExpenses.length - eligibleExpenses.length,
    processed,
    failed,
  });

  return { total: eligibleExpenses.length, processed, failed, errors };
}
