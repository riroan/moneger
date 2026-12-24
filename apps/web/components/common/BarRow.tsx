import type { ReactNode } from 'react';
import Meter from './Meter';

interface BarRowProps {
  name: string;
  value: ReactNode;
  /** 이름 아래 작은 글자. 오른쪽 글자가 없으면 이름 옆에 붙여 줄을 아낀다 */
  left?: ReactNode;
  /** 금액 아래 작은 글자(견준 결과·남은 예산) */
  right?: ReactNode;
  /** 0–100. 없으면 막대를 그리지 않는다 */
  bar?: number | null;
  color?: string | null;
}

/** 카테고리 한 줄: 이름–금액, 작은 글자, 제 색 막대. 홈의 카테고리 줄과 같은 차례다. 부모는 .flat-list */
export default function BarRow({ name, value, left, right, bar, color }: BarRowProps) {
  return (
    <li className="flat-row">
      {/* 이름이 길면 금액이 아래 줄로 — 좁은 칸에서 한 글자씩 꺾였다 */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm sm:text-base">
        <span className="min-w-0 font-medium text-text-primary [overflow-wrap:anywhere]">
          {name}
          {!right && left && <span className="ml-1.5 whitespace-nowrap text-xs font-normal tabular-nums text-text-muted sm:text-sm">{left}</span>}
        </span>
        <span className="ml-auto shrink-0 font-semibold tabular-nums text-text-primary">{value}</span>
      </div>
      {right && (
        <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs tabular-nums text-text-muted sm:text-sm">
          <span className="whitespace-nowrap">{left}</span>
          <span className="ml-auto whitespace-nowrap">{right}</span>
        </div>
      )}
      {bar != null && <Meter value={bar} color={color ?? 'var(--text-muted)'} isThin className="mt-2" />}
    </li>
  );
}
