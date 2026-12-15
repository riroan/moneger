import { prisma } from '@/lib/prisma';

export interface QuickPick {
  type: 'INCOME' | 'EXPENSE';
  description: string;
  /** 가장 최근에 입력한 금액. 같은 내용이라도 금액은 바뀌기 쉬워 마지막 값을 쓴다. */
  amount: number;
  categoryId: string;
  categoryName: string;
  categoryColor: string | null;
  /** 가장 최근 거래의 그룹. 없으면 null */
  groupId: string | null;
  count: number;
  lastUsedAt: string;
}

/** 이 기간 안의 거래만 본다. 오래전 습관이 최근 패턴을 밀어내지 않게. */
export const QUICK_PICK_WINDOW_DAYS = 30;
export const QUICK_PICK_LIMIT = 10;

/**
 * 거래 추가 폼의 '최근 기록' 원터치 입력 후보.
 *
 * 최근 N일 거래를 (유형, 내용, 카테고리)로 묶어 자주 쓴 순 → 최근에 쓴 순으로 고른다.
 * 금액은 키에 넣지 않는다 — 도시락 6,000원/6,500원이 칩 두 개로 갈라지지 않게 하고 최신 금액을 채운다.
 * 저축 납입·고정비 자동 생성 거래는 사용자가 직접 입력하는 기록이 아니므로 뺀다.
 */
export async function getQuickPicks(
  userId: string,
  now: Date = new Date(),
  limit: number = QUICK_PICK_LIMIT
): Promise<QuickPick[]> {
  const since = new Date(now.getTime() - QUICK_PICK_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const transactions = await prisma.transaction.findMany({
    where: {
      userId,
      deletedAt: null,
      date: { gte: since },
      savingsGoalId: null,
      recurringExpenseId: null,
      categoryId: { not: null },
      // 삭제된 카테고리로 채우면 저장 시 실패한다
      category: { deletedAt: null },
    },
    select: {
      type: true,
      amount: true,
      description: true,
      date: true,
      categoryId: true,
      groupId: true,
      category: { select: { name: true, color: true } },
    },
    orderBy: { date: 'desc' },
  });

  const picks = new Map<string, QuickPick>();
  for (const tx of transactions) {
    const description = tx.description?.trim();
    if (!description || !tx.categoryId || !tx.category) continue;

    const key = `${tx.type}\u0000${description}\u0000${tx.categoryId}`;
    const existing = picks.get(key);
    if (existing) {
      // 최신순으로 돌기 때문에 첫 거래가 금액·그룹·시각을 정한다. 이후로는 횟수만 센다.
      existing.count += 1;
      continue;
    }
    picks.set(key, {
      type: tx.type,
      description,
      amount: tx.amount,
      categoryId: tx.categoryId,
      categoryName: tx.category.name,
      categoryColor: tx.category.color,
      groupId: tx.groupId,
      count: 1,
      lastUsedAt: tx.date.toISOString(),
    });
  }

  return [...picks.values()]
    .sort((a, b) => b.count - a.count || b.lastUsedAt.localeCompare(a.lastUsedAt))
    .slice(0, limit);
}
