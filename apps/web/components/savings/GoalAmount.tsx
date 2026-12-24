import { formatCurrency } from '@moneger/shared';
import { Meter } from '@/components/common';

/** 목표 하나의 '모은 돈 / 목표 금액'과 막대. 저축 화면과 자산의 저축 리포트가 같은 모양 */
export default function GoalAmount({ current, target, percent }: { current: number; target: number; percent: number }) {
  return (
    <div className="mt-3">
      <p className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="whitespace-nowrap text-lg font-bold leading-tight text-text-primary lg:text-xl">{formatCurrency(current)}</span>
        <span className="whitespace-nowrap text-xs text-text-muted lg:text-sm">/ {formatCurrency(target)}</span>
      </p>
      <Meter value={percent} className="mt-2" />
    </div>
  );
}
