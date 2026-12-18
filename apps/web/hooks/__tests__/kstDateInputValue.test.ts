import { kstDateInputValue } from '../useTransactionForm';

describe('kstDateInputValue', () => {
  // 2026-12-18 23:30 KST = 14:30 UTC
  const now = new Date('2026-12-18T14:30:00Z');

  it('오늘은 KST 날짜', () => {
    expect(kstDateInputValue(0, now)).toBe('2026-12-18');
  });

  it('어제는 하루 전', () => {
    expect(kstDateInputValue(-1, now)).toBe('2026-12-17');
  });

  it('UTC로는 전날이어도 KST 자정 직후는 그날', () => {
    // 2026-01-01 00:10 KST = 2025-12-31 15:10 UTC
    const jan1 = new Date('2025-12-31T15:10:00Z');
    expect(kstDateInputValue(0, jan1)).toBe('2026-01-01');
    expect(kstDateInputValue(-1, jan1)).toBe('2025-12-31');
  });
});
