/**
 * 포매팅 유틸리티 함수
 */

import { AMOUNT_LIMITS } from './constants';

/**
 * KST 타임존 오프셋 (밀리초)
 */
export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/**
 * UTC Date를 KST Date로 변환
 */
export function toKST(date: Date): Date {
  return new Date(date.getTime() + KST_OFFSET_MS);
}

/**
 * 현재 KST 시간을 반환
 */
export function nowKST(): Date {
  return toKST(new Date());
}

/**
 * KST 기준 오늘의 시작 시간 (UTC)
 */
export function getKSTDayStartUTC(date: Date = new Date()): Date {
  const kst = toKST(date);
  const kstMidnight = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), 0, 0, 0, 0));
  return new Date(kstMidnight.getTime() - KST_OFFSET_MS);
}

/**
 * KST 기준 오늘의 끝 시간 (UTC)
 */
export function getKSTDayEndUTC(date: Date = new Date()): Date {
  const kst = toKST(date);
  const kstEndOfDay = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), 23, 59, 59, 999));
  return new Date(kstEndOfDay.getTime() - KST_OFFSET_MS);
}

/**
 * KST 기준 연/월/일 정보 추출
 * toKST로 변환된 Date는 UTC 메서드를 사용해야 올바른 KST 값을 얻음
 */
export function getKSTDateParts(date: Date): { year: number; month: number; day: number; dayOfWeek: number; hours: number; minutes: number } {
  const kst = toKST(date);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
    day: kst.getUTCDate(),
    dayOfWeek: kst.getUTCDay(),
    hours: kst.getUTCHours(),
    minutes: kst.getUTCMinutes(),
  };
}

/**
 * 한국 달력의 그 시각을 이 기기의 시각인 것처럼 담은 Date — `getFullYear()`·`getMonth()`·`getDate()`가 한국 날짜를 준다.
 * 서버는 달과 날을 한국 시간으로 나눈다. 화면이 기기 시간을 쓰면 해외에서 홈은 12월, 날짜 줄은 1월 1일로 갈린다.
 * 화면에서 '오늘'·'이번 달'·내역의 날짜를 정할 때 쓴다. 순간(타임스탬프)이 아니므로 서버로 보내지 않는다
 */
export function seoulTime(date: Date = new Date()): Date {
  const kst = toKST(date);
  return new Date(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), kst.getUTCHours(), kst.getUTCMinutes(), kst.getUTCSeconds());
}

/**
 * 한국 시간대(KST, UTC+9) 기준으로 날짜(일) 추출
 */
export function getKSTDay(date: Date): number {
  const kstDate = new Date(date.getTime() + KST_OFFSET_MS);
  return kstDate.getUTCDate();
}

/**
 * 숫자를 천단위 콤마가 포함된 문자열로 변환
 */
export function formatNumber(num: number): string {
  return num.toLocaleString('ko-KR');
}

/**
 * 금액을 원화 형식으로 포맷. 음수는 마이너스가 원화 기호 앞에 온다: `-₩1,000`
 *
 * `'₩' + (-1000).toLocaleString()`은 `₩-1,000`이 되어 부호가 기호 뒤에 붙는다.
 * 앱 전체가 부호 우선 표기이므로 여기서 맞춘다. (DESIGN.md "금액 표기")
 */
export function formatCurrency(amount: number | undefined | null): string {
  if (amount === undefined || amount === null) return '₩0';
  const sign = amount < 0 ? '-' : '';
  return sign + '₩' + Math.abs(amount).toLocaleString('ko-KR');
}

/**
 * 증감액을 부호 우선 원화 형식으로 포맷: `+₩1,000` / `-₩1,000` / `₩0`
 *
 * formatCurrency와 달리 양수에 `+`를 붙인다. 0은 부호 없이 `₩0`.
 */
export function formatSignedCurrency(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || !Number.isFinite(amount)) return '₩0';
  const rounded = Math.round(amount);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return sign + formatCurrency(Math.abs(rounded));
}

/**
 * 좁은 칸(카드 타일·차트 축·표)에 들어가는 축약 금액: `1.50조` / `1.50억` / `1,520만` / `-3,200`
 *
 * 원화 기호를 붙이지 않는다 — 정확 금액은 `formatCurrency`가 담당하고 이건 폭이 우선인 자리용이다.
 * AssetsPage·AssetYearPage에 중복 정의돼 있던 것을 옮겼다 (`formatSignedCurrency` 단일화와 같은 방식).
 *
 * 조 단위가 없으면 1조가 `10000.0억`으로 계속 늘어나 좁은 칸(모바일 표 셀 84px)을 넘긴다.
 */
export function shortMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000000000000) return `${sign}${(abs / 1000000000000).toFixed(abs >= 10000000000000 ? 1 : 2)}조`;
  if (abs >= 100000000) return `${sign}${(abs / 100000000).toFixed(abs >= 1000000000 ? 1 : 2)}억`;
  if (abs >= 10000) return `${sign}${Math.round(abs / 10000).toLocaleString('ko-KR')}만`;
  return `${sign}${Math.round(abs).toLocaleString('ko-KR')}`;
}

/**
 * 날짜 문자열을 "YYYY.M.D HH:mm" 형식으로 변환 (KST 기준)
 */
export function formatDate(dateStr: string): string {
  const { year, month, day, hours, minutes } = getKSTDateParts(new Date(dateStr));
  return `${year}.${month}.${day} ${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

/**
 * Date 객체를 "YYYY년 MM월" 형식으로 변환 (KST 기준)
 */
export function formatYearMonth(date: Date): string {
  const { year, month } = getKSTDateParts(date);
  return `${year}년 ${month}월`;
}

/**
 * 시간을 "HH:mm" 형식으로 변환 (KST 기준)
 */
export function formatTime(dateStr: string): string {
  const { hours, minutes } = getKSTDateParts(new Date(dateStr));
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

/**
 * 날짜를 "M월 D일 (요일)" 형식으로 변환 (KST 기준)
 */
export function formatDateWithDay(dateStr: string): string {
  const { month, day, dayOfWeek } = getKSTDateParts(new Date(dateStr));
  const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
  return `${month}월 ${day}일 (${dayNames[dayOfWeek]})`;
}

/**
 * 금액 입력값 포맷팅 (천단위 콤마 + 최대값 체크)
 */
export function formatAmountInput(
  value: string,
  maxAmount: number = AMOUNT_LIMITS.TRANSACTION_MAX
): { value: string; exceeded: boolean } {
  const numericValue = value.replace(/[^0-9]/g, '');
  if (!numericValue) return { value: '', exceeded: false };

  const num = Number(numericValue);
  if (num > maxAmount) {
    return { value: maxAmount.toLocaleString('ko-KR'), exceeded: true };
  }
  return { value: num.toLocaleString('ko-KR'), exceeded: false };
}

/**
 * 포맷된 금액 문자열을 숫자로 파싱
 */
export function parseFormattedAmount(formattedValue: string): number {
  return parseInt(formattedValue.replace(/,/g, ''), 10) || 0;
}

/**
 * 금액 표시용 포맷 (기호와 숫자 분리)
 */
export function formatCurrencyDisplay(amount: string): { sign: string; value: string } {
  const isNegative = amount.startsWith('-');
  const cleanAmount = amount.replace(/^[-+]/, '');
  return {
    sign: isNegative ? '-' : '+',
    value: cleanAmount,
  };
}
