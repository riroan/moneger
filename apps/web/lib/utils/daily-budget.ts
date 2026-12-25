import { getKSTDateParts } from '@moneger/shared';

/**
 * 남은 예산(아직 나갈 고정비를 뺀 것)을 오늘부터 월말까지(오늘 포함) 나눈 하루 몫. 홈과 자산 리포트가 같은 숫자를 보이게 여기 하나만 쓴다.
 * 이번 달이 아니면 나눌 날이 없어 null. month는 1~12
 */
export function dailyBudget(remaining: number, year: number, month: number, now = new Date()): number | null {
  const today = getKSTDateParts(now);
  if (today.year !== year || today.month !== month) return null;
  const daysLeft = new Date(year, month, 0).getDate() - today.day + 1;
  const share = Math.max(0, Math.floor(remaining / daysLeft));
  // 어림한 몫이라 ₩28,571보다 ₩28,500이 읽기 쉽다. 하루 남았으면 남은 돈 그대로
  return daysLeft > 1 && share >= 1000 ? Math.floor(share / 100) * 100 : share;
}

/**
 * 오늘 뒤로 이 달에 더 나갈 돈. 고정비는 날마다 쓰는 돈이 아니므로 하루 평균에서 빼고, 아직 나가지 않은 것만 그대로 더한다 —
 * 평균만 늘리면 월말 월세가 빠져 이미 정해진 돈보다 적었고, 1일에 낸 월세는 날마다 내는 것처럼 불어났다.
 */
export function restOfMonth({ spent, days, daysLeft, fixed }: { spent: number; days: number; daysLeft: number; fixed: { paid: number; upcoming: number } }): number {
  return (Math.max(0, spent - fixed.paid) / days) * daysLeft + fixed.upcoming;
}
