import type { ReactNode } from 'react';
import type { IconType } from 'react-icons';
import BudgetMeter from './BudgetMeter';
import IconTile from './IconTile';
import Meter from './Meter';

interface BarRowProps {
  name: string;
  value: ReactNode;
  icon?: IconType;
  /** 카테고리 색 — 아이콘과 몫 막대 */
  color?: string | null;
  /** 이름 아래 작은 글자. 오른쪽 글자가 없으면 이름 옆에 붙여 줄을 아낀다 */
  left?: ReactNode;
  /** 금액 아래 작은 글자(견준 결과) */
  right?: ReactNode;
  /** 0–100, 전체에서 차지하는 몫. 없으면 막대를 그리지 않는다 */
  bar?: number | null;
  /** 있으면 몫 대신 예산 막대 */
  budget?: { spent: number; amount: number };
  onClick?: () => void;
  onHover?: (isOver: boolean) => void;
  className?: string;
}

/** 카테고리 한 줄: 아이콘, 이름–금액, 작은 글자, 막대(몫이면 제 색, 예산이면 사용률 색). 부모는 .flat-list */
export default function BarRow({ name, value, icon, color, left, right, bar, budget, onClick, onHover, className = '' }: BarRowProps) {
  const body = (
    <>
      {icon && <IconTile icon={icon} color={color} />}
      <span className="block min-w-0 flex-1">
        {/* 이름이 길면 금액이 아래 줄로 — 좁은 칸에서 한 글자씩 꺾였다 */}
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm lg:text-base">
          <span className="min-w-0 font-medium text-text-primary [overflow-wrap:anywhere]">
            {name}
            {!right && left && <>{' '}<span className="ml-0.5 whitespace-nowrap text-xs font-normal tabular-nums text-text-muted lg:text-sm">{left}</span></>}
          </span>
          <span className="ml-auto shrink-0 whitespace-nowrap font-semibold tabular-nums text-text-primary">{value}</span>
        </span>
        {right && (
          <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs tabular-nums text-text-muted lg:text-sm">
            <span className="whitespace-nowrap">{left}</span>
            <span className="ml-auto text-right">{right}</span>
          </span>
        )}
        {budget ? (
          <BudgetMeter spent={budget.spent} budget={budget.amount} isThin className="mt-2" />
        ) : (
          bar != null && <Meter value={bar} color={color ?? 'var(--text-muted)'} isThin className="mt-2" />
        )}
      </span>
    </>
  );
  const row = 'flex w-full items-center gap-3 text-left';
  return (
    <li className={`flat-row ${className}`}>
      {onClick ? (
        <button type="button" onClick={onClick} onMouseEnter={() => onHover?.(true)} onMouseLeave={() => onHover?.(false)} className={`${row} -my-3.5 cursor-pointer py-3.5`}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}
