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
