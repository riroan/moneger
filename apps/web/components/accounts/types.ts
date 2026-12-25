import { formatCurrency } from '@moneger/shared';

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
  linkedGoals: { id: string; name: string; currentAmount: number }[];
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

/** 잔액 갱신 칸에 미리 적어 둘 금액. 모으는 계좌에 0보다 작은 잔액은 저장할 수 없으니 비워 두고 은행 앱의 금액을 묻는다 */
export const knownBalance = ({ balance }: Account): string => (balance < 0 ? '' : String(balance));

export interface MovedAccount {
  name: string;
  before: number;
  after: number;
}

/** 저축 목표의 계좌를 바꿔 잔액이 달라진 계좌를 알림 한 줄로. 없으면 undefined */
export function movedAccountsText(moved: MovedAccount[] | undefined): string | undefined {
  if (!moved?.length) return undefined;
  return moved.map(({ name, before, after }) => `${name} 잔액 ${formatCurrency(before)} → ${formatCurrency(after)}`).join(', ');
}

/** 마지막 확인이 이 일수보다 오래되면 '맞춰 보세요'를 띄운다 */
export const STALE_DAYS = 30;

/** KST 달력 날짜 차이. 24시간으로 나누면 어제 저녁에 맞춘 것이 오늘 아침에도 '오늘'로 나온다 */
export function daysSince(iso: string | null, now = Date.now()): number | null {
  if (!iso) return null;
  const kstDay = (ms: number) => Math.floor((ms + 9 * 3_600_000) / 86_400_000);
  return kstDay(now) - kstDay(new Date(iso).getTime());
}

/** '오늘 확인' · '어제' · '3일 전' · '2주 전' · '3개월 전' */
export function confirmedLabel(iso: string | null, now = Date.now()): string {
  const days = daysSince(iso, now);
  if (days === null) return '확인 기록 없음';
  if (days <= 0) return '오늘 확인';
  if (days === 1) return '어제 확인';
  if (days < 7) return `${days}일 전 확인`;
  if (days < 30) return `${Math.floor(days / 7)}주 전 확인`;
  return `${Math.floor(days / 30)}개월 전 확인`;
}
