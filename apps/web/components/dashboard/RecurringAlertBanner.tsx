'use client';

import { memo, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { formatCurrency, seoulTime } from '@moneger/shared';
import { MdClose } from 'react-icons/md';
import { useAuthStore } from '@/stores';
import { useApi } from '@/lib/client/api';
import { readHomeLayout, writeHomeLayout } from '@/lib/client/homeLayout';
import { CARD_FRAME, Skeleton } from '@/components/common';

interface AlertItem {
  id: string;
  description: string;
  amount: number;
  nextDueDate: string;
}

const DISMISSED_KEY = 'moneger.recurringAlert.dismissed';

const alertKey = (a: AlertItem) => `${a.id}:${a.nextDueDate.slice(0, 10)}`;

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
  const upcoming = data?.alerts ?? [];
  // 닫은 알림은 같은 결제일 동안 다시 띄우지 않는다. 하나씩 견준다 — 목록째 견주면 닫은 둘 중 하나가 빠져나간 날 남은 것이 되살아난다
  const [dismissed, setDismissed] = useState(readDismissed);
  const dismissedKeys = dismissed.split(',');
  const alerts = upcoming.filter((a) => !dismissedKeys.includes(alertKey(a)));
  const isShown = alerts.length > 0;
  const signature = alerts.map(alertKey).join(',');

  // 첫 로딩에 비워 둘 자리(지난번 높이 — 이름이 길면 두 줄이 되고, 글자 크기 설정도 따라간다)
  const [reservedHeight] = useState(() => readHomeLayout().alertHeight);
  const boxRef = useRef<HTMLDivElement>(null);
  const isKnown = data !== undefined;
  useEffect(() => {
    if (isKnown) writeHomeLayout({ alertHeight: boxRef.current?.offsetHeight ?? 0 });
  }, [isKnown, isShown, signature]);

  if (isLoading && reservedHeight > 0) {
    return <Skeleton className="rounded-[16px] lg:rounded-[20px]" style={{ height: reservedHeight }} />;
  }
  if (!isShown) return null;

  const dismiss = () => {
    const all = upcoming.map(alertKey).join(',');
    setDismissed(all);
    try {
      localStorage.setItem(DISMISSED_KEY, all);
    } catch {
      // 저장소가 막히면 이번 화면에서만 닫힌다
    }
  };

  const displayed = alerts.slice(0, 3);
  const remaining = alerts.length - 3;

  return (
    <div
      ref={boxRef}
      role="status"
      className={`${CARD_FRAME} animate-[fadeIn_0.2s_ease-out] py-3 pl-4 pr-3 lg:pl-5 lg:pr-4`}
    >
      <div className="flex items-center gap-2">
        <Link href="/recurring" className="min-w-0 flex-1 space-y-1 active:opacity-70 tap-target">
          {displayed.map((alert) => {
            const dueDate = seoulTime(new Date(alert.nextDueDate));
            const today = seoulTime();
            // 날짜만 비교 (시간 제거)
            const dueDateOnly = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
            const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const diffDays = Math.round((dueDateOnly.getTime() - todayOnly.getTime()) / (1000 * 60 * 60 * 24));
            return (
              // 이름이 길면 금액이 아래 줄로 — 이름을 좁은 칸에 세 줄로 꺾지 않는다
              <p key={alert.id} className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
                <span className="min-w-0 text-text-primary [overflow-wrap:anywhere]">
                  {/* 고정비 목록과 같은 색: 오늘은 코랄, 다가오는 날은 노랑 */}
                  <span className={`mr-2 whitespace-nowrap font-medium ${diffDays <= 0 ? 'text-accent-coral' : 'text-accent-yellow'}`}>
                    {diffDays <= 0 ? '오늘' : `${diffDays}일 후`}
                  </span>
                  {alert.description}
                </span>
                <span className="ml-auto whitespace-nowrap font-medium tabular-nums text-text-primary">{formatCurrency(alert.amount)}</span>
              </p>
            );
          })}
          {remaining > 0 && <p className="mt-0.5 text-xs text-text-muted">외 {remaining}건</p>}
        </Link>
        <button
          onClick={dismiss}
          className="tap-target text-text-muted hover:text-text-secondary transition-colors shrink-0 p-1 cursor-pointer"
          aria-label="알림 닫기"
        >
          <MdClose className="text-base" />
        </button>
      </div>
    </div>
  );
}

export default memo(RecurringAlertBanner);
