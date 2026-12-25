/**
 * 날짜 관련 유틸리티 함수
 *
 * 공통 KST 함수는 @moneger/shared에서 re-export
 * 서버 전용 날짜 범위 함수만 이 파일에 정의
 */

// 공통 KST 함수 re-export
export {
  KST_OFFSET_MS,
  toKST,
  getKSTDayStartUTC,
  getKSTDayEndUTC,
  getKSTDateParts,
  getKSTDay,
} from '@moneger/shared';

import { getKSTDateParts, KST_OFFSET_MS, toKST } from '@moneger/shared';

const KST_OFFSET_HOURS = 9;

/** KST 기준 하루의 시작·끝 */
export function getDayRangeKST(year: number, month: number, day: number): { startDate: Date; endDate: Date } {
  const start = Date.UTC(year, month - 1, day) - KST_OFFSET_HOURS * 60 * 60 * 1000;
  return { startDate: new Date(start), endDate: new Date(start + 24 * 60 * 60 * 1000 - 1) };
}

/**
 * KST 기준 월의 시작과 끝을 UTC로 변환하여 반환
 */
export function getMonthRangeKST(year: number, month: number): { startDate: Date; endDate: Date } {
  // KST 기준 월 1일 00:00:00 -> UTC
  const startDate = new Date(
    Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - KST_OFFSET_HOURS * 60 * 60 * 1000
  );

  // KST 기준 월 마지막일 23:59:59 -> UTC
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const endDate = new Date(
    Date.UTC(year, month - 1, lastDayOfMonth, 23, 59, 59, 999) - KST_OFFSET_HOURS * 60 * 60 * 1000
  );

  return { startDate, endDate };
}

/**
 * 해당 월의 일수를 반환
 */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * 진행 중인 달을 지난 달과 견줄 때 지난 달의 끝: 같은 날까지. 오늘이 말일이면 그 달 전체.
 * 한 달 전체와 견주면 월초에는 늘 '95% 적음'이 된다
 */
export function getSameDayInKST(year: number, month: number, now: Date = new Date()): number {
  const today = getKSTDateParts(now);
  const lastDay = getDaysInMonth(year, month);
  return today.day === getDaysInMonth(today.year, today.month) ? lastDay : Math.min(today.day, lastDay);
}

/**
 * KST 기준 오늘부터 N일 전까지의 날짜 범위를 반환 (UTC로 변환)
 */
export function getLastNDaysRange(days: number): { startDate: Date; endDate: Date } {
  const now = new Date();
  const kstNow = toKST(now);

  const year = kstNow.getUTCFullYear();
  const month = kstNow.getUTCMonth();
  const day = kstNow.getUTCDate();

  // KST 기준 오늘 끝 -> UTC
  const endDate = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - KST_OFFSET_MS);

  // KST 기준 N일 전 시작 -> UTC
  const startDate = new Date(Date.UTC(year, month, day - days + 1, 0, 0, 0, 0) - KST_OFFSET_MS);

  return { startDate, endDate };
}

/**
 * 날짜를 YYYY-MM-DD 형식의 문자열로 변환
 */
export function getDateKey(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * KST 기준 날짜를 PostgreSQL DATE 타입용 Date 객체로 변환
 */
export function toKSTDateForDB(date: Date): Date {
  const kst = toKST(date);
  return new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()));
}

/**
 * KST 기준 특정 날짜의 시작/종료 시간 범위 (UTC로 변환)
 */
export function getKSTDayRangeUTC(date: Date): { startOfDay: Date; endOfDay: Date; dateForDB: Date } {
  const kst = toKST(date);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth();
  const day = kst.getUTCDate();

  // KST 00:00:00 -> UTC
  const startOfDay = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - KST_OFFSET_MS);
  // KST 23:59:59.999 -> UTC
  const endOfDay = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - KST_OFFSET_MS);
  // PostgreSQL DATE 저장용 (UTC 자정)
  const dateForDB = new Date(Date.UTC(year, month, day));

  return { startOfDay, endOfDay, dateForDB };
}

/**
 * 날짜 문자열 검증. '2026-02-30'을 3월 2일로 넘겨 버리지 않게 달력에 있는 날인지도 본다.
 * 연도는 2000~2100만 — PC에서 연도를 치다 말면 '0202-12-23'이 오고, 그대로 두면 달 이동 범위가 천 년이 넘는다
 */
export function isValidDateInput(value: unknown): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  const year = new Date(value).getUTCFullYear();
  if (!(year >= 2000 && year <= 2100)) return false;
  const day = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2})/.exec(value)?.[1] : undefined;
  return !day || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
}

/** KST 기준 YYYY-MM-DD */
const dayText = (date: Date) => toKST(date).toISOString().slice(0, 10);

/**
 * 입력한 날짜를 저장할 시각으로. 날짜만 온 '오늘'은 지금 시각이다 — 그대로 읽으면 오전 9시가 되어,
 * 오후 2시에 맞춘 생활 계좌 잔액에 3시에 오늘로 고친 지출이 빠지고, 새벽에는 아직 오지 않은 시각이 된다.
 *
 * 다른 날은 그날 오후 6시(KST)다. 오전 9시로 두면 아침에 잔액을 맞추고 저녁에 쓴 돈을 다음 날 '어제'로 적었을 때
 * 맞추기 전에 쓴 돈이 되어 잔액에서 영영 빠지지 않았다. 밤에 맞춘 날의 것은 그대로 이미 반영된 돈이다. 정각이라 목록에는 시각이 안 보인다.
 */
export function dateFromInput(value: string | number, now: Date = new Date()): Date {
  if (value === dayText(now)) return now;
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T18:00:00+09:00`) : new Date(value);
}

/** 수정에서 날짜만 왔고 원래와 같은 날이면 적힌 시각을 그대로 둔다 */
export function editedDate(value: string | number, saved: Date, now: Date = new Date()): Date {
  return value === dayText(saved) ? saved : dateFromInput(value, now);
}
