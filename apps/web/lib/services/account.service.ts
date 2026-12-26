import type { AccountKind, Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { formatCurrency } from '@moneger/shared';
import { ACCOUNT_LIMITS } from '@/lib/constants';
import { dateFromInput, getKSTDateParts, getMonthRangeKST, isValidDateInput } from '@/lib/date-utils';
import { Refusal } from '@/lib/refusal';
import { lockUser } from '@/lib/user-lock';
import { createOnce } from './create-once';

/**
 * 계좌 잔액 계산.
 *
 *   잔액(T) = T 이전 마지막 '확인한 잔액'(AccountBalance) + 그 뒤 T까지의 움직임
 *
 * 생활 계좌(isLiving, 사용자당 1개)의 움직임은 Moneger 기록 그대로다:
 *   수입 − 지출 − 저축하기(저축 목표 거래) ± 계좌 이체
 * 그래서 '잔액 맞추기'는 기준점을 다시 찍는 일이고, 그 뒤로는 내역 기록으로 실시간으로 움직인다.
 * 기준점이 절대값이라 맞춘 날 이전 날짜로 빠뜨린 내역을 나중에 넣어도(이미 통장에 반영된 돈) 잔액이 두 번 줄지 않는다.
 *
 * 생활 계좌가 없으면 처음부터 쌓은 수입−지출이 잔액이다(지운 생활 계좌에서 다른 계좌로 옮긴 돈만 뺀다).
 *
 * 보관 계좌(예금·적금·파킹)의 움직임: 계좌 이체 ± 이 계좌에 연결된 저축 목표의 저축하기.
 */

export const ACCOUNT_KINDS: AccountKind[] = ['CHECKING', 'PARKING', 'DEPOSIT', 'INSTALLMENT', 'OTHER'];

/** 자산 구성비에서 어느 칸으로 셀지 — 입출금·파킹은 현금, 예금·적금은 저축 */
export function accountBucket(kind: AccountKind): 'cash' | 'savings' | 'other' {
  if (kind === 'CHECKING' || kind === 'PARKING') return 'cash';
  if (kind === 'DEPOSIT' || kind === 'INSTALLMENT') return 'savings';
  return 'other';
}

type Range = { after: Date | null; upTo: Date };
/** 잠근 트랜잭션 안에서도 같은 셈을 쓴다 */
type Db = Prisma.TransactionClient;

function dateRange({ after, upTo }: Range): Prisma.DateTimeFilter {
  return after ? { gt: after, lte: upTo } : { lte: upTo };
}

/** Moneger 기록만으로 본 현금 흐름(수입 − 지출 − 저축하기). monthly-asset getCashAt과 같은 기준 */
export async function rawCashFlow(userId: string, range: Range): Promise<number> {
  const date = dateRange(range);
  const [income, expense, savings] = await Promise.all([
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date, type: 'INCOME' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date, type: 'EXPENSE', savingsGoalId: null },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, deletedAt: null, date, savingsGoalId: { not: null } },
      _sum: { amount: true },
    }),
  ]);
  return (income._sum.amount ?? 0) - (expense._sum.amount ?? 0) - (savings._sum.amount ?? 0);
}

/** 계좌로 들어온 이체 − 나간 이체 */
async function transferNet(accountId: string, range: Range, db: Db = prisma): Promise<number> {
  const date = dateRange(range);
  const [incoming, outgoing] = await Promise.all([
    db.accountTransfer.aggregate({
      where: { toAccountId: accountId, deletedAt: null, date },
      _sum: { amount: true },
    }),
    db.accountTransfer.aggregate({
      where: { fromAccountId: accountId, deletedAt: null, date },
      _sum: { amount: true },
    }),
  ]);
  return (incoming._sum.amount ?? 0) - (outgoing._sum.amount ?? 0);
}

