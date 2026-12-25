'use client';

import { formatCurrency, getKSTDateParts } from '@moneger/shared';
import { SAVINGS_GOAL } from '@/lib/constants';
import { YearMonthSelect } from '@/components/common';
import { monthsUntilGoal, thisMonthTarget } from '@/lib/utils/savings-goal';

interface GoalDateFieldProps {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
  targetAmount: number;
  currentAmount: number;
  /** 이번 달에 이미 넣은 돈. 이번 달을 넣은 개월 수로 나누므로 넣기 전 잔액으로 센다(목록의 이번 달 몫과 같게) */
  savedThisMonth?: number;
}

/** 목표 날짜와, 그 날짜면 매달 얼마인지. 전에는 저장한 뒤에야 금액이 나와 날짜를 고치러 다시 열어야 했다 */
export default function GoalDateField({ year, month, onChange, targetAmount, currentAmount, savedThisMonth = 0 }: GoalDateFieldProps) {
  const now = getKSTDateParts(new Date());
  const years = Array.from({ length: SAVINGS_GOAL.YEARS_RANGE }, (_, i) => now.year + i);
  // 올해의 지난 달은 새로 고를 수 없다. 이미 그 달로 정해 둔 지난 목표는 그대로 보인다
  const months = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => year !== now.year || m >= now.month || m === month);

  const goal = { targetAmount, currentAmount, targetYear: year, targetMonth: month };
  const count = monthsUntilGoal(goal, now);
  const monthly = thisMonthTarget(goal, savedThisMonth, now);

  return (
    <div>
      <YearMonthSelect
        label="목표 날짜"
        years={years}
        months={months}
        year={year}
        month={month}
        onYear={(next) => onChange(next, next === now.year ? Math.max(month, now.month) : month)}
        onMonth={(next) => onChange(year, next)}
      />
      {/* 금액을 넣기 전에도 한 줄을 둔다 — 치는 동안 아래 칸이 밀리지 않게 */}
      <p className="mt-2 min-h-5 text-sm text-text-secondary" aria-live="polite">
        {targetAmount <= 0 ? (
          <span className="text-text-muted">목표 금액을 적으면 매달 얼마인지 보여줍니다</span>
        ) : count <= 0 ? (
          '이미 지난 날짜입니다'
        ) : monthly === 0 ? (
          '이미 목표만큼 모았습니다'
        ) : (
          <>
            {count === 1 ? '이번 달에 ' : `${count}개월 동안 매달 `}
            <span className="whitespace-nowrap font-semibold tabular-nums text-text-primary">{formatCurrency(monthly)}</span>
          </>
        )}
      </p>
    </div>
  );
}
