import { daysUntilReady, findDropHint } from '../wishlist';

describe('daysUntilReady', () => {
  // KST 2026-09-21 10:00
  const now = new Date('2026-09-21T01:00:00.000Z');
  // KST 자정들
  const kstMidnight = (day: number) => `2026-09-${String(day - 1).padStart(2, '0')}T15:00:00.000Z`;

  it('KST 자정 기준 남은 일수를 센다', () => {
    expect(daysUntilReady(kstMidnight(24), now)).toBe(3);
    expect(daysUntilReady(kstMidnight(28), now)).toBe(7);
  });

  it('오늘이 readyAt이면 0이다 (지금 살 수 있음)', () => {
    expect(daysUntilReady(kstMidnight(21), now)).toBe(0);
  });

  it('지난 항목은 음수다', () => {
    expect(daysUntilReady(kstMidnight(19), now)).toBe(-2);
  });

  it('KST 자정 직전·직후에도 같은 일수를 낸다', () => {
    const justBeforeKstMidnight = new Date('2026-09-21T14:59:59.999Z'); // KST 21일 23:59
    expect(daysUntilReady(kstMidnight(24), justBeforeKstMidnight)).toBe(3);
    const justAfterKstMidnight = new Date('2026-09-21T15:00:00.000Z'); // KST 22일 00:00
    expect(daysUntilReady(kstMidnight(24), justAfterKstMidnight)).toBe(2);
  });
});

describe('findDropHint', () => {
  const item = (id: string, amount: number) => ({ id, amount });

  it('예상 잔액이 0 이상이면 힌트가 없다', () => {
    expect(findDropHint([item('a', 500)], 1000)).toBeNull();
    expect(findDropHint([item('a', 1000)], 1000)).toBeNull(); // 정확히 0
  });

  it('하나만 빼면 0 이상이 되는 것 중 금액이 가장 작은 항목을 고른다', () => {
    // 가용액 1000, 선택 합 1400 → -400. b(500)·c(900) 둘 다 해소 가능 → 더 작은 b
    const hint = findDropHint([item('a', 0), item('b', 500), item('c', 900)], 1000);
    expect(hint?.id).toBe('b');
  });

  it('동일 금액 2건이면 먼저 나온 것을 고른다', () => {
    const hint = findDropHint([item('a', 600), item('b', 600)], 1000);
    expect(hint?.id).toBe('a');
  });

  it('선택 1건이고 그것을 빼면 가용액이 0 이상이면 그 항목을 고른다', () => {
    expect(findDropHint([item('a', 1500)], 1000)?.id).toBe('a');
  });

  it('선택 1건인데 가용액 자체가 음수면 힌트가 없다', () => {
    expect(findDropHint([item('a', 1500)], -200)).toBeNull();
  });

  it('하나를 빼도 여전히 음수면 힌트가 없다', () => {
    // 합 3000, 가용액 1000 → -2000. 가장 큰 1500을 빼도 -500
    expect(findDropHint([item('a', 1500), item('b', 1500)], 1000)).toBeNull();
  });

  it('선택이 없으면 힌트가 없다', () => {
    expect(findDropHint([], -1000)).toBeNull();
  });
});