/** 이 계좌에 연결된 저축 목표로 들어간 저축하기 합. goalIds를 주면 지금의 연결 대신 그 목표들로 센다 */
async function linkedGoalDeposits(accountId: string, range: Range, db: Db = prisma, goalIds?: string[]): Promise<number> {
  const result = await db.transaction.aggregate({
    where: {
      deletedAt: null,
      date: dateRange(range),
      // 목표를 지워도 넣은 돈은 계좌에 남아 있으므로 지운 목표의 저축하기도 센다
      savingsGoal: goalIds ? { id: { in: goalIds } } : { accountId },
    },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

function latestBalanceAt(accountId: string, at: Date, db: Db = prisma) {
  return db.accountBalance.findFirst({
    where: { accountId, date: { lte: at } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
  });
}

/**
 * 생활 계좌 잔액을 마지막으로 맞추기 전의 날짜인가. 맞춘 잔액에 이미 들어 있는 돈으로 보아 지금 잔액을 바꾸지 않는다.
 * 저장한 뒤 알림에만 쓴다.
 */
export async function isBeforeReconciled(userId: string, date: Date, now = new Date()): Promise<boolean> {
  try {
    const living = await getLivingAccount(userId);
    const anchor = living && (await latestBalanceAt(living.id, now));
    return !!anchor && date <= anchor.date;
  } catch {
    return false; // 저장은 이미 끝났다
  }
}

export function getLivingAccount(userId: string) {
  return prisma.account.findFirst({ where: { userId, isLiving: true, deletedAt: null } });
}

/**
 * 생활 계좌를 지운 뒤에도 남는 이체 몫(들어온 돈 − 나간 돈). 적금으로 옮긴 30만 원은 적금 잔액에 그대로 있으므로,
 * 생활 계좌를 지웠다고 현금에 되돌리면 총자산에 두 번 잡힌다. 받은 계좌까지 지웠으면 기록만으로 돌아간다.
 * includeActive — 지금 쓰는 생활 계좌도 지운 것으로 치고 센다(지우면 남을 금액을 미리 보여 줄 때).
 */
async function detachedTransferNet(userId: string, upTo: Date, { includeActive = false } = {}): Promise<number> {
  const living = { isLiving: true, ...(!includeActive && { deletedAt: { not: null } }) };
  const where = { userId, deletedAt: null, date: { lte: upTo } };
  const storage = { isLiving: false, deletedAt: null };
  const [incoming, outgoing] = await Promise.all([
    prisma.accountTransfer.aggregate({
      where: { ...where, toAccount: living, fromAccount: storage },
      _sum: { amount: true },
    }),
    prisma.accountTransfer.aggregate({
      where: { ...where, fromAccount: living, toAccount: storage },
      _sum: { amount: true },
    }),
  ]);
  return (incoming._sum.amount ?? 0) - (outgoing._sum.amount ?? 0);
}

/**
 * Moneger 기록으로 쌓은 현금(rawCashFlow 처음~T)에 더하면 생활 계좌 잔액이 되는 값.
 * DailyBalance처럼 기록만으로 계산한 잔액을 쓰는 곳은 여기에 이 값을 더하면 된다.
 */
export async function getLivingOffsetAt(userId: string, at: Date): Promise<number> {
  const living = await getLivingAccount(userId);
  if (!living) return detachedTransferNet(userId, at);
  const anchor = await latestBalanceAt(living.id, at);
  if (!anchor) {
    // 이 계좌를 등록하기 전 — 그때 쓰던(지금은 지운) 생활 계좌에서 옮긴 돈도 빠져 있어야 지난달 총자산이 맞다
    const [own, detached] = await Promise.all([
      transferNet(living.id, { after: null, upTo: at }),
      detachedTransferNet(userId, at),
    ]);
    return own + detached;
  }
  const [rawAtAnchor, transfersSince] = await Promise.all([
    rawCashFlow(userId, { after: null, upTo: anchor.date }),
    transferNet(living.id, { after: anchor.date, upTo: at }),
  ]);
  return anchor.amount - rawAtAnchor + transfersSince;
}

/** 생활 계좌(= Moneger 잔액)의 T 시점 잔액 */
export async function getCashBalanceAt(userId: string, at: Date): Promise<number> {
  const [raw, offset] = await Promise.all([
    rawCashFlow(userId, { after: null, upTo: at }),
    getLivingOffsetAt(userId, at),
  ]);
  return raw + offset;
}

/** 보관 계좌의 T 시점 잔액. 처음 확인한 잔액보다 앞이면 아직 없던 계좌라 null */
export async function getStorageBalanceAt(accountId: string, at: Date, db: Db = prisma, goalIds?: string[]): Promise<number | null> {
  const anchor = await latestBalanceAt(accountId, at, db);
  if (!anchor) return null;
  const range = { after: anchor.date, upTo: at };
  const [transfers, deposits] = await Promise.all([
    transferNet(accountId, range, db),
    linkedGoalDeposits(accountId, range, db, goalIds),
  ]);
  return anchor.amount + transfers + deposits;
}

/**
 * 자산 집계용: T 시점 보관 계좌 잔액을 구성비 칸별로 합한다.
 * linkedGoals — 이 계좌들에 연결돼 계좌 잔액으로 세는 저축 목표 → 계좌(저축 합계에서 빼야 이중계상이 안 된다).
 * linkedThen — 저장해 둔 달을 그때의 연결로 다시 셀 때, 그때의 목표 → 계좌. 없으면 지금의 연결로 센다.
 */
export async function getStorageTotalsAt(userId: string, at: Date, linkedThen?: Map<string, string>) {
  const accounts = await prisma.account.findMany({
    where: { userId, isLiving: false, deletedAt: null },
    // 지운 목표에 넣었던 돈도 이 계좌에 남아 있다
    select: { id: true, kind: true, savingsGoals: { select: { id: true } } },
  });
  const totals = { cash: 0, savings: 0, other: 0 };
  const linkedGoals = new Map<string, string>();
  const goalsThen = (accountId: string) => linkedThen && [...linkedThen].filter(([, id]) => id === accountId).map(([goalId]) => goalId);
  const balances = await Promise.all(accounts.map((a) => getStorageBalanceAt(a.id, at, prisma, goalsThen(a.id))));
  accounts.forEach((account, i) => {
    const balance = balances[i];
    if (balance === null) return; // 그때는 없던 계좌 — 연결 목표도 목표 금액으로 센다
    totals[accountBucket(account.kind)] += balance;
    account.savingsGoals.forEach((g) => linkedGoals.set(g.id, account.id));
  });
  return { ...totals, linkedGoals };
}

/**
 * 기간 동안 계좌에서 기록으로 설명되지 않게 달라진 돈 — 잔액 맞추기 차이와 새로 등록하거나 지운 계좌.
 * 맞출 때 적어 둔 차이를 더하지 않고 '바뀐 잔액 − 기록된 움직임'으로 잰다. 맞춘 뒤에 빠뜨린 내역을 적으면 맞춤이 그만큼 줄어야
 * 하는데, 적어 둔 차이는 그대로라 같은 금액이 자산 변화 원인의 '기타'로 나왔다. 계좌 사이의 이체는 서로 지워진다.
 * linkedBefore·linkedNow — 저장해 둔 달이면 그때의 목표 → 계좌. 없으면 지금의 연결로 센다.
 */
export async function getAccountAdjustmentTotal(userId: string, startDate: Date, endDate: Date, linkedBefore?: Map<string, string>, linkedNow?: Map<string, string>): Promise<number> {
  if (!(await prisma.account.findFirst({ where: { userId }, select: { id: true } }))) return 0;
  const before = new Date(startDate.getTime() - 1);
  const [cash, cashBefore, storage, storageBefore, flow, deposits] = await Promise.all([
    getCashBalanceAt(userId, endDate),
    getCashBalanceAt(userId, before),
    getStorageTotalsAt(userId, endDate, linkedNow),
    getStorageTotalsAt(userId, before, linkedBefore),
    rawCashFlow(userId, { after: before, upTo: endDate }),
    // 연결된 목표의 저축하기는 생활 계좌에서 보관 계좌로 옮긴 돈이다. 계좌를 등록하기 전 달의 것은 아직 목표 금액으로 센다
    prisma.transaction.aggregate({
      where: {
        userId,
        deletedAt: null,
        date: { gte: startDate, lte: endDate },
        savingsGoal: linkedNow
          ? { id: { in: [...linkedNow.keys()] } }
          : { account: { isLiving: false, deletedAt: null, balances: { some: { date: { lte: endDate } } } } },
      },
      _sum: { amount: true },
    }),
  ]);
  const total = ({ cash, savings, other }: { cash: number; savings: number; other: number }) => cash + savings + other;
  return Math.round(cash - cashBefore + total(storage) - total(storageBefore) - flow - (deposits._sum.amount ?? 0));
}

// ─── 목록·쓰기 ────────────────────────────────────────────────────────────────

export interface AccountView {
  id: string;
  name: string;
  institution: string | null;
  kind: AccountKind;
  isLiving: boolean;
  order: number;
  balance: number;
  /** 마지막으로 실제 잔액을 확인(입력)한 때. 생활 계좌에서 없으면 아직 맞춘 적 없음 */
  confirmedAt: string | null;
  /** 생활 계좌: 마지막 맞추기 때의 차이(실제 − Moneger 계산) */
  lastAdjustment: number | null;
  linkedGoals: { id: string; name: string; currentAmount: number }[];
}

export async function listAccounts(userId: string, now = new Date()): Promise<AccountView[]> {
  const accounts = await prisma.account.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ isLiving: 'desc' }, { order: 'asc' }, { createdAt: 'asc' }],
    include: {
      savingsGoals: { where: { deletedAt: null }, select: { id: true, name: true, currentAmount: true } },
      balances: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 1 },
    },
  });
  return Promise.all(
    accounts.map(async (a) => {
      const last = a.balances[0] ?? null;
      const balance = a.isLiving ? await getCashBalanceAt(userId, now) : ((await getStorageBalanceAt(a.id, now)) ?? 0);
      return {
        id: a.id,
        name: a.name,
        institution: a.institution,
        kind: a.kind,
        isLiving: a.isLiving,
        order: a.order,
        balance: Math.round(balance),
        confirmedAt: last ? last.date.toISOString() : null,
        lastAdjustment:
          a.isLiving && last && last.computedAmount !== null ? Math.round(last.amount - last.computedAmount) : null,
        linkedGoals: a.savingsGoals,
      };
    })
  );
}

