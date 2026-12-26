import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { formatCurrency } from '@moneger/shared';
import { getKSTDateParts, getMonthRangeKST } from '@/lib/date-utils';
import { thisMonthTarget } from '@/lib/utils/savings-goal';
import { filledPercent } from '@/lib/utils/percent';
import { Refusal } from '@/lib/refusal';
import { lockUser } from '@/lib/user-lock';

type TransactionClient = Prisma.TransactionClient;

export const FUTURE_SAVING = '미래 날짜로는 저축을 기록할 수 없습니다';
const ALREADY_TAKEN = '이미 꺼낸 돈이 있어 이만큼 줄일 수 없습니다. 꺼낸 내역을 먼저 삭제해주세요';

/**
 * 목표의 모은 돈에 더한다(음수면 뺀다). 읽어 둔 값에 더하면 거의 동시에 들어온 것 하나가 사라져 DB에서 더한다.
 * 꺼낸 적이 있는 목표가 마이너스가 되면 던져서 함께 적던 내역까지 되돌린다.
 */
export async function addToGoal(tx: TransactionClient, goalId: string, amount: number) {
  const goal = await tx.savingsGoal.update({ where: { id: goalId }, data: { currentAmount: { increment: amount } } });
  if (amount < 0 && goal.currentAmount < 0) {
    const taken = await tx.transaction.findFirst({ where: { savingsGoalId: goalId, amount: { lt: 0 }, deletedAt: null }, select: { id: true } });
    if (taken) throw new Refusal(ALREADY_TAKEN);
  }
  return goal;
}

/** 모은 돈보다 많이 꺼내지 못하게. returning은 고치는 내역이 이미 꺼내 간 돈 — 그만큼은 다시 꺼낼 수 있다 */
export async function assertEnoughSaved(tx: TransactionClient, goalId: string, take: number, returning = 0) {
  const { currentAmount } = await tx.savingsGoal.findUniqueOrThrow({ where: { id: goalId }, select: { currentAmount: true } });
  const saved = currentAmount + returning;
  if (take > saved) {
    throw new Refusal(`모은 돈(${formatCurrency(Math.round(saved))})보다 많이 꺼낼 수 없습니다. 이자까지 받았으면 이자는 수입으로 적어주세요`);
  }
}

/**
 * 저축 목표 조회 (soft delete 제외)
 */
export async function findSavingsGoal(id: string, userId: string) {
  return prisma.savingsGoal.findFirst({
    where: { id, userId, deletedAt: null },
  });
}

/**
 * 대표 목표 설정을 포함한 저축 목표 업데이트 (트랜잭션)
 */
export async function updateSavingsGoalWithPrimary(
  id: string,
  userId: string,
  data: {
    name?: string;
    icon?: string;
    targetAmount?: number;
    targetYear?: number;
    targetMonth?: number;
    isPrimary?: boolean;
    /** 목표를 만들 때 이미 있던 돈. 잘못 적었을 때 고친다 */
    startAmount?: number;
    /** 연결할 보관 계좌. null이면 푼다. 내 계좌인지는 부르는 쪽이 확인한다(assertGoalAccount) */
    accountId?: string | null;
    /** 연결할 증권 계좌 전부. 금액이 거절되면 연결도 바뀌지 않게 함께 저장한다 */
    brokerageAccountIds?: string[];
  }
) {
  const { startAmount, brokerageAccountIds, ...rest } = data;
  return prisma.$transaction(async (tx) => {
    // 차이만 더하므로, 동시에 온 둘이 같은 옛 값을 보면 두 번 더해진다
    await lockUser(tx, userId);
    if (brokerageAccountIds) await linkBrokerageAccounts(tx, id, userId, brokerageAccountIds);
    if (data.accountId || brokerageAccountIds?.length) {
      const goal = await tx.savingsGoal.findUniqueOrThrow({
        where: { id },
        select: { accountId: true, brokerageAccounts: { where: { connection: { deletedAt: null } }, select: { id: true }, take: 1 } },
      });
      const accountId = data.accountId === undefined ? goal.accountId : data.accountId;
      // 둘 다 이으면 저축하기 한 번이 보관 계좌와 증권 잔고에 두 번 잡힌다
      if (accountId && goal.brokerageAccounts.length > 0) throw new Refusal('보관 계좌와 증권 계좌 가운데 하나만 연결할 수 있습니다');
    }
    if (data.isPrimary === true) {
      await tx.savingsGoal.updateMany({
        where: { userId, deletedAt: null, id: { not: id } },
        data: { isPrimary: false },
      });
    }

    let currentAmount: { increment: number } | undefined;
    if (startAmount !== undefined) {
      const [goal, deposits] = await Promise.all([
        tx.savingsGoal.findUniqueOrThrow({ where: { id }, select: { currentAmount: true } }),
        tx.transaction.aggregate({ where: { savingsGoalId: id, deletedAt: null }, _sum: { amount: true } }),
      ]);
      // 저축하기와 겹쳐도 그 몫을 잃지 않게 덮어쓰지 않고 차이만 더한다
      const change = startAmount - (goal.currentAmount - (deposits._sum.amount ?? 0));
      if (change < 0 && goal.currentAmount + change < 0) throw new Refusal(ALREADY_TAKEN);
      currentAmount = { increment: change };
    }

    return tx.savingsGoal.update({ where: { id }, data: { ...rest, currentAmount } });
  });
}

