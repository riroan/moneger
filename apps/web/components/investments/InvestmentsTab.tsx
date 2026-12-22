'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { pnlClass, pnlMark, signedCurrency, signedPercent } from '@/lib/utils/pnl';
import {
  FaBuilding,
  FaCheckCircle,
  FaLock,
  FaPencilAlt,
  FaPlus,
  FaSyncAlt,
  FaTrash,
  FaWallet,
} from 'react-icons/fa';
import { MdAccountBalance } from 'react-icons/md';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { brokerName } from '@/lib/utils/broker-name';
import { Donut, LoadError, PageSkeleton, Segmented, SummaryHero, type HeroStat } from '@/components/common';
import { errorText } from '@/lib/client/error-text';

interface InvestmentsTabProps {
  userId: string;
}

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

type Broker = 'KIS' | 'TOSS';

const CARD = 'bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4';
const ACTION_BTN =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-bg-secondary px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';
const PRIMARY_BTN =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent-blue/20 px-3 py-2 text-xs font-semibold text-accent-blue transition-colors hover:bg-accent-blue/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer';
const FIELD =
  'w-full rounded-lg border border-[var(--border)] bg-bg-secondary px-3 py-2.5 text-base text-text-primary placeholder:text-text-muted outline-none transition-colors focus:border-accent-blue';
const LABEL = 'block text-xs font-medium text-text-secondary mb-1.5';