/**
 * 계좌 화면 머리 정보.
 *   cashNow       지금 생활 계좌(= Moneger) 잔액 — 통장과 맞춰 볼 값
 *   cashMonthEnd  이번 달 말 잔액 — 홈 '잔액' 카드 값. 이번 달 남은 날짜로 넣은 예정 내역이 있으면 cashNow와 다르다
 *   recordedNow   생활 계좌가 없을 때의 잔액(내역 기록 ± 다른 계좌로 옮긴 돈) — 생활 계좌를 처음 등록하거나 지울 때 바뀌는 폭을 보여 주는 데 쓴다
 */
export async function getCashOverview(userId: string, now = new Date()) {
  const { year, month } = getKSTDateParts(now);
  const { endDate } = getMonthRangeKST(year, month);
  const [cashNow, cashMonthEnd, recorded, detached] = await Promise.all([
    getCashBalanceAt(userId, now),
    getCashBalanceAt(userId, endDate),
    rawCashFlow(userId, { after: null, upTo: now }),
    detachedTransferNet(userId, now, { includeActive: true }),
  ]);
  return {
    cashNow: Math.round(cashNow),
    cashMonthEnd: Math.round(cashMonthEnd),
    recordedNow: Math.round(recorded + detached),
  };
}

export class AccountError extends Refusal {}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

