'use client';

import { memo, useEffect, useState } from 'react';
import { formatNumber } from '@/utils/formatters';
import { MdClose, MdNotificationsActive } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import { useApi } from '@/lib/client/api';
import { readHomeLayout, writeHomeLayout } from '@/lib/client/homeLayout';
import { Skeleton } from '@/components/common';

interface AlertItem {
  id: string;
  description: string;
  amount: number;
  nextDueDate: string;
}

const DISMISSED_KEY = 'moneger.recurringAlert.dismissed';

function readDismissed(): string {
  try {
    return localStorage.getItem(DISMISSED_KEY) ?? '';
  } catch {
    return '';
  }
}

function RecurringAlertBanner() {
  const userId = useAuthStore((state) => state.userId);
  // CommittedSpendingCard와 같은 주소라 요청은 한 번만 나간다
  const { data, isLoading } = useApi<{ alerts?: AlertItem[] }>(userId ? '/api/recurring/summary' : null);
  const alerts = data?.alerts ?? [];
  // 닫은 알림은 같은 결제일 동안 다시 띄우지 않는다. 전에는 홈에 돌아올 때마다 되살아났다.
  const signature = alerts.map((a) => `${a.id}:${a.nextDueDate.slice(0, 10)}`).join(',');
  const [dismissed, setDismissed] = useState(readDismissed);
  const isShown = alerts.length > 0 && dismissed !== signature;

  // 첫 로딩에 비워 둘 자리(지난번 줄 수)
  const [reservedLines] = useState(() => readHomeLayout().alertLines);
  const lines = isShown ? Math.min(alerts.length, 3) : 0;
  const isKnown = data !== undefined;
  useEffect(() => {
    if (isKnown) writeHomeLayout({ alertLines: lines });
  }, [isKnown, lines]);

  if (isLoading && reservedLines > 0) {
    return <Skeleton className="mb-4 rounded-[12px]" style={{ height: 26 + 20 * reservedLines + (reservedLines === 1 ? 4 : 0) }} />;
  }
  if (!isShown) return null;

  const dismiss = () => {
    setDismissed(signature);
    try {
      localStorage.setItem(DISMISSED_KEY, signature);
    } catch {
      // 저장소가 막히면 이번 화면에서만 닫힌다
    }
  };

  const displayed = alerts.slice(0, 3);
  const remaining = alerts.length - 3;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="bg-accent-coral/10 border border-accent-coral/20 rounded-[12px] px-4 py-3 mb-4 animate-[fadeIn_0.2s_ease-out]"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-start gap-2 min-w-0">
          <MdNotificationsActive className="text-accent-coral text-lg mt-0.5 shrink-0" />
          <div className="min-w-0">
            {displayed.map((alert) => {
              const dueDate = new Date(alert.nextDueDate);
              const today = new Date();
              // 날짜만 비교 (시간 제거)
              const dueDateOnly = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
              const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
              const diffDays = Math.round((dueDateOnly.getTime() - todayOnly.getTime()) / (1000 * 60 * 60 * 24));
              return (
                <p key={alert.id} className="text-sm text-text-secondary">
                  <span className="text-accent-coral font-medium whitespace-nowrap">
                    {diffDays <= 0 ? '오늘' : `${diffDays}일 후`}
                  </span>{' '}
                  {alert.description} <span className="whitespace-nowrap">₩{formatNumber(alert.amount)}</span>
                </p>
              );
            })}
            {remaining > 0 && (
              <p className="text-xs text-text-muted mt-0.5">외 {remaining}건</p>
            )}
          </div>
        </div>
        <button
          onClick={dismiss}
          className="tap-target text-text-muted hover:text-text-secondary transition-colors ml-2 p-1 cursor-pointer"
          aria-label="알림 닫기"
        >
          <MdClose className="text-base" />
        </button>
      </div>
    </div>
  );
}

export default memo(RecurringAlertBanner);