function percent(v: string | null): string {
  if (v == null) return '-';
  const n = Number(v);
  if (!Number.isFinite(n)) return '-';
  return `${(n * 100).toFixed(1)}%`;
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
    return { rate, delta: `${sign}${(Math.abs(diff) / fx).toFixed(2)}` };
  }
  // 원통화 그대로
  const abs = Math.abs(diff);
  const amount = currency === 'KRW' ? formatCurrency(Math.round(abs)) : abs.toFixed(2);
  return { rate, delta: `${sign}${amount}` };
}
/** USD 포맷 */
function formatUsd(v: number): string {
  return `$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
/** displayCurrency 기준 평가액 표시 */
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
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
function formatCashBalance(cash: Account['cashBalances'][number]): string {
  if (cash.currency === 'KRW') {
    return `KRW ${formatCurrency(money(cash.amount))}`;
  }
  const n = Number(cash.amount);
  const amount = Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : cash.amount;
  const krw = cash.amountKrw ? ` · ${formatCurrency(money(cash.amountKrw))}` : '';
  return `${cash.currency} ${amount}${krw}`;
}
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

export default function InvestmentsTab({ userId }: InvestmentsTabProps) {
  const { data = null, isLoading, error: loadError, refetch: fetchOverview } = useApi<Overview>('/api/brokerage/overview');
  // 별명 저장·동기화하지 못했습니다
  const [error, setError] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [displayCurrency, setDisplayCurrency] = useState<'KRW' | 'USD'>('KRW');

  const handleRename = useCallback(
    async (accountId: string, nickname: string) => {
      setError(null);
      try {
        const res = await fetch(`/api/brokerage/accounts/${accountId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nickname }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          setError(errorText(json.error, '별명을 저장하지 못했습니다'));
          return false;
        }
        await fetchOverview();
        return true;
      } catch (e) {
        setError(errorText(e, '별명을 저장하지 못했습니다'));
        return false;
      }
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
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(errorText(j.error, '동기화하지 못했습니다'));
        }
        await fetchOverview();
      } catch (e) {
        setError(errorText(e, '동기화하지 못했습니다'));
      } finally {
        setSyncingId(null);
      }
    },
    [userId, fetchOverview]
  );

  const handleSyncAll = useCallback(async () => {
    setSyncingAll(true);
    setError(null);
    try {
      const res = await fetch('/api/brokerage/sync', {
        method: 'POST',
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(errorText(j.error, '동기화하지 못했습니다'));
      }
      await fetchOverview();
    } catch (e) {
      setError(errorText(e, '동기화하지 못했습니다'));
    } finally {
      setSyncingAll(false);
    }
  }, [userId, fetchOverview]);

  const [deleteConnectionId, setDeleteConnectionId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const mutate = useMutate();
  const handleDelete = async () => {
    if (!deleteConnectionId) return;
    setIsDeleting(true);
    const deleted = await mutate(
      `/api/brokerage/connections/${deleteConnectionId}`,
      'DELETE',
      undefined,
      '증권사 연결을 삭제하지 못했습니다'
    );
    setIsDeleting(false);
    if (!deleted) return;
    setDeleteConnectionId(null);
    await fetchOverview();
  };
  const deleteTarget = data?.connections.find((c) => c.id === deleteConnectionId);

  const summary = useMemo(() => {
    const connections = data?.connections ?? [];
    const accountCount = connections.reduce((sum, c) => sum + c.accounts.length, 0);
    const errorCount = connections.filter((c) => c.status === 'ERROR').length;
    return {
      hasConnections: connections.length > 0,
      connectionCount: connections.length,
      accountCount,
      errorCount,
      latest: latestAsOf(connections),
      positions: data?.analysis.positionCount ?? 0,
    };
  }, [data]);
  const connectedBrokers = useMemo(
    () => new Set<Broker>((data?.connections ?? []).map((c) => c.broker).filter((b): b is Broker => b === 'KIS' || b === 'TOSS')),
    [data]
  );
  const canAddBroker = connectedBrokers.size < 2;
  const selectedConnection = useMemo(
    () => {
      const connections = data?.connections ?? [];
      return connections.find((conn) => conn.id === selectedConnectionId) ?? connections[0] ?? null;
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
      setSelectedConnectionId(connections[0].id);
    }
  }, [data?.connections, selectedConnectionId]);

  if (isLoading) {
    return <PageSkeleton />;
  }
  if (!data) return <LoadError message={loadError ?? ''} onRetry={fetchOverview} />;

  return (
    <div className="flex flex-col gap-4 animate-[fadeIn_0.2s_ease-out]">
      {/* 연결이 없으면 0만 늘어놓은 요약 대신 무엇을 할 수 있는지부터 */}
      {(summary.hasConnections || isAddOpen) && <PortfolioHeader
        data={data}
        summary={summary}
        isAddOpen={isAddOpen}
        canAddBroker={canAddBroker}
        syncingAll={syncingAll}
        onSyncAll={handleSyncAll}
        onToggleAdd={() => {
          if (isAddOpen || canAddBroker) setIsAddOpen((v) => !v);
        }}
      />}

      <ConfirmModal
        isOpen={!!deleteTarget}
        title={`${deleteTarget ? brokerName(deleteTarget.broker) : ''} 연결을 삭제할까요?`}
        message="저장된 연결 정보(앱 키)는 바로 지워집니다. 지금까지 모은 자산 기록은 남습니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConnectionId(null)}
      />

      {error && (
        <div className="rounded-[12px] border border-accent-coral/30 bg-accent-coral/10 px-4 py-3 text-sm text-accent-coral">
          {error}
        </div>
      )}

      {isAddOpen && (
        <AddConnectionForm
          userId={userId}
          connectedBrokers={connectedBrokers}
          onDone={async () => {
            setIsAddOpen(false);
            await fetchOverview();
          }}
        />
      )}

      {!summary.hasConnections && !isAddOpen && <EmptyState onAdd={() => setIsAddOpen(true)} />}

      {summary.hasConnections && data && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="flex flex-col gap-4 xl:sticky xl:top-4 xl:self-start">
            <div className="xl:order-2">
              <PortfolioDonut data={data} />
            </div>
            <div className="hidden xl:block xl:order-1">
              <BrokerSelector
                connections={data.connections}
                selectedConnectionId={selectedConnection?.id ?? null}
                onSelect={setSelectedConnectionId}
              />
            </div>
            <div className="xl:order-3">
              <BreakdownPanel data={data} />
            </div>
          </aside>
          <div className="flex min-w-0 flex-col gap-4">
            {/* 좁은 화면은 고르기만 — 금액·상태는 바로 아래 카드에 있어 같은 숫자를 두 번 읽게 된다 */}
            {data.connections.length > 1 && selectedConnection && (
              <Segmented
                label="증권사"
                options={data.connections.map((c) => ({ value: c.id, label: brokerName(c.broker) }))}
                value={selectedConnection.id}
                onChange={setSelectedConnectionId}
                className="xl:hidden"
              />
            )}
            {selectedConnection && (
              <ConnectionCard
                connection={selectedConnection}
                syncingId={syncingId}
                onSync={handleSync}
                onDelete={setDeleteConnectionId}
                onRename={handleRename}
                displayCurrency={displayCurrency}
                onToggleCurrency={() => setDisplayCurrency((c) => (c === 'KRW' ? 'USD' : 'KRW'))}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PortfolioHeader({
  data,
  summary,
  isAddOpen,
  canAddBroker,
  syncingAll,
  onSyncAll,
  onToggleAdd,
}: {
  data: Overview | null;
  summary: {
    hasConnections: boolean;
    connectionCount: number;
    accountCount: number;
    errorCount: number;
    latest: string | null;
    positions: number;
  };
  isAddOpen: boolean;
  canAddBroker: boolean;
  syncingAll: boolean;
  onSyncAll: () => void;
  onToggleAdd: () => void;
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
    monthChange !== null && changeStat('이번 달', monthChange, latest?.changeRate == null ? null : Number(latest.changeRate)),
  ].filter((stat): stat is HeroStat => stat !== false);

  return (
    <div className="-mb-4">
      <SummaryHero
        label="증권 자산"
        value={formatCurrency(Number(data?.totalEquityKrw ?? 0))}
        sub={
          <>
            {formatDateTime(summary.latest)} 기준 · {summary.positions}개 종목
            {summary.errorCount > 0 && <span className="text-accent-coral"> · 연결 오류 {summary.errorCount}곳</span>}
          </>
        }
        stats={stats}
      >
        <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
          {summary.hasConnections && (
            <button type="button" className={ACTION_BTN} disabled={syncingAll} onClick={onSyncAll}>
              <FaSyncAlt className={syncingAll ? 'animate-spin' : ''} />
              {syncingAll ? '동기화 중' : '지금 동기화'}
            </button>
          )}
          {(canAddBroker || isAddOpen) && (
            <button type="button" className={PRIMARY_BTN} onClick={onToggleAdd}>
              {!isAddOpen && <FaPlus />}
              {isAddOpen ? '연결 닫기' : '증권사 추가'}
            </button>
          )}
        </div>
      </SummaryHero>
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <section className={`${CARD} flex flex-col items-center px-5 py-10 text-center`}>
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-accent-purple/15 text-accent-purple">
        <MdAccountBalance aria-hidden className="text-2xl" />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-text-primary">증권 계좌를 연결해보세요</h1>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-text-secondary [word-break:keep-all]">
        보유 종목과 평가금액을 매일 자동으로 가져와 총자산에 더합니다. 조회만 하고 주문은 하지 않습니다.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <BrokerChip broker="KIS" />
        <BrokerChip broker="TOSS" />
      </div>
      <button type="button" className={`${PRIMARY_BTN} mt-6 w-full max-w-xs`} onClick={onAdd}>
        <FaPlus />
        증권사 연결
      </button>
    </section>
  );
}

function BrokerChip({ broker }: { broker: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-bg-secondary px-3 py-1.5 text-xs text-text-secondary">
      <FaBuilding className={broker === 'TOSS' ? 'text-accent-mint' : 'text-accent-blue'} />
      {brokerName(broker)}
    </span>
  );
}

function connectionTotal(connection: Connection): number {
  return connection.accounts.reduce((sum, account) => sum + money(account.totalEquityKrw), 0);
}

function connectionPositions(connection: Connection): number {
  return connection.accounts.reduce((sum, account) => sum + account.positions.length, 0);
}

function connectionLatestAsOf(connection: Connection): string {
  let latest = 0;
  for (const account of connection.accounts) {
    if (!account.asOf) continue;
    latest = Math.max(latest, new Date(account.asOf).getTime());
  }
  return latest ? formatDateTime(new Date(latest).toISOString()) : '동기화 전';
}

function BrokerSelector({
  connections,
  selectedConnectionId,
  onSelect,
}: {
  connections: Connection[];
  selectedConnectionId: string | null;
  onSelect: (connectionId: string) => void;
}) {
  return (
    <section className={CARD}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text-primary">증권사</h2>
        <span className="text-xs text-text-muted">{connections.length}곳</span>
      </div>

      <div className="flex flex-col gap-2">
        {connections.map((connection) => {
          const selected = connection.id === selectedConnectionId;
          const total = connectionTotal(connection);
          const positions = connectionPositions(connection);
          let connPnl: number | null = null;
          let connPnlRate: number | null = null;
          {
            let pnl = 0; let cost = 0; let has = false;
            for (const a of connection.accounts)
              for (const p of a.positions) {
                const v = Number(p.unrealizedPnl ?? 'NaN');
                const mv = Number(p.marketValueKrw);
                if (Number.isFinite(v) && Number.isFinite(mv)) { pnl += v; cost += mv - v; has = true; }
              }
            if (has) { connPnl = pnl; connPnlRate = cost > 0 ? pnl / cost : null; }
          }
          return (
            <button
              key={connection.id}
              type="button"
              aria-pressed={selected}
              className={`min-h-[96px] rounded-[12px] border px-3 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 cursor-pointer ${
                selected
                  ? 'border-accent-blue/60 bg-accent-blue/10'
                  : 'border-[var(--border)] bg-bg-secondary/40 hover:bg-bg-secondary'
              }`}
              onClick={() => onSelect(connection.id)}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      selected ? 'bg-accent-blue/20 text-accent-blue' : 'bg-bg-card text-text-muted'
                    }`}>
                      <FaBuilding />
                    </span>
                    <span className="[overflow-wrap:anywhere] text-sm font-semibold text-text-primary">
                      {brokerName(connection.broker)}
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-text-muted">
                    {connection.accounts.length}개 계좌 · {positions}개 종목
                  </div>
                </div>
                <ConnectionStatus status={connection.status} />
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <span className="tabular-nums text-base font-semibold text-text-primary">
                    {formatCurrency(total)}
                  </span>
                  {connPnl != null && (
                    <div className={`mt-0.5 text-xs tabular-nums ${pnlClass(connPnl)}`}>
                      {pnlMark(connPnl)} {signedCurrency(connPnl)}
                      {connPnlRate != null && ` (${signedPercent(connPnlRate)})`}
                    </div>
                  )}
                </div>
                <span className="min-w-0 text-right text-xs leading-4 text-text-muted">
                  {connectionLatestAsOf(connection)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ConnectionCard({
  connection,
  syncingId,
  onSync,
  onDelete,
  onRename,
  displayCurrency,
  onToggleCurrency,
}: {
  connection: Connection;
  syncingId: string | null;
  onSync: (connectionId: string) => void;
  onDelete: (connectionId: string) => void;
  onRename: (accountId: string, nickname: string) => Promise<boolean>;
  displayCurrency: 'KRW' | 'USD';
  onToggleCurrency: () => void;
}) {
  const total = connectionTotal(connection);
  const positions = connectionPositions(connection);
  const isSyncing = syncingId === connection.id;

  return (
    <section className={CARD}>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-bg-secondary text-accent-blue">
              <FaBuilding />
            </span>
            <h2 className="text-base font-semibold text-text-primary">{brokerName(connection.broker)}</h2>
            {connection.label && <span className="text-xs text-text-muted">{connection.label}</span>}
            <ConnectionStatus status={connection.status} />
          </div>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div className="text-xl font-semibold tabular-nums text-text-primary">
              {formatCurrency(total)}
            </div>
            <div className="text-xs text-text-muted">
              {connection.accounts.length}개 계좌 · {positions}개 종목
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label={`표시 통화 전환, 현재 ${displayCurrency === 'KRW' ? '원화' : '달러'}`}
            type="button"
            onClick={onToggleCurrency}
            className="inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-bg-secondary px-3 py-2 text-xs font-medium tabular-nums text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none cursor-pointer"
          >
            <span className={displayCurrency === 'KRW' ? 'text-text-primary' : 'text-text-muted'}>₩</span>
            <span className="text-text-muted">/</span>
            <span className={displayCurrency === 'USD' ? 'text-text-primary' : 'text-text-muted'}>$</span>
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-bg-secondary px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:bg-bg-card-hover hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            disabled={isSyncing}
            onClick={() => onSync(connection.id)}
          >
            <FaSyncAlt className={isSyncing ? 'animate-spin' : ''} />
            {isSyncing ? '동기화 중' : '동기화'}
          </button>
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-bg-secondary px-3 py-2 text-xs text-text-muted transition-colors hover:bg-accent-coral/15 hover:text-accent-coral focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-coral/70 cursor-pointer"
            onClick={() => onDelete(connection.id)}
            aria-label={`${brokerName(connection.broker)} 연결 삭제`}
            title="삭제"
          >
            <FaTrash />
          </button>
        </div>
      </header>

      {connection.status === 'ERROR' && (
        <div className="mt-3 rounded-[12px] border border-accent-coral/25 bg-accent-coral/10 px-3 py-2 text-xs text-accent-coral">
          마지막 동기화하지 못했습니다{connection.failureReason ? ` (${connection.failureReason})` : ''}
        </div>
      )}

      {connection.accounts.length === 0 ? (
        <div className="mt-4 rounded-[12px] border border-dashed border-[var(--border)] px-4 py-5 text-sm text-text-muted">
          동기화 전
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {connection.accounts.map((acct) => (
            <AccountBlock
              key={acct.id}
              account={acct}
              displayCurrency={displayCurrency}
              onRename={onRename}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ConnectionStatus({ status }: { status: string }) {
  if (status === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-accent-coral/15 px-2.5 py-1 text-xs font-medium text-accent-coral">
        연결 오류
      </span>
    );
  }
  if (status === 'DISABLED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-lg bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-muted">
        비활성
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-accent-mint/15 px-2.5 py-1 text-xs font-medium text-accent-mint">
      <FaCheckCircle />
      활성
    </span>
  );
}

function AccountBlock({
  account,
  displayCurrency,
  onRename,
}: {
  account: Account;
  displayCurrency: 'KRW' | 'USD';
  onRename: (accountId: string, nickname: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(account.nickname ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const ok = await onRename(account.id, draft);
    setSaving(false);
    if (ok) setEditing(false);
  };

  return (
    <div className="max-md:border-t max-md:border-[var(--border)] max-md:pt-4 md:rounded-[12px] md:border md:border-[var(--border)] md:bg-bg-secondary/40 md:p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              {/* text-base(16px)는 필수 — iOS Safari는 16px 미만 입력 필드를 탭하면 페이지를 확대한다 */}
              <input
                autoFocus
                value={draft}
                maxLength={30}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void save();
                  if (e.key === 'Escape') {
                    setDraft(account.nickname ?? '');
                    setEditing(false);
                  }
                }}
                placeholder={account.displayName}
                aria-label="계좌 별명"
                className="min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-bg-card px-2 py-1.5 text-base text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
              />
              <button type="button" className={ACTION_BTN} disabled={saving} onClick={() => void save()}>
                {saving ? '저장 중' : '저장'}
              </button>
              <button
                type="button"
                className={ACTION_BTN}
                disabled={saving}
                onClick={() => {
                  setDraft(account.nickname ?? '');
                  setEditing(false);
                }}
              >
                취소
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <span className="[overflow-wrap:anywhere] text-sm font-medium text-text-secondary">
                {account.nickname?.trim() || account.displayName}
              </span>
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label={`${account.nickname?.trim() || account.displayName} 별명 변경`}
                className="tap-target shrink-0 cursor-pointer p-1 text-text-muted transition-colors hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/70"
              >
                <FaPencilAlt className="text-xs" />
              </button>
            </div>
          )}
          {/* 별명을 붙이면 어느 계좌인지 알 수 없어진다. 계좌번호를 아래에 남긴다. */}
          <div className="mt-1 text-xs text-text-muted">
            {account.nickname?.trim() ? `${account.displayName} · ` : ''}
            {formatDateTime(account.asOf)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:min-w-[300px] sm:text-right">
          <div>
            <div className="text-xs text-text-muted">평가액</div>
            <div className="text-base font-semibold tabular-nums text-text-primary">
              {formatCurrency(money(account.totalEquityKrw))}
            </div>
            {account.dayChangeKrw != null && (
              <div className={`mt-0.5 text-xs tabular-nums ${pnlClass(Number(account.dayChangeKrw))}`}>
                {pnlMark(Number(account.dayChangeKrw))} {signedCurrency(Number(account.dayChangeKrw))} ({percent(account.dayChangeRate)})
              </div>
            )}
          </div>
          <div>
            <div className="text-xs text-text-muted">현금</div>
            <div className="text-base tabular-nums text-text-secondary">
              {formatCurrency(money(account.cashKrw))}
            </div>
            {/* 원화만 있으면 위 금액과 같은 말이다 */}
            {account.cashBalances.some((cash) => cash.currency !== 'KRW') && (
              <div className="mt-1 flex flex-col gap-0.5 sm:items-end">
                {account.cashBalances.map((cash) => (
                  <div key={cash.currency} className="text-xs tabular-nums text-text-muted">
                    {formatCashBalance(cash)}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {account.positions.length === 0 ? (
        <div className="mt-3 border-t border-[var(--border)] pt-3 text-xs text-text-muted">보유 종목 없음</div>
      ) : (
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <div className="divide-y divide-[var(--border)] md:hidden">
            {account.positions.map((p) => (
              <PositionCard key={`${p.symbol}:${p.market ?? ''}`} position={p} displayCurrency={displayCurrency} />
            ))}
          </div>

          <div className="hidden md:block">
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
                  <th className="font-normal py-2 text-right">평가액</th>
                  <th className="font-normal py-2 text-right">평가손익</th>
                </tr>
              </thead>
              <tbody>
                {account.positions.map((p) => {
                  const pnl = displayPnl(p, displayCurrency);
                  const pnlRate = p.unrealizedPnl == null ? null : pnlPercent(Number(p.unrealizedPnl), p.marketValueKrw);
                  return (
                    <tr key={`${p.symbol}:${p.market ?? ''}`} className="border-t border-[var(--border)]">
                      <td className="py-2.5 pr-3">
                        <div className="[overflow-wrap:anywhere] font-medium text-text-primary">{p.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                          <span>{p.symbol}</span>
                          {p.market && <span>{p.market}</span>}
                          {p.currency !== 'KRW' && <span className="rounded-lg bg-bg-card px-2 py-0.5">{p.currency}</span>}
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
      <span>{pnlMark(pnl)} {formatPnlValue(pnl, displayCurrency)}</span>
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
          {pnlMark(dc.rate)} {dc.delta} ({signedPercent(dc.rate)})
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
      <div className="mt-1 flex items-center justify-between gap-3 text-xs">
        <div className="tabular-nums text-text-muted">
          {position.name && position.name !== position.symbol ? `${position.symbol} · ` : ''}
          {position.quantity}주
        </div>
        <div className={`shrink-0 whitespace-nowrap text-right tabular-nums font-medium ${pnlClass(pnl)}`}>
          {position.unrealizedPnl == null ? '-' : `${formatPnlValue(pnl, displayCurrency)}${pnlRate ? ` (${pnlRate})` : ''}`}
        </div>
      </div>
    </div>
  );
}

const POSITION_COLORS = ['#60a5fa', '#4ade80', '#a78bfa', '#ff6b6b', '#fbbf24', '#38bdf8', '#f472b6', '#34d399', '#fb923c', '#818cf8'];

function PortfolioDonut({ data }: { data: Overview }) {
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
      color: POSITION_COLORS[i],
    })),
    ...(rest.length > 0
      ? [{ name: '기타', value: rest.reduce((s, p) => s + p.value, 0), color: 'var(--text-muted)' }]
      : []),
  ];
  const total = entries.reduce((s, e) => s + e.value, 0);

  if (entries.length === 0 || total <= 0) return null;

  return (
    <section className={CARD}>
      <h2 className="mb-3 text-base font-semibold text-text-primary">종목 비중</h2>
      <div className="relative flex justify-center">
        <Donut slices={entries.map((e, i) => ({ id: String(i), value: e.value, color: e.color }))} size={160} thickness={22} />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-xs text-text-muted">종목 합계</div>
          <div className="text-sm font-semibold tabular-nums text-text-primary">
            {formatCurrency(total)}
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {entries.map((e, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs text-text-secondary">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: e.color }} />
            {e.name}
            <span className="text-text-muted tabular-nums">
              {((e.value / total) * 100).toFixed(0)}%
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}


function BreakdownPanel({ data }: { data: Overview }) {
  return (
    <section className={CARD}>
      <div className="mb-4 flex items-center gap-2">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent-mint/15 text-accent-mint">
          <FaWallet />
        </span>
        <h2 className="text-base font-semibold text-text-primary">자산 구성</h2>
      </div>
      <Breakdown title="증권사" rows={data.analysis.brokerBreakdown.map((r) => ({
        label: brokerName(r.broker),
        value: r.totalEquityKrw,
      }))} />
      <div className="my-4 border-t border-[var(--border)]" />
      <Breakdown title="통화" rows={data.analysis.currencyBreakdown.map((r) => ({
        label: r.currency,
        value: r.marketValueKrw,
      }))} />
    </section>
  );
}

function Breakdown({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
  const values = rows.map((r) => ({ ...r, numericValue: money(r.value) }));
  const total = values.reduce((sum, row) => sum + row.numericValue, 0);
  const colorClasses = ['bg-accent-blue', 'bg-accent-mint', 'bg-accent-purple', 'bg-accent-coral', 'bg-accent-yellow'];

  return (
    <div>
      <h3 className="mb-2 text-xs font-medium text-text-muted">{title}</h3>
      {values.length === 0 || total <= 0 ? (
        <div className="text-xs text-text-muted">데이터 없음</div>
      ) : (
        <div>
          <div className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-bg-secondary" aria-hidden="true">
            {values.map((row, idx) => {
              const ratio = (row.numericValue / total) * 100;
              return (
                <div
                  key={row.label}
                  className={`h-full ${colorClasses[idx % colorClasses.length]}`}
                  style={{ width: `${ratio}%` }}
                  title={`${row.label} ${ratio.toFixed(1)}%`}
                />
              );
            })}
          </div>
          <div className="flex flex-col gap-2.5">
            {values.map((row, idx) => {
              const ratio = (row.numericValue / total) * 100;
              const displayRatio = ratio < 0.1 && ratio > 0 ? '<0.1%' : `${ratio.toFixed(1)}%`;

              return (
                <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorClasses[idx % colorClasses.length]}`} />
                    <span className="[overflow-wrap:anywhere] text-text-secondary">{row.label}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular-nums text-text-primary">{displayRatio}</div>
                    <div className="mt-0.5 tabular-nums text-xs text-text-muted">
                      {formatCurrency(row.numericValue)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function AddConnectionForm({
  userId,
  connectedBrokers,
  onDone,
}: {
  userId: string;
  connectedBrokers: Set<Broker>;
  onDone: () => void | Promise<void>;
}) {
  const availableBrokers = useMemo(
    () => (['TOSS', 'KIS'] as const).filter((item) => !connectedBrokers.has(item)),
    [connectedBrokers]
  );
  const [broker, setBroker] = useState<Broker>(availableBrokers[0] ?? 'KIS');
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [accountSeq, setAccountSeq] = useState('');
  const [label, setLabel] = useState('');
  const [paper, setPaper] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (connectedBrokers.has(broker)) {
      setBroker(availableBrokers[0] ?? 'KIS');
    }
  }, [availableBrokers, broker, connectedBrokers]);

  if (availableBrokers.length === 0) {
    return (
      <section className={CARD}>
        <h2 className="text-base font-semibold text-text-primary">연결 가능한 증권사가 없습니다</h2>
        <div className="mt-2 text-sm text-text-muted">한국투자증권과 토스증권이 이미 연결되어 있습니다.</div>
      </section>
    );
  }

  const credentials =
    broker === 'KIS'
      ? { appKey, appSecret, accountNo, paper }
      : { clientId, clientSecret, accountSeq: accountSeq || undefined };
  const filled = broker === 'KIS' ? appKey && appSecret && accountNo : clientId && clientSecret;

  const test = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/brokerage/connections/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ broker, credentials }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(errorText(j.error, '연결을 확인하지 못했습니다'));
      setMsg({ kind: 'ok', text: '연결 성공' });
    } catch (e) {
      setMsg({ kind: 'err', text: errorText(e, '연결을 확인하지 못했습니다') });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/brokerage/connections', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ broker, label: label || null, credentials }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(errorText(j.error, '저장하지 못했습니다'));
      await onDone();
    } catch (e) {
      setMsg({ kind: 'err', text: errorText(e, '저장하지 못했습니다') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={CARD}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-text-primary">{brokerName(broker)} 연결</h2>
          <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-text-muted">
            <FaLock />
            서버 암호화 저장
          </div>
        </div>
        <div className="inline-flex rounded-lg bg-bg-secondary p-1">
          {(['TOSS', 'KIS'] as const).map((item) => {
            const disabled = connectedBrokers.has(item);
            return (
              <BrokerSelectButton
                key={item}
                broker={item}
                selected={broker === item}
                disabled={disabled}
                onSelect={() => {
                  setBroker(item);
                  setMsg(null);
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {broker === 'KIS' ? (
          <>
            {/* 사용자가 증권사 발급 화면과 맞춰 볼 수 있게 원래 이름을 괄호로 남긴다 */}
            <Field label="앱 키 (App Key)" value={appKey} onChange={setAppKey} autoComplete="off" />
            <Field label="앱 시크릿 (App Secret)" value={appSecret} onChange={setAppSecret} type="password" autoComplete="off" />
            <Field label="계좌번호" value={accountNo} onChange={setAccountNo} placeholder="12345678-01" autoComplete="off" />
            <label className="flex min-h-[46px] items-center gap-2 rounded-lg border border-[var(--border)] bg-bg-secondary px-3 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={paper}
                onChange={(e) => setPaper(e.target.checked)}
                className="accent-accent-blue"
              />
              모의투자 계좌
            </label>
          </>
        ) : (
          <>
            <Field label="클라이언트 ID (client_id)" value={clientId} onChange={setClientId} autoComplete="off" />
            <Field label="클라이언트 시크릿 (client_secret)" value={clientSecret} onChange={setClientSecret} type="password" autoComplete="off" />
            <Field label="계좌 순번 (accountSeq, 선택)" value={accountSeq} onChange={setAccountSeq} placeholder="비워 두면 전체 계좌" autoComplete="off" />
          </>
        )}
        <Field label="별칭" value={label} onChange={setLabel} placeholder="선택" />
      </div>

      {msg && (
        <div className={`mt-3 text-xs ${msg.kind === 'ok' ? 'text-accent-mint' : 'text-accent-coral'}`}>
          {msg.text}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={ACTION_BTN} disabled={busy || !filled} onClick={test}>
          <FaCheckCircle />
          연결 테스트
        </button>
        <button type="button" className={PRIMARY_BTN} disabled={busy || !filled} onClick={save}>
          {busy ? '처리 중' : '저장'}
        </button>
      </div>
    </section>
  );
}

function BrokerSelectButton({
  broker,
  selected,
  disabled,
  onSelect,
}: {
  broker: Broker;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        selected ? 'bg-accent-blue/20 text-accent-blue' : 'text-text-muted hover:text-text-secondary'
      }`}
      onClick={onSelect}
    >
      {brokerName(broker)}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  return (
    <label>
      <span className={LABEL}>{label}</span>
      <input
        className={FIELD}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
