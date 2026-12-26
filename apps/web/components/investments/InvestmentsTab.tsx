'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { pnlClass, signedCurrency, signedPercent } from '@/lib/utils/pnl';
import {
  FaPencilAlt,
  FaPlus,
  FaSyncAlt,
} from 'react-icons/fa';
import { useApi, settle } from '@/lib/client/api';
import { useToast } from '@/contexts/ToastContext';
import { send, unwrap } from '@/lib/client/post-once';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { monthChangeLabel } from '@/lib/utils/month-key';
import { brokerName, brokersBehind, syncFailure } from '@/lib/utils/broker-name';
import { itemColor } from '@/lib/utils/item-color';
import { CARD, CardAction, EmptyState, CardTitle, DetailRows, LoadError, PageColumns, PageSkeleton, QuietButton, RenameSheet, Segmented, ShareBar, SummaryHero, type HeroStat } from '@/components/common';
import { tellOtherTabs } from '@/lib/client/tab-sync';
import { SYNC_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';
import { errorText } from '@/lib/client/error-text';
import { DOT } from '@/lib/utils/dot';
import ConnectBrokerSheet, { RenewKeysSheet, type Broker } from './ConnectBrokerSheet';

interface Position {
  symbol: string;
  name: string;
  market: string | null;
  currency: string;
  quantity: string;
  marketValue: string;
  marketValueKrw: string;
  unrealizedPnl: string | null;
  lastPrice: string | null;
  prevClose: string | null;
  fxRateToKrw: string | null;
}
interface Account {
  id: string;
  /** 증권사가 준 이름(계좌번호). 표시는 nickname을 우선한다. */
  displayName: string;
  nickname: string | null;
  accountType: string;
  asOf: string | null;
  cashKrw: string | null;
  cashBalances: Array<{
    amount: string;
    currency: string;
    amountKrw?: string;
    fxRateToKrw?: string;
  }>;
  totalEquityKrw: string | null;
  positionsValueKrw: string | null;
  dayChangeKrw: string | null;
  dayChangeRate: string | null;
  positions: Position[];
}
interface Connection {
  id: string;
  broker: string;
  label: string | null;
  status: string;
  failureReason: string | null;
  accounts: Account[];
}
interface Overview {
  totalEquityKrw: string;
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
  connections: Connection[];
}

/** 전일 종가 대비 현재가 증감(변화율 + 1주 증감액). 데이터 없으면 null. */
function priceDayChange(
  lastPrice: string | null,
  prevClose: string | null,
  currency: string,
  displayCurrency: 'KRW' | 'USD' = 'KRW',
  fxRateToKrw: string | null = null,
): { rate: number; delta: string } | null {
  if (lastPrice == null || prevClose == null) return null;
  const cur = Number(lastPrice);
  const prev = Number(prevClose);
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || cur <= 0 || prev <= 0) return null;
  const diff = cur - prev;
  const rate = diff / prev;
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
  const fx = Number(fxRateToKrw ?? 'NaN');
  // USD 종목을 원화로 보여줄 때: diff * fxRate
  if (currency === 'USD' && displayCurrency === 'KRW' && Number.isFinite(fx) && fx > 0) {
    const krwDiff = Math.abs(diff) * fx;
    return { rate, delta: `${sign}${formatCurrency(Math.round(krwDiff))}` };
  }
  // KRW 종목을 달러로 보여줄 때: diff / fxRate
  if (currency === 'KRW' && displayCurrency === 'USD' && Number.isFinite(fx) && fx > 0) {
    return { rate, delta: `${sign}${formatUsd(Math.abs(diff) / fx)}` };
  }
  // 원통화 그대로
  const abs = Math.abs(diff);
  const amount = currency === 'KRW' ? formatCurrency(Math.round(abs)) : currency === 'USD' ? formatUsd(abs) : `${abs.toFixed(2)} ${currency}`;
  return { rate, delta: `${sign}${amount}` };
}
/** 달러 종목이나 달러 현금에 적힌 환율. 증권사는 원화 종목에는 환율을 주지 않는다 */
function usdRate(account: Account): string | null {
  const known = [...account.positions, ...account.cashBalances].find((item) => item.currency === 'USD' && Number(item.fxRateToKrw) > 0);
  return known?.fxRateToKrw ?? null;
}
/** USD 포맷 */
function formatUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
/** displayCurrency 기준 평가금액 표시 */
function displayMarketValue(p: Position, mode: 'KRW' | 'USD'): string {
  if (mode === 'KRW') return formatCurrency(Number(p.marketValueKrw));
  if (p.currency === 'USD') return formatUsd(Number(p.marketValue));
  const fx = Number(p.fxRateToKrw ?? 'NaN');
  return Number.isFinite(fx) && fx > 0 ? formatUsd(Number(p.marketValueKrw) / fx) : formatCurrency(Number(p.marketValueKrw));
}
/** displayCurrency 기준 PnL 금액 (unrealizedPnl은 항상 KRW로 저장됨) */
function displayPnl(p: Position, mode: 'KRW' | 'USD'): number {
  const raw = Number(p.unrealizedPnl ?? 'NaN'); // always KRW
  if (!Number.isFinite(raw)) return 0;
  if (mode === 'KRW') return raw;
  const fx = Number(p.fxRateToKrw ?? 'NaN');
  return Number.isFinite(fx) && fx > 0 ? raw / fx : raw;
}
/** displayCurrency 기준 현재가 표시 */
function displayLastPrice(p: Position, mode: 'KRW' | 'USD'): string | null {
  if (p.lastPrice == null) return null;
  if (mode === 'KRW') {
    if (p.currency === 'KRW') return formatCurrency(Math.round(Number(p.lastPrice)));
    const fx = Number(p.fxRateToKrw ?? 'NaN');
    // 환율이 없으면 ₩0 대신 원래 통화로
    if (Number.isFinite(fx) && fx > 0) return formatCurrency(Math.round(Number(p.lastPrice) * fx));
    return p.currency === 'USD' ? formatUsd(Number(p.lastPrice)) : `${p.lastPrice} ${p.currency}`;
  }
  if (p.currency === 'USD') return formatUsd(Number(p.lastPrice));
  const fx = Number(p.fxRateToKrw ?? 'NaN');
  return Number.isFinite(fx) && fx > 0 ? formatUsd(Number(p.lastPrice) / fx) : null;
}
/** displayCurrency 기준 PnL 포맷 */
function formatPnlValue(v: number, mode: 'KRW' | 'USD'): string {
  const abs = Math.abs(v);
  const s = mode === 'KRW' ? formatCurrency(Math.round(abs)) : formatUsd(abs);
  return v > 0 ? `+${s}` : v < 0 ? `-${s}` : s;
}