/**
 * 대표 목표 토글 (트랜잭션)
 */
export async function togglePrimarySavingsGoal(id: string, userId: string, isPrimary: boolean) {
  return prisma.$transaction(async (tx) => {
    if (isPrimary === true) {
      await tx.savingsGoal.updateMany({
        where: { userId, deletedAt: null, id: { not: id } },
        data: { isPrimary: false },
      });
    }

    return tx.savingsGoal.update({
      where: { id },
      data: { isPrimary },
    });
  });
}

/**
 * 저축 목표 소프트 삭제
 */
export async function deleteSavingsGoal(id: string) {
  return prisma.savingsGoal.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

/**
 * 저축하기(양수)와 꺼내기(음수). 저축 합계·잔액·계좌는 모두 저축 내역의 합으로 세므로, 꺼낸 돈은 음수 저축 한 건이면 된다 —
 * 수입으로 적으면 쓴 적 없는 수입이 늘고, 목표 금액만 줄이면 지난달 자산까지 바뀐다.
 */
export async function depositToSavingsGoal(
  tx: TransactionClient,
  goalId: string,
  userId: string,
  amount: number,
  goalName: string,
  date: Date,
  /** 앱이 붙인 번호(createOnce) */
  transactionId?: string
) {
  if (amount < 0) await assertEnoughSaved(tx, goalId, -amount);
  const updatedGoal = await addToGoal(tx, goalId, amount);

  const transaction = await tx.transaction.create({
    data: {
      ...(transactionId && { id: transactionId }),
      userId,
      amount,
      type: 'EXPENSE',
      // '○○ 저축'이라는 이름의 목표가 '○○ 저축 저축'으로 적히지 않게
      description: amount < 0 ? `${goalName}에서 꺼냄` : goalName.trim().endsWith('저축') ? goalName : `${goalName} 저축`,
      categoryId: null,
      savingsGoalId: goalId,
      date,
    },
  });

  return { updatedGoal, transaction };
}

/**
 * 활성 저축 목표 목록 + 진행률 조회
 */
export async function getActiveSavingsGoalsWithProgress(userId: string) {
  const now = new Date();
  // 서버 시간대(UTC)로 보면 매월 1일 0~9시에 '이번 달'이 지난달이 된다
  const { year: currentYear, month: currentMonth } = getKSTDateParts(now);

  // 목표일이 지난 목표도 함께 준다. 빼면 화면에서 사라져 연장·삭제할 길이 없는데 저축 합계와 자산에는 계속 잡힌다.
  const isExpired = (goal: { targetYear: number; targetMonth: number }) =>
    goal.targetYear < currentYear || (goal.targetYear === currentYear && goal.targetMonth < currentMonth);
  const allGoals = await prisma.savingsGoal.findMany({
    where: { userId, deletedAt: null },
    orderBy: { createdAt: 'desc' },
    include: { account: { select: { name: true } } },
  });
  const activeGoals = [...allGoals.filter((g) => !isExpired(g)), ...allGoals.filter(isExpired)];

  // 이번 달 저축 금액 조회
  const { startDate: thisMonthStart, endDate: thisMonthEnd } = getMonthRangeKST(currentYear, currentMonth);

  const goalIds = activeGoals.map((goal) => goal.id);
  const [thisMonthTransactions, recentLists, depositCounts, withdrawalCounts] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: {
        savingsGoalId: { in: goalIds },
        date: { gte: thisMonthStart, lte: thisMonthEnd },
        deletedAt: null,
      },
      _sum: { amount: true },
    }),
    // 목표별 최근 입금 5개 (아코디언 첫 페이지 embed). 입금 = EXPENSE + savingsGoalId.
    // 편집/삭제 모달(EditSavingsTransactionModal)이 받는 TransactionWithCategory 형태로 shape.
    // 결정적 정렬(date desc, id desc)로 동일 날짜 입금도 안정적.
    Promise.all(
      goalIds.map((goalId) =>
        prisma.transaction.findMany({
          where: { savingsGoalId: goalId, type: 'EXPENSE', deletedAt: null },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: 5,
          select: { id: true, amount: true, type: true, description: true, date: true, savingsGoalId: true },
        })
      )
    ),
    // 목표별 전체 입금 건수 (회차 번호 계산용). 입금 목록은 date desc 정렬이므로
    // 표시 인덱스 i의 회차 = depositCount - i (가장 오래된 입금이 1회차).
    prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: { savingsGoalId: { in: goalIds }, type: 'EXPENSE', deletedAt: null },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    // 꺼낸 것은 회차로 세지 않는다
    prisma.transaction.groupBy({
      by: ['savingsGoalId'],
      where: { savingsGoalId: { in: goalIds }, amount: { lt: 0 }, deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  const thisMonthSavingsMap = new Map<string, number>();
  thisMonthTransactions.forEach((t) => {
    if (t.savingsGoalId) {
      thisMonthSavingsMap.set(t.savingsGoalId, t._sum.amount || 0);
    }
  });

  const recentByGoal = new Map(
    goalIds.map((goalId, i) => [
      goalId,
      recentLists[i].map((t) => ({
        id: t.id,
        amount: t.amount,
        type: t.type,
        description: t.description,
        date: t.date.toISOString(),
        categoryId: null,
        category: null,
        savingsGoalId: t.savingsGoalId,
      })),
    ])
  );

  const depositsByGoal = new Map(depositCounts.map((d) => [d.savingsGoalId, d]));
  const withdrawalsByGoal = new Map(withdrawalCounts.map((d) => [d.savingsGoalId, d._count._all]));

  // 진행률 및 월별 필요 금액 계산
  return activeGoals.map((goal) => {
    const created = getKSTDateParts(new Date(goal.createdAt));
    const startYear = goal.startYear ?? created.year;
    const startMonth = goal.startMonth ?? created.month;
    const expired = isExpired(goal);
    const thisMonthSavings = thisMonthSavingsMap.get(goal.id) || 0;
    const monthlyTarget = thisMonthTarget(goal, thisMonthSavings, { year: currentYear, month: currentMonth });
    const monthlyRequired = Math.max(0, monthlyTarget - Math.max(0, thisMonthSavings));
    const progressPercent = filledPercent(goal.currentAmount, goal.targetAmount);

    return {
      id: goal.id,
      name: goal.name,
      // 돈이 들어 있는 보관 계좌(계좌 화면에서 연결)
      accountId: goal.accountId,
      accountName: goal.account?.name ?? null,
      icon: goal.icon,
      targetDate: `${goal.targetYear}년 ${goal.targetMonth}월 목표`,
      currentAmount: goal.currentAmount,
      targetAmount: goal.targetAmount,
      progressPercent,
      monthlyRequired,
      monthlyTarget,
      thisMonthSavings,
      startYear,
      startMonth,
      targetYear: goal.targetYear,
      targetMonth: goal.targetMonth,
      isPrimary: goal.isPrimary,
      isExpired: expired,
      recentDeposits: recentByGoal.get(goal.id) ?? [],
      depositCount: depositsByGoal.get(goal.id)?._count._all ?? 0,
      withdrawalCount: withdrawalsByGoal.get(goal.id) ?? 0,
      // 나머지(currentAmount - depositTotal)가 목표를 만들 때 이미 있던 돈이다
      depositTotal: depositsByGoal.get(goal.id)?._sum?.amount ?? 0,
    };
  });
}

/**
 * 저축 목표에 증권 계좌 연결 설정 (1목표 ↔ N계좌).
 *
 *   accountIds(새 목록) ──> 이 목표에 연결 (다른 목표에 있었어도 이동)
 *   기존에 이 목표였지만 목록에 없는 계좌 ──> 연결 해제(savingsGoalId=null)
 *
 * 모든 계좌는 해당 유저 소유(connection.userId)여야 한다. 하나라도 아니면 거부.
 * 연결되면 monthly-asset.service가 그 목표의 원금을 savingsKrw에서 제외(평가액이 대신
 * 카운트)해 이중계상을 막는다.
 */
async function linkBrokerageAccounts(tx: TransactionClient, goalId: string, userId: string, accountIds: string[]) {
  const unique = [...new Set(accountIds)];

  if (unique.length > 0) {
    // 소유권 검증: 모든 계좌가 이 유저의 (삭제 안 된) connection 소속이어야 한다.
    const owned = await tx.brokerageAccount.count({
      where: { id: { in: unique }, connection: { userId, deletedAt: null } },
    });
    if (owned !== unique.length) throw new Refusal('증권 계좌를 다시 골라주세요');
  }

  // 이 목표에서 빠진 계좌는 풀고, 새 목록의 계좌를 연결한다
  await tx.brokerageAccount.updateMany({ where: { savingsGoalId: goalId, id: { notIn: unique } }, data: { savingsGoalId: null } });
  if (unique.length > 0) await tx.brokerageAccount.updateMany({ where: { id: { in: unique } }, data: { savingsGoalId: goalId } });
}
