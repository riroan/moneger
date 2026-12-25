'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MdClose } from 'react-icons/md';
import { useTransactionStore } from '@/stores';
import { readHomeLayout, writeHomeLayout } from '@/lib/client/homeLayout';
import { CARD_FRAME } from '@/components/common';
import { seoulTime } from '@moneger/shared';

const SEEN_KEY = 'moneger.yearReview.seen';

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 1월 한 달, 지난해 기록이 있으면 연말 결산으로 가는 한 줄. 열어 봤거나 닫으면 그해에는 다시 내지 않는다 */
export default function YearReviewNotice() {
  const oldest = useTransactionStore((state) => state.oldestTransactionDate);
  const now = seoulTime();
  const lastYear = now.getFullYear() - 1;
  const [seen, setSeen] = useState(readSeen);

  // 가장 오래된 기록은 늦게 온다. 지난번에 알던 대로 먼저 그려 아래 카드가 밀리지 않게
  const [remembered] = useState(() => readHomeLayout().hasLastYear);
  const hasLastYear = oldest ? oldest.year <= lastYear : remembered;
  useEffect(() => {
    if (oldest) writeHomeLayout({ hasLastYear });
  }, [oldest, hasLastYear]);

  if (now.getMonth() !== 0 || !hasLastYear || seen === String(lastYear)) return null;

  const markSeen = () => {
    setSeen(String(lastYear));
    try {
      localStorage.setItem(SEEN_KEY, String(lastYear));
    } catch {
      // 저장소가 막히면 이번 화면에서만 닫힌다
    }
  };

  return (
    <div className={`${CARD_FRAME} flex items-center gap-2 py-3 pl-4 pr-3 lg:pl-5 lg:pr-4`}>
      <Link
        href="/analytics/year"
        onClick={markSeen}
        className="tap-target flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 text-sm active:opacity-70"
      >
        <span className="font-medium text-text-primary">{lastYear}년 연말 결산</span>
        <span className="ml-auto whitespace-nowrap text-xs text-text-muted lg:text-sm">보기 →</span>
      </Link>
      <button
        type="button"
        onClick={markSeen}
        className="tap-target shrink-0 cursor-pointer p-1 text-text-muted transition-colors hover:text-text-secondary"
        aria-label="연말 결산 알림 닫기"
      >
        <MdClose className="text-base" />
      </button>
    </div>
  );
}
