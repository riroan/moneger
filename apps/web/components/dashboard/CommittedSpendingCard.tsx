'use client';

import { memo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { MdEventRepeat } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import { useApi } from '@/lib/client/api';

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
  const { data, isLoading } = useApi<RecurringSummaryData>(userId ? '/api/recurring/summary' : null);

  if (isLoading) {
    return (
      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-pulse p-4">
        <div className="h-5 bg-bg-secondary rounded w-1/3 mb-3" />
        <div className="h-8 bg-bg-secondary rounded w-2/3 mb-2" />
        <div className="h-4 bg-bg-secondary rounded w-1/2" />
      </div>
    );
  }

  if (!data || data.activeCount === 0) {
    return (
      <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
            <MdEventRepeat className="text-lg sm:text-xl text-accent-coral" /> 고정비
          </h2>
          {onManage && (
            <button
              onClick={onManage}
              aria-label="고정비 전체보기"
              className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
            >
              전체보기 →
            </button>
          )}
        </div>
        <p className="text-sm text-text-muted">매달 나가는 돈을 등록하면 자동으로 기록합니다</p>
        {onManage && (
          <button
            type="button"
            onClick={onManage}
            className="mt-3 flex w-full min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-dashed border-[var(--border)] text-sm font-medium text-text-secondary transition-colors hover:bg-bg-card-hover"
          >
            고정비 등록하러 가기
          </button>
        )}
      </div>
    );
  }

  // 가장 가까운 다음 지출
  const nextAlert = data.alerts[0] || null;
  const nextAlertDays = (() => {
    if (!nextAlert) return null;
    const dueDate = new Date(nextAlert.nextDueDate);
    const today = new Date();
    const dueDateOnly = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.round((dueDateOnly.getTime() - todayOnly.getTime()) / (1000 * 60 * 60 * 24));
  })();

  return (
    <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-[fadeIn_0.2s_ease-out] p-4">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
          <MdEventRepeat className="text-lg sm:text-xl text-accent-coral" /> 고정비
        </h2>
        {onManage && (
          <button
            onClick={onManage}
            aria-label="고정비 전체보기"
            className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
          >
            전체보기 →
          </button>
        )}
      </div>

      {/* 총액 — 이 카드의 주인공 */}
      <p className="text-2xl font-bold text-accent-coral tabular-nums leading-none">
        <span className="text-lg mr-0.5">₩</span>{formatNumber(data.totalMonthly)}
        <span className="text-sm font-normal text-text-muted ml-1.5">/월</span>
      </p>
      <p className="text-xs text-text-muted mt-1.5">{data.activeCount}건 등록</p>

      {/* 남은 지출 / 다음 지출 */}
      <div className="mt-4 pt-3 border-t border-[var(--border)] text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-text-muted">이번 달 남은 지출</span>
          <span className="font-medium tabular-nums">
            <span className="mr-px">₩</span>{formatNumber(data.remainingTotal)}
          </span>
        </div>
        {nextAlert && (
          <div className="flex items-center justify-between gap-2 mt-1.5">
            <span className="text-text-muted [overflow-wrap:anywhere]">다음 · {nextAlert.description}</span>
            <span className="shrink-0 tabular-nums">
              <span className="mr-px">₩</span>{formatNumber(nextAlert.amount)}
              <span className="text-accent-coral font-medium ml-1.5">
                {nextAlertDays !== null && nextAlertDays <= 0 ? '오늘' : `${nextAlertDays}일 후`}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(CommittedSpendingCard);
