import { prisma } from '@/lib/prisma';
import { syncConnection, getInvestmentsOverview } from '../brokerage-snapshot.service';
import { createBrokerageClient } from '../brokerage/factory';
import { decryptCredentialObject } from '../crypto.service';
import { BrokerageError } from '../brokerage/types';
import { logger } from '@/lib/logger';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    brokerageConnection: { findFirst: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    brokerageAccount: { upsert: jest.fn() },
    brokerageSnapshot: {
      findFirst: jest.fn(),
      createMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    brokeragePosition: { deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('../brokerage/factory', () => ({ createBrokerageClient: jest.fn() }));
jest.mock('../crypto.service', () => ({ decryptCredentialObject: jest.fn() }));

const p = prisma as unknown as {
  brokerageConnection: { findFirst: jest.Mock; update: jest.Mock; findMany: jest.Mock };
  brokerageAccount: { upsert: jest.Mock };
  brokerageSnapshot: {
    findFirst: jest.Mock;
    createMany: jest.Mock;
    findUniqueOrThrow: jest.Mock;
    update: jest.Mock;
    findMany: jest.Mock;
  };
  brokeragePosition: { deleteMany: jest.Mock; createMany: jest.Mock };
  $transaction: jest.Mock;
};
const factoryMock = createBrokerageClient as jest.Mock;
const decryptMock = decryptCredentialObject as jest.Mock;

const connRow = {
  id: 'conn-1',
  userId: 'user-1',
  broker: 'KIS',
  ciphertext: Buffer.from('x'),
  iv: Buffer.from('y'),
  authTag: Buffer.from('z'),
  createdAt: new Date('2026-01-01T00:00:00Z'),
  lastSuccessAt: null as Date | null,
  lastFailureAt: null as Date | null,
};

const accountRef = {
  broker: 'KIS',
  externalAccountId: 'acc1',
  displayName: 'acc1',
  accountType: 'domestic',
  baseCurrency: 'KRW',
};

const snapshot = {
  broker: 'KIS',
  externalAccountId: 'acc1',
  asOf: new Date('2026-06-24T06:00:00Z'),
  cashKrw: '500000',
  cashBalances: [
    { amount: '500000', currency: 'KRW', amountKrw: '500000' },
    { amount: '25', currency: 'USD', amountKrw: '32500', fxRateToKrw: '1300' },
  ],
  totalEquityKrw: '1300000',
  positionsValueKrw: '800000',
  positions: [
    {
      symbol: '005930',
      name: '삼성전자',
      currency: 'KRW',
      quantity: '10',
      marketValue: '800000',
      marketValueKrw: '800000',
      unrealizedPnl: '100000',
    },
  ],
};

function mockClient() {
  return {
    listAccounts: jest.fn().mockResolvedValue([accountRef]),
    getAccountSnapshot: jest.fn().mockResolvedValue(snapshot),
  };
}

describe('brokerage-snapshot.service syncConnection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    decryptMock.mockReturnValue({ appKey: 'AK', appSecret: 'AS', accountNo: '12345678-01' });
    p.brokerageConnection.findFirst.mockResolvedValue(connRow);
    p.brokerageAccount.upsert.mockResolvedValue({ id: 'acct-db-1' });
    p.brokerageConnection.update.mockResolvedValue({});
    p.brokerageSnapshot.findUniqueOrThrow.mockResolvedValue({ id: 'snap-1' });
  });

  it('연결 없으면 null', async () => {
    p.brokerageConnection.findFirst.mockResolvedValue(null);
    expect(await syncConnection('user-1', 'nope')).toBeNull();
  });

  it('신규 스냅샷: create + 포지션 + 성공 기록', async () => {
    factoryMock.mockReturnValue(mockClient());

    const res = await syncConnection('user-1', 'conn-1');
    expect(res).toEqual({ synced: 1 });
    const { data } = p.brokerageSnapshot.createMany.mock.calls[0][0];
    expect(data[0].accountId).toBe('acct-db-1');
    expect(data[0].cashKrw).toBe('500000');
    expect(data[0].cashBalances).toEqual(snapshot.cashBalances);
    expect(p.brokeragePosition.createMany.mock.calls[0][0].data).toHaveLength(1);
    // AAD 컨텍스트 정확히 전달
    expect(decryptMock).toHaveBeenCalledWith(expect.anything(), { userId: 'user-1', broker: 'KIS' });
    expect(p.brokerageConnection.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ACTIVE' }) })
    );
  });

  // ★회귀★ displayName은 증권사가 준 계좌번호라 동기화마다 덮어쓴다. 사용자가 붙인 별명은
  // nickname에 따로 있고, upsert가 여기 손대면 동기화 한 번에 조용히 사라진다.
  it('동기화는 계좌 별명(nickname)을 건드리지 않는다', async () => {
    factoryMock.mockReturnValue(mockClient());

    await syncConnection('user-1', 'conn-1');

    const upsertArg = p.brokerageAccount.upsert.mock.calls[0][0];
    expect(upsertArg.update).not.toHaveProperty('nickname');
    expect(upsertArg.create).not.toHaveProperty('nickname');
    // displayName은 계속 증권사 값으로 갱신되어야 한다
    expect(upsertArg.update.displayName).toBe('acc1');
  });

  // 자동 동기화와 버튼이 겹치면 '지우기'와 '넣기' 사이에 끼어들어 종목이 두 번씩 들어갔다
  it('같은 날 다시 동기화하면 그날 줄을 고치고 종목을 한 묶음으로 갈아 끼운다', async () => {
    factoryMock.mockReturnValue(mockClient());

    await syncConnection('user-1', 'conn-1');

    // 그날 줄이 이미 있어도(겹친 첫 저장 포함) 오류가 나지 않는다
    expect(p.brokerageSnapshot.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(p.$transaction).toHaveBeenCalledTimes(1);
    expect(p.$transaction.mock.calls[0][0]).toHaveLength(3);
    // 순서가 잠금이다: 줄 고치기 → 지우기 → 넣기
    const order = [p.brokerageSnapshot.update, p.brokeragePosition.deleteMany, p.brokeragePosition.createMany].map(
      (fn) => fn.mock.invocationCallOrder[0]
    );
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(p.brokeragePosition.deleteMany).toHaveBeenCalledWith({ where: { snapshotId: 'snap-1' } });
  });

  // 회귀(P0-1): 해외 조회 실패로 국내분만 담긴 partial 스냅샷이 이전 정상값을 덮어쓰면
  // 자산이 조용히 줄어든 것처럼 기록되고 월말 스냅샷에 굳는다.
  it('partial 스냅샷: 해외 보유 이력이 있으면 저장하지 않고 ERROR로 남긴다', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockResolvedValue({ ...snapshot, partial: true });
    factoryMock.mockReturnValue(client);
    p.brokerageSnapshot.findFirst.mockResolvedValue({ positions: [{ id: 'pos-usd' }] });

    await expect(syncConnection('user-1', 'conn-1')).rejects.toBeInstanceOf(BrokerageError);
    expect(p.brokerageSnapshot.createMany).not.toHaveBeenCalled();
    expect(p.$transaction).not.toHaveBeenCalled();
    expect(p.brokerageConnection.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ERROR' }) })
    );
  });

  it('partial 스냅샷: 해외 보유 이력이 없는 국내 전용 계좌는 그대로 저장한다', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockResolvedValue({ ...snapshot, partial: true });
    factoryMock.mockReturnValue(client);
    p.brokerageSnapshot.findFirst.mockResolvedValue({ positions: [] });

    await expect(syncConnection('user-1', 'conn-1')).resolves.toEqual({ synced: 1 });
    expect(p.$transaction).toHaveBeenCalled();
  });

  it('실패: status=ERROR 기록 후 throw', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockRejectedValue(new BrokerageError('unauthorized', 'auth', 'KIS'));
    factoryMock.mockReturnValue(client);

    await expect(syncConnection('user-1', 'conn-1')).rejects.toBeInstanceOf(BrokerageError);
    expect(p.brokerageConnection.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ERROR' }) })
    );
  });

  // 1분마다 도는 동기화가 끊겨 있는 내내 error를 남겨 알림이 쉬지 않고 울렸다
  describe('끊긴 한 번에 알림(error 기록)도 한 번', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
    beforeEach(() => jest.useFakeTimers({ now }));
    afterEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    const alerts = async (kind: 'auth' | 'network', successAgo: number, failureAgo: number | null, failureReason: string | null) => {
      const error = jest.spyOn(logger, 'error').mockImplementation(() => {});
      jest.spyOn(logger, 'warn').mockImplementation(() => {});
      p.brokerageConnection.findFirst.mockResolvedValue({
        ...connRow,
        lastSuccessAt: minutesAgo(successAgo),
        lastFailureAt: failureAgo === null ? null : minutesAgo(failureAgo),
        failureReason,
      });
      factoryMock.mockReturnValue({ ...mockClient(), getAccountSnapshot: jest.fn().mockRejectedValue(new BrokerageError('x', kind, 'KIS')) });
      await expect(syncConnection('user-1', 'conn-1')).rejects.toBeInstanceOf(BrokerageError);
      return error.mock.calls.length;
    };

    it.each([
      ['키가 틀리면 바로', 'auth', 1, null, null, 1],
      ['키가 틀린 채로 이어지면 그만', 'auth', 5, 1, 'auth', 0],
      ['잠깐 끊긴 뒤에 키가 틀어져도 알린다', 'auth', 5, 1, 'network', 1],
      ['증권사가 잠깐 답이 없으면 아직', 'network', 1, null, null, 0],
      ['10분째 이어지면 한 번', 'network', 10, 1, 'network', 1],
      ['그 뒤로는 그만', 'network', 12, 1, 'network', 0],
      ['다시 됐다가 끊기면 처음부터', 'network', 1, 300, null, 0],
    ] as const)('%s', async (_, kind, successAgo, failureAgo, failureReason, expected) => {
      expect(await alerts(kind, successAgo, failureAgo, failureReason)).toBe(expected);
    });
  });
});

