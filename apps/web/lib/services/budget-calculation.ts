type MonthlyBudgetInput = {
  categoryId: string | null;
  amount: number;
};

type BudgetCategoryInput = {
  id: string;
  defaultBudget: number | null;
};

export interface EffectiveBudget {
  amount: number;
  /**
   * 예산이 카테고리 예산의 합일 때 그 카테고리들. 이때는 여기서 쓴 돈만 견준다 —
   * 식비만 20만 원으로 정한 사람이 월세를 적으면 '예산 406% 사용'이 됐다. null이면 모든 지출
   */
  categoryIds: Set<string> | null;
}

/** 그 달의 예산: 이 달 전체 예산 → 기본 예산 → 카테고리 예산의 합 */
export function effectiveMonthlyBudget(
  categories: BudgetCategoryInput[],
  budgets: MonthlyBudgetInput[],
  defaultExpenseBudget?: number | null
): EffectiveBudget {
  const totalBudget = budgets.find((budget) => budget.categoryId == null);
  if (totalBudget) return { amount: totalBudget.amount, categoryIds: null };
  if (defaultExpenseBudget != null && defaultExpenseBudget > 0) return { amount: defaultExpenseBudget, categoryIds: null };

  const budgetByCategory = new Map(budgets.map((budget) => [budget.categoryId, budget.amount]));
  const categoryIds = new Set<string>();
  let amount = 0;
  for (const category of categories) {
    // 이 달만 0원으로 정한 것도 정한 것이다
    const budget = budgetByCategory.get(category.id) ?? (category.defaultBudget || null);
    if (budget === null) continue;
    categoryIds.add(category.id);
    amount += budget;
  }
  return { amount, categoryIds: categoryIds.size > 0 ? categoryIds : null };
}

export const isInBudget = (budget: EffectiveBudget, categoryId: string | null): boolean =>
  budget.categoryIds === null || (categoryId !== null && budget.categoryIds.has(categoryId));

/** 예산과 견줄 금액(쓴 돈·나갈 고정비) */
export function amountInBudget(budget: EffectiveBudget, rows: { categoryId: string | null; amount: number }[]): number {
  return rows.reduce((sum, row) => (isInBudget(budget, row.categoryId) ? sum + row.amount : sum), 0);
}
