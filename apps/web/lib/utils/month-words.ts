import { seoulTime } from '@moneger/shared';

/**
 * 보고 있는 달과 그 앞 달을 부르는 말.
 * 지난 달을 볼 때 '이번 달'·'지난달'이라고 하면 오늘 기준으로 읽혀 틀린다(11월을 보는데 '지난달보다'는 11월 자신) — 달 이름으로 부른다.
 */
export function monthWords(year: number, month: number, now: Date = seoulTime()): { self: string; prev: string } {
  if (year === now.getFullYear() && month === now.getMonth() + 1) return { self: '이번 달', prev: '지난달' };
  return { self: `${month}월`, prev: `${month === 1 ? 12 : month - 1}월` };
}
