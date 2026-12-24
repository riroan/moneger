import { dateOnly, dateText, daysUntilMaturity, formatRemaining, monthsAfter, termShortcuts } from '../loan';

describe('daysUntilMaturity', () => {
  it('KST 날짜 기준으로 남은 일수를 센다 (UTC 날짜와 하루 어긋나는 시각 포함)', () => {
    // 2026-12-15 23:30 UTC = 2026-12-16 08:30 KST → 오늘은 KST 12-16
    const now = new Date('2026-12-15T23:30:00Z');
    expect(daysUntilMaturity('2026-12-16', now)).toBe(0);
    expect(daysUntilMaturity('2026-12-17T00:00:00.000Z', now)).toBe(1);
    expect(daysUntilMaturity('2026-12-15', now)).toBe(-1);
    expect(daysUntilMaturity('2027-01-31', now)).toBe(46);
  });

  it('dateOnly는 ISO와 Date 모두 YYYY-MM-DD로 바꾼다', () => {
    expect(dateOnly('2027-01-31T00:00:00.000Z')).toBe('2027-01-31');
    expect(dateOnly(new Date('2027-01-31T00:00:00.000Z'))).toBe('2027-01-31');
  });
});

describe('날짜 고르기', () => {
  it('화면에는 하이픈 없이', () => {
    expect(dateText('2054-03-15T00:00:00.000Z')).toBe('2054.3.15');
  });

  it('몇 달 뒤 같은 날, 없는 날이면 말일', () => {
    expect(monthsAfter('2027-03-15', 12)).toBe('2028-03-15');
    expect(monthsAfter('2028-02-29', 12)).toBe('2029-02-28');
    expect(monthsAfter('2026-12-31', 2)).toBe('2027-02-28');
  });

  it('시작일을 고르기 전에는 바로 고르기가 없다', () => {
    expect(termShortcuts('')).toEqual([]);
    expect(termShortcuts('2027-01-31')).toEqual([
      { label: '1년 뒤', value: '2028-01-31' },
      { label: '2년 뒤', value: '2029-01-31' },
    ]);
  });
});

describe('formatRemaining', () => {
  it('100일 미만은 D-n', () => {
    expect(formatRemaining(1)).toBe('1일 남음');
    expect(formatRemaining(99)).toBe('99일 남음');
  });
  it('1년 미만은 개월', () => {
    expect(formatRemaining(200)).toBe('6개월 남음');
  });
  it('년·개월', () => {
    expect(formatRemaining(986)).toBe('2년 8개월 남음');
    expect(formatRemaining(9948)).toBe('27년 2개월 남음');
    expect(formatRemaining(731)).toBe('2년 남음');
  });
});
