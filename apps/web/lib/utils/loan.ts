const DAY_MS = 24 * 60 * 60 * 1000;

/** @db.Date 값('2027-01-31' 또는 ISO)을 'YYYY-MM-DD'로. */
export function dateOnly(value: string | Date): string {
  return (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);
}

/** 화면에 보이는 날짜 '2054.3.15'. 하이픈이 든 날짜는 좁은 화면에서 '2054-03-' 뒤로 줄이 끊긴다 */
export function dateText(value: string | Date): string {
  return dateOnly(value).split('-').map(Number).join('.');
}

/** 'YYYY-MM-DD'에서 몇 달 뒤 같은 날. 그 날이 없는 달이면 말일(1/31 → 2/28) */
export function monthsAfter(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** 대출 기간은 대부분 1년이나 2년 단위 — 달력을 돌리지 않고 고른다 */
export function termShortcuts(from: string) {
  return from ? [1, 2].map((years) => ({ label: `${years}년 뒤`, value: monthsAfter(from, years * 12) })) : [];
}

/**
 * 만기까지 남은 일수 (KST 오늘 기준). 0 = 오늘 만기, 음수 = 만기 경과.
 * 만기일은 날짜만 저장되므로 KST 날짜끼리 UTC 자정으로 비교하면 정확히 일수다.
 */
export function daysUntilMaturity(maturityDate: string | Date, now = new Date()): number {
  const todayKst = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return Math.round(
    (Date.parse(`${dateOnly(maturityDate)}T00:00:00Z`) - Date.parse(`${todayKst}T00:00:00Z`)) / DAY_MS
  );
}

/**
 * 남은 기간을 읽기 쉬운 말로. 100일 미만은 'D-n', 그 이상은 'n년 m개월'(1년 미만은 'm개월').
 * 'D-9948'처럼 큰 일수는 감이 오지 않아서.
 */
export function formatRemaining(days: number): string {
  if (days < 100) return `${days}일 남음`;
  const months = Math.floor(days / 30.4375);
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m}개월 남음`;
  return m === 0 ? `${y}년 남음` : `${y}년 ${m}개월 남음`;
}
