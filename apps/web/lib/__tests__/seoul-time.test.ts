import { seoulTime } from '@moneger/shared';

describe('seoulTime', () => {
  // 기기가 어느 나라에 있든 한국 달력의 날짜를 읽는다
  test('한국의 새해 첫날 새벽은 1월 1일이다', () => {
    const date = seoulTime(new Date('2026-12-31T15:10:00Z'));
    expect([date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]).toEqual([2027, 1, 1, 0, 10]);
  });

  test('한국의 12월 31일 밤은 아직 12월이다', () => {
    const date = seoulTime(new Date('2026-12-31T14:59:59Z'));
    expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2026, 12, 31]);
  });
});
