'use client';

import { useState } from 'react';
import { MdClose, MdSwapHoriz } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { useModalStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import AccountFormSheet from './AccountFormSheet';
import BalanceSheet from './BalanceSheet';
import BalancesSheet from './BalancesSheet';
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
import { ACCOUNT_LIMITS } from '@/lib/constants';
import { CARD, CardAction, CardTitle, DisclosureRow, DotList, EmptyState, History, HistoryRow, ListAddButton, LoadError, PageColumns, PageSkeleton, QuietButton, RowActions, SelectBox, SummaryHero } from '@/components/common';
import { formatListDay } from '@/utils/formatters';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import { DOT } from '@/lib/utils/dot';

type SheetState =
  | { type: 'form'; account: Account | null; presetLiving?: boolean }
  | { type: 'balance'; account: Account }
  | { type: 'balances' }
  | { type: 'transfer'; toId?: string }
  | null;

interface Goal {
  id: string;
  name: string;
  accountId: string | null;
}

export default function AccountsTab() {
  const { data, isLoading, error, refetch } = useApi<{ accounts: Account[]; cash: CashOverview | null }>('/api/accounts');
  const { data: goalData, refetch: refetchGoals } = useApi<Goal[]>('/api/savings');
  const accounts = data?.accounts ?? [];
  const cash = data?.cash ?? null;
  const goals = goalData ?? [];
  const [sheet, setSheet] = useState<SheetState>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { data: history, error: historyError, refetch: refetchHistory } = useApi<AccountHistoryEntry[]>(expandedId && `/api/accounts/${expandedId}/history`);
  const openTransactionModal = useModalStore((s) => s.openTransactionModal);
  const { showToast } = useToast();
  const mutate = useMutate();

  const refresh = () => {
    void refetch();
    void refetchGoals();
    void refetchHistory();
  };

  const toggle = (id: string) => setExpandedId(expandedId === id ? null : id);

  const [confirmUnlink, setConfirmUnlink] = useState<{ id: string; name: string } | null>(null);
  const [isUnlinking, setIsUnlinking] = useState(false);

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

  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const deleteAccount = async () => {
    if (!accountToDelete) return;
    setIsDeletingAccount(true);
    const deleted = await mutate(`/api/accounts/${accountToDelete.id}`, 'DELETE', undefined, '계좌를 삭제하지 못했습니다', '계좌를 삭제했습니다');
    setIsDeletingAccount(false);
    setAccountToDelete(null);
    if (!deleted) return;
    // 지운 계좌의 기록은 다시 찾지 않는다
    setExpandedId(null);
    void refetch();
    void refetchGoals();
  };

  const linkGoal = async (goalId: string, accountId: string | null) => {
    const saved = await mutate('/api/accounts/goal-link', 'POST', { goalId, accountId }, accountId ? '연결하지 못했습니다' : '연결을 풀지 못했습니다');
    if (!saved) return;
    showToast(accountId ? '저축 목표를 연결했습니다' : '연결을 풀었습니다', 'success');
    refresh();
  };

  if (isLoading) return <PageSkeleton />;
  if (!data) return <LoadError message={error ?? ''} onRetry={refetch} />;

  const living = accounts.find((a) => a.isLiving) ?? null;
  const storage = accounts.filter((a) => !a.isLiving);
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const livingDays = living ? daysSince(living.confirmedAt) : null;
  const livingStale = living !== null && (livingDays === null || livingDays >= STALE_DAYS);

  const renderRow = (account: Account) => {
    const expanded = expandedId === account.id;
    const entries = expanded ? history?.slice(0, 8) : undefined;
    // 지우기(×)가 있는 이체와 섞이면 없는 줄도 그 자리를 비워 금액 끝을 맞춘다
    const slot = entries?.some((e) => e.type === 'transfer') ? null : undefined;
    const linkable = goals.filter((g) => g.accountId === null);
    return (
      <DisclosureRow
        key={account.id}
        title={account.name}
        value={formatCurrency(account.balance)}
        meta={
          <DotList
            items={[
              account.isLiving ? '생활' : KIND_LABELS[account.kind],
              account.institution,
              confirmedLabel(account.confirmedAt),
              account.linkedGoals.length > 0 && `목표 ${account.linkedGoals.map((g) => g.name).join(', ')}`,
            ]}
          />
        }
        expanded={expanded}
        onToggle={() => toggle(account.id)}
      >
            <RowActions name={account.name} onEdit={() => setSheet({ type: 'form', account })} onDelete={() => setAccountToDelete(account)}>
              <QuietButton onClick={() => setSheet({ type: 'balance', account })}>{account.isLiving ? '잔액 맞추기' : '잔액 갱신'}</QuietButton>
              {accounts.length > 1 && (
                <QuietButton onClick={() => setSheet({ type: 'transfer', toId: account.isLiving ? undefined : account.id })}>이체</QuietButton>
              )}
            </RowActions>

            {!account.isLiving && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-text-secondary lg:text-sm">이 계좌에 모으는 저축 목표</p>
                {account.linkedGoals.length > 0 && (
                  <ul className="mb-2 flex flex-col">
                    {account.linkedGoals.map((g) => (
                      <li key={g.id} className="flex min-h-11 items-center justify-between gap-3">
                        <span className="min-w-0 text-sm [overflow-wrap:anywhere]">{g.name}</span>
                        <CardAction aria-label={`${g.name} 연결 풀기`} onClick={() => setConfirmUnlink(g)}>연결 풀기</CardAction>
                      </li>
                    ))}
                  </ul>
                )}
                {linkable.length > 0 ? (
                  <SelectBox
                    ariaLabel={`${account.name}에 저축 목표 연결`}
                    value=""
                    onChange={(goalId) => goalId && linkGoal(goalId, account.id)}
                    options={[{ value: '', label: '저축 목표 연결' }, ...linkable.map((g) => ({ value: g.id, label: g.name }))]}
                  />
                ) : (
                  account.linkedGoals.length === 0 && <p className="text-xs text-text-muted">연결할 저축 목표가 없습니다</p>
                )}
                <p className="mt-2 text-xs leading-relaxed text-text-muted lg:text-sm">
                  연결하면 저축하기가 생활 계좌에서 이 계좌로 옮긴 돈이 되고, 자산에서는 목표 금액 대신 계좌 잔액으로 한 번만 셉니다
                </p>
              </div>
            )}

            {historyError && !entries ? (
              <LoadError inCard message={historyError} onRetry={refetchHistory} />
            ) : (
              <History title="최근 기록" empty={!entries ? '불러오는 중…' : entries.length === 0 ? '기록이 없습니다' : undefined}>
                {entries?.map((e) => {
                  // 잔액 확인은 그때의 잔액, 이체·저축하기는 증감 — 이름의 '잔액'과 부호 없는 흐린 금액으로 구분
                  if (e.type === 'balance') {
                    const adjusted = account.isLiving && !!e.adjustment;
                    return (
                      <HistoryRow
                        key={`${e.type}-${e.id}`}
                        date={e.date}
                        amount={formatCurrency(e.amount)}
                        amountSub={adjusted && `보정 ${formatSignedCurrency(e.adjustment!)}`}
                        amountTone="text-text-muted"
                        action={slot}
                      >
                        {adjusted ? '잔액 맞춤' : '잔액 확인'}
                      </HistoryRow>
                    );
                  }
                  const isIn = e.type === 'deposit' || e.direction === 'in';
                  return (
                    <HistoryRow
                      key={`${e.type}-${e.id}`}
                      date={e.date}
                      amount={formatSignedCurrency(isIn ? e.amount : -e.amount)}
                      amountTone={isIn ? 'text-accent-mint' : undefined}
                      action={
                        e.type === 'transfer' ? (
                          <button
                            type="button"
                            onClick={() => setTransferToDelete(e)}
                            aria-label={`${formatListDay(e.date)} ${e.counterpart} 이체 ${formatCurrency(e.amount)} 삭제`}
                            className="-mx-3 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center text-base text-text-muted hover:text-accent-coral"
                          >
                            <MdClose aria-hidden />
                          </button>
                        ) : slot
                      }
                    >
                      {e.type === 'deposit' ? `저축하기${DOT}${e.goalName}` : `${e.direction === 'in' ? '←' : '→'} ${e.counterpart}${e.note ? `${DOT}${e.note}` : ''}`}
                    </HistoryRow>
                  );
                })}
              </History>
            )}
      </DisclosureRow>
    );
  };

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={accounts.length > 0 && (
          <SummaryHero
            label="계좌 잔액 합계"
            value={formatCurrency(total)}
            sub={`계좌 ${accounts.length}개${DOT}자산에 포함됩니다`}
            action={storage.length > 1 && <CardAction onClick={() => setSheet({ type: 'balances' })}>한 번에 갱신</CardAction>}
          >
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
                    <QuietButton accent className="mt-2 w-full" onClick={() => setSheet({ type: 'balance', account: living })}>
                      통장 잔액 맞추기
                    </QuietButton>
                  </>
                )}
              </div>
            )}
            {!living && (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-sm text-text-muted leading-relaxed">
                  월급 받고 카드값이 빠지는 통장을 등록하면, Moneger 잔액을 실제 통장 잔액에 맞출 수 있습니다
                </p>
                <QuietButton accent className="mt-2 w-full" onClick={() => setSheet({ type: 'form', account: null, presetLiving: true })}>
                  생활 계좌 등록
                </QuietButton>
              </div>
            )}
          </SummaryHero>
        )}
      >
        <div className={CARD}>
          {accounts.length > 0 && <CardTitle
            count={`${accounts.length}/${ACCOUNT_LIMITS.MAX_COUNT}`}
            action={
              <>
                {accounts.length > 1 && (
                  <CardAction onClick={() => setSheet({ type: 'transfer' })} icon={<MdSwapHoriz className="text-base" />}>
                    이체
                  </CardAction>
                )}
                <ListAddButton label="계좌 추가" isFull={accounts.length >= ACCOUNT_LIMITS.MAX_COUNT} onClick={() => setSheet({ type: 'form', account: null })} />
              </>
            }
          >
            계좌 목록
          </CardTitle>}

          {accounts.length === 0 ? (
            <EmptyState
              title="계좌를 등록해보세요"
              action={{ label: '월급 통장 등록', onClick: () => setSheet({ type: 'form', account: null, presetLiving: true }) }}
              secondary={{ label: '예금·적금·파킹통장 등록', onClick: () => setSheet({ type: 'form', account: null }) }}
            >
              월급 받고 카드값이 빠지는 통장은 Moneger 잔액을 실제 잔액에 맞춰주고, 모아 두는 계좌는 자산에 들어갑니다
            </EmptyState>
          ) : (
            <ul className="flat-list">
              {living && renderRow(living)}
              {storage.map(renderRow)}
            </ul>
          )}
        </div>
      </PageColumns>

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
      {sheet?.type === 'balances' && (
        <BalancesSheet
          accounts={storage}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null);
            showToast(`계좌 ${storage.length}개의 잔액을 갱신했습니다`, 'success');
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
      {/* 연결을 풀면 목표 금액이 다시 따로 자산에 잡히고, 연결 뒤 저축하기는 이 계좌 잔액에서 빠진다 */}
      <ConfirmModal
        isOpen={confirmUnlink !== null}
        title={`'${confirmUnlink?.name ?? ''}' 목표의 연결을 풀까요?`}
        message="목표 금액이 이 계좌와 따로 자산에 다시 더해지고, 연결한 뒤의 저축하기는 이 계좌 잔액에서 빠집니다. 돈이 실제로 이 계좌에 있다면 연결을 유지해주세요."
        confirmText="연결 풀기"
        isLoading={isUnlinking}
        onConfirm={async () => {
          if (!confirmUnlink) return;
          setIsUnlinking(true);
          await linkGoal(confirmUnlink.id, null);
          setIsUnlinking(false);
          setConfirmUnlink(null);
        }}
        onCancel={() => setConfirmUnlink(null)}
      />
      <ConfirmModal
        isOpen={accountToDelete !== null}
        title={`'${accountToDelete?.name ?? ''}' 계좌를 삭제할까요?`}
        message={
          accountToDelete?.isLiving
            ? `잔액이 다시 내역 기록만으로 계산됩니다${
                cash
                  ? ` (홈 잔액 ${formatCurrency(accountToDelete.balance)} → ${formatCurrency(cash.recordedNow)}). 다른 계좌로 옮긴 돈은 그 계좌에 그대로 남습니다.`
                  : '.'
              }`
            : '자산에서 빠지고, 연결된 저축 목표는 연결만 풀립니다.'
        }
        confirmText="삭제"
        isLoading={isDeletingAccount}
        onConfirm={deleteAccount}
        onCancel={() => setAccountToDelete(null)}
      />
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
