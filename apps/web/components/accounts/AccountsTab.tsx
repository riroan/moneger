'use client';

import { useCallback, useEffect, useState } from 'react';
import { FaPlus } from 'react-icons/fa';
import { MdCreditCard, MdKeyboardArrowDown, MdSwapHoriz } from 'react-icons/md';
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
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cash, setCash] = useState<CashOverview | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, AccountHistoryEntry[]>>({});
  const openTransactionModal = useModalStore((s) => s.openTransactionModal);
  const transactionVersion = useModalStore((s) => s.transactionVersion);
  const { showToast } = useToast();

  const fetchAccounts = useCallback(async () => {
    try {
      const [accRes, goalRes] = await Promise.all([fetch('/api/accounts'), fetch('/api/savings')]);
      const accJson = await accRes.json();
      if (accJson.success) {
        setAccounts(accJson.data.accounts);
        setCash(accJson.data.cash);
      }
      if (goalRes.ok) {
        const goalJson = await goalRes.json();
        if (goalJson.success) setGoals(goalJson.data);
      }
    } catch {
      // 목록을 못 불러오면 빈 화면 — 다시 열면 재시도
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchHistory = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/accounts/${id}/history`);
      const json = await res.json();
      if (json.success) setHistory((h) => ({ ...h, [id]: json.data }));
    } catch {
      // 기록은 보조 정보라 실패해도 조용히
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts, transactionVersion]);

  const refresh = () => {
    fetchAccounts();
    if (expandedId) fetchHistory(expandedId);
  };

  const toggle = (id: string) => {
    const next = expandedId === id ? null : id;
    setExpandedId(next);
    if (next) fetchHistory(next);
  };

  const [confirmUnlink, setConfirmUnlink] = useState<string | null>(null);

  const linkGoal = async (goalId: string, accountId: string | null) => {
    setConfirmUnlink(null);
    const res = await fetch('/api/accounts/goal-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ goalId, accountId }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      showToast(json.error || '연결하지 못했습니다', 'error');
      return;
    }
    showToast(accountId ? '저축 목표를 연결했습니다' : '연결을 풀었습니다', 'success');
    refresh();
  };

  if (isLoading) return null;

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
      <li key={account.id} className="rounded-[14px] bg-bg-secondary">
        <button
          type="button"
          onClick={() => toggle(account.id)}
          aria-expanded={expanded}
          className="w-full min-h-11 flex items-start justify-between gap-3 p-4 text-left cursor-pointer"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-medium break-all">{account.name}</span>
              <span className="text-xs px-1.5 py-0.5 rounded-full whitespace-nowrap bg-bg-card text-text-muted">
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
          <div className="px-4 pb-4">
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
                          <span className="text-sm truncate">{g.name}</span>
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
                              돈이 실제로 이 계좌에 있다면 연결을 유지하세요.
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
                    <li key={`${e.type}-${e.id}`} className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="text-text-muted min-w-0 truncate">
                        <span className="tabular-nums">{shortDate(e.date)}</span>{' '}
                        {e.type === 'balance'
                          ? account.isLiving && e.adjustment !== null && e.adjustment !== 0
                            ? `잔액 맞춤 (보정 ${formatSignedCurrency(e.adjustment)})`
                            : '잔액 확인'
                          : e.type === 'deposit'
                            ? `저축하기 · ${e.goalName}`
                            : `${e.direction === 'in' ? '←' : '→'} ${e.counterpart}${e.note ? ` · ${e.note}` : ''}`}
                      </span>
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
    <div className="animate-[fadeIn_0.5s_ease-out]">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <div className={`${CARD} p-4 sm:p-5`}>
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">계좌 잔액 합계</p>
          <p className="text-xl sm:text-3xl font-bold text-text-primary tabular-nums">{formatCurrency(total)}</p>
          <p className="text-xs text-text-muted mt-1">계좌 {accounts.length}개 · 자산 현황에 포함됩니다</p>
        </div>

        <div className={`${CARD} p-4 sm:p-5`}>
          <p className="text-xs sm:text-sm text-text-secondary mb-1.5">생활 계좌</p>
          {living ? (
            <>
              <p className="text-xl sm:text-3xl font-bold text-text-primary tabular-nums">{formatCurrency(living.balance)}</p>
              <p className={`text-xs mt-1 ${livingStale ? 'text-accent-yellow' : 'text-text-muted'}`}>
                {livingDays === null ? '아직 맞춘 적 없습니다' : `${confirmedLabel(living.confirmedAt).replace(' 확인', '')} 맞춤`}
                {living.lastAdjustment !== null && living.lastAdjustment !== 0 && ` · 보정 ${formatSignedCurrency(living.lastAdjustment)}`}
                {' · 이후 내역 반영'}
              </p>
              {cash && cash.cashMonthEnd !== living.balance && (
                // 홈 '잔액'은 이번 달 말 기준이라 남은 날짜로 넣어 둔 예정 내역까지 반영된다
                <p className="text-xs text-text-muted mt-1 tabular-nums">
                  이번 달 예정 내역까지 반영하면 월말 {formatCurrency(cash.cashMonthEnd)} (홈 잔액)
                </p>
              )}
              {livingStale && (
                <button
                  type="button"
                  onClick={() => setSheet({ type: 'balance', account: living })}
                  className="mt-3 min-h-11 w-full rounded-[10px] border border-dashed border-[var(--border)] text-sm font-medium text-text-secondary hover:bg-bg-card-hover cursor-pointer"
                >
                  통장 잔액 맞추기
                </button>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-text-muted leading-relaxed">
                월급 받고 카드값이 빠지는 통장을 등록하면, Moneger 잔액을 실제 통장 잔액에 맞출 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() => setSheet({ type: 'form', account: null, presetLiving: true })}
                className="mt-3 min-h-11 w-full rounded-[10px] border border-dashed border-[var(--border)] text-sm font-medium text-text-secondary hover:bg-bg-card-hover cursor-pointer"
              >
                생활 계좌 등록
              </button>
            </>
          )}
        </div>
      </div>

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
          <p className="text-sm text-text-muted py-8 text-center leading-relaxed">
            예금·적금·파킹통장처럼 돈을 모아 두는 계좌를 등록하면
            <br className="hidden sm:block" /> 잔액이 자산 현황에 들어갑니다.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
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
