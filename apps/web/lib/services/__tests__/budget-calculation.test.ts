import { amountInBudget, effectiveMonthlyBudget } from '../budget-calculation';

const categories = [
  { id: 'food', defaultBudget: 200_000 },
  { id: 'rent', defaultBudget: null },
  { id: 'fun', defaultBudget: 100_000 },
];
const spent = [
  { categoryId: 'food', amount: 12_800 },
  { categoryId: 'rent', amount: 800_000 },
  { categoryId: null, amount: 5_000 },
];

describe('effectiveMonthlyBudget', () => {
  it('이 달 전체 예산 → 기본 예산 → 카테고리 예산의 합', () => {
    expect(effectiveMonthlyBudget(categories, [{ categoryId: null, amount: 900_000 }], 700_000).amount).toBe(900_000);
    expect(effectiveMonthlyBudget(categories, [], 700_000).amount).toBe(700_000);
    expect(effectiveMonthlyBudget(categories, [], null).amount).toBe(300_000);
  });

  it('이 달만 따로 정한 카테고리 예산이 매달 예산보다 앞선다', () => {
    expect(effectiveMonthlyBudget(categories, [{ categoryId: 'food', amount: 50_000 }], null).amount).toBe(150_000);
  });

  it('전체 예산이 있으면 모든 지출을 센다', () => {
    expect(amountInBudget(effectiveMonthlyBudget(categories, [], 700_000), spent)).toBe(817_800);
  });

  // 식비만 정한 사람이 월세를 적으면 '예산 406% 사용'이 됐다
  it('카테고리에만 정했으면 그 카테고리에서 쓴 돈만 센다', () => {
    expect(amountInBudget(effectiveMonthlyBudget(categories, [], null), spent)).toBe(12_800);
  });

  it('이 달만 0원으로 정한 카테고리에서 쓴 돈도 센다', () => {
    const budget = effectiveMonthlyBudget(categories, [{ categoryId: 'rent', amount: 0 }], null);
    expect(budget.amount).toBe(300_000);
    expect(amountInBudget(budget, spent)).toBe(812_800);
  });

  it('아무 예산도 없으면 금액은 0', () => {
    expect(effectiveMonthlyBudget([{ id: 'food', defaultBudget: null }], [], null)).toEqual({ amount: 0, categoryIds: null });
  });
});
