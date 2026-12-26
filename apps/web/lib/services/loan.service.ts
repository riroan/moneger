import { prisma } from '@/lib/prisma';
import { InputError } from '@/lib/input-error';
import { AMOUNT_LIMITS, LOAN_LIMITS } from '@/lib/constants';

export const LOAN_NAME_MAX_LEN = 30;
export const LOAN_NOTE_MAX_LEN = 100;
export const LOAN_RATE_MAX = 100;

// 'YYYY-MM-DD' → @db.Date용 UTC 자정. 형식이 틀리거나 없는 날짜(2026-02-30)는 거부한다.
export function parseDateOnly(value: unknown, field: string): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new InputError(`${field} must be YYYY-MM-DD`);
  }
  const d = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new InputError(`${field} must be a valid date`);
  }
  // 연도를 치다 만 값('0202-12-23')
  if (d.getUTCFullYear() < 1950 || d.getUTCFullYear() > 2150) throw new InputError('날짜의 연도를 확인해주세요');
  return d;
}

function assertRate(rate: number) {
  if (!Number.isFinite(rate) || rate < 0 || rate > LOAN_RATE_MAX) {
    throw new InputError(`금리는 0~${LOAN_RATE_MAX}% 사이로 입력해주세요`);
  }
}

function assertBalance(balance: number) {
  if (!Number.isFinite(balance) || balance < 0 || balance > AMOUNT_LIMITS.TRANSACTION_MAX * 1000) throw new InputError('balance must be non-negative');
}

export interface LoanInput {
  name: string;
  balance: number;
  interestRate: number;
  startDate: string;
  maturityDate: string;
  note?: string | null;
}

export async function listLoans(userId: string) {
  return prisma.loan.findMany({
    where: { userId, deletedAt: null },
    orderBy: [{ maturityDate: 'asc' }, { createdAt: 'asc' }],
    include: { extensions: { orderBy: { createdAt: 'desc' } } },
  });
}

export const findLoan = (userId: string, id: string) => prisma.loan.findFirst({ where: { id, userId, deletedAt: null } });

export async function createLoan(userId: string, data: LoanInput, id?: string) {
  const name = data.name.trim();
  if (!name) throw new InputError('name is required');
  if (name.length > LOAN_NAME_MAX_LEN) throw new InputError(`name must be ${LOAN_NAME_MAX_LEN} chars or fewer`);
  if (data.note && data.note.length > LOAN_NOTE_MAX_LEN) {
    throw new InputError(`note must be ${LOAN_NOTE_MAX_LEN} chars or fewer`);
  }
  assertBalance(data.balance);
  assertRate(data.interestRate);
  const startDate = parseDateOnly(data.startDate, 'startDate');
  const maturityDate = parseDateOnly(data.maturityDate, 'maturityDate');
  if (maturityDate.getTime() <= startDate.getTime()) {
    throw new InputError('maturityDate must be after startDate');
  }

  const count = await prisma.loan.count({ where: { userId, deletedAt: null } });
  if (count >= LOAN_LIMITS.MAX_COUNT) throw new InputError(`대출은 ${LOAN_LIMITS.MAX_COUNT}개까지 등록할 수 있습니다`);

  return prisma.loan.create({
    data: {
      id,
      userId,
      name,
      balance: data.balance,
      interestRate: data.interestRate,
      startDate,
      maturityDate,
      note: data.note?.trim() || null,
    },
  });
}

