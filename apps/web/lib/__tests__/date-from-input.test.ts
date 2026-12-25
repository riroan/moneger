import { dateFromInput, editedDate } from '@/lib/date-utils';

describe('입력한 날짜를 저장할 시각으로', () => {
  const now = new Date('2026-12-25T06:00:00Z'); // 25일 15:00 KST

  it("'오늘'은 지금 시각 — 오후 2시에 맞춘 잔액에 3시에 고친 지출이 들어간다", () => {
    expect(dateFromInput('2026-12-25', now)).toEqual(now);
  });

  it('새벽에도 KST로 오늘을 알아본다', () => {
    const dawn = new Date('2026-12-24T16:30:00Z'); // 25일 01:30 KST
    expect(dateFromInput('2026-12-25', dawn)).toEqual(dawn);
    expect(dateFromInput('2026-12-24', dawn)).toEqual(new Date('2026-12-24T18:00:00+09:00'));
  });

  it('시각까지 온 것은 그대로, 다른 날은 저녁 6시 — 아침에 잔액을 맞춘 날의 저녁 지출을 다음 날 적어도 빠진다', () => {
    expect(dateFromInput('2026-12-25T01:00:00.000Z', now)).toEqual(new Date('2026-12-25T01:00:00Z'));
    expect(dateFromInput('2026-12-20', now)).toEqual(new Date('2026-12-20T18:00:00+09:00'));
  });

  it('수정에서 같은 날이면 적힌 시각을 지킨다', () => {
    const saved = new Date('2026-12-25T02:10:00Z');
    expect(editedDate('2026-12-25', saved, now)).toEqual(saved);
    expect(editedDate('2026-12-24', saved, now)).toEqual(new Date('2026-12-24T18:00:00+09:00'));
    expect(editedDate('2026-12-25', new Date('2026-12-20T02:10:00Z'), now)).toEqual(now);
  });
});
