import { isMonthRecorded, recordedFromDay } from '../recorded-month';

// UTC로는 7일, KST로는 8일
const onEighth = new Date('2026-10-07T15:00:00Z');
const onSeventh = new Date('2026-10-07T14:59:59Z');

it('첫 주 안에 시작한 달부터 온전한 달이다', () => {
  expect(isMonthRecorded(onSeventh, { year: 2026, month: 10 })).toBe(true);
  expect(isMonthRecorded(onEighth, { year: 2026, month: 10 })).toBe(false);
  expect(isMonthRecorded(onEighth, { year: 2026, month: 11 })).toBe(true);
  expect(isMonthRecorded(onEighth, { year: 2026, month: 9 })).toBe(false);
  expect(isMonthRecorded(null, { year: 2026, month: 10 })).toBe(false);
});

it('같은 날까지만 견줄 때는 적지 않은 날이 넷에 하나를 넘지 않아야 한다', () => {
  const onFifth = new Date('2026-10-05T03:00:00Z');
  const october = { year: 2026, month: 10 };
  expect([1, 6, 15, 16, 31].map((day) => isMonthRecorded(onFifth, october, day))).toEqual([false, false, false, true, true]);
  expect(isMonthRecorded(onFifth, { year: 2026, month: 11 }, 1)).toBe(true);
  // 1일부터 적었으면 언제든, 7일에 시작했어도 한 달 전체는 견준다
  expect(isMonthRecorded(new Date('2026-10-01T03:00:00Z'), october, 1)).toBe(true);
  expect(isMonthRecorded(new Date('2026-02-07T03:00:00Z'), { year: 2026, month: 2 }, 28)).toBe(true);
});

it('적기 시작한 날은 시작한 달에만 있다', () => {
  expect(recordedFromDay(onEighth, { year: 2026, month: 10 })).toBe(8);
  expect(recordedFromDay(onSeventh, { year: 2026, month: 10 })).toBe(1);
  expect(recordedFromDay(onEighth, { year: 2026, month: 11 })).toBe(1);
  expect(recordedFromDay(onEighth, { year: 2026, month: 9 })).toBe(1);
  expect(recordedFromDay(null, { year: 2026, month: 10 })).toBe(1);
});