// 잘못 적은 것을 고친다. 만기를 미룬 것은 연장(extendLoan)으로 — 여기서 바꾼 만기는 이력에 남지 않는다.
export async function updateLoan(
  id: string,
  userId: string,
  data: { name?: string; balance?: number; interestRate?: number; note?: string | null; startDate?: string; maturityDate?: string }
) {
  const existing = await prisma.loan.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw new InputError('not found');

  const updates: { name?: string; balance?: number; interestRate?: number; note?: string | null; startDate?: Date; maturityDate?: Date } = {};
  if (data.name !== undefined) {
    const name = data.name.trim();
    if (!name) throw new InputError('name is required');
    if (name.length > LOAN_NAME_MAX_LEN) throw new InputError(`name must be ${LOAN_NAME_MAX_LEN} chars or fewer`);
    updates.name = name;
  }
  if (data.balance !== undefined) {
    assertBalance(data.balance);
    updates.balance = data.balance;
  }
  if (data.interestRate !== undefined) {
    assertRate(data.interestRate);
    updates.interestRate = data.interestRate;
  }
  if (data.note !== undefined) {
    if (data.note && data.note.length > LOAN_NOTE_MAX_LEN) {
      throw new InputError(`note must be ${LOAN_NOTE_MAX_LEN} chars or fewer`);
    }
    updates.note = data.note?.trim() || null;
  }

  if (data.startDate !== undefined) updates.startDate = parseDateOnly(data.startDate, 'startDate');
  if (data.maturityDate !== undefined) updates.maturityDate = parseDateOnly(data.maturityDate, 'maturityDate');
  const maturityDate = updates.maturityDate ?? existing.maturityDate;
  if (maturityDate <= (updates.startDate ?? existing.startDate)) throw new InputError('maturityDate must be after startDate');

  if (maturityDate.getTime() === existing.maturityDate.getTime()) return prisma.loan.update({ where: { id }, data: updates });

  // 만기를 연장하기 전 날짜까지 되돌리면 그 연장은 없던 일이다. 이력에 '2030.1.10 → 2030.1.10'이 남고 '연장 1회'를 지울 길이 없었다
  const isUndone = { loanId: id, previousMaturityDate: { gte: maturityDate } };
  const undone = await prisma.loanExtension.findMany({ where: isUndone, orderBy: { previousMaturityDate: 'asc' }, select: { previousRate: true, newRate: true } });
  // 연장하며 바뀐 금리도 없던 일이다. 그 뒤에(또는 지금) 금리를 따로 고쳤으면 고친 금리로 둔다
  if (undone.length > 0 && updates.interestRate === undefined && existing.interestRate === undone[undone.length - 1].newRate) updates.interestRate = undone[0].previousRate;
  const [loan] = await prisma.$transaction([
    prisma.loan.update({ where: { id }, data: { ...updates, ...(undone.length > 0 && { extensionCount: { decrement: undone.length } }) } }),
    prisma.loanExtension.deleteMany({ where: isUndone }),
    // 남은 연장 가운데 새 만기보다 늦은 것(마지막 연장)은 날짜를 같이 바로잡는다
    prisma.loanExtension.updateMany({
      where: { loanId: id, OR: [{ newMaturityDate: existing.maturityDate }, { newMaturityDate: { gt: maturityDate } }] },
      data: { newMaturityDate: maturityDate },
    }),
  ]);
  return loan;
}

export async function deleteLoan(id: string, userId: string): Promise<boolean> {
  const { count } = await prisma.loan.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  return count > 0;
}

// 만기 연장: 새 만기는 현재 만기보다 늦어야 한다. 이력 기록과 대출 갱신은 한 트랜잭션.
// newRate를 생략하면 금리는 그대로(이력에는 같은 값이 남는다).
export async function extendLoan(
  id: string,
  userId: string,
  data: { newMaturityDate: string; newRate?: number }
) {
  const existing = await prisma.loan.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw new InputError('not found');

  const next = parseDateOnly(data.newMaturityDate, 'maturityDate');
  if (next.getTime() <= existing.maturityDate.getTime()) {
    throw new InputError('new maturity date must be after the current one');
  }
  const newRate = data.newRate ?? existing.interestRate;
  assertRate(newRate);

  const [, loan] = await prisma.$transaction([
    prisma.loanExtension.create({
      data: {
        loanId: id,
        previousMaturityDate: existing.maturityDate,
        newMaturityDate: next,
        previousRate: existing.interestRate,
        newRate,
      },
    }),
    prisma.loan.update({
      where: { id },
      data: { maturityDate: next, interestRate: newRate, extensionCount: { increment: 1 } },
      include: { extensions: { orderBy: { createdAt: 'desc' } } },
    }),
  ]);
  return loan;
}

// monthEnd 시점까지 시작된 대출의 잔액 합. 잔액 이력은 따로 두지 않으므로 과거 달도 현재 잔액을 쓴다
// (일시상환이면 맞고, 중도 상환했다면 월말 크론이 저장한 liabilityKrw가 그 달의 기록이 된다).
export async function getLoanBalanceAt(userId: string, monthEnd: Date): Promise<number> {
  const result = await prisma.loan.aggregate({
    where: { userId, deletedAt: null, startDate: { lte: monthEnd } },
    _sum: { balance: true },
  });
  return result._sum.balance ?? 0;
}
