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
