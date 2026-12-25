import { formatListDate, formatListDay } from '../formatters';

describe('목록 날짜', () => {
  // 기기가 어디에 있든 한국 날짜로 읽는다
  const now = new Date('2026-12-25T15:00:00+09:00');
  const at = (y: number, m: number, d: number, h = 12, min = 34) => new Date(Date.UTC(y, m - 1, d, h - 9, min, 0, 7)).toISOString();

  it('오늘·어제는 말로, 올해는 연도 없이, 지난 해는 연도까지', () => {
    expect(formatListDay(at(2026, 12, 25), now)).toBe('오늘');
    expect(formatListDay(at(2026, 12, 24), now)).toBe('어제');
    expect(formatListDay(at(2026, 12, 3), now)).toBe('12.3');
    expect(formatListDay(at(2025, 12, 3), now)).toBe('2025.12.3');
  });

  it('시각은 올해 것만 붙인다', () => {
    expect(formatListDate(at(2026, 12, 25), now)).toBe('오늘 12:34');
    expect(formatListDate(at(2026, 12, 3), now)).toBe('12.3 12:34');
    expect(formatListDate(at(2025, 12, 3), now)).toBe('2025.12.3');
  });

  it('새해 첫날의 어제도 시각까지', () => {
    expect(formatListDate(at(2026, 12, 31), new Date('2027-01-01T09:00:00+09:00'))).toBe('어제 12:34');
  });
});
