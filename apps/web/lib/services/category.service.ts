import { prisma } from '@/lib/prisma';
import { TransactionType, Prisma } from '@prisma/client';
import { getKSTDateParts } from '@moneger/shared';
import { DEFAULT_CATEGORY } from '@/lib/constants';
import { getMonthRangeKST } from '@/lib/date-utils';

interface CreateCategoryInput {
  userId: string;
  name: string;
  type: TransactionType;
  color?: string;
  icon?: string;
  defaultBudget?: number | null;
}

interface UpdateCategoryInput {
  name?: string;
  type?: TransactionType;
  color?: string;
  icon?: string;
  defaultBudget?: number | null;
}

// icon은 components/settings/constants.ts의 ICON_MAP ID (이모지를 넣으면 화면에서 '$'로 보인다)
// 색은 그래프에서 서로 구별되어야 한다 — 식비와 대출이자가 둘 다 빨강이었다
const DEFAULT_EXPENSE_CATEGORIES = [
  { name: '식비', icon: 'restaurant', color: '#EF4444' },
  { name: '교통비', icon: 'car', color: '#F59E0B' },
  { name: '쇼핑', icon: 'bag', color: '#EC4899' },
  { name: '문화생활', icon: 'movie', color: '#8B5CF6' },
  { name: '의료', icon: 'hospital', color: '#14B8A6' },
  { name: '주거비', icon: 'home', color: '#6366F1' },
  { name: '통신비', icon: 'phone', color: '#3B82F6' },
  { name: '대출이자', icon: 'card', color: '#84CC16' },
  { name: '저축', icon: 'bank', color: '#FBBF24' },
  { name: '기타지출', icon: 'payment', color: '#64748B' },
] as const;

const DEFAULT_INCOME_CATEGORIES = [
  { name: '급여', icon: 'money', color: '#10B981' },
  { name: '부수입', icon: 'payment', color: '#059669' },
  { name: '용돈', icon: 'gift', color: '#34D399' },
  { name: '기타수입', icon: 'star', color: '#6EE7B7' },
] as const;

/**
 * 카테고리 목록 조회
 */
export async function getCategories(userId: string, type?: TransactionType) {
  const where: Prisma.CategoryWhereInput = { userId, deletedAt: null };
  if (type) where.type = type;

  return prisma.category.findMany({
    where,
    orderBy: { name: 'asc' },
  });
}

/** 지웠지만 내역이 남아 있는 카테고리 — 내역 필터에서 지난 기록을 찾는 데 쓴다 */
export async function getDeletedCategoriesInUse(userId: string) {
  return prisma.category.findMany({
    where: { userId, deletedAt: { not: null }, transactions: { some: { userId, deletedAt: null } } },
    orderBy: { name: 'asc' },
  });
}

/** 이 기간에 직접 적은 횟수로 '자주 쓰는 카테고리'를 정한다. 오래전 습관이 요즘 것을 밀어내지 않게 */
const USAGE_WINDOW_DAYS = 90;

/** 카테고리마다 요즘 몇 번 적었는지(recentCount)를 붙인다. 저절로 적히는 고정비와 저축은 세지 않는다 */
export async function withRecentCount<T extends { id: string }>(
  userId: string,
  categories: Promise<T[]>,
  now: Date = new Date()
): Promise<(T & { recentCount: number })[]> {
  const [list, usage] = await Promise.all([
    categories,
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        deletedAt: null,
        date: { gte: new Date(now.getTime() - USAGE_WINDOW_DAYS * 86_400_000) },
        savingsGoalId: null,
        recurringExpenseId: null,
      },
      _count: { _all: true },
    }),
  ]);
  const counts = new Map(usage.map((row) => [row.categoryId, row._count._all]));
  return list.map((category) => ({ ...category, recentCount: counts.get(category.id) ?? 0 }));
}

export async function countActiveCategoriesByType(userId: string, type: TransactionType) {
  return prisma.category.count({
    where: { userId, type, deletedAt: null },
  });
}

export async function seedDefaultCategories(userId: string) {
  return prisma.$transaction([
    ...DEFAULT_EXPENSE_CATEGORIES.map((category) =>
      prisma.category.create({
        data: {
          userId,
          name: category.name,
          type: 'EXPENSE',
          icon: category.icon,
          color: category.color,
        },
      })
    ),
    ...DEFAULT_INCOME_CATEGORIES.map((category) =>
      prisma.category.create({
        data: {
          userId,
          name: category.name,
          type: 'INCOME',
          icon: category.icon,
          color: category.color,
        },
      })
    ),
  ]);
}