/** of — 여러 계좌를 한 번에 적을 때 어느 계좌의 금액인지 */
function validAmount(value: unknown, { allowNegative = false, of = '' } = {}): number {
  // Number('')·Number(null)은 0이라 빈 값이 0원으로 저장되던 것을 막는다
  if (typeof value === 'string' && value.trim() === '') throw new AccountError(`${of}금액을 확인해주세요`);
  if (typeof value !== 'number' && typeof value !== 'string') throw new AccountError(`${of}금액을 확인해주세요`);
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) throw new AccountError(`${of}금액을 확인해주세요`);
  if (!allowNegative && n < 0) throw new AccountError(`${of}금액은 0 이상이어야 합니다`);
  if (Math.abs(n) > ACCOUNT_LIMITS.MAX_AMOUNT) throw new AccountError(`${of}금액이 너무 큽니다`);
  return Math.round(n);
}

export interface AccountInput {
  name?: unknown;
  institution?: unknown;
  kind?: unknown;
  isLiving?: unknown;
  balance?: unknown;
}

/**
 * 계좌 추가. balance는 지금 실제 잔액(필수) — 첫 '확인한 잔액'으로 남는다.
 * 생활 계좌로 추가하면 그 금액으로 Moneger 잔액을 맞춘다(첫 맞추기).
 */
export async function createAccount(userId: string, input: AccountInput, now = new Date(), onceId?: string) {
  return createOnce(
    onceId,
    (id) => addAccount(userId, input, now, id),
    (id) => prisma.account.findFirst({ where: { id, userId, deletedAt: null } })
  );
}

async function addAccount(userId: string, input: AccountInput, now: Date, id?: string) {
  const name = cleanText(input.name, ACCOUNT_LIMITS.NAME_MAX);
  if (!name) throw new AccountError('계좌 이름을 입력해주세요');
  const kind = ACCOUNT_KINDS.includes(input.kind as AccountKind) ? (input.kind as AccountKind) : null;
  if (!kind) throw new AccountError('계좌 종류를 골라주세요');
  const isLiving = input.isLiving === true;
  const amount = validAmount(input.balance, { allowNegative: isLiving });

  const computedAmount = isLiving ? Math.round(await getCashBalanceAt(userId, now)) : null;
  return prisma.$transaction(async (db) => {
    // 두 기기에서 동시에 등록하면 둘 다 '아직 없음'을 보고 생활 계좌가 둘이 된다 — 사용자 행을 잠가 한 줄로 세운다
    await lockUser(db, userId);
    const count = await db.account.count({ where: { userId, deletedAt: null } });
    if (count >= ACCOUNT_LIMITS.MAX_COUNT) throw new AccountError(`계좌는 ${ACCOUNT_LIMITS.MAX_COUNT}개까지 등록할 수 있습니다`);
    const living = isLiving ? await db.account.findFirst({ where: { userId, isLiving: true, deletedAt: null } }) : null;
    // 같은 번호면 같은 저장이 두 번 온 것 — 기본 키에 걸려 createOnce가 먼저 적힌 것을 돌려준다
    if (living && living.id !== id) throw new AccountError('생활 계좌는 하나만 둘 수 있습니다');
    return db.account.create({
      data: {
        id,
        userId,
        name,
        institution: cleanText(input.institution, ACCOUNT_LIMITS.INSTITUTION_MAX),
        kind,
        isLiving,
        order: count,
        balances: { create: { userId, date: now, amount, computedAmount } },
      },
    });
  });
}

async function ownedAccount(userId: string, accountId: string) {
  const account = await prisma.account.findFirst({ where: { id: accountId, userId, deletedAt: null } });
  if (!account) throw new AccountError('계좌를 찾을 수 없습니다');
  return account;
}

export async function updateAccount(userId: string, accountId: string, input: AccountInput) {
  const account = await ownedAccount(userId, accountId);
  const data: Prisma.AccountUpdateInput = {};
  if (input.name !== undefined) {
    const name = cleanText(input.name, ACCOUNT_LIMITS.NAME_MAX);
    if (!name) throw new AccountError('계좌 이름을 입력해주세요');
    data.name = name;
  }
  if (input.institution !== undefined) data.institution = cleanText(input.institution, ACCOUNT_LIMITS.INSTITUTION_MAX);
  if (input.kind !== undefined) {
    if (!ACCOUNT_KINDS.includes(input.kind as AccountKind)) throw new AccountError('계좌 종류를 골라주세요');
    data.kind = input.kind as AccountKind;
  }
  return prisma.account.update({ where: { id: account.id }, data });
}