function pnlPercent(pnl: number, marketValueKrw: string): string | null {
  const current = Number(marketValueKrw);
  if (!Number.isFinite(current) || !Number.isFinite(pnl)) return null;
  const costBasis = current - pnl;
  if (costBasis <= 0) return null;
  const rate = (pnl / costBasis) * 100;
  if (!Number.isFinite(rate)) return null;
  return `${rate > 0 ? '+' : ''}${rate.toFixed(1)}%`;
}
function money(value: string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}
function formatDateTime(value: string | null): string {
  if (!value) return '동기화 전';
  return new Date(value).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}
function formatCashBalance(cash: Account['cashBalances'][number]): string {
  const n = Number(cash.amount);
  const amount = Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : cash.amount;
  const krw = cash.amountKrw ? ` · ${formatCurrency(money(cash.amountKrw))}` : '';
  return `${cash.currency === 'USD' && Number.isFinite(n) ? formatUsd(n) : `${cash.currency} ${amount}`}${krw}`;
}
/** 끊긴 곳이 있으면 그 이유와 할 일부터 보인다 */
const firstToShow = (connections: Connection[]) => connections.find((c) => c.status === 'ERROR') ?? connections[0];

function latestAsOf(connections: Connection[]): string | null {
  let latest = 0;
  for (const conn of connections) {
    for (const account of conn.accounts) {
      if (!account.asOf) continue;
      latest = Math.max(latest, new Date(account.asOf).getTime());
    }
  }
  return latest ? new Date(latest).toISOString() : null;
}

