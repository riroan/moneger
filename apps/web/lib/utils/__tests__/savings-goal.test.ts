import { monthlyTarget, monthsUntilGoal } from '../savings-goal';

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
});
