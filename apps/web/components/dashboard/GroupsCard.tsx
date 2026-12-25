'use client';

import { memo } from 'react';
import Link from 'next/link';
import { useApi } from '@/lib/client/api';
import { CARD, CardTitle, IconTile, MoreLink, RowText } from '@/components/common';
import { getGroupIcon } from '@/components/groups/constants';
import { groupAmount } from '@/components/groups/group-amount';
import CardPending from './CardPending';

interface GroupSummary {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  totalIncome: number;
  totalExpense: number;
  transactionCount: number;
}

interface GroupsCardProps {
  userId: string;
}

function GroupsCard({ userId }: GroupsCardProps) {
  const { data, error, refetch } = useApi<GroupSummary[]>(userId ? '/api/groups' : null);
  if (!data) return <CardPending title="그룹" error={error} onRetry={refetch} />;
  const groups = data;

  // 목록은 상위 3개만 (createdAt desc)
  const visible = groups.slice(0, 3);
  const hiddenCount = groups.length - visible.length;
  const isEmpty = groups.length === 0;

  return (
    <div className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
      <CardTitle
        className={isEmpty ? 'mb-1' : undefined}
        action={<MoreLink href="/groups" label={isEmpty ? '그룹 만들기' : '그룹 전체 보기'}>{isEmpty ? '만들기' : '전체 보기'}</MoreLink>}
      >
        그룹
      </CardTitle>

      {groups.length > 0 ? (
        <>
          <ul className="flat-list">
            {visible.map((group) => (
              // 그룹 화면의 줄과 같은 모양
              <li key={group.id} className="flat-row">
                <Link href={`/groups/${group.id}`} className="tap-target flex items-center gap-3 transition-opacity active:opacity-70">
                  <IconTile icon={getGroupIcon(group.icon)} color={group.color || 'var(--accent-purple)'} />
                  <RowText title={group.name} value={<span className={groupAmount(group).tone}>{groupAmount(group).text}</span>} meta={`${group.transactionCount.toLocaleString()}건`} />
                </Link>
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
