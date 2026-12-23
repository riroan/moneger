'use client';

import { useCallback, useState } from 'react';
import { FaPlus } from 'react-icons/fa';
import { MdClose, MdCreditCard, MdKeyboardArrowDown, MdSwapHoriz } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { useModalStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import AccountFormSheet from './AccountFormSheet';
import BalanceSheet from './BalanceSheet';
import TransferSheet from './TransferSheet';
import {
  KIND_LABELS,
  STALE_DAYS,
  confirmedLabel,
  daysSince,
  type Account,
  type AccountHistoryEntry,
  type CashOverview,
} from './types';
import { EmptyState, LoadError, PageSkeleton, SummaryHero } from '@/components/common';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';

const CARD = 'bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px]';
const MUTED_BTN =
  'min-h-11 rounded-lg bg-bg-card px-3.5 text-sm text-text-muted transition-colors hover:bg-bg-card-hover hover:text-text-secondary cursor-pointer';

type SheetState =
  | { type: 'form'; account: Account | null; presetLiving?: boolean }
  | { type: 'balance'; account: Account }
  | { type: 'transfer'; toId?: string }
  | null;

interface Goal {
  id: string;
  name: string;
  accountId: string | null;
}

function shortDate(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

export default function AccountsTab() {
  const { data, isLoading, error, refetch } = useApi<{ accounts: Account[]; cash: CashOverview | null }>('/api/accounts');
  const { data: goalData, refetch: refetchGoals } = useApi<Goal[]>('/api/savings');
  const accounts = data?.accounts ?? [];
  const cash = data?.cash ?? null;
  const goals = goalData ?? [];
  const [sheet, setSheet] = useState<SheetState>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, AccountHistoryEntry[]>>({});
  const openTransactionModal = useModalStore((s) => s.openTransactionModal);
  const { showToast } = useToast();
  const mutate = useMutate();

  const fetchHistory = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/accounts/${id}/history`);
      const json = await res.json();
      if (json.success) setHistory((h) => ({ ...h, [id]: json.data }));
    } catch {
      // 기록은 보조 정보라 실패해도 조용히
    }
  }, []);

  const refresh = () => {
    void refetch();
    void refetchGoals();
    if (expandedId) fetchHistory(expandedId);
  };

  const toggle = (id: string) => {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    if (next) fetchHistory(next);
  };

  const [confirmUnlink, setConfirmUnlink] = useState<string | null>(null);

  const [transferToDelete, setTransferToDelete] = useState<Extract<AccountHistoryEntry, { type: 'transfer' }> | null>(null);
  const [isDeletingTransfer, setIsDeletingTransfer] = useState(false);
  const deleteTransfer = async () => {
    if (!transferToDelete) return;
    setIsDeletingTransfer(true);
    const deleted = await mutate(`/api/accounts/transfers/${transferToDelete.id}`, 'DELETE', undefined, '이체 기록을 삭제하지 못했습니다');
    setIsDeletingTransfer(false);
    setTransferToDelete(null);
    if (!deleted) return;
    showToast('이체 기록을 삭제했습니다', 'success');
    refresh();
  };

  const linkGoal = async (goalId: string, accountId: string | null) => {
    setConfirmUnlink(null);
    const saved = await mutate('/api/accounts/goal-link', 'POST', { goalId, accountId }, '연결하지 못했습니다');
    if (!saved) return;
    showToast(accountId ? '저축 목표를 연결했습니다' : '연결을 풀었습니다', 'success');
    refresh();
  };

  if (isLoading) return <PageSkeleton heroRows={0} rows={3} />;
  if (!data) return <LoadError message={error ?? ''} onRetry={refetch} />;

  const living = accounts.find((a) => a.isLiving) ?? null;
  const storage = accounts.filter((a) => !a.isLiving);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const livingDays = living ? daysSince(living.confirmedAt) : null;
  const livingStale = living !== null && (livingDays === null || livingDays >= STALE_DAYS);

  const renderRow = (account: Account) => {
    const expanded = expandedId === account.id;
    const entries = history[account.id];
    const linkable = goals.filter((g) => g.accountId === null);
    return (
      <li key={account.id} className="flat-row rounded-[14px] bg-bg-secondary">
        <button
          type="button"
          onClick={() => toggle(account.id)}
          aria-expanded={expanded}
          className="w-full min-h-11 flex items-start justify-between gap-3 py-4 sm:px-4 text-left cursor-pointer"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-medium break-all">{account.name}</span>
              <span className="text-xs px-1.5 py-0.5 rounded-lg whitespace-nowrap bg-bg-card text-text-muted">
                {account.isLiving ? '생활' : KIND_LABELS[account.kind]}
              </span>
            </span>
            <span className="block text-xs text-text-muted mt-1">
              {account.institution ? `${account.institution} · ` : ''}
              {confirmedLabel(account.confirmedAt)}
              {account.linkedGoals.length > 0 && ` · 목표 ${account.linkedGoals.map((g) => g.name).join(', ')}`}
            </span>
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <span className="text-sm sm:text-base font-semibold tabular-nums">{formatCurrency(account.balance)}</span>
            <MdKeyboardArrowDown
              aria-hidden
              className={`text-lg text-text-muted transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {expanded && (
          <div className="pb-4 sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setSheet({ type: 'balance', account })} className={MUTED_BTN}>
                {account.isLiving ? '잔액 맞추기' : '잔액 갱신'}
              </button>
              {accounts.length > 1 && (
                <button type="button" onClick={() => setSheet({ type: 'transfer', toId: account.isLiving ? undefined : account.id })} className={MUTED_BTN}>
                  {account.isLiving ? '이체' : '이 계좌로 옮기기'}
                </button>
              )}
              <button type="button" onClick={() => setSheet({ type: 'form', account })} className={MUTED_BTN}>
                수정
              </button>
            </div>

            {!account.isLiving && (
              <div className="mt-4">
                <p className="text-xs font-medium text-text-secondary mb-2">이 계좌에 모으는 저축 목표</p>
                {account.linkedGoals.length > 0 && (
                  <ul className="flex flex-col gap-1.5 mb-2">
                    {account.linkedGoals.map((g) => (
                      <li key={g.id} className="rounded-lg bg-bg-card px-3">
                        <div className="flex items-center justify-between gap-2 min-h-11">
                          <span className="text-sm [overflow-wrap:anywhere]">{g.name}</span>
                          <button
                            type="button"
                            onClick={() => setConfirmUnlink(confirmUnlink === g.id ? null : g.id)}
                            aria-label={`${g.name} 연결 풀기`}
                            aria-expanded={confirmUnlink === g.id}
                            className="tap-target text-xs text-text-muted hover:text-accent-coral cursor-pointer"
                          >
                            연결 풀기
                          </button>
                        </div>
                        {confirmUnlink === g.id && (
                          <div className="pb-3">
                            {/* 연결을 풀면 목표 금액이 다시 따로 자산에 잡히고, 연결 뒤 저축하기는 이 계좌 잔액에서 빠진다 */}
                            <p className="text-xs leading-relaxed text-text-secondary">
                              연결을 풀면 목표 금액이 이 계좌와 따로 자산에 다시 더해지고, 연결한 뒤의 저축하기는 이 계좌 잔액에서 빠집니다.
                              돈이 실제로 이 계좌에 있다면 연결을 유지해주세요.
                            </p>
                            <div className="mt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => linkGoal(g.id, null)}
                                className="min-h-11 rounded-lg bg-accent-coral/15 px-3.5 text-sm text-accent-coral cursor-pointer"
                              >
                                연결 풀기
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmUnlink(null)}
                                className="min-h-11 px-3 text-sm text-text-muted cursor-pointer"
                              >
                                그대로 두기
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {linkable.length > 0 ? (
                  <select
                    aria-label={`${account.name}에 저축 목표 연결`}
                    value=""
                    onChange={(e) => e.target.value && linkGoal(e.target.value, account.id)}
                    className="w-full min-h-11 rounded-lg border border-[var(--border)] bg-bg-card px-3 text-sm text-text-secondary"
                  >
                    <option value="">+ 저축 목표 연결</option>
                    {linkable.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                ) : (
                  account.linkedGoals.length === 0 && <p className="text-xs text-text-muted">연결할 저축 목표가 없습니다.</p>
                )}
                <p className="text-xs text-text-muted mt-2 leading-relaxed">
                  연결하면 저축하기가 생활 계좌에서 이 계좌로 옮긴 돈이 되고, 자산에서는 목표 금액 대신 계좌 잔액으로 한 번만 셉니다.
                </p>
              </div>
            )}

            <div className="mt-4">
              <p className="text-xs font-medium text-text-secondary mb-2">최근 기록</p>
              {!entries ? (
                <p className="text-xs text-text-muted">불러오는 중...</p>
              ) : entries.length === 0 ? (
                <p className="text-xs text-text-muted">기록이 없습니다.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {entries.slice(0, 8).map((e) => (
                    <li
                      key={`${e.type}-${e.id}`}
                      className={`flex justify-between gap-3 text-xs ${e.type === 'transfer' ? 'min-h-11 items-center' : 'items-baseline'}`}
                    >
                      <span className="text-text-muted min-w-0 [overflow-wrap:anywhere]">
                        <span className="tabular-nums">{shortDate(e.date)}</span>{' '}
                        {e.type === 'balance'
                          ? account.isLiving && e.adjustment !== null && e.adjustment !== 0
                            ? `잔액 맞춤 (보정 ${formatSignedCurrency(e.adjustment)})`
                            : '잔액 확인'
                          : e.type === 'deposit'
                            ? `저축하기 · ${e.goalName}`
                            : `${e.direction === 'in' ? '←' : '→'} ${e.counterpart}${e.note ? ` · ${e.note}` : ''}`}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                      {/* 잔액 확인은 그때의 잔액, 이체·저축하기는 증감 — 잔액은 '잔액' 머리말로 구분 */}
                      <span
                        className={`tabular-nums whitespace-nowrap ${
                          e.type === 'balance'
                            ? 'text-text-muted'
                            : e.type === 'deposit' || e.direction === 'in'
                              ? 'text-accent-mint'
                              : 'text-text-secondary'
                        }`}
                      >
                        {e.type === 'balance'
                          ? `잔액 ${formatCurrency(e.amount)}`
                          : e.type === 'deposit' || e.direction === 'in'
                            ? `+${formatCurrency(e.amount)}`
                            : `-${formatCurrency(e.amount)}`}
                      </span>
                      {e.type === 'transfer' && (
                        <button
                          type="button"
                          onClick={() => setTransferToDelete(e)}
                          aria-label={`${shortDate(e.date)} ${e.counterpart} 이체 ${formatCurrency(e.amount)} 삭제`}
                          className="-mr-3 inline-flex h-11 w-11 items-center justify-center text-base text-text-muted hover:text-accent-coral cursor-pointer"
                        >
                          <MdClose aria-hidden />
                        </button>
                      )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <SummaryHero label="계좌 잔액 합계" value={formatCurrency(total)} sub={`계좌 ${accounts.length}개 · 자산 현황에 포함됩니다`}>
        {/* 생활 계좌는 아래 목록 첫 줄에 있다. 여기엔 할 일이 있을 때만(등록·맞추기) */}
        {living && (livingStale || (cash && cash.cashMonthEnd !== living.balance)) && (
          <div className="mt-3 border-t border-[var(--border)] pt-3">
            {cash && cash.cashMonthEnd !== living.balance && (
              // 홈 '잔액'은 이번 달 말 기준이라 남은 날짜로 넣어 둔 예정 내역까지 반영된다
              <p className="text-xs text-text-muted tabular-nums">
                이번 달 예정 내역까지 반영하면 {living.name} 월말 {formatCurrency(cash.cashMonthEnd)} (홈 잔액)
              </p>
            )}
            {livingStale && (
              <>
                <p className="text-xs text-accent-yellow">
                  {livingDays === null
                    ? `${living.name} 잔액을 아직 맞춘 적 없습니다`
                    : `${living.name} 잔액을 맞춘 지 ${livingDays}일이 지났습니다`}
                </p>
                <button
                  type="button"
                  onClick={() => setSheet({ type: 'balance', account: living })}
                  className="mt-2 min-h-11 w-full rounded-[10px] bg-accent-blue/15 text-sm font-medium text-accent-blue cursor-pointer sm:w-auto sm:px-6"
                >
                  통장 잔액 맞추기
                </button>
              </>
            )}
          </div>
        )}
        {!living && (
          <div className="mt-3 border-t border-[var(--border)] pt-3">
            <p className="text-sm text-text-muted leading-relaxed">
              월급 받고 카드값이 빠지는 통장을 등록하면, Moneger 잔액을 실제 통장 잔액에 맞출 수 있습니다.
            </p>
            <button
              type="button"
              onClick={() => setSheet({ type: 'form', account: null, presetLiving: true })}
              className="mt-2 min-h-11 w-full rounded-[10px] bg-accent-blue/15 text-sm font-medium text-accent-blue cursor-pointer sm:w-auto sm:px-6"
            >
              생활 계좌 등록
            </button>
          </div>
        )}
      </SummaryHero>

      <div className={`${CARD} p-4`}>
        <div className="flex items-center justify-between mb-4 gap-2">
          <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
            <MdCreditCard className="text-lg sm:text-xl text-accent-blue" /> 계좌
            <span className="text-xs sm:text-sm text-text-muted font-normal">({accounts.length})</span>
          </h2>
          <div className="flex items-center gap-3">
            {accounts.length > 1 && (
              <button
                type="button"
                onClick={() => setSheet({ type: 'transfer' })}
                className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
              >
                <MdSwapHoriz className="text-base" /> 이체
              </button>
            )}
            <button
              type="button"
              onClick={() => setSheet({ type: 'form', account: null })}
              aria-label="계좌 추가"
              className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
            >
              <FaPlus className="text-xs" /> 추가
            </button>
          </div>
        </div>

        {accounts.length === 0 ? (
          <EmptyState action={{ label: '계좌 추가', onClick: () => setSheet({ type: 'form', account: null }) }}>
            예금·적금·파킹통장처럼 돈을 모아 두는 계좌를 등록하면 잔액이 자산 현황에 들어갑니다
          </EmptyState>
        ) : (
          <ul className="flat-list flex flex-col gap-3">
            {living && renderRow(living)}
            {storage.map(renderRow)}
          </ul>
        )}
      </div>

      {sheet?.type === 'form' && (
        <AccountFormSheet
          account={sheet.account}
          presetLiving={sheet.presetLiving}
          hasLiving={living !== null}
          recordedNow={cash?.recordedNow ?? null}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            refresh();
          }}
          onDeleted={() => {
            setSheet(null);
            // 지운 계좌의 기록은 다시 찾지 않는다
            setExpandedId(null);
            void refetch();
            void refetchGoals();
            showToast('계좌를 삭제했습니다', 'success');
          }}
        />
      )}
      {sheet?.type === 'balance' && (
        <BalanceSheet
          account={sheet.account}
          onClose={() => setSheet(null)}
          onSaved={(adjustment) => {
            setSheet(null);
            if (sheet.account.isLiving) {
              showToast(adjustment === 0 ? '잔액이 딱 맞습니다' : `잔액을 맞췄습니다 (보정 ${formatSignedCurrency(adjustment)})`, 'success');
            }
            refresh();
          }}
          onAddTransaction={
            sheet.account.isLiving
              ? () => {
                  setSheet(null);
                  openTransactionModal();
                }
              : undefined
          }
        />
      )}
      <ConfirmModal
        isOpen={transferToDelete !== null}
        title="이체 기록을 삭제할까요?"
        message="이 이체를 뺀 잔액으로 두 계좌를 다시 계산합니다. 되돌릴 수 없습니다."
        confirmText="삭제"
        isLoading={isDeletingTransfer}
        onConfirm={deleteTransfer}
        onCancel={() => setTransferToDelete(null)}
      />
      {sheet?.type === 'transfer' && (
        <TransferSheet
          accounts={accounts}
          defaultToId={sheet.toId}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            showToast('이체를 기록했습니다', 'success');
            refresh();
          }}
        />
      )}
    </div>
  );
}
