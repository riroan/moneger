'use client';

import { memo } from 'react';
import { useApi } from '@/lib/client/api';
import { CARD, CardTitle, IconTile, MoreLink, RowText, Skeleton } from '@/components/common';
import { formatCurrency } from '@moneger/shared';
import { getGroupIcon } from '@/components/groups/constants';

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

function GroupsCard({ userId, onViewAll }: GroupsCardProps) {
  const { data, isLoading } = useApi<GroupSummary[]>(userId ? '/api/groups' : null);
  const groups = data ?? [];

  // 목록은 상위 3개만 (createdAt desc)
  const visible = groups.slice(0, 3);
  const hiddenCount = groups.length - visible.length;
  const isEmpty = !isLoading && groups.length === 0;

  return (
    <div className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
      <CardTitle
        className={isEmpty ? 'mb-1' : undefined}
        action={onViewAll && <MoreLink label={isEmpty ? '그룹 만들기' : '그룹 전체 보기'} onClick={onViewAll}>{isEmpty ? '만들기' : '전체 보기'}</MoreLink>}
      >
        그룹
      </CardTitle>

      {isLoading ? (
        <div className="space-y-3 py-1">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      ) : groups.length > 0 ? (
        <>
          <ul className="flat-list">
            {visible.map((group) => (
              // 그룹 화면의 줄과 같은 모양
              <li key={group.id} className="flat-row flex items-center gap-3">
                <IconTile icon={getGroupIcon(group.icon)} color={group.color || 'var(--accent-purple)'} />
                <RowText title={group.name} value={formatCurrency(group.totalExpense)} meta={`${group.transactionCount}건`} />
              </li>
            ))}
          </ul>
          {hiddenCount > 0 && (
            <p className="text-xs text-text-muted mt-2">+{hiddenCount}개 더</p>
          )}
        </>
      ) : (
        <p className="text-sm text-text-muted">여행·이사처럼 한 번에 묶어 볼 지출을 모읍니다</p>
      )}
    </div>
  );
}

export default memo(GroupsCard);
