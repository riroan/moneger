interface GoalPlan {
  targetAmount: number;
  currentAmount: number;
  targetYear: number;
  targetMonth: number;
}

interface YearMonth {
  year: number;
  month: number;
}

/** 이번 달부터 목표 달까지 남은 개월 수(이번 달 포함). 지난 목표는 0 이하 */
export const monthsUntilGoal = (goal: Pick<GoalPlan, 'targetYear' | 'targetMonth'>, now: YearMonth) =>
  (goal.targetYear - now.year) * 12 + (goal.targetMonth - now.month) + 1;

/** 남은 돈을 남은 달로 나눈 매달 몫. 목표일이 지났으면 0 — 남은 금액 전부가 이번 달 몫으로 나와 의미가 없다 */
export function monthlyTarget(goal: GoalPlan, now: YearMonth): number {
  const months = monthsUntilGoal(goal, now);
  if (months <= 0) return 0;
  return Math.ceil(Math.max(0, goal.targetAmount - goal.currentAmount) / months);
}

/**
 * 이번 달 몫. 이번 달에 넣기 전의 잔액으로 나눈다 —
 * 넣은 뒤의 잔액으로 나누고 넣은 돈을 또 빼면 두 번 빠져, 60,000원을 넣은 100,000원짜리 목표가 '이번 달 목표 달성'이 됐다.
 * 이번 달에 꺼냈으면(음수) 꺼낸 뒤의 잔액으로 — 꺼낸 돈을 이번 달 안에 도로 넣으라고 하지 않는다.
 */
export const thisMonthTarget = (goal: GoalPlan, savedThisMonth: number, now: YearMonth): number =>
  // 다 모은 목표에는 몫이 없다(이번 달에 다 채운 것도)
  goal.currentAmount >= goal.targetAmount ? 0 : monthlyTarget({ ...goal, currentAmount: goal.currentAmount - Math.max(0, savedThisMonth) }, now);
