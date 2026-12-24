import type { ReactNode } from 'react';
import { formatCurrency } from '@moneger/shared';
import { filledPercent } from '@/lib/utils/percent';
import Meter from './Meter';

/** DESIGN.md: 66%부터 경고(yellow), 90%부터 위험(coral) */
const budgetTone = (percent: number) => (percent >= 90 ? 'bg-accent-coral' : percent >= 66 ? 'bg-accent-yellow' : 'bg-accent-mint');

interface BudgetMeterProps {
  spent: number;
  budget: number;
  /** '42% 사용' 대신 보일 말(하루에 쓸 수 있는 돈). 비율은 막대가 말한다 */
  right?: ReactNode;
  isThin?: boolean;
  className?: string;
}

/** 예산을 얼마나 썼는지: 막대, 그 아래 남은 돈과 쓴 비율. 색은 카테고리가 아니라 사용률을 말한다 — 홈·카테고리 줄·지출 리포트가 같다 */
export default function BudgetMeter({ spent, budget, right, isThin, className = '' }: BudgetMeterProps) {
  const percent = filledPercent(spent, budget);
  const remaining = budget - spent;
  return (
    <span className={`block ${className}`}>
      <span role="img" aria-label={`예산 ${percent}% 사용`} className="block">
        <Meter value={percent} tone={budgetTone(percent)} isThin={isThin} />
      </span>
      <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-text-muted tabular-nums">
        <span className={`whitespace-nowrap ${remaining < 0 ? 'text-accent-coral' : ''}`}>
          예산 {remaining >= 0 ? `${formatCurrency(remaining)} 남음` : `${formatCurrency(-remaining)} 초과`}
        </span>
        <span className="whitespace-nowrap">{right ?? `${percent}% 사용`}</span>
      </span>
    </span>
  );
}
