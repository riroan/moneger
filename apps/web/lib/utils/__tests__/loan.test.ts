import { dateOnly, daysUntilMaturity } from '../loan';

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