/** 삭제(보관 처리). 연결된 저축 목표는 연결만 풀린다. 생활 계좌를 지우면 잔액은 다시 기록만으로 계산된다 */
export async function deleteAccount(userId: string, accountId: string, now = new Date()) {
  const account = await ownedAccount(userId, accountId);
  await prisma.$transaction([
    prisma.savingsGoal.updateMany({ where: { accountId: account.id }, data: { accountId: null } }),
    prisma.account.update({ where: { id: account.id }, data: { deletedAt: now } }),
  ]);
  return account;
}

/** 확인한 잔액 한 줄. 그때 Moneger가 계산하던 금액도 같이 남겨 차이(보정액)를 알 수 있게 한다. 생활 계좌면 '잔액 맞추기'다 */
async function balanceRow(userId: string, accountId: string, input: { amount?: unknown; note?: unknown }, now: Date) {
  const account = await ownedAccount(userId, accountId);
  const amount = validAmount(input.amount, { allowNegative: account.isLiving, of: `${account.name} ` });
  const computed = account.isLiving
    ? await getCashBalanceAt(userId, now)
    : ((await getStorageBalanceAt(account.id, now)) ?? 0);
  return {
    userId,
    accountId: account.id,
    date: now,
    amount,
    computedAmount: Math.round(computed),
    note: cleanText(input.note, ACCOUNT_LIMITS.NOTE_MAX),
  };
}

export async function recordBalance(
  userId: string,
  accountId: string,
  input: { amount?: unknown; note?: unknown },
  now = new Date()
) {
  const data = await balanceRow(userId, accountId, input, now);
  const row = await prisma.accountBalance.create({ data });
  return { ...row, adjustment: data.amount - data.computedAmount };
}

/** 여러 계좌의 잔액을 한 번에. 하나라도 틀리면 아무것도 적지 않는다 */
export async function recordBalances(userId: string, input: unknown, now = new Date()) {
  const items: { accountId?: unknown; amount?: unknown }[] = Array.isArray(input) ? input : [];
  const ids = items.map((item) => item?.accountId).filter((id) => typeof id === 'string');
  if (ids.length === 0 || ids.length !== items.length || ids.length > ACCOUNT_LIMITS.MAX_COUNT || new Set(ids).size !== ids.length) {
    throw new AccountError('계좌를 다시 골라주세요');
  }
  const data = await Promise.all(items.map(({ amount }, i) => balanceRow(userId, ids[i], { amount }, now)));
  await prisma.accountBalance.createMany({ data });
  return { count: data.length };
}

export interface TransferInput {
  fromAccountId?: unknown;
  toAccountId?: unknown;
  amount?: unknown;
  date?: unknown;
  note?: unknown;
}

/** `onceId`: 앱이 붙인 번호. 잔액을 따지기 전에 찾는다 — 이미 보낸 이체를 다시 물으면 '잔액보다 많이'로 막혔을 것이다 */
export async function createTransfer(userId: string, input: TransferInput, onceId?: string, now = new Date()) {
  return createOnce(
    onceId,
    (id) => recordTransfer(userId, input, now, id),
    (id) => prisma.accountTransfer.findFirst({ where: { id, userId, deletedAt: null } })
  );
}

/**
 * `from`에 돈이 들고 나면 잔액이 달라지는 때 가운데 바닥일 수 있는 때 — 그날과, 그 뒤에 돈이 나간 날, 지금. 다시 확인한 잔액이 있으면 거기까지다.
 * goalId는 이 계좌에 연결하려는 목표 — 그 목표에서 꺼낸 날도 본다.
 * 그날과 지금만 보면, 11월에 옮긴 돈을 12월 저축이 메워 11월의 마이너스를 놓친다.
 */
async function lowPoints(tx: Db, accountId: string, from: Date, now: Date, goalId?: string): Promise<Date[]> {
  const confirmed = await confirmedAfter(tx, accountId, from, now);
  const date = confirmed ? { gt: from, lt: confirmed } : { gt: from, lte: now };
  const [sent, taken] = await Promise.all([
    tx.accountTransfer.findMany({ where: { fromAccountId: accountId, deletedAt: null, date }, select: { date: true } }),
    tx.transaction.findMany({
      where: { OR: [{ savingsGoal: { accountId } }, ...(goalId ? [{ savingsGoalId: goalId }] : [])], amount: { lt: 0 }, deletedAt: null, date },
      select: { date: true },
    }),
  ]);
  return [from, ...[...sent, ...taken].map((row) => row.date), ...(confirmed ? [] : [now])];
}

/** `from` 뒤에 처음으로 잔액을 다시 확인한 때 */
async function confirmedAfter(tx: Db, accountId: string, from: Date, now: Date): Promise<Date | null> {
  const { _min } = await tx.accountBalance.aggregate({ where: { accountId, date: { gt: from, lte: now } }, _min: { date: true } });
  return _min.date;
}