function overviewPosition(symbol: string, lastPrice: string) {
  return {
    symbol,
    name: symbol,
    market: 'KRX',
    currency: 'KRW',
    quantity: '10',
    marketValue: '800000',
    marketValueKrw: '800000',
    unrealizedPnl: '100000',
    lastPrice,
  };
}

function overviewSnapshot(totalEquityKrw: string, lastPrice: string, day = '2026-06-25') {
  return {
    date: new Date(day),
    asOf: new Date('2026-06-25T06:00:00Z'),
    cashKrw: '500000',
    cashBalances: [],
    totalEquityKrw,
    positionsValueKrw: '800000',
    positions: [overviewPosition('005930', lastPrice)],
  };
}

function mockOverview(snapshots: ReturnType<typeof overviewSnapshot>[]) {
  p.brokerageConnection.findMany.mockResolvedValue([
    {
      id: 'conn-1',
      broker: 'KIS',
      label: null,
      status: 'ACTIVE',
      failureReason: null,
      accounts: [{ id: 'acct-1', displayName: 'acc1', accountType: 'domestic', snapshots }],
    },
  ]);
  p.brokerageSnapshot.findMany.mockResolvedValue([]); // monthlyReport은 본 테스트 대상 아님
}

describe('brokerage-snapshot.service getInvestmentsOverview 전일 대비', () => {
  beforeEach(() => jest.clearAllMocks());

  it('전일 스냅샷이 있으면 자산/종목가 전일 대비를 계산한다', async () => {
    // 최신[0] totalEquity 1,300,000 / 가격 80,000, 전일[1] 1,200,000 / 가격 76,000
    mockOverview([overviewSnapshot('1300000', '80000'), overviewSnapshot('1200000', '76000', '2026-06-22')]);

    const res = await getInvestmentsOverview('user-1');

    expect(res.totalEquityKrw).toBe('1300000');
    expect(res.unrealizedPnlKrw).toBe('100000');
    expect(res.unrealizedPnlRate).toBe('0.1429'); // 100,000 / (800,000 - 100,000)
    expect(res.dayChangeKrw).toBe('100000'); // 1,300,000 - 1,200,000
    expect(res.dayChangeRate).toBe('0.0833'); // 100,000 / 1,200,000
    const acct = res.connections[0].accounts[0];
    expect(acct.dayChangeKrw).toBe('100000'); // 계좌 카드용 전일 대비
    expect(acct.dayChangeRate).toBe('0.0833');
    const pos = acct.positions[0];
    expect(pos.lastPrice).toBe('80000');
    expect(pos.prevClose).toBe('76000'); // 전일 스냅샷의 같은 종목 lastPrice
  });

  it('며칠 끊겼다 이어진 계좌의 변화를 전일 대비라고 하지 않는다', async () => {
    mockOverview([overviewSnapshot('1300000', '80000'), overviewSnapshot('1200000', '76000', '2026-06-15')]);
    const res = await getInvestmentsOverview('user-1');
    expect(res.dayChangeKrw).toBeNull();
    expect(res.connections[0].accounts[0].dayChangeKrw).toBeNull();
    expect(res.connections[0].accounts[0].positions[0].prevClose).toBeNull();
  });

  it('아직 끊겨 있는 계좌의 지난 변화는 오늘 합계에 더하지 않는다', async () => {
    const account = (id: string, snapshots: unknown[]) => ({ id, displayName: id, accountType: 'domestic', snapshots });
    p.brokerageConnection.findMany.mockResolvedValue([
      { id: 'conn-1', broker: 'TOSS', label: null, status: 'ACTIVE', failureReason: null, accounts: [account('toss', [overviewSnapshot('1100000', '1'), overviewSnapshot('1000000', '1', '2026-06-24')])] },
      { id: 'conn-2', broker: 'KIS', label: null, status: 'ERROR', failureReason: null, accounts: [account('kis', [overviewSnapshot('5000000', '1', '2026-06-17'), overviewSnapshot('4000000', '1', '2026-06-16')])] },
    ]);
    p.brokerageSnapshot.findMany.mockResolvedValue([]);
    const res = await getInvestmentsOverview('user-1');
    expect(res.totalEquityKrw).toBe('6100000');
    expect(res.dayChangeKrw).toBe('100000');
  });

  it('이 달에 연결한 계좌에 들어 있던 돈은 번 돈으로 세지 않는다', async () => {
    mockOverview([overviewSnapshot('10200000', '80000')]);
    const row = (accountId: string, date: string, total: string) => ({ accountId, date: new Date(date), cashKrw: '0', totalEquityKrw: total, positionsValueKrw: total });
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      row('toss', '2026-11-30', '10000000'),
      row('kis', '2026-12-09', '5000000'),
      row('kis', '2026-12-10', '5100000'),
      row('toss', '2026-12-10', '10200000'),
    ]);

    const { monthlyReport } = await getInvestmentsOverview('user-1');

    expect(monthlyReport.at(-1)).toMatchObject({ totalEquityKrw: '15300000', changeKrw: '300000', changeRate: '0.0200' });
  });

  it('이 달에 못 받아온 계좌를 잃은 돈으로 세지 않는다', async () => {
    mockOverview([overviewSnapshot('10200000', '80000')]);
    const row = (accountId: string, date: string, total: string) => ({ accountId, date: new Date(date), cashKrw: '0', totalEquityKrw: total, positionsValueKrw: total });
    (prisma.brokerageSnapshot.findMany as jest.Mock).mockResolvedValue([
      row('toss', '2026-11-30', '10000000'),
      row('kis', '2026-11-30', '5000000'),
      row('toss', '2026-12-10', '10200000'),
    ]);

    const { monthlyReport } = await getInvestmentsOverview('user-1');

    expect(monthlyReport.at(-1)).toMatchObject({ month: '2026-12', totalEquityKrw: '15200000', changeKrw: '200000' });
  });

  it('연결 목록은 토스증권을 먼저 노출한다(createdAt 무관)', async () => {
    // createdAt 순서상 KIS가 먼저여도 응답에서는 TOSS가 앞
    p.brokerageConnection.findMany.mockResolvedValue([
      { id: 'kis-1', broker: 'KIS', label: null, status: 'ACTIVE', failureReason: null, accounts: [] },
      { id: 'toss-1', broker: 'TOSS', label: null, status: 'ACTIVE', failureReason: null, accounts: [] },
    ]);
    p.brokerageSnapshot.findMany.mockResolvedValue([]);

    const res = await getInvestmentsOverview('user-1');

    expect(res.connections.map((c) => c.broker)).toEqual(['TOSS', 'KIS']);
  });

  it('전일 스냅샷이 없으면 전일 대비는 null', async () => {
    mockOverview([overviewSnapshot('1300000', '80000')]); // 최신 1개뿐

    const res = await getInvestmentsOverview('user-1');

    expect(res.dayChangeKrw).toBeNull();
    expect(res.dayChangeRate).toBeNull();
    expect(res.connections[0].accounts[0].dayChangeKrw).toBeNull();
    expect(res.connections[0].accounts[0].positions[0].prevClose).toBeNull();
  });
});
