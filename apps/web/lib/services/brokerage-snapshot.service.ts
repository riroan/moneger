import { prisma } from '@/lib/prisma';
import { logger } from '@/lib/logger';
import { toKSTDateForDB } from '@/lib/date-utils';
import { Prisma } from '@prisma/client';
import { decryptCredentialObject } from './crypto.service';
import { createBrokerageClient } from './brokerage/factory';
import { BrokerageError, type Broker, type Money, type NormalizedPosition } from './brokerage/types';

/**
 * 증권 스냅샷 동기화 + 조회.
 * - syncConnection: 자격증명 복호화 → 증권사 호출 → 계좌/스냅샷/포지션 멱등 upsert.
 *   같은 (accountId, date)는 덮어쓰므로 하루 여러 번 눌러도 중복 없음(멱등).
 * - getInvestmentsOverview: /investments + 대시보드 카드용 최신 스냅샷 집계.
 */

function decStr(v: { toString(): string } | null | undefined): string | null {
  return v == null ? null : v.toString();
}

function decNum(v: { toString(): string } | null | undefined): number {
  const n = Number(decStr(v) ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function roundedString(n: number): string {
  return String(Math.round(n));
}

/** 증권사 노출 우선순위. 토스증권을 먼저 보여준다(같은 증권사면 createdAt 순 유지). */
function brokerSortKey(broker: string): number {
  return broker === 'TOSS' ? 0 : 1;
}

function mapPositionCreate(p: NormalizedPosition) {
  return {
    symbol: p.symbol,
    name: p.name,
    market: p.market ?? null,
    currency: p.currency,
    quantity: p.quantity,
    avgCost: p.avgCost ?? null,
    lastPrice: p.lastPrice ?? null,
    marketValue: p.marketValue,
    marketValueKrw: p.marketValueKrw,
    unrealizedPnl: p.unrealizedPnl ?? null,
    fxRateToKrw: p.fxRateToKrw ?? null,
  };
}

function normalizeCashBalances(value: unknown): Money[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => item != null && typeof item === 'object')
    .map((item) => ({
      amount: String(item.amount ?? '0'),
      currency: String(item.currency ?? 'KRW'),
      ...(item.amountKrw != null ? { amountKrw: String(item.amountKrw) } : {}),
      ...(item.fxRateToKrw != null ? { fxRateToKrw: String(item.fxRateToKrw) } : {}),
    }));
}

function cashBalancesJson(balances: Money[] | undefined): Prisma.InputJsonValue {
  return (balances ?? []).map((cash) => ({
    amount: cash.amount,
    currency: cash.currency,
    ...(cash.amountKrw != null ? { amountKrw: cash.amountKrw } : {}),
    ...(cash.fxRateToKrw != null ? { fxRateToKrw: cash.fxRateToKrw } : {}),
  })) as unknown as Prisma.InputJsonValue;
}

/** 계좌의 가장 최근 스냅샷에 비원화(해외) 보유가 있었는지. */
async function hadOverseasHoldings(accountId: string): Promise<boolean> {
  const latest = await prisma.brokerageSnapshot.findFirst({
    where: { accountId },
    orderBy: { date: 'desc' },
    select: { positions: { where: { currency: { not: 'KRW' } }, select: { id: true }, take: 1 } },
  });
  return (latest?.positions.length ?? 0) > 0;
}

function failureMessage(err: unknown): string {
  // 시크릿 누출 방지: 일반화된 사유만 저장
  if (err instanceof BrokerageError) return `${err.kind}`;
  return 'sync failed';
}

/** 증권사 쪽 문제는 이만큼 이어져야 알린다. 점검이나 순간 끊김은 대개 그 전에 풀린다 */
const OUTAGE_ALERT_MS = 10 * 60_000;

/**
 * 끊긴 한 번에 error 기록도 한 번. 1분마다 도는 동기화가 끊겨 있는 내내 error를 남겨 알림이 쉬지 않고 울렸다.
 * 키가 틀린 것은 사용자가 고쳐야 하므로 바로, 나머지는 10분 넘게 이어질 때 알린다.
 */
function isWorthAlert(
  conn: { lastSuccessAt: Date | null; lastFailureAt: Date | null; failureReason: string | null; createdAt: Date },
  err: unknown
): boolean {
  // 같은 까닭으로 이미 알렸는지만 본다. 잠깐 끊긴 뒤에 키가 틀어지면 '이미 실패 중'이라 끝내 알리지 않았다
  if (!(err instanceof BrokerageError) || err.kind === 'auth') return conn.failureReason !== failureMessage(err);
  const alertAt = (conn.lastSuccessAt ?? conn.createdAt).getTime() + OUTAGE_ALERT_MS;
  return Date.now() >= alertAt && (conn.lastFailureAt?.getTime() ?? 0) < alertAt;
}

/** 단일 연결 동기화. 성공/실패를 connection에 기록. 실패 시 throw(상위에서 격리). */
export async function syncConnection(userId: string, connectionId: string) {
  const conn = await prisma.brokerageConnection.findFirst({
    where: { id: connectionId, userId, deletedAt: null },
  });
  if (!conn) return null;

  try {
    const creds = decryptCredentialObject<Record<string, unknown>>(
      {
        ciphertext: Buffer.from(conn.ciphertext),
        iv: Buffer.from(conn.iv),
        authTag: Buffer.from(conn.authTag),
      },
      { userId, broker: conn.broker }
    );
    const client = createBrokerageClient(conn.broker, creds);
    const accounts = (await client.listAccounts()).slice(0, 1);
    const date = toKSTDateForDB(new Date());

    for (const acct of accounts) {
      const snap = await client.getAccountSnapshot(acct);

      const account = await prisma.brokerageAccount.upsert({
        where: {
          connectionId_externalAccountId: {
            connectionId,
            externalAccountId: acct.externalAccountId,
          },
        },
        create: {
          connectionId,
          externalAccountId: acct.externalAccountId,
          displayName: acct.displayName,
          accountType: acct.accountType,
          baseCurrency: acct.baseCurrency,
        },
        update: {
          displayName: acct.displayName,
          accountType: acct.accountType,
          baseCurrency: acct.baseCurrency,
        },
      });

      // 부분 스냅샷(해외 조회 실패)으로 해외 보유가 확인된 계좌를 덮어쓰면 자산이 조용히
      // 줄어든 것처럼 기록되고 월말 스냅샷에 굳는다. 저장하지 않고 연결을 ERROR로 남긴다.
      if (snap.partial && (await hadOverseasHoldings(account.id))) {
        throw new BrokerageError(
          'partial snapshot refused (overseas balance unavailable)',
          'upstream',
          conn.broker as Broker
        );
      }

      const data = {
        cashKrw: snap.cashKrw,
        cashBalances: cashBalancesJson(snap.cashBalances),
        totalEquityKrw: snap.totalEquityKrw,
        positionsValueKrw: snap.positionsValueKrw,
        asOf: snap.asOf,
      };
      // 멱등: 같은 (accountId, date)는 한 줄이고 종목을 갈아 끼운다. 자동 동기화와 버튼이 겹쳐도
      // 종목이 두 번씩 들어가지 않게, 그날 줄을 먼저 고쳐 잠근 뒤 지우고 넣는다(중첩 쓰기로는 막히지 않는다)
      await prisma.brokerageSnapshot.createMany({
        data: [{ accountId: account.id, date, ...data }],
        skipDuplicates: true,
      });
      const { id: snapshotId } = await prisma.brokerageSnapshot.findUniqueOrThrow({
        where: { accountId_date: { accountId: account.id, date } },
        select: { id: true },
      });
      await prisma.$transaction([
        prisma.brokerageSnapshot.update({ where: { id: snapshotId }, data }),
        prisma.brokeragePosition.deleteMany({ where: { snapshotId } }),
        prisma.brokeragePosition.createMany({
          data: snap.positions.map((p) => ({ ...mapPositionCreate(p), snapshotId })),
        }),
      ]);
    }

    await prisma.brokerageConnection.update({
      where: { id: connectionId },
      data: { status: 'ACTIVE', lastSuccessAt: new Date(), failureReason: null },
    });
    return { synced: accounts.length };
  } catch (err) {
    const message = `[brokerage] sync failed for connection ${connectionId}`;
    if (isWorthAlert(conn, err)) logger.error(message, err as Error);
    else logger.warn(message, { reason: (err as Error)?.message });
    await prisma.brokerageConnection.update({
      where: { id: connectionId },
      data: { status: 'ERROR', lastFailureAt: new Date(), failureReason: failureMessage(err) },
    });
    throw err;
  }
}

/** 사용자의 모든 활성 연결을 동기화. 크론/전체 동기화 버튼에서 사용한다. */
export async function syncAllConnections(userId: string) {
  const connections = await prisma.brokerageConnection.findMany({
    where: { userId, deletedAt: null, status: { not: 'DISABLED' } },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });

  const results: Array<{ connectionId: string; ok: boolean; synced?: number; error?: string }> = [];
  for (const conn of connections) {
    try {
      const result = await syncConnection(userId, conn.id);
      results.push({ connectionId: conn.id, ok: true, synced: result?.synced ?? 0 });
    } catch (err) {
      results.push({ connectionId: conn.id, ok: false, error: failureMessage(err) });
    }
  }

  return {
    total: connections.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };
}

export interface InvestmentsOverview {
  totalEquityKrw: string;
  unrealizedPnlKrw: string | null;
  unrealizedPnlRate: string | null;
  dayChangeKrw: string | null;
  dayChangeRate: string | null;
  monthlyReport: Array<{
    month: string;
    totalEquityKrw: string;
    cashKrw: string;
    positionsValueKrw: string;
    changeKrw: string | null;
    changeRate: string | null;
  }>;
  analysis: {
    snapshotsCount: number;
    positionCount: number;
    brokerBreakdown: Array<{ broker: string; totalEquityKrw: string }>;
    currencyBreakdown: Array<{ currency: string; marketValueKrw: string }>;
  };
  connections: Array<{
    id: string;
    broker: string;
    label: string | null;
    status: string;
    failureReason: string | null;
    accounts: Array<{
      id: string;
      /** 증권사가 준 이름(계좌번호). 표시는 nickname을 우선한다 — accountName() 참고. */
      displayName: string;
      nickname: string | null;
      accountType: string;
      savingsGoalId: string | null;
      asOf: string | null;
      cashKrw: string | null;
      cashBalances: Money[];
      totalEquityKrw: string | null;
      positionsValueKrw: string | null;
      dayChangeKrw: string | null;
      dayChangeRate: string | null;
      positions: Array<{
        symbol: string;
        name: string;
        market: string | null;
        currency: string;
        quantity: string;
        marketValueKrw: string;
        marketValue: string;
        unrealizedPnl: string | null;
        lastPrice: string | null;
        prevClose: string | null; // 전일 스냅샷의 같은 종목 lastPrice
        fxRateToKrw: string | null;
      }>;
    }>;
  }>;
}

/** 금요일 다음이 월요일일 수 있다 */
const MAX_DAY_GAP_MS = 3 * 24 * 60 * 60 * 1000;

/** /investments + 대시보드 카드용. 계좌별 최신 스냅샷 + 보유종목. Decimal→string. */
export async function getInvestmentsOverview(userId: string): Promise<InvestmentsOverview> {
  const [connections, history] = await Promise.all([
    prisma.brokerageConnection.findMany({
      where: { userId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        broker: true,
        label: true,
        status: true,
        failureReason: true,
        accounts: {
          select: {
            id: true,
            displayName: true,
            nickname: true,
            accountType: true,
            savingsGoalId: true,
            snapshots: {
              orderBy: { date: 'desc' },
              take: 2, // [0] 최신, [1] 전일 — 전일 대비 계산용
              select: {
                date: true,
                asOf: true,
                cashKrw: true,
                cashBalances: true,
                totalEquityKrw: true,
                positionsValueKrw: true,
                positions: {
                  orderBy: { marketValueKrw: 'desc' },
                  select: {
                    symbol: true,
                    name: true,
                    market: true,
                    currency: true,
                    quantity: true,
                    marketValue: true,
                    marketValueKrw: true,
                    unrealizedPnl: true,
                    lastPrice: true,
                    fxRateToKrw: true,
                  },
                },
              },
            },
          },
        },
      },
    }),
    prisma.brokerageSnapshot.findMany({
      where: { account: { connection: { userId, deletedAt: null } } },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      select: {
        accountId: true,
        date: true,
        cashKrw: true,
        totalEquityKrw: true,
        positionsValueKrw: true,
      },
    }),
  ]);

  // 연결이 끊긴 계좌의 지난주 변화를 오늘 합계에 더하지 않는다
  const latestDay = Math.max(0, ...connections.flatMap((c) => c.accounts.map((a) => a.snapshots[0]?.date.getTime() ?? 0)));

  let total = 0;
  let prevTotal = 0; // 전일 스냅샷 기준 합(전일 없으면 당일값 → 변화 0 기여)
  let anyPrev = false;
  let totalUnrealizedPnl = 0;
  let totalPnlCostBasis = 0;
  let anyUnrealizedPnl = false;
  // 같은 종목을 여러 계좌에 나눠 담아도 하나로 센다(화면의 '종목 비중'과 같게)
  const symbols = new Set<string>();
  const brokerTotals = new Map<string, number>();
  const currencyTotals = new Map<string, number>();

  const shaped = connections.map((c) => ({
    id: c.id,
    broker: c.broker,
    label: c.label,
    status: c.status,
    failureReason: c.failureReason,
    accounts: c.accounts.map((a) => {
      const snap = a.snapshots[0];
      const before = a.snapshots[1];
      // 며칠 끊겼다 이어지면 그 사이 변화는 '전일 대비'가 아니다
      const prev = snap && before && snap.date.getTime() - before.date.getTime() <= MAX_DAY_GAP_MS ? before : undefined;
      const prevPriceBySymbol = new Map<string, string | null>(
        (prev?.positions ?? []).map((p) => [p.symbol, decStr(p.lastPrice)])
      );
      const cashBalances = normalizeCashBalances(snap?.cashBalances);
      const accountTotal = decNum(snap?.totalEquityKrw);
      const accPrev = prev?.totalEquityKrw != null ? decNum(prev.totalEquityKrw) : null;
      const accDayChange =
        accPrev == null || snap?.totalEquityKrw == null ? null : accountTotal - accPrev;
      if (snap?.totalEquityKrw != null) {
        total += accountTotal;
        const isFresh = snap.date.getTime() === latestDay;
        prevTotal += decNum((isFresh ? prev?.totalEquityKrw : null) ?? snap.totalEquityKrw);
        if (isFresh && prev?.totalEquityKrw != null) anyPrev = true;
        brokerTotals.set(c.broker, (brokerTotals.get(c.broker) ?? 0) + accountTotal);
      }
      for (const cash of cashBalances) {
        const amountKrw = Number(cash.amountKrw ?? (cash.currency === 'KRW' ? cash.amount : 0));
        if (Number.isFinite(amountKrw) && amountKrw > 0) {
          currencyTotals.set(cash.currency, (currencyTotals.get(cash.currency) ?? 0) + amountKrw);
        }
      }
      for (const p of snap?.positions ?? []) symbols.add(`${p.currency}:${p.symbol}`);
      return {
        id: a.id,
        displayName: a.displayName,
        nickname: a.nickname,
        accountType: a.accountType,
        savingsGoalId: a.savingsGoalId,
        asOf: snap?.asOf ? snap.asOf.toISOString() : null,
        cashKrw: decStr(snap?.cashKrw),
        cashBalances,
        totalEquityKrw: decStr(snap?.totalEquityKrw),
        positionsValueKrw: decStr(snap?.positionsValueKrw),
        dayChangeKrw: accDayChange == null ? null : roundedString(accDayChange),
        dayChangeRate:
          accDayChange == null || accPrev == null || accPrev <= 0
            ? null
            : (accDayChange / accPrev).toFixed(4),
        positions: (snap?.positions ?? []).map((p) => ({
          symbol: p.symbol,
          name: p.name,
          market: p.market,
          currency: p.currency,
          quantity: p.quantity.toString(),
          marketValue: p.marketValue.toString(),
          marketValueKrw: p.marketValueKrw.toString(),
          unrealizedPnl: decStr(p.unrealizedPnl),
          lastPrice: decStr(p.lastPrice),
          prevClose: prevPriceBySymbol.get(p.symbol) ?? null,
          fxRateToKrw: decStr(p.fxRateToKrw),
        })).map((p) => {
          currencyTotals.set(p.currency, (currencyTotals.get(p.currency) ?? 0) + Number(p.marketValueKrw));
          const pnl = Number(p.unrealizedPnl ?? 'NaN');
          const marketValue = Number(p.marketValueKrw);
          if (Number.isFinite(pnl) && Number.isFinite(marketValue)) {
            totalUnrealizedPnl += pnl;
            totalPnlCostBasis += marketValue - pnl;
            anyUnrealizedPnl = true;
          }
          return p;
        }),
      };
    }),
  }));

  const dayChange = anyPrev ? total - prevTotal : null;
  const unrealizedPnl = anyUnrealizedPnl ? totalUnrealizedPnl : null;

  return {
    totalEquityKrw: String(total),
    unrealizedPnlKrw: unrealizedPnl == null ? null : roundedString(unrealizedPnl),
    unrealizedPnlRate:
      unrealizedPnl == null || totalPnlCostBasis <= 0 ? null : (unrealizedPnl / totalPnlCostBasis).toFixed(4),
    dayChangeKrw: dayChange == null ? null : roundedString(dayChange),
    dayChangeRate: dayChange == null || prevTotal <= 0 ? null : (dayChange / prevTotal).toFixed(4),
    monthlyReport: buildMonthlyReport(history),
    analysis: {
      snapshotsCount: history.length,
      positionCount: symbols.size,
      brokerBreakdown: [...brokerTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([broker, value]) => ({
          broker,
          totalEquityKrw: roundedString(value),
        })),
      currencyBreakdown: [...currencyTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([currency, value]) => ({
          currency,
          marketValueKrw: roundedString(value),
        })),
    },
    connections: shaped.sort((a, b) => brokerSortKey(a.broker) - brokerSortKey(b.broker)),
  };
}

function buildMonthlyReport(
  history: Array<{
    accountId: string;
    date: Date;
    cashKrw: { toString(): string };
    totalEquityKrw: { toString(): string };
    positionsValueKrw: { toString(): string };
  }>
) {
  const latestByMonthAccount = new Map<string, (typeof history)[number]>();
  for (const row of history) {
    latestByMonthAccount.set(`${monthKey(row.date)}:${row.accountId}`, row);
  }

  // 이 달에 처음 연결한 계좌에 들어 있던 돈. 번 돈이 아니라서 달의 변동에서 뺀다
  const arrived = new Map<string, number>();
  const seen = new Set<string>();
  for (const row of history) {
    if (seen.has(row.accountId)) continue;
    seen.add(row.accountId);
    arrived.set(monthKey(row.date), (arrived.get(monthKey(row.date)) ?? 0) + decNum(row.totalEquityKrw));
  }

  const monthly = new Map<
    string,
    { totalEquityKrw: number; cashKrw: number; positionsValueKrw: number }
  >();
  // 이 달에 못 받아온 계좌는 마지막 잔고를 이어 쓴다. 빼면 그 계좌의 돈을 모두 잃은 달로 보인다
  const held = new Map<string, (typeof history)[number]>();
  const accountIds = [...new Set(history.map((row) => row.accountId))];
  const monthRows = [...new Set(history.map((row) => monthKey(row.date)))].sort().flatMap((key) => {
    for (const accountId of accountIds) {
      const row = latestByMonthAccount.get(`${key}:${accountId}`);
      if (row) held.set(accountId, row);
    }
    return [...held.values()].map((row) => [key, row] as const);
  });
  for (const [key, row] of monthRows) {
    const prev = monthly.get(key) ?? { totalEquityKrw: 0, cashKrw: 0, positionsValueKrw: 0 };
    prev.totalEquityKrw += decNum(row.totalEquityKrw);
    prev.cashKrw += decNum(row.cashKrw);
    prev.positionsValueKrw += decNum(row.positionsValueKrw);
    monthly.set(key, prev);
  }

  const rows = [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([month, value], idx, arr) => {
      const prev = idx > 0 ? arr[idx - 1][1].totalEquityKrw + (arrived.get(month) ?? 0) : null;
      const change = prev == null ? null : value.totalEquityKrw - prev;
      return {
        month,
        totalEquityKrw: roundedString(value.totalEquityKrw),
        cashKrw: roundedString(value.cashKrw),
        positionsValueKrw: roundedString(value.positionsValueKrw),
        changeKrw: change == null ? null : roundedString(change),
        changeRate: change == null || !prev ? null : (change / prev).toFixed(4),
      };
    });
  return rows;
}
