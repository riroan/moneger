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

it('적기 시작한 날은 시작한 달에만 있다', () => {
  expect(recordedFromDay(onEighth, { year: 2026, month: 10 })).toBe(8);
  expect(recordedFromDay(onSeventh, { year: 2026, month: 10 })).toBe(1);
  expect(recordedFromDay(onEighth, { year: 2026, month: 11 })).toBe(1);
  expect(recordedFromDay(onEighth, { year: 2026, month: 9 })).toBe(1);
  expect(recordedFromDay(null, { year: 2026, month: 10 })).toBe(1);
});