export async function getOrSeedCategories(userId: string) {
  const categories = await getCategories(userId);
  if (categories.length > 0) return categories;

  try {
    return await seedDefaultCategories(userId);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return getCategories(userId);
    }
    throw error;
  }
}

/**
 * 카테고리 단일 조회
 */
export async function findCategory(id: unknown, userId: string) {
  if (typeof id !== 'string') return null; // 본문에서 온 객체가 DB 조건으로 쓰이지 않게
  return prisma.category.findFirst({
    where: { id, userId, deletedAt: null },
  });
}

/**
 * 중복 카테고리 확인
 */
export async function findDuplicateCategory(
  userId: string,
  name: string,
  type: TransactionType,
  excludeId?: string
) {
  const where: Prisma.CategoryWhereInput = { userId, name, type, deletedAt: null };
  if (excludeId) where.id = { not: excludeId };

  return prisma.category.findFirst({ where });
}

/**
 * 소프트 삭제된 카테고리 찾기
 */
export async function findSoftDeletedCategory(
  userId: string,
  name: string,
  type: TransactionType
) {
  return prisma.category.findFirst({
    where: { userId, name, type, deletedAt: { not: null } },
  });
}

/**
 * 소프트 삭제된 카테고리 복구. 지우기 전에 이번 달과 그 뒤에 따로 정한 예산은 버린다 —
 * 새로 만든 사람에게는 정한 적 없는 예산이 되살아난 것으로 보였다. 지난 달의 것은 그달의 기록이라 둔다
 */
export async function restoreCategory(id: string, updates?: { color?: string; icon?: string; defaultBudget?: number | null }) {
  const { year, month } = getKSTDateParts(new Date());
  await prisma.budget.updateMany({
    where: { categoryId: id, month: { gte: getMonthRangeKST(year, month).startDate }, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return prisma.category.update({
    where: { id },
    data: {
      deletedAt: null,
      ...(updates?.color && { color: updates.color }),
      ...(updates?.icon && { icon: updates.icon }),
      ...(updates?.defaultBudget !== undefined && { defaultBudget: updates.defaultBudget }),
    },
  });
}

/**
 * 카테고리 생성
 */
export async function createCategory(input: CreateCategoryInput) {
  return prisma.category.create({
    data: {
      userId: input.userId,
      name: input.name,
      type: input.type,
      color: input.color || DEFAULT_CATEGORY.color,
      icon: input.icon || DEFAULT_CATEGORY.icon,
      defaultBudget: input.type === 'EXPENSE' ? input.defaultBudget : null,
    },
  });
}

/**
 * 지운 카테고리가 쥔 이름을 비켜 준다. (userId, name, type) 유니크 때문에 지운 이름으로 바꾸면 저장이 실패했다.
 * 지운 카테고리도 예전 내역에 이름이 보이므로 행은 남기고 '식비 (삭제됨)'처럼 옮긴다.
 */
async function releaseDeletedCategoryName(userId: string, name: string, type: TransactionType) {
  const deleted = await findSoftDeletedCategory(userId, name, type);
  if (!deleted) return;
  const base = `${name.slice(0, 170)} (삭제됨`;
  const taken = await prisma.category.count({ where: { userId, type, name: { startsWith: base } } });
  await prisma.category.update({
    where: { id: deleted.id },
    data: { name: taken === 0 ? `${base})` : `${base} ${taken + 1})` },
  });
}

/**
 * 카테고리 수정
 */
export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
  existing?: { userId: string; name: string; type: TransactionType }
) {
  const name = input.name ?? existing?.name;
  const type = input.type ?? existing?.type;
  if (existing && name && type && (name !== existing.name || type !== existing.type)) {
    await releaseDeletedCategoryName(existing.userId, name, type);
  }

  const updateData: Prisma.CategoryUpdateInput = {};

  if (input.name !== undefined) updateData.name = input.name;
  if (input.type !== undefined) updateData.type = input.type;
  if (input.color !== undefined) updateData.color = input.color;
  if (input.icon !== undefined) updateData.icon = input.icon;
  if (input.defaultBudget !== undefined) updateData.defaultBudget = input.defaultBudget;

  return prisma.category.update({
    where: { id },
    data: updateData,
  });
}

/**
 * 카테고리 삭제 (Soft Delete)
 */
export async function deleteCategory(id: string) {
  return prisma.category.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}