/** 그날부터 가장 적을 때의 잔액. 처음 확인하기 전 날짜면 견줄 잔액이 없어 Infinity다 — 그 돈은 나중에 확인한 잔액에 이미 들어 있다 */
async function lowestBalanceSince(tx: Db, accountId: string, from: Date, now: Date): Promise<number> {
  const dates = await lowPoints(tx, accountId, from, now);
  const balances = await Promise.all(dates.map((at) => getStorageBalanceAt(accountId, at, tx)));
  return Math.min(...balances.map((balance) => balance ?? Infinity));
}

/** 보관 계좌에 그만한 돈이 있는가. 모자라면 얼마 있는지와 함께 던진다. 잠근 뒤에(tx) 봐야 동시에 온 둘이 같은 돈을 두 번 옮기지 않는다 */
async function assertAccountHolds(tx: Db, account: { id: string; name: string }, amount: number, date: Date, now: Date, verb: '보낼' | '꺼낼') {
  const available = await lowestBalanceSince(tx, account.id, date, now);
  if (amount > available) {
    throw new AccountError(`${account.name} 잔액(${formatCurrency(Math.round(available))})보다 많이 ${verb} 수 없습니다. 이자가 붙었으면 잔액을 먼저 갱신해주세요`);
  }
}

/** 저축 목표에서 꺼내면 연결한 계좌에서도 빠진다. 계좌에 그만한 돈이 없으면 마이너스 잔액이 된다 */
export async function assertGoalAccountHolds(tx: Db, userId: string, goal: { accountId: string | null }, amount: number, date: Date, now = new Date()) {
  const account = goal.accountId && (await tx.account.findFirst({ where: { id: goal.accountId, userId, deletedAt: null } }));
  if (account) await assertAccountHolds(tx, account, amount, date, now, '꺼낼');
}

/**
 * 저축 내역을 고치거나 지우거나 되살리면(change) 연결한 보관 계좌의 잔액도 바뀐다. 이미 다른 데로 옮긴 돈을 지우거나
 * 꺼낸 돈을 늘려 마이너스가 되면 던져서 통째로 되돌린다. dates는 바뀌는 내역의 날짜(전·후).
 */
export async function keepGoalAccountPositive<T>(tx: Db, userId: string, goalId: string | null, dates: Date[], change: () => Promise<T>, now = new Date()): Promise<T> {
  const goal = goalId && (await tx.savingsGoal.findFirst({
    where: { id: goalId, account: { userId, isLiving: false, deletedAt: null } },
    select: { account: { select: { id: true, name: true } } },
  }));
  if (!goal || !goal.account) return change();
  const { id, name } = goal.account;
  // 그 뒤에 잔액을 다시 확인했으면 그 사이에 모자라는 돈은 이자처럼 적지 않은 돈이고, 확인한 잔액은 바뀌지 않는다. 그런 날은 보지 않는다 —
  // 다 막으면 이체도 지울 수 없고 잔액을 다시 갱신해도 풀리지 않아, 잘못 적은 저축을 고칠 길이 없었다
  const points = (await Promise.all(dates.map(async (date) => ((await confirmedAfter(tx, id, date, now)) ? [] : lowPoints(tx, id, date, now))))).flat();
  const balances = () => Promise.all(points.map((at) => getStorageBalanceAt(id, at, tx)));
  const before = await balances();
  const result = await change();
  const after = await balances();
  if (after.some((balance, i) => balance !== null && Math.round(balance) < 0 && balance < (before[i] ?? 0))) {
    throw new AccountError(`이렇게 바꾸면 ${name} 잔액이 모자랍니다. 이미 옮긴 돈이면 그 이체부터 삭제하고, 이자가 붙었으면 잔액을 먼저 갱신해주세요`);
  }
  return result;
}

async function recordTransfer(userId: string, input: TransferInput, now: Date, id?: string) {
  if (typeof input.fromAccountId !== 'string' || typeof input.toAccountId !== 'string') {
    throw new AccountError('보내는 계좌와 받는 계좌를 골라주세요');
  }
  if (input.fromAccountId === input.toAccountId) throw new AccountError('서로 다른 계좌를 골라주세요');
  const amount = validAmount(input.amount);
  if (amount <= 0) throw new AccountError('0보다 큰 금액을 입력해주세요');
  const [from, to] = await Promise.all([
    ownedAccount(userId, input.fromAccountId),
    ownedAccount(userId, input.toAccountId),
  ]);
  let date = now;
  if (typeof input.date === 'string' && input.date) {
    if (!isValidDateInput(input.date)) throw new AccountError('날짜를 확인해주세요');
    const parsed = dateFromInput(input.date, now);
    if (parsed > now) throw new AccountError('미래 날짜로는 이체를 기록할 수 없습니다');
    date = parsed;
  }
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    // 보관 계좌는 마이너스가 될 수 없다(생활 계좌는 기록이 늦어 잠깐 음수일 수 있어 막지 않는다)
    if (!from.isLiving) await assertAccountHolds(tx, from, amount, date, now, '보낼');
    return tx.accountTransfer.create({
      data: {
        ...(id && { id }),
        userId,
        fromAccountId: from.id,
        toAccountId: to.id,
        amount,
        date,
        note: cleanText(input.note, ACCOUNT_LIMITS.NOTE_MAX),
      },
    });
  });
}

