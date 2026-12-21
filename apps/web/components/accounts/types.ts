export type AccountKind = 'CHECKING' | 'PARKING' | 'DEPOSIT' | 'INSTALLMENT' | 'OTHER';

export interface Account {
  id: string;
  name: string;
  institution: string | null;
  kind: AccountKind;
  isLiving: boolean;
  order: number;
  balance: number;
  confirmedAt: string | null;
  lastAdjustment: number | null;
  linkedGoals: { id: string; name: string }[];
}

export type AccountHistoryEntry =
  | { type: 'balance'; id: string; date: string; amount: number; adjustment: number | null; note: string | null }
  | { type: 'transfer'; id: string; date: string; amount: number; direction: 'in' | 'out'; counterpart: string; note: string | null }
  | { type: 'deposit'; id: string; date: string; amount: number; goalName: string };

/** 지금·이번 달 말·내역 기록만으로 본 Moneger 잔액 (GET /api/accounts의 cash) */
export interface CashOverview {
  cashNow: number;
  cashMonthEnd: number;
  recordedNow: number;
}

export const KIND_LABELS: Record<AccountKind, string> = {
  CHECKING: '입출금',
  PARKING: '파킹·CMA',
  DEPOSIT: '예금',
  INSTALLMENT: '적금',
  OTHER: '기타',
};

export const KIND_ORDER: AccountKind[] = ['CHECKING', 'PARKING', 'DEPOSIT', 'INSTALLMENT', 'OTHER'];

/** 마지막 확인이 이 일수보다 오래되면 '맞춰 보세요'를 띄운다 */
export const STALE_DAYS = 30;

export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  return Math.floor((now - new Date(iso).getTime()) / 86_400_000);
}

/** '오늘 확인' · '3일 전' · '2주 전' · '3개월 전' */
export function confirmedLabel(iso: string | null, now = Date.now()): string {
  const days = daysSince(iso, now);
  if (days === null) return '확인 기록 없음';
  if (days <= 0) return '오늘 확인';
  if (days < 7) return `${days}일 전 확인`;
  if (days < 30) return `${Math.floor(days / 7)}주 전 확인`;
  return `${Math.floor(days / 30)}개월 전 확인`;
}
