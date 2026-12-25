'use client';

import { memo } from 'react';
import { formatCurrency, seoulTime } from '@moneger/shared';
import { CARD, CardTitle, MoreLink } from '@/components/common';
import CardPending from './CardPending';
import CardStat from './CardStat';
import { useAuthStore } from '@/stores';
import { useApi } from '@/lib/client/api';
import { DOT } from '@/lib/utils/dot';

interface CategoryBreakdown {
  name: string;
  color: string | null;
  amount: number;
  percentage: number;
}

interface RecurringSummaryData {
  balance: number;
  remainingTotal: number;
  disposableAmount: number;
  totalMonthly: number;
  activeCount: number;
  categoryBreakdown: CategoryBreakdown[];
  alerts: {
    id: string;
    description: string;
    amount: number;
    nextDueDate: string;
    category: { name: string; color: string | null } | null;
  }[];
}

interface CommittedSpendingCardProps {
  onManage?: () => void;
}

function CommittedSpendingCard({ onManage }: CommittedSpendingCardProps) {
  const userId = useAuthStore((state) => state.userId);
  const { data, isLoading, error, refetch } = useApi<RecurringSummaryData>(userId ? '/api/recurring/summary' : null);

  if (isLoading || !data) return <CardPending title="고정비" error={error} onRetry={refetch} />;

  if (data.activeCount === 0) {
    return (
      <div className={CARD}>
        <CardTitle className="mb-1" action={onManage && <MoreLink label="고정비 등록" onClick={onManage}>등록</MoreLink>}>고정비</CardTitle>
        <p className="text-sm text-text-muted">매달 나가는 돈을 등록하면 자동으로 기록합니다</p>
      </div>
    );
  }

  // 가장 가까운 다음 지출
  const nextAlert = data.alerts[0] || null;
  const nextAlertDays = (() => {
    if (!nextAlert) return null;
    const dueDate = seoulTime(new Date(nextAlert.nextDueDate));
    const today = seoulTime();
    const dueDateOnly = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((dueDateOnly.getTime() - todayOnly.getTime()) / (1000 * 60 * 60 * 24));
  })();
  const isDueToday = nextAlertDays !== null && nextAlertDays <= 0;

  return (
    <div className={`${CARD} animate-[fadeIn_0.2s_ease-out]`}>
      <CardTitle action={onManage && <MoreLink label="고정비 전체 보기" onClick={onManage} />}>고정비</CardTitle>

      <CardStat
        value={formatCurrency(data.totalMonthly)}
        unit="/월"
        sub={`${data.activeCount}건 등록`}
        rows={[
          { label: '이번 달 남은 지출', value: formatCurrency(data.remainingTotal) },
          ...(nextAlert
            ? [{
                label: '다음 지출',
                value: formatCurrency(nextAlert.amount),
                below: (
                  <>
                    {nextAlert.description}
                    {DOT}
                    <span className={`whitespace-nowrap font-medium ${isDueToday ? 'text-accent-coral' : 'text-accent-yellow'}`}>
                      {isDueToday ? '오늘' : `${nextAlertDays}일 후`}
                    </span>
                  </>
                ),
              }]
            : []),
        ]}
      />
    </div>
  );
}

export default memo(CommittedSpendingCard);
