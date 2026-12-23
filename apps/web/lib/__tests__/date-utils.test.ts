import { isValidDateInput } from '../date-utils';

describe('isValidDateInput', () => {
  it('날짜: 없는 날과 치다 만 연도는 거부한다', () => {
    expect(isValidDateInput('2026-02-28')).toBe(true);
    expect(isValidDateInput('2026-12-23T03:00:00.000Z')).toBe(true);
    expect(isValidDateInput('2026-02-30')).toBe(false);
    expect(isValidDateInput('0202-12-23')).toBe(false);
    expect(isValidDateInput('20266-12-23')).toBe(false);
    expect(isValidDateInput('+099999-01-01T00:00:00Z')).toBe(false);
  });
});
