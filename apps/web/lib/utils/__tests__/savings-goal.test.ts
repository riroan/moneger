import { monthlyTarget, monthsUntilGoal, thisMonthTarget } from '../savings-goal';

const now = { year: 2026, month: 12 };
const goal = { targetAmount: 1_300_000, currentAmount: 0, targetYear: 2027, targetMonth: 12 };

describe('저축 목표의 매달 몫', () => {
  it('이번 달과 목표 달을 모두 센다', () => {
    expect(monthsUntilGoal(goal, now)).toBe(13);
    expect(monthlyTarget(goal, now)).toBe(100_000);
    expect(monthsUntilGoal({ targetYear: 2026, targetMonth: 12 }, now)).toBe(1);
  });

  it('나누어 떨어지지 않으면 올려서 모자라지 않게 한다', () => {
    expect(monthlyTarget({ ...goal, targetAmount: 1_000_000 }, now)).toBe(76_924);
  });

  it('이미 모은 돈은 빼고, 다 모았거나 지난 목표는 0', () => {
    expect(monthlyTarget({ ...goal, currentAmount: 650_000 }, now)).toBe(50_000);
    expect(monthlyTarget({ ...goal, currentAmount: 2_000_000 }, now)).toBe(0);
    expect(monthlyTarget({ ...goal, targetYear: 2026, targetMonth: 11 }, now)).toBe(0);
  });

  it('이번 달에 넣은 돈을 두 번 빼지 않는다', () => {
    const due = { targetAmount: 100_000, currentAmount: 60_000, targetYear: 2026, targetMonth: 12 };
    expect(thisMonthTarget(due, 60_000, now) - 60_000).toBe(40_000);
    // 13개월 남은 1,300,000원: 이번 달 몫은 얼마를 넣었든 100,000원
    expect(thisMonthTarget({ ...goal, currentAmount: 50_000 }, 50_000, now)).toBe(100_000);
    expect(thisMonthTarget({ ...goal, currentAmount: 0 }, 0, now)).toBe(100_000);
  });

  it('이번 달에 다 채운 목표에는 몫이 없다', () => {
    expect(thisMonthTarget({ ...goal, targetAmount: 1_000_000, currentAmount: 1_000_000 }, 100_000, now)).toBe(0);
  });
});
