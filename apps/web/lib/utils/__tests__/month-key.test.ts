import { fullMonthLabel, monthChangeLabel, moveMonth } from '../month-key';

describe('month-key', () => {
  it('해를 넘겨 달을 옮긴다', () => {
    expect(moveMonth('2027-01', -1)).toBe('2026-12');
    expect(moveMonth('2026-12', 1)).toBe('2027-01');
    expect(fullMonthLabel('2027-01')).toBe('2027년 1월');
  });

  it('새 달에 받은 기록이 아직 없으면 지난달 변화를 이번 달이라 부르지 않는다', () => {
    const newYear = new Date(2027, 0, 1, 0, 30);
    expect(monthChangeLabel('2027-01', newYear)).toBe('이번 달');
    expect(monthChangeLabel('2026-12', newYear)).toBe('12월 변화');
  });
});