export default function InvestmentsTab() {
  const { data = null, isLoading, error: loadError, refetch: fetchOverview } = useApi<Overview>('/api/brokerage/overview');
  // 동기화하지 못한 이유
  const [error, setError] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [renaming, setRenaming] = useState<Account | null>(null);
  const [renewing, setRenewing] = useState<Connection | null>(null);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<'KRW' | 'USD'>('KRW');

  const { showToast } = useToast();
  const handleRename = useCallback(
    async (accountId: string, nickname: string) => {
      await unwrap(await send(`/api/brokerage/accounts/${accountId}`, 'PATCH', { nickname }));
      await settle(fetchOverview());
    },
    [fetchOverview]
  );

  const handleSync = useCallback(
    async (connectionId: string) => {
      setSyncingId(connectionId);
      setError(null);
      try {
        const res = await fetch(`/api/brokerage/connections/${connectionId}/sync`, {
          method: 'POST',
          signal: withTimeLimit(SYNC_LIMIT_MS),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          // 증권사 쪽 실패(400)는 연결에 사유가 남아 아래 카드가 말해 준다
          if (res.status !== 400) throw new Error(errorText(j.error, '동기화하지 못했습니다'));
        }
        tellOtherTabs('changed');
        await fetchOverview();
      } catch (e) {
        setError(errorText(e, '동기화하지 못했습니다'));
      } finally {
        setSyncingId(null);
      }
    },
    [fetchOverview]
  );

  const handleSyncAll = useCallback(async () => {
    setSyncingAll(true);
    setError(null);
    try {
      const res = await fetch('/api/brokerage/sync', {
        method: 'POST',
        signal: withTimeLimit(SYNC_LIMIT_MS),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(errorText(j.error, '동기화하지 못했습니다'));
      }
      tellOtherTabs('changed');
      await fetchOverview();
    } catch (e) {
      setError(errorText(e, '동기화하지 못했습니다'));
    } finally {
      setSyncingAll(false);
    }
  }, [fetchOverview]);

  const [deleteConnectionId, setDeleteConnectionId] = useState<string | null>(null);
  const deleteTarget = data?.connections.find((c) => c.id === deleteConnectionId);

  const summary = useMemo(() => {
    const connections = data?.connections ?? [];
    const accountCount = connections.reduce((sum, c) => sum + c.accounts.length, 0);
    return {
      hasConnections: connections.length > 0,
      connectionCount: connections.length,
      accountCount,
      behind: brokersBehind(connections),
      latest: latestAsOf(connections),
      positions: data?.analysis.positionCount ?? 0,
    };
  }, [data]);
  const availableBrokers = useMemo(
    () => (['TOSS', 'KIS'] as const).filter((broker) => !data?.connections.some((c) => c.broker === broker)) as Broker[],
    [data]
  );
  const selectedConnection = useMemo(
    () => {
      const connections = data?.connections ?? [];
      return connections.find((conn) => conn.id === selectedConnectionId) ?? firstToShow(connections) ?? null;
    },
    [data?.connections, selectedConnectionId]
  );

  useEffect(() => {
    const connections = data?.connections ?? [];
    if (connections.length === 0) {
      if (selectedConnectionId !== null) setSelectedConnectionId(null);
      return;
    }
    if (!selectedConnectionId || !connections.some((conn) => conn.id === selectedConnectionId)) {
      setSelectedConnectionId(firstToShow(connections).id);
    }
  }, [data?.connections, selectedConnectionId]);

  if (isLoading) {
    return <PageSkeleton />;
  }
  if (!data) return <LoadError message={loadError ?? ''} onRetry={fetchOverview} />;

  return (
    <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
      {deleteTarget && (
        <ConfirmModal
          title={`${brokerName(deleteTarget.broker)} 연결을 삭제할까요?`}
          message="저장된 연결 정보(앱 키)는 바로 지워집니다. 지난달까지의 자산 기록은 남지만, 다시 연결해도 잔고가 이어지지 않습니다. 키만 바뀌었다면 '새 키 입력'으로 바꿔주세요."
          failure="증권사 연결을 삭제하지 못했습니다"
          onConfirm={async () => {
            await unwrap(await send(`/api/brokerage/connections/${deleteTarget.id}`, 'DELETE'));
            showToast('증권사 연결을 삭제했습니다', 'success');
            await settle(fetchOverview());
            setDeleteConnectionId(null);
          }}
          onCancel={() => setDeleteConnectionId(null)}
        />
      )}
      {isAddOpen && (
        <ConnectBrokerSheet
          brokers={availableBrokers}
          onClose={() => setIsAddOpen(false)}
          // 저장만으로는 잔고가 비어 있다 — 바로 이어서 가져온다
          onSaved={(connectionId) => {
            void fetchOverview().then(() => {
              setSelectedConnectionId(connectionId);
              return handleSync(connectionId);
            });
          }}
        />
      )}

      {/* 시트는 기둥 밖에서 연다 — 따라오는 기둥 안에서는 옆 기둥이 시트 위로 올라온다 */}
      {renaming && (
        <RenameSheet
          title="계좌 별명 변경"
          label="별명"
          value={renaming.nickname ?? ''}
          placeholder={renaming.displayName}
          hint="비워 두면 증권사가 준 이름으로 보입니다"
          onSave={(next) => handleRename(renaming.id, next)}
          failure="별명을 저장하지 못했습니다"
          onClose={() => setRenaming(null)}
        />
      )}
      {renewing && (
        <RenewKeysSheet
          connectionId={renewing.id}
          broker={renewing.broker as Broker}
          onClose={() => setRenewing(null)}
          onSaved={() => {
            showToast('새 키로 바꿨습니다', 'success');
            void handleSync(renewing.id);
          }}
        />
      )}

      <PageColumns
        // 연결이 없으면 0만 늘어놓은 요약 대신 무엇을 할 수 있는지부터
        summary={summary.hasConnections && (
          <PortfolioHeader
            data={data}
            summary={summary}
            // 연결이 하나면 그 연결의 동기화가 곧 전체다
            syncingAll={syncingAll || (!!syncingId && data.connections.length === 1)}
            onSyncAll={handleSyncAll}
            onAdd={availableBrokers.length > 0 ? () => setIsAddOpen(true) : undefined}
          />
        )}
        aside={summary.hasConnections && (
          <>
            <PositionShares data={data} />
            <BreakdownPanel data={data} />
          </>
        )}
      >
        {error && (
          <p role="alert" className={`${CARD} text-sm text-accent-coral`}>{error}</p>
        )}

        {!summary.hasConnections && <section className={CARD}>
            <EmptyState title="증권 계좌를 연결해보세요" action={{ label: '증권사 연결', onClick: () => setIsAddOpen(true) }}>
              {brokerName('KIS')}·{brokerName('TOSS')}의 보유 종목과 평가금액을 자동으로 가져와 총자산에 더합니다. 조회만 하고 주문은 하지 않습니다.
            </EmptyState>
          </section>}

        {summary.hasConnections && (
          <>
            {/* 고르기만 — 금액·상태는 바로 아래 카드에 있어 같은 숫자를 두 번 읽게 된다 */}
            {data.connections.length > 1 && selectedConnection && (
              <Segmented
                label="증권사"
                options={data.connections.map((c) => ({ value: c.id, label: brokerName(c.broker) }))}
                value={selectedConnection.id}
                onChange={setSelectedConnectionId}
                className="lg:max-w-md"
              />
            )}
            {selectedConnection && (
              <ConnectionCard
                connection={selectedConnection}
                isOnly={data.connections.length === 1}
                syncingId={syncingId}
                // 하나뿐이면 위의 '동기화'와 같은 일이다
                onSync={data.connections.length > 1 ? handleSync : undefined}
                onDelete={setDeleteConnectionId}
                onRename={setRenaming}
                onRenewKeys={() => setRenewing(selectedConnection)}
                displayCurrency={displayCurrency}
                onToggleCurrency={() => setDisplayCurrency((c) => (c === 'KRW' ? 'USD' : 'KRW'))}
              />
            )}
          </>
        )}
      </PageColumns>
    </div>
  );
}

function PortfolioHeader({
  data,
  summary,
  syncingAll,
  onSyncAll,
  onAdd,
}: {
  data: Overview | null;
  summary: {
    hasConnections: boolean;
    connectionCount: number;
    accountCount: number;
    behind: ReturnType<typeof brokersBehind>;
    latest: string | null;
    positions: number;
  };
  syncingAll: boolean;
  onSyncAll: () => void;
  /** 더 연결할 증권사가 있을 때만 */
  onAdd?: () => void;
}) {
  const latest = data?.monthlyReport.at(-1);
  const monthChange = latest?.changeKrw == null ? null : Number(latest.changeKrw);
  const dayChange = data?.dayChangeKrw == null ? null : Number(data.dayChangeKrw);

  const { totalPnl, pnlRate } = (() => {
    if (!data) return { totalPnl: null, pnlRate: null };
    let pnl = 0; let cost = 0; let hasPnl = false;
    for (const conn of data.connections)
      for (const acct of conn.accounts)
        for (const pos of acct.positions) {
          const p = Number(pos.unrealizedPnl ?? 'NaN');
          const mv = Number(pos.marketValueKrw);
          if (Number.isFinite(p) && Number.isFinite(mv)) {
            pnl += p; cost += mv - p; hasPnl = true;
          }
        }
    if (!hasPnl) return { totalPnl: null, pnlRate: null };
    return { totalPnl: pnl, pnlRate: cost > 0 ? pnl / cost : null };
  })();

  // 숫자마다 이름표를 붙인다 — 전에는 손익과 월 변동이 이름 없이 색만 다른 두 줄이었다
  const changeStat = (label: string, value: number, rate: number | null): HeroStat => ({
    label,
    value: signedCurrency(value),
    tone: pnlClass(value),
    sub: rate === null ? undefined : signedPercent(rate),
  });
  const stats = [
    totalPnl !== null && changeStat('평가손익', totalPnl, pnlRate),
    dayChange !== null && changeStat('전일 대비', dayChange, data?.dayChangeRate == null ? null : Number(data.dayChangeRate)),
    monthChange !== null && latest && changeStat(monthChangeLabel(latest.month), monthChange, latest?.changeRate == null ? null : Number(latest.changeRate)),
  ].filter((stat): stat is HeroStat => stat !== false);

  return (
    <SummaryHero
      label="총 평가금액"
      // 받아온 적이 없으면 0원이 아니라 아직 모르는 것이다
      value={summary.latest ? formatCurrency(Number(data?.totalEquityKrw ?? 0)) : '-'}
      valueTone={summary.latest ? undefined : 'text-text-muted'}
      sub={
        <>
          {summary.latest ? `${formatDateTime(summary.latest)} 기준${DOT}${summary.positions}개 종목` : summary.behind.length === 0 && '아직 동기화하지 않았습니다'}
          {/* 어디가 언제 값인지 — '연결 오류 1곳'만으로는 탭을 하나씩 눌러 봐야 했다 */}
          {summary.behind.map((c) => (
            <span key={c.name} className={`block ${c.failed ? 'text-accent-coral' : ''}`}>
              {c.day ? `${c.name}은 ${c.day} 값입니다` : `${summary.connectionCount > 1 ? `${c.name}을 ` : ''}동기화하지 못했습니다`}
            </span>
          ))}
        </>
      }
      stats={stats}
      action={
        <>
          <CardAction disabled={syncingAll} onClick={onSyncAll} icon={<FaSyncAlt className={`text-xs ${syncingAll ? 'animate-spin' : ''}`} />}>
            {syncingAll ? '동기화 중…' : '동기화'}
          </CardAction>
          {onAdd && <CardAction onClick={onAdd} icon={<FaPlus className="text-xs" />}>증권사 추가</CardAction>}
        </>
      }
    />
  );
}

function connectionTotal(connection: Connection): number {
  return connection.accounts.reduce((sum, account) => sum + money(account.totalEquityKrw), 0);
}

function connectionPositions(connection: Connection): number {
  return connection.accounts.reduce((sum, account) => sum + account.positions.length, 0);
}

function ConnectionCard({
  connection,
  isOnly,
  syncingId,
  onSync,
  onDelete,
  onRename,
  onRenewKeys,
  displayCurrency,
  onToggleCurrency,
}: {
  connection: Connection;
  /** 연결이 이것 하나면 총액·기준 시각·전일 대비가 맨 위 요약과 같다 — 되풀이하지 않는다 */
  isOnly: boolean;
  syncingId: string | null;
  onSync?: (connectionId: string) => void;
  onDelete: (connectionId: string) => void;
  onRename: (account: Account) => void;
  onRenewKeys: () => void;
  displayCurrency: 'KRW' | 'USD';
  onToggleCurrency: () => void;
}) {
  const isSyncing = syncingId === connection.id;
  const isSoleAccount = isOnly && connection.accounts.length === 1;
  const failure = syncFailure(connection.failureReason, connection.accounts.length === 0);
  const isKeyRefused = connection.status === 'ERROR' && connection.failureReason === 'auth';
  // 키는 해마다 만료된다. 지우고 다시 연결하면 별명과 지난 잔고가 끊긴다
  const renewKeys = (
    <QuietButton accent={isKeyRefused} onClick={onRenewKeys} aria-label={`${brokerName(connection.broker)} 새 키 입력`}>
      새 키 입력
    </QuietButton>
  );

  return (
    <section className={CARD}>
      <CardTitle
        className="mb-1"
        count={connection.label ?? undefined}
        action={onSync && (
          <CardAction
            aria-label={`${brokerName(connection.broker)} 동기화`}
            disabled={isSyncing}
            onClick={() => onSync(connection.id)}
            icon={<FaSyncAlt className={`text-xs ${isSyncing ? 'animate-spin' : ''}`} />}
          >
            {isSyncing ? '동기화 중…' : '동기화'}
          </CardAction>
        )}
      >
        {brokerName(connection.broker)}
      </CardTitle>
      {!isOnly && connection.accounts.length > 0 && <p className="text-2xl font-bold tabular-nums text-text-primary">{formatCurrency(connectionTotal(connection))}</p>}
      <p className="mt-0.5 text-xs text-text-muted empty:hidden lg:text-sm">
        {[
          !isOnly && connection.accounts.length > 0 && `${connection.accounts.length}개 계좌${DOT}${connectionPositions(connection)}개 종목`,
          connection.status === 'DISABLED' && '사용 안 함',
        ].filter(Boolean).join(DOT)}
      </p>

      {connection.status === 'ERROR' && (
        <div role="alert" className={`text-sm ${isOnly ? 'mt-2' : 'mt-3'} ${isSoleAccount ? 'border-b border-[var(--border)] pb-4' : ''}`}>
          <p className="text-accent-coral">{failure.what}</p>
          <p className="mt-0.5 text-text-muted">{failure.todo}</p>
          {isKeyRefused && <div className="mt-3">{renewKeys}</div>}
        </div>
      )}

      {connection.accounts.length === 0 ? (
        <p className="mt-4 text-sm text-text-muted empty:hidden">
          {isSyncing ? '잔고를 가져오는 중…' : connection.status !== 'ERROR' && '동기화하면 보유 종목과 평가금액을 보여줍니다'}
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {connection.accounts.map((acct) => (
            <AccountBlock
              key={acct.id}
              account={acct}
              isSole={isSoleAccount}
              // 계좌가 하나면 평가금액이 바로 위 금액과 같다
              showTotal={connection.accounts.length > 1}
              displayCurrency={displayCurrency}
              onToggleCurrency={onToggleCurrency}
              onRename={onRename}
            />
          ))}
        </div>
      )}

      {/* 되돌릴 수 없는 일은 맨 아래에 */}
      <div className="mt-4 flex justify-end gap-2">
        {!isKeyRefused && renewKeys}
        <QuietButton danger onClick={() => onDelete(connection.id)} aria-label={`${brokerName(connection.broker)} 연결 삭제`}>
          연결 삭제
        </QuietButton>
      </div>
    </section>
  );
}

function AccountBlock({
  account,
  isSole,
  showTotal,
  displayCurrency: chosenCurrency,
  onToggleCurrency,
  onRename,
}: {
  account: Account;
  /** 연결도 계좌도 하나 — 기준 시각과 전일 대비는 맨 위 요약에 있다 */
  isSole: boolean;
  showTotal: boolean;
  displayCurrency: 'KRW' | 'USD';
  onToggleCurrency: () => void;
  onRename: (account: Account) => void;
}) {
  const rate = usdRate(account);
  // 달러 종목이 없으면 바꿔 볼 것이 없고, 환율을 모르면 원화 종목을 달러로 적을 수 없다
  const canShowUsd = rate !== null && account.positions.some((p) => p.currency === 'USD');
  const displayCurrency = canShowUsd ? chosenCurrency : 'KRW';
  const positions = account.positions.map((p) => ({ ...p, fxRateToKrw: p.fxRateToKrw ?? rate }));
  const foreignCash = account.cashBalances.filter((cash) => cash.currency !== 'KRW');
  const dayChange = account.dayChangeKrw == null ? null : Number(account.dayChangeKrw);

  return (
    <div className={isSole ? undefined : 'border-t border-[var(--border)] pt-4'}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="[overflow-wrap:anywhere] text-sm font-medium text-text-secondary">
          {account.nickname?.trim() || account.displayName}
        </span>
        <button
          type="button"
          onClick={() => onRename(account)}
          aria-label={`${account.nickname?.trim() || account.displayName} 별명 변경`}
          className="tap-target shrink-0 cursor-pointer p-1 text-text-muted transition-colors hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
        >
          <FaPencilAlt className="text-xs" />
        </button>
      </div>
      {/* 별명을 붙이면 어느 계좌인지 알 수 없어진다. 계좌번호를 아래에 남긴다. */}
      <div className="mt-0.5 text-xs text-text-muted empty:hidden lg:text-sm">
        {[account.nickname?.trim() && account.displayName, !isSole && formatDateTime(account.asOf)].filter(Boolean).join(DOT)}
      </div>
      <div className="mt-3">
        <DetailRows
          isMain
          rows={[
            ...(showTotal ? [{ key: 'total', label: '평가금액', value: formatCurrency(money(account.totalEquityKrw)) }] : []),
            ...(dayChange === null || isSole
              ? []
              : [{
                  key: 'day',
                  label: '전일 대비',
                  // 비율은 맨 위 요약처럼 금액 옆 작은 회색 글자
                  value: (
                    <>
                      {signedCurrency(dayChange)}
                      {account.dayChangeRate != null && (
                        <>{' '}<span className="ml-0.5 text-xs font-normal text-text-muted">{signedPercent(Number(account.dayChangeRate))}</span></>
                      )}
                    </>
                  ),
                  tone: pnlClass(dayChange),
                }]),
            {
              key: 'cash',
              label: '현금',
              value: formatCurrency(money(account.cashKrw)),
              sub: foreignCash.length > 0 ? foreignCash.map(formatCashBalance).join(' · ') : undefined,
            },
          ]}
        />
      </div>

      {account.positions.length === 0 ? (
        <div className="mt-3 border-t border-[var(--border)] pt-3 text-sm text-text-muted">보유 종목이 없습니다</div>
      ) : (
        <div className="mt-3 border-t border-[var(--border)] pt-4">
          <CardTitle
            as="h3"
            className="mb-0"
            count={`${account.positions.length}개`}
            action={canShowUsd && (
              <CardAction onClick={onToggleCurrency}>{displayCurrency === 'KRW' ? '달러로 보기' : '원화로 보기'}</CardAction>
            )}
          >
            보유 종목
          </CardTitle>
          <div className="divide-y divide-[var(--border)] lg:hidden">
            {positions.map((p) => (
              <PositionCard key={`${p.symbol}:${p.market ?? ''}`} position={p} displayCurrency={displayCurrency} />
            ))}
          </div>

          <div className="hidden lg:block">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[32%]" />
                <col className="w-[12%]" />
                <col className="w-[20%]" />
                <col className="w-[20%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr className="text-left text-xs text-text-muted">
                  <th className="font-normal py-2">종목</th>
                  <th className="font-normal py-2 text-right">수량</th>
                  <th className="font-normal py-2 text-right">현재가</th>
                  <th className="font-normal py-2 text-right">평가금액</th>
                  <th className="font-normal py-2 text-right">평가손익</th>
                </tr>
              </thead>
              <tbody>
                {positions.map((p) => {
                  const pnl = displayPnl(p, displayCurrency);
                  const pnlRate = p.unrealizedPnl == null ? null : pnlPercent(Number(p.unrealizedPnl), p.marketValueKrw);
                  return (
                    <tr key={`${p.symbol}:${p.market ?? ''}`} className="border-t border-[var(--border)]">
                      <td className="py-2.5 pr-3">
                        <div className="[overflow-wrap:anywhere] font-medium text-text-primary">{p.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                          <span>{p.symbol}</span>
                          {p.market && <span>{p.market}</span>}
                          {p.currency !== 'KRW' && <span>{p.currency}</span>}
                        </div>
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-text-secondary">{p.quantity}</td>
                      <td className="py-2.5 text-right">
                        <PositionPrice position={p} displayCurrency={displayCurrency} />
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="tabular-nums text-text-primary">
                          {displayMarketValue(p, displayCurrency)}
                        </div>
                        {displayCurrency === 'KRW' && p.currency !== 'KRW' && (
                          <div className="mt-0.5 text-xs tabular-nums text-text-muted">
                            {p.currency === 'USD' ? formatUsd(Number(p.marketValue)) : `${p.marketValue} ${p.currency}`}
                          </div>
                        )}
                      </td>
                      <td className={`py-2.5 text-right tabular-nums ${pnlClass(pnl)}`}>
                        <PositionPnl pnl={pnl} pnlRate={pnlRate} hasValue={p.unrealizedPnl != null} displayCurrency={displayCurrency} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PositionPnl({ pnl, pnlRate, hasValue, displayCurrency }: { pnl: number; pnlRate: string | null; hasValue: boolean; displayCurrency: 'KRW' | 'USD' }) {
  if (!hasValue) return '-';
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span>{formatPnlValue(pnl, displayCurrency)}</span>
      {pnlRate && <span className="text-xs">{pnlRate}</span>}
    </div>
  );
}

/** 현재가 + 전일 종가 대비 변화율. displayCurrency 기준으로 가격 표시. */
function PositionPrice({ position, displayCurrency }: { position: Position; displayCurrency: 'KRW' | 'USD' }) {
  const price = displayLastPrice(position, displayCurrency);
  if (price == null) return <span className="text-text-muted">-</span>;
  const dc = priceDayChange(position.lastPrice, position.prevClose, position.currency, displayCurrency, position.fxRateToKrw);
  return (
    <div className="flex flex-col items-end gap-0.5">
      <span className="tabular-nums text-text-primary">{price}</span>
      {dc && (
        <span className={`text-xs tabular-nums ${pnlClass(dc.rate)}`}>
          {dc.delta} ({signedPercent(dc.rate)})
        </span>
      )}
    </div>
  );
}

function PositionCard({ position, displayCurrency }: { position: Position; displayCurrency: 'KRW' | 'USD' }) {
  const pnl = displayPnl(position, displayCurrency);
  const pnlRate = position.unrealizedPnl == null ? null : pnlPercent(Number(position.unrealizedPnl), position.marketValueKrw);

  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        {/* 국내 종목은 코드(005930)만으로 무엇인지 알 수 없다 — 이름을 앞에 */}
        <div className="[overflow-wrap:anywhere] text-sm font-medium text-text-primary">{position.name || position.symbol}</div>
        <div className="shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums text-text-primary">
          {displayMarketValue(position, displayCurrency)}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-xs">
        {/* 종목코드는 넓은 화면의 표에만 — 휴대폰에서는 손익을 다음 줄로 밀어냈다 */}
        <div className="whitespace-nowrap tabular-nums text-text-muted">{position.quantity}주</div>
        <div className={`ml-auto shrink-0 whitespace-nowrap text-right tabular-nums font-medium ${pnlClass(pnl)}`}>
          {position.unrealizedPnl == null ? '-' : `${formatPnlValue(pnl, displayCurrency)}${pnlRate ? ` (${pnlRate})` : ''}`}
        </div>
      </div>
    </div>
  );
}

function PositionShares({ data }: { data: Overview }) {
  // 같은 종목을 여러 계좌에 나눠 담아도 비중은 하나로 본다
  const bySymbol = new Map<string, { name: string; value: number }>();
  for (const position of data.connections.flatMap((c) => c.accounts.flatMap((a) => a.positions))) {
    const key = `${position.currency}:${position.symbol}`;
    const entry = bySymbol.get(key) ?? { name: position.name || position.symbol, value: 0 };
    entry.value += money(position.marketValueKrw);
    bySymbol.set(key, entry);
  }
  const sorted = [...bySymbol.values()].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 10);
  const rest = sorted.slice(10);

  const entries = [
    ...top.map((p, i) => ({
      name: p.name,
      value: p.value,
      color: itemColor(i),
    })),
    ...(rest.length > 0
      ? [{ name: '기타', value: rest.reduce((s, p) => s + p.value, 0), color: 'var(--text-muted)' }]
      : []),
  ];
  const total = entries.reduce((s, e) => s + e.value, 0);

  if (entries.length === 0 || total <= 0) return null;

  return (
    <section className={CARD}>
      <CardTitle className="mb-4">종목 비중</CardTitle>
      <ShareBar
        items={entries.map((e, i) => ({
          key: String(i),
          label: e.name,
          ratio: (e.value / total) * 100,
          color: e.color,
        }))}
      />
    </section>
  );
}


const CURRENCY_NAME: Record<string, string> = { KRW: '원화', USD: '달러' };

/** 한 곳·한 통화뿐이면 '100%' 막대라 알려 주는 것이 없다 */
function BreakdownPanel({ data }: { data: Overview }) {
  const groups = [
    {
      title: '증권사',
      rows: data.analysis.brokerBreakdown.map((r) => ({ label: brokerName(r.broker), value: r.totalEquityKrw })),
    },
    {
      title: '통화',
      rows: data.analysis.currencyBreakdown.map((r) => ({ label: CURRENCY_NAME[r.currency] ?? r.currency, value: r.marketValueKrw })),
    },
  ].filter((group) => group.rows.filter((row) => money(row.value) > 0).length > 1);
  if (groups.length === 0) return null;

  return (
    <section className={CARD}>
      <CardTitle>자산 구성</CardTitle>
      <div className="divide-y divide-[var(--border)]">
        {groups.map((group) => (
          <div key={group.title} className="py-4 first:pt-0 last:pb-0">
            <Breakdown {...group} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
  const values = rows.map((r) => ({ label: r.label, value: money(r.value) }));
  const total = values.reduce((sum, row) => sum + row.value, 0);

  return (
    <div>
      <h3 className="mb-2 text-sm text-text-muted">{title}</h3>
      <ShareBar
        items={values.map((row, idx) => ({
          key: row.label,
          label: row.label,
          ratio: (row.value / total) * 100,
          color: itemColor(idx),
          value: formatCurrency(row.value),
        }))}
      />
    </div>
  );
}
