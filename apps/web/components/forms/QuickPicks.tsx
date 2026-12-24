'use client';

import { formatCurrency } from '@moneger/shared';
import { useApi } from '@/lib/client/api';
import { QUICK_PICKS_URL } from '@/lib/client/quick-picks-url';
import type { QuickPick } from '@/lib/services/quick-pick.service';

interface QuickPicksProps {
  onPick: (pick: QuickPick) => void;
  /** 지금 폼 값과 같은 칩을 선택 상태로 보이기 위한 현재 값 */
  current: { type: string; description: string; categoryId: string; amount: number | null };
}

function isSame(pick: QuickPick, current: QuickPicksProps['current']): boolean {
  return (
    pick.type === current.type &&
    pick.description === current.description.trim() &&
    pick.categoryId === current.categoryId &&
    pick.amount === current.amount
  );
}

/**
 * 거래 추가 폼 상단의 '최근 기록' 칩. 누르면 그 기록의 유형·내용·금액·카테고리·그룹을 폼에 채운다.
 * 날짜는 건드리지 않는다(오늘 그대로) — 저장은 사용자가 '추가'로 확정한다.
 * 후보가 없거나 불러오지 못하면 아무것도 그리지 않는다. 입력을 막을 이유가 없는 보조 기능이다.
 */
export default function QuickPicks({ onPick, current }: QuickPicksProps) {
  const { data: picks = [], isLoading } = useApi<QuickPick[]>(QUICK_PICKS_URL);

  // 아직 못 받았으면 같은 높이로 자리를 잡아 둔다
  if (isLoading) {
    return (
      <div aria-hidden>
        <div className="mb-2 text-sm font-medium text-text-secondary">최근 기록</div>
        <div className="flex gap-2 overflow-hidden pb-1">
          <div className="h-11 w-36 shrink-0 animate-pulse rounded-lg bg-bg-secondary" />
          <div className="h-11 w-36 shrink-0 animate-pulse rounded-lg bg-bg-secondary" />
        </div>
      </div>
    );
  }

  if (picks.length === 0) return null;

  return (
    <div>
      <div className="mb-2 text-sm font-medium text-text-secondary">최근 기록</div>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] pointer-fine:pb-2 pointer-fine:[scrollbar-width:thin]">
        {picks.map((pick) => {
          const active = isSame(pick, current);
          return (
            <button
              key={`${pick.type}-${pick.description}-${pick.categoryId}-${pick.amount}`}
              type="button"
              onClick={() => onPick(pick)}
              aria-pressed={active}
              className={`flex min-h-11 max-w-[220px] shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                active
                  ? 'border-accent-blue bg-accent-blue/20'
                  : 'border-[var(--border)] bg-bg-secondary hover:bg-bg-card-hover'
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: pick.categoryColor ?? 'var(--text-muted)' }}
              />
              <span className="min-w-0 truncate text-sm text-text-primary">{pick.description || pick.categoryName}</span>
              <span
                className={`shrink-0 text-xs font-medium tabular-nums ${
                  pick.type === 'INCOME' ? 'text-accent-mint' : 'text-accent-coral'
                }`}
              >
                {formatCurrency(pick.amount)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
