import { getKSTDayStartUTC } from '@moneger/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * readyAt까지 남은 일수 (KST 자정 기준). 0 이하 = 지금 살 수 있음.
 *
 * readyAt은 서버가 KST 자정 + 냉각일수로 저장하므로 KST 자정 간 차이는 정확히 일수다.
 */
export function daysUntilReady(readyAt: string | Date, now = new Date()): number {
  const target = typeof readyAt === 'string' ? new Date(readyAt) : readyAt;
  return Math.round((target.getTime() - getKSTDayStartUTC(now).getTime()) / DAY_MS);
}

/**
 * "빼면" 힌트 — 예상 잔액이 음수일 때, 그것 하나만 빼면 0 이상이 되는 선택 항목 중
 * 금액이 가장 작은 것. 없으면 null(힌트를 띄우지 않는다).
 *
 * ponytail: 1단 규칙 — 항목 1개 제거만 본다. 조합 탐색 없음.
 * 한 개로 해결이 안 되는 경우가 잦아지면 그때 2개까지 넓힌다.
 */
export function findDropHint<T extends { amount: number }>(
  selected: T[],
  disposableAmount: number
): T | null {
  const projected = disposableAmount - selected.reduce((sum, item) => sum + item.amount, 0);
  if (projected >= 0) return null;

  let best: T | null = null;
  for (const item of selected) {
    if (projected + item.amount >= 0 && (best === null || item.amount < best.amount)) {
      best = item;
    }
  }
  return best;
}