/**
 * 이체를 지우면 이 계좌 잔액이 다시 계산되는가.
 * 이체 뒤에 잔액을 확인한 계좌는 그 금액이 기준이라 그대로다. 합계에 들지 않는 지운 계좌는 null.
 */
async function movesWithTransfer(userId: string, accountId: string, transfer: { date: Date; createdAt: Date }, now: Date) {
  const account = await prisma.account.findFirst({ where: { id: accountId, userId } });
  if (!account) return null;
  if (account.deletedAt) {
    if (!account.isLiving) return null;
    // 지운 생활 계좌의 이체는 현금에서 빠져 있다(detachedTransferNet). 새 생활 계좌의 잔액을 확인한 뒤로는 그 금액이 기준이라 그대로다
    const living = await getLivingAccount(userId);
    const confirmed = living && (await latestBalanceAt(living.id, now));
    if (!living || !confirmed) return { name: account.name, moves: true, confirmedSince: false };
    return { name: living.name, moves: false, confirmedSince: confirmed.createdAt > transfer.createdAt };
  }
  const anchor = await latestBalanceAt(account.id, now);
  return {
    name: account.name,
    moves: !anchor || transfer.date > anchor.date,
    // 이체를 적은 뒤에 확인한 잔액인가. 확인한 뒤에 지난 날짜로 적은 이체는 지우면 적기 전으로 돌아갈 뿐이다
    confirmedSince: anchor !== null && anchor.createdAt > transfer.createdAt,
  };
}

export async function deleteTransfer(userId: string, transferId: string, now = new Date()) {
  const transfer = await prisma.accountTransfer.findFirst({ where: { id: transferId, userId, deletedAt: null } });
  if (!transfer) throw new AccountError('이체 기록을 찾을 수 없습니다');
  // 한쪽만 다시 계산되면 옮긴 금액만큼 총자산이 늘거나 준다
  const [from, received] = await Promise.all([
    movesWithTransfer(userId, transfer.fromAccountId, transfer, now),
    movesWithTransfer(userId, transfer.toAccountId, transfer, now),
  ]);
  if (from && received && from.moves !== received.moves) {
    const [fixed, moving] = from.moves ? [received, from] : [from, received];
    if (fixed.confirmedSince) {
      throw new AccountError(
        `이체한 뒤에 ${fixed.name} 잔액을 직접 확인해서 삭제할 수 없습니다. ${moving.name} 잔액이 실제와 다르면 잔액을 갱신해주세요`
      );
    }
  }
  // 받은 계좌에서 그 돈을 이미 다시 옮겼으면 지울 때 보관 계좌가 마이너스가 된다(createTransfer와 같은 규칙).
  // 지운 계좌도 본다 — 만기로 돌려받고 지운 적금의 첫 이체만 지우면 돌려받은 돈이 두 번 잡힌다
  const to = await prisma.account.findFirst({ where: { id: transfer.toAccountId, isLiving: false } });
  const anchor = to && (await latestBalanceAt(to.id, now));
  if (to && anchor && transfer.date > anchor.date && (await lowestBalanceSince(prisma, to.id, transfer.date, now)) < transfer.amount) {
    throw new AccountError(`${to.name}에서 이미 옮긴 돈이라 삭제할 수 없습니다. 그 뒤의 이체부터 삭제해주세요`);
  }
  return prisma.accountTransfer.update({ where: { id: transfer.id }, data: { deletedAt: now } });
}

export type AccountHistoryEntry =
  | { type: 'balance'; id: string; date: string; amount: number; adjustment: number | null; note: string | null }
  | { type: 'transfer'; id: string; date: string; amount: number; direction: 'in' | 'out'; counterpart: string; note: string | null }
  | { type: 'deposit'; id: string; date: string; amount: number; goalName: string };

