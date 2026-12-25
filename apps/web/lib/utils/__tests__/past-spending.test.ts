import { spendingHints, type PastSpending } from '../past-spending';

const past: PastSpending = {
  months: ['2026-11', '2026-10', '2026-09'],
  total: [900_000, 600_000, 600_400],
  categories: { food: [142_800, 100_000, 90_000], taxi: [0, 30_000, 0], coin: [0, 100, 0] },
};

describe('spendingHints', () => {
  it('지난달 지출과 천 원 단위로 맞춘 평균', () => {
    expect(spendingHints(past, 'food')).toEqual([
      { label: '11월 지출', amount: 142_800 },
      { label: '3개월 평균 약', amount: 111_000 },
    ]);
    expect(spendingHints(past)[1].amount).toBe(700_000);
  });

  it('₩0은 견줄 숫자가 아니라 뺀다', () => {
    expect(spendingHints(past, 'taxi')).toEqual([{ label: '3개월 평균 약', amount: 10_000 }]);
    expect(spendingHints(past, 'coin')).toEqual([]);
    expect(spendingHints(past, 'none')).toEqual([]);
  });

  it('한 달치뿐이면 평균은 같은 말이라 내지 않는다', () => {
    expect(spendingHints({ months: ['2026-11'], total: [5000], categories: {} })).toEqual([{ label: '11월 지출', amount: 5000 }]);
    expect(spendingHints({ months: [], total: [], categories: {} })).toEqual([]);
    expect(spendingHints(undefined)).toEqual([]);
  });
});
