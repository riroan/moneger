import { prisma } from '@/lib/prisma';
import { syncConnection, getInvestmentsOverview } from '../brokerage-snapshot.service';
import { createBrokerageClient } from '../brokerage/factory';
import { decryptCredentialObject } from '../crypto.service';
import { BrokerageError } from '../brokerage/types';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    brokerageConnection: { findFirst: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    brokerageAccount: { upsert: jest.fn() },
    brokerageSnapshot: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    brokeragePosition: { deleteMany: jest.fn() },
  },
}));
jest.mock('../brokerage/factory', () => ({ createBrokerageClient: jest.fn() }));
jest.mock('../crypto.service', () => ({ decryptCredentialObject: jest.fn() }));

const p = prisma as unknown as {
  brokerageConnection: { findFirst: jest.Mock; update: jest.Mock; findMany: jest.Mock };
  brokerageAccount: { upsert: jest.Mock };
  brokerageSnapshot: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    findMany: jest.Mock;
  };
  brokeragePosition: { deleteMany: jest.Mock };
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
  });

  it('연결 없으면 null', async () => {
    p.brokerageConnection.findFirst.mockResolvedValue(null);
    expect(await syncConnection('user-1', 'nope')).toBeNull();
  });

  it('신규 스냅샷: create + 포지션 + 성공 기록', async () => {
    factoryMock.mockReturnValue(mockClient());
    p.brokerageSnapshot.findUnique.mockResolvedValue(null);
    p.brokerageSnapshot.create.mockResolvedValue({ id: 'snap-new' });

    const res = await syncConnection('user-1', 'conn-1');
    expect(res).toEqual({ synced: 1 });
    expect(p.brokerageSnapshot.create).toHaveBeenCalled();
    const createArg = p.brokerageSnapshot.create.mock.calls[0][0];
    expect(createArg.data.accountId).toBe('acct-db-1');
    expect(createArg.data.cashKrw).toBe('500000');
    expect(createArg.data.cashBalances).toEqual(snapshot.cashBalances);
    expect(createArg.data.positions.create).toHaveLength(1);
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
    p.brokerageSnapshot.findUnique.mockResolvedValue(null);
    p.brokerageSnapshot.create.mockResolvedValue({ id: 'snap-new' });

    await syncConnection('user-1', 'conn-1');

    const upsertArg = p.brokerageAccount.upsert.mock.calls[0][0];
    expect(upsertArg.update).not.toHaveProperty('nickname');
    expect(upsertArg.create).not.toHaveProperty('nickname');
    // displayName은 계속 증권사 값으로 갱신되어야 한다
    expect(upsertArg.update.displayName).toBe('acc1');
  });

  it('멱등: 같은 날 스냅샷 있으면 포지션 교체 + update(create 아님)', async () => {
    factoryMock.mockReturnValue(mockClient());
    p.brokerageSnapshot.findUnique.mockResolvedValue({ id: 'snap-1' });
    p.brokeragePosition.deleteMany.mockResolvedValue({ count: 1 });
    p.brokerageSnapshot.update.mockResolvedValue({ id: 'snap-1' });

    await syncConnection('user-1', 'conn-1');
    expect(p.brokeragePosition.deleteMany).toHaveBeenCalledWith({ where: { snapshotId: 'snap-1' } });
    expect(p.brokerageSnapshot.update).toHaveBeenCalled();
    expect(p.brokerageSnapshot.create).not.toHaveBeenCalled();
  });

  // 회귀(P0-1): 해외 조회 실패로 국내분만 담긴 partial 스냅샷이 이전 정상값을 덮어쓰면
  // 자산이 조용히 줄어든 것처럼 기록되고 월말 스냅샷에 굳는다.
  it('partial 스냅샷: 해외 보유 이력이 있으면 저장하지 않고 ERROR로 남긴다', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockResolvedValue({ ...snapshot, partial: true });
    factoryMock.mockReturnValue(client);
    p.brokerageSnapshot.findFirst.mockResolvedValue({ positions: [{ id: 'pos-usd' }] });

    await expect(syncConnection('user-1', 'conn-1')).rejects.toBeInstanceOf(BrokerageError);
    expect(p.brokerageSnapshot.create).not.toHaveBeenCalled();
    expect(p.brokerageSnapshot.update).not.toHaveBeenCalled();
    expect(p.brokerageConnection.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ERROR' }) })
    );
  });

  it('partial 스냅샷: 해외 보유 이력이 없는 국내 전용 계좌는 그대로 저장한다', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockResolvedValue({ ...snapshot, partial: true });
    factoryMock.mockReturnValue(client);
    p.brokerageSnapshot.findFirst.mockResolvedValue({ positions: [] });
    p.brokerageSnapshot.findUnique.mockResolvedValue(null);
    p.brokerageSnapshot.create.mockResolvedValue({ id: 'snap-new' });

    await expect(syncConnection('user-1', 'conn-1')).resolves.toEqual({ synced: 1 });
    expect(p.brokerageSnapshot.create).toHaveBeenCalled();
  });

  it('실패: status=ERROR 기록 후 throw', async () => {
    const client = mockClient();
    client.getAccountSnapshot.mockRejectedValue(new BrokerageError('unauthorized', 'auth', 'KIS'));
    factoryMock.mockReturnValue(client);
    p.brokerageSnapshot.findUnique.mockResolvedValue(null);

    await expect(syncConnection('user-1', 'conn-1')).rejects.toBeInstanceOf(BrokerageError);
    expect(p.brokerageConnection.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'ERROR' }) })
    );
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
