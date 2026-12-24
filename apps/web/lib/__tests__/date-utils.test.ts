import { getSameDayInKST, isValidDateInput } from '../date-utils';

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

describe('getSameDayInKST', () => {
  it('지난 달에서 오늘과 같은 날. 짧은 달은 말일까지', () => {
    expect(getSameDayInKST(2026, 11, new Date('2026-12-24T03:00:00Z'))).toBe(24);
    expect(getSameDayInKST(2026, 2, new Date('2026-03-30T03:00:00Z'))).toBe(28);
  });
  it('오늘이 말일이면 그 달 전체', () => {
    expect(getSameDayInKST(2026, 1, new Date('2026-02-28T03:00:00Z'))).toBe(31);
  });
  it('KST로 센다: 1일 오전 9시 전', () => {
    expect(getSameDayInKST(2026, 11, new Date('2026-11-30T16:00:00Z'))).toBe(1);
  });
});
