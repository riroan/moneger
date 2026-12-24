import { prisma } from '@/lib/prisma';

export interface QuickPick {
  type: 'INCOME' | 'EXPENSE';
  /** 내용을 비운 기록이면 빈 글자 — 화면은 카테고리 이름을 보인다 */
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
 * 내용을 비운 기록은 이름이 없어 금액까지 같은 것끼리 묶고(버스 1,500원), 두 번 이상 쓴 것만 낸다.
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
    const description = tx.description?.trim() ?? '';
    if (!tx.categoryId || !tx.category) continue;

    const key = [tx.type, description, tx.categoryId, description ? '' : tx.amount].join('\u0000');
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
    .filter((pick) => pick.description || pick.count >= 2)
    .sort((a, b) => b.count - a.count || b.lastUsedAt.localeCompare(a.lastUsedAt))
    .slice(0, limit);
}

/** 내용은 금액보다 덜 바뀌고 카테고리마다 나뉘어, 최근 기록보다 길게 본다 */
const DESCRIPTION_WINDOW_DAYS = 90;
const DESCRIPTIONS_PER_CATEGORY = 8;

/** 카테고리마다 자주 적은 내용(자주 쓴 순 → 최근 순). 금액은 다르고 내용만 같은 기록에서 자판을 열지 않게 한다 */
export async function getUsualDescriptions(userId: string, now: Date = new Date()): Promise<Record<string, string[]>> {
  const rows = await prisma.transaction.groupBy({
    by: ['categoryId', 'description'],
    where: {
      userId,
      deletedAt: null,
      date: { gte: new Date(now.getTime() - DESCRIPTION_WINDOW_DAYS * 24 * 60 * 60 * 1000) },
      savingsGoalId: null,
      recurringExpenseId: null,
      categoryId: { not: null },
      description: { not: null },
    },
    _count: { _all: true },
    _max: { date: true },
  });

  rows.sort((a, b) => b._count._all - a._count._all || Number(b._max.date) - Number(a._max.date));

  const byCategory: Record<string, string[]> = {};
  for (const { categoryId, description } of rows) {
    const text = description?.trim();
    if (!categoryId || !text) continue;
    const list = (byCategory[categoryId] ??= []);
    if (list.length < DESCRIPTIONS_PER_CATEGORY && !list.includes(text)) list.push(text);
  }
  return byCategory;
}
