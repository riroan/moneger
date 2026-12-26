import type { ReactNode } from 'react';
import { formatCurrency } from '@moneger/shared';
import { filledPercent, usedText } from '@/lib/utils/percent';
import Meter from './Meter';

/** DESIGN.md: 66%부터 경고(yellow), 90%부터 위험(coral) */
const budgetTone = (percent: number) => (percent >= 90 ? 'bg-accent-coral' : percent >= 66 ? 'bg-accent-yellow' : 'bg-accent-mint');

interface BudgetMeterProps {
  spent: number;
  budget: number;
  /** '42% 사용' 대신 보일 말(하루에 쓸 수 있는 돈). 비율은 막대가 말한다 */
  right?: ReactNode;
  /** 무슨 예산인지('카테고리 예산') */
  label?: string;
  isThin?: boolean;
  className?: string;
}

/** 예산을 얼마나 썼는지: 막대, 그 아래 남은 돈과 쓴 비율. 색은 카테고리가 아니라 사용률을 말한다 — 홈·카테고리 줄·지출 리포트가 같다 */
export default function BudgetMeter({ spent, budget, right, label = '예산', isThin, className = '' }: BudgetMeterProps) {
  // 0원으로 정한 달은 한 푼이라도 쓰면 넘긴 것이다. 0에 견준 비율은 없다
  const isZero = budget <= 0;
  const percent = isZero ? (spent > 0 ? 100 : 0) : filledPercent(spent, budget);
  const remaining = budget - spent;
  return (
    <span className={`block ${className}`}>
      <span role="img" aria-label={isZero ? `${label} ₩0` : `${label} ${usedText(percent)}`} className="block">
        <Meter value={percent} tone={budgetTone(percent)} isThin={isThin} />
      </span>
      <span className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-xs text-text-muted tabular-nums">
        <span className={remaining < 0 ? 'text-accent-coral' : undefined}>
          {label} {remaining >= 0 ? `${formatCurrency(remaining)} 남음` : `${formatCurrency(-remaining)} 초과`}
        </span>
        <span className="ml-auto text-right">{right ?? (isZero ? null : usedText(percent))}</span>
      </span>
    </span>
  );
}
