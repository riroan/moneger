'use client';

import { memo } from 'react';
import { useApi } from '@/lib/client/api';
import { CardTitle, MoreLink, Skeleton } from '@/components/common';
import { formatNumber } from '@/utils/formatters';
import { MdFolder, MdFlight, MdHome, MdCelebration, MdWork, MdSchool, MdShoppingBag, MdFavorite } from 'react-icons/md';

interface GroupSummary {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  totalExpense: number;
  transactionCount: number;
}

interface GroupsCardProps {
  userId: string;
  onViewAll?: () => void;
}

const GROUP_ICON_MAP: Record<string, React.ComponentType<{ className?: string; style?: React.CSSProperties }>> = {
  folder: MdFolder,
  travel: MdFlight,
  home: MdHome,
  celebration: MdCelebration,
  work: MdWork,
  school: MdSchool,
  shopping: MdShoppingBag,
  health: MdFavorite,
};

function GroupsCard({ userId, onViewAll }: GroupsCardProps) {
  const { data, isLoading } = useApi<GroupSummary[]>(userId ? '/api/groups' : null);
  const groups = data ?? [];

  // 목록은 상위 3개만 (createdAt desc)
  const visible = groups.slice(0, 3);
  const hiddenCount = groups.length - visible.length;

  return (
    <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-[fadeIn_0.2s_ease-out] p-4">
      <CardTitle action={onViewAll && <MoreLink label="그룹 전체보기" onClick={onViewAll} />}>그룹</CardTitle>

      {isLoading ? (
        <div className="space-y-3 py-1">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : groups.length > 0 ? (
        <>
          {/* 그룹 목록 — 한 줄씩 */}
          {visible.map((group) => {
            const IconComponent = GROUP_ICON_MAP[group.icon || 'folder'] || MdFolder;
            return (
              <div key={group.id} className="flex items-center gap-2 py-1 text-sm">
                <IconComponent
                  className="shrink-0"
                  style={{ color: group.color || 'var(--accent-purple)' }}
                />
                <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
                  {group.name}{' '}
                  <span className="whitespace-nowrap text-xs text-text-muted tabular-nums">{group.transactionCount}건</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  <span className="mr-px">₩</span>{formatNumber(group.totalExpense)}
                </span>
              </div>
            );
          })}
          {hiddenCount > 0 && (
            <p className="text-xs text-text-muted mt-2">+{hiddenCount}개 더</p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-text-muted">여행·이사처럼 한 번에 묶어 볼 지출을 모읍니다</p>
          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="mt-3 flex w-full min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-[var(--border)] text-sm font-medium text-text-secondary transition-colors hover:bg-bg-card-hover"
            >
              그룹 만들러 가기
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default memo(GroupsCard);
