import { dateOnly, daysUntilMaturity, formatRemaining } from '../loan';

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
