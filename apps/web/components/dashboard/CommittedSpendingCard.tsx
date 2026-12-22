'use client';

import { memo, useState, useEffect, useCallback } from 'react';
import { formatNumber } from '@/utils/formatters';
import { MdEventRepeat } from 'react-icons/md';
import { useAuthStore } from '@/stores';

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
  const [data, setData] = useState<RecurringSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSummary = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch(`/api/recurring/summary`);
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      }
    } catch {
      // 에러 시 카드 미표시
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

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
              className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
            >
              전체보기 →
            </button>
          )}
        </div>
        <p className="text-sm text-text-muted">고정비를 등록해주세요</p>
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
    <div className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] animate-[fadeIn_0.6s_ease-out_0.3s_backwards] p-4">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
          <MdEventRepeat className="text-lg sm:text-xl text-accent-coral" /> 고정비
        </h2>
        {onManage && (
          <button
            onClick={onManage}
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