/** 계좌 기록(확인한 잔액·이체) 최근순 */
export async function getAccountHistory(userId: string, accountId: string, limit = 200): Promise<AccountHistoryEntry[]> {
  const account = await ownedAccount(userId, accountId);
  const [balances, transfers, deposits] = await Promise.all([
    prisma.accountBalance.findMany({
      where: { accountId: account.id },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    }),
    prisma.accountTransfer.findMany({
      where: { deletedAt: null, OR: [{ fromAccountId: account.id }, { toAccountId: account.id }] },
      orderBy: { date: 'desc' },
      take: limit,
      include: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } },
    }),
    // 연결된 저축 목표로 들어간 저축하기 — 보관 계좌 잔액을 움직이므로 기록에도 보여 준다
    account.isLiving
      ? Promise.resolve([])
      : prisma.transaction.findMany({
          where: { deletedAt: null, savingsGoal: { accountId: account.id } },
          orderBy: { date: 'desc' },
          take: limit,
          select: { id: true, amount: true, date: true, savingsGoal: { select: { name: true } } },
        }),
  ]);
  const entries: AccountHistoryEntry[] = [
    ...balances.map((b) => ({
      type: 'balance' as const,
      id: b.id,
      date: b.date.toISOString(),
      amount: b.amount,
      adjustment: b.computedAmount === null ? null : Math.round(b.amount - b.computedAmount),
      note: b.note,
    })),
    ...transfers.map((t) => {
      const out = t.fromAccountId === account.id;
      return {
        type: 'transfer' as const,
        id: t.id,
        date: t.date.toISOString(),
        amount: t.amount,
        direction: out ? ('out' as const) : ('in' as const),
        counterpart: out ? t.toAccount.name : t.fromAccount.name,
        note: t.note,
      };
    }),
    ...deposits.map((d) => ({
      type: 'deposit' as const,
      id: d.id,
      date: d.date.toISOString(),
      amount: d.amount,
      goalName: d.savingsGoal?.name ?? '저축 목표',
    })),
  ];
  return entries.sort((a, b) => b.date.localeCompare(a.date)).slice(0, limit);
}

/** 저축 목표를 연결할 수 있는 계좌인지 */
export async function assertGoalAccount(userId: string, accountId: string) {
  const account = await ownedAccount(userId, accountId);
  if (account.isLiving) throw new AccountError('생활 계좌에는 연결할 수 없습니다 — 예금·적금 같은 보관 계좌를 골라주세요');
}

/** 연결이 바뀌어 잔액이 달라진 계좌 */
export interface MovedAccount {
  name: string;
  before: number;
  after: number;
}

/**
 * 목표의 계좌를 바꾸면(save) 두 계좌의 잔액이 얼마에서 얼마가 되는지. 마지막으로 잔액을 확인한 뒤의 저축하기가 이 계좌의 돈이 되거나
 * 계좌에서 빠지는데, 말해 주지 않으면 연결만 했는데 잔액이 저절로 바뀐 것으로 보인다. 그 돈을 이미 다른 데로 옮겨 어느 날이든 마이너스가 되면 막는다.
 */
export async function trackLinkedBalances<T>(
  userId: string,
  goal: { id: string; accountId: string | null },
  accountId: string | null,
  save: () => Promise<T>,
  now = new Date()
) {
  const accounts = goal.accountId === accountId ? [] : await prisma.account.findMany({
    where: { userId, deletedAt: null, isLiving: false, id: { in: [goal.accountId, accountId].filter((id) => id !== null) } },
    select: { id: true, name: true, savingsGoals: { select: { id: true } } },
  });
  const changes = await Promise.all(accounts.map(async ({ id, name, savingsGoals }) => {
    const anchor = await latestBalanceAt(id, now);
    if (!anchor) return { name, before: 0, after: 0, isShort: false };
    const others = savingsGoals.map((linked) => linked.id).filter((goalId) => goalId !== goal.id);
    const goalsAfter = id === accountId ? [...others, goal.id] : others;
    const points = await lowPoints(prisma, id, anchor.date, now, goal.id);
    const balances = await Promise.all(points.map(async (at) => {
      const [before, after] = await Promise.all([getStorageBalanceAt(id, at), getStorageBalanceAt(id, at, prisma, goalsAfter)]);
      return { before: Math.round(before ?? 0), after: Math.round(after ?? 0) };
    }));
    // 마지막은 지금이다
    return { name, ...balances[balances.length - 1], isShort: balances.some(({ before, after }) => after < 0 && after < before) };
  }));
  const short = changes.find(({ isShort }) => isShort);
  if (short) throw new AccountError(`연결을 바꾸면 ${short.name} 잔액이 모자랍니다. 잔액을 먼저 갱신해주세요`);
  const movedAccounts: MovedAccount[] = changes.filter(({ before, after }) => before !== after).map(({ name, before, after }) => ({ name, before, after }));
  const result = await save();
  return { result, movedAccounts };
}

/** 저축 목표를 보관 계좌에 연결(또는 accountId=null로 해제) */
export async function linkGoalToAccount(userId: string, goalId: string, accountId: string | null) {
  const goal = await prisma.savingsGoal.findFirst({ where: { id: goalId, userId, deletedAt: null } });
  if (!goal) throw new AccountError('저축 목표를 찾을 수 없습니다');
  if (accountId !== null) {
    await assertGoalAccount(userId, accountId);
    if (await prisma.brokerageAccount.count({ where: { savingsGoalId: goal.id, connection: { deletedAt: null } } })) {
      throw new AccountError('증권 계좌에 연결한 목표입니다. 저축 화면의 목표 수정에서 바꿔주세요');
    }
  }
  const { result, movedAccounts } = await trackLinkedBalances(userId, goal, accountId, () =>
    prisma.savingsGoal.update({ where: { id: goal.id }, data: { accountId } })
  );
  return { ...result, movedAccounts };
}
