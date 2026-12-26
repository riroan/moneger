import type { ReactNode } from 'react';
import { formatCurrency } from '@moneger/shared';

/** 누르면 폼을 한 번에 채우는 칩 한 줄. 넘치면 옆으로 민다 */
export function PickChips({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2 text-sm font-medium text-text-secondary">{title}</div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] pointer-fine:pb-2 pointer-fine:[scrollbar-width:thin]">
        {children}
      </div>
    </div>
  );
}

interface PickChipProps {
  name: string;
  amount: number;
  color: string | null;
  /** 금액 색. 지출과 수입이 섞인 줄에서만 */
  tone?: string;
  /** 지금 폼 값과 같은가 */
  active: boolean;
  onClick: () => void;
}

export function PickChip({ name, amount, color, tone = 'text-text-secondary', active, onClick }: PickChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-h-11 max-w-[220px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
        active ? 'border-accent-blue bg-accent-blue/20' : 'border-[var(--border)] bg-bg-secondary hover:bg-bg-card-hover'
      }`}
    >
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color ?? 'var(--text-muted)' }} />
      <span className="min-w-0 truncate text-sm text-text-primary">{name}</span>
      <span className={`shrink-0 text-xs font-medium tabular-nums ${tone}`}>{formatCurrency(amount)}</span>
    </button>
  );
}
