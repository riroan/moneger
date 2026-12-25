import { seoulTime } from '@moneger/shared';

// 화면에서 쓰는 달 표시 'YYYY-MM'

export function moveMonth(month: string, delta: number): string {
  const [year, rawMonth] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, rawMonth - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function fullMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  return `${y}년 ${Number(m)}월`;
}

/** 증권의 달 변화 이름. 새 달에 아직 동기화한 적이 없으면 지난달 숫자다 — '이번 달'이라 부르지 않는다 */
export function monthChangeLabel(month: string, now = seoulTime()): string {
  return month === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` ? '이번 달' : `${Number(month.slice(5, 7))}월 변화`;
}
