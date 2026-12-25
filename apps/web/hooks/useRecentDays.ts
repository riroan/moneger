'use client';

import { useSyncExternalStore } from 'react';
import { kstDateInputValue } from './useTransactionForm';

const today = () => kstDateInputValue(0);
const onNewDay = (notify: () => void) => {
  const timer = setInterval(notify, 30_000);
  document.addEventListener('visibilitychange', notify);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', notify);
  };
};

/** 날짜 칸의 '오늘'·'어제' 버튼. 창을 연 채 자정을 넘기면 '오늘'이 어제 날짜에 눌린 채로 남았다 */
export function useRecentDays() {
  return [
    { label: '오늘', value: useSyncExternalStore(onNewDay, today, today) },
    { label: '어제', value: kstDateInputValue(-1) },
  ];
}
