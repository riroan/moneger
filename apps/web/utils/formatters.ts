import { seoulTime } from '@moneger/shared';

/**
 * 숫자를 한국어 형식으로 포맷팅 (천 단위 콤마)
 */
export const formatNumber = (num: number): string => {
  return num.toLocaleString('ko-KR');
};

/**
 * 날짜를 "YYYY.M.D HH:mm" 형식으로 포맷팅
 */
export const formatDate = (dateStr: string): string => {
  const date = seoulTime(new Date(dateStr));
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${year}.${month}.${day} ${hours}:${minutes}`;
};

/**
 * 목록용 시각 'HH:mm'. 날짜만 고른 기록과 고정비는 시각이 없다 — 저장된 값은 그날의 정각(09:00·00:00)이라
 * 그대로 보이면 아침 9시에 쓴 것처럼 읽힌다. 지금 막 적은 기록은 밀리초까지 남아 정각과 겹치지 않는다.
 */
export const formatListTime = (dateStr: string): string =>
  new Date(dateStr).getTime() % 3_600_000 === 0 ? '' : formatDate(dateStr).split(' ')[1];

/** 목록용 날짜(시각 없이): 오늘·어제는 말로, 올해는 연도 없이 (좁은 화면에서 '2026.'이 자리만 차지했다) */
export const formatListDay = (dateStr: string, now: Date = new Date()): string => {
  const full = formatDateOnly(dateStr);
  const today = seoulTime(now);
  const [year, month, day] = full.split('.').map(Number);
  const daysAgo = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(year, month - 1, day).getTime()) / 86_400_000
  );
  if (daysAgo === 0) return '오늘';
  if (daysAgo === 1) return '어제';
  return year === today.getFullYear() ? `${month}.${day}` : full;
};

/** 앞으로 며칠: '오늘'·'내일'·'3일 후'. 지난 날은 음수라 부르는 쪽이 정한다 */
export const daysAhead = (dateStr: string, now: Date = new Date()): number => {
  const dayOf = (date: Date) => {
    const kst = seoulTime(date);
    return Date.UTC(kst.getFullYear(), kst.getMonth(), kst.getDate());
  };
  return Math.round((dayOf(new Date(dateStr)) - dayOf(now)) / 86_400_000);
};
export const aheadLabel = (days: number): string => (days <= 0 ? '오늘' : days === 1 ? '내일' : `${days}일 후`);

/** 목록용 날짜와 시각. 지난 해의 것은 날짜만 */
export const formatListDate = (dateStr: string, now: Date = new Date()): string => {
  const day = formatListDay(dateStr, now);
  return seoulTime(new Date(dateStr)).getFullYear() === seoulTime(now).getFullYear() || day === '어제' ? `${day} ${formatListTime(dateStr)}`.trimEnd() : day;
};

/**
 * 날짜를 "YYYY.M.D" 형식으로 포맷팅 (시각 제외)
 */
export const formatDateOnly = (dateStr: string): string => {
  const date = seoulTime(new Date(dateStr));
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
};

/**
 * 년월 형식으로 포맷팅
 */
export const formatYearMonth = (date: Date): string => {
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
};

/**
 * 통화 형식으로 포맷팅 (기호와 숫자 분리)
 * JSX.Element를 반환하므로 React 컴포넌트에서 사용
 */
export const formatCurrencyDisplay = (amount: string): {
  sign: string;
  currencySymbol: string;
  number: string;
} => {
  const hasSign = amount.startsWith('+') || amount.startsWith('-');
  const sign = hasSign ? amount.charAt(0) : '';
  const rest = hasSign ? amount.slice(1) : amount;

  const currencySymbol = rest.charAt(0);
  const number = rest.slice(1);

  return { sign, currencySymbol, number };
};
