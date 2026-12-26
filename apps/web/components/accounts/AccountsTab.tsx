'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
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
  movedAccountsText,
  type Account,
  type AccountHistoryEntry,
  type CashOverview,
  type MovedAccount,
} from './types';
import { ACCOUNT_LIMITS } from '@/lib/constants';
import { CARD, CardAction, CardTitle, DisclosureRow, DotList, EmptyState, History, HistoryRow, ListAddButton, LoadError, LoadMore, PageColumns, PageSkeleton, QuietButton, RowActions, SelectBox, SummaryHero } from '@/components/common';
import { formatListDay } from '@/utils/formatters';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useApi, settle } from '@/lib/client/api';
import { leaveDialogGuard } from '@/lib/client/dialog-layers';
import { useMutate } from '@/hooks/useMutate';
import { send, unwrap } from '@/lib/client/post-once';
import { DOT } from '@/lib/utils/dot';

type SheetState =
  | { type: 'form'; account: Account | null; presetLiving?: boolean }
  | { type: 'balance'; account: Account }
  | { type: 'balances' }
  | { type: 'transfer'; toId?: string }
  | null;

type Moved = { movedAccounts?: MovedAccount[] } | undefined;

/** 펼치면 먼저 보이는 기록 수와 '더 보기'에 늘어나는 수 */
const HISTORY_FIRST = 8;
const HISTORY_MORE = 20;

interface Goal {
  id: string;
  name: string;
  accountId: string | null;
}

/** 연결이 풀린 목표는 모은 금액을 따로 센다 — 적금을 월급통장으로 옮기고 계좌를 지웠더니 총자산이 그만큼 불어났다 */
function storageDeleteMessage(goals: Account['linkedGoals']) {
  const amount = goals.reduce((sum, goal) => sum + goal.currentAmount, 0);
  if (!amount) return `자산에서 빠집니다.${goals.length > 0 ? ' 연결된 저축 목표는 연결만 풀립니다.' : ''}`;
  return `계좌 잔액은 자산에서 빠지고, 연결된 목표 ${goals.map((goal) => `'${goal.name}'`).join(', ')}의 ${formatCurrency(amount)}은 저축으로 따로 셉니다. 이미 옮겼거나 쓴 돈이면 목표도 삭제해주세요.`;
}

export default function AccountsTab() {
  const { data, isLoading, error, refetch } = useApi<{ accounts: Account[]; cash: CashOverview | null }>('/api/accounts');
  const { data: goalData, refetch: refetchGoals } = useApi<Goal[]>('/api/savings');
  const accounts = data?.accounts ?? [];
  const cash = data?.cash ?? null;
  const goals = goalData ?? [];
  const router = useRouter();
  const [sheet, setSheet] = useState<SheetState>(null);
  /** 잔액 맞추기에서 '내역 먼저 추가'로 나갈 때 적던 통장 잔액. 돌아오면 그대로 있다 */
  const [enteredBalance, setEnteredBalance] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { data: history, error: historyError, refetch: refetchHistory } = useApi<AccountHistoryEntry[]>(expandedId && `/api/accounts/${expandedId}/history`);
  const openTransactionModal = useModalStore((s) => s.openTransactionModal);
  const { showToast } = useToast();
  const { mutate, pending } = useMutate();

  const refresh = () => settle(Promise.all([refetch(), refetchGoals(), refetchHistory()]));

  const [historyCount, setHistoryCount] = useState(HISTORY_FIRST);
  const toggle = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
    setHistoryCount(HISTORY_FIRST);
  };

  const [confirmUnlink, setConfirmUnlink] = useState<{ id: string; name: string } | null>(null);

  const [transferToDelete, setTransferToDelete] = useState<Extract<AccountHistoryEntry, { type: 'transfer' }> | null>(null);
  const deleteTransfer = async (id: string) => {
    await unwrap(await send(`/api/accounts/transfers/${id}`, 'DELETE'));
    showToast('이체 기록을 삭제했습니다', 'success');
    await refresh();
    setTransferToDelete(null);
  };

  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const deleteAccount = async (id: string) => {
    await unwrap(await send(`/api/accounts/${id}`, 'DELETE'));
    showToast('계좌를 삭제했습니다', 'success');
    // 지운 계좌의 기록은 다시 찾지 않는다
    setExpandedId(null);
    await settle(Promise.all([refetch(), refetchGoals()]));
    setAccountToDelete(null);
  };

  const linkGoal = (goalId: string, accountId: string) =>
    mutate<Moved>('/api/accounts/goal-link', 'POST', { goalId, accountId }, {
      failure: '연결하지 못했습니다',
      done: '저축 목표를 연결했습니다',
      detail: (saved) => movedAccountsText(saved?.movedAccounts),
      reload: refresh,
    });
  const unlinkGoal = async (goalId: string) => {
    const saved = await unwrap<Moved>(await send('/api/accounts/goal-link', 'POST', { goalId, accountId: null }));
    showToast('연결을 풀었습니다', 'success', { detail: movedAccountsText(saved?.movedAccounts) });
    await refresh();
    setConfirmUnlink(null);
  };

  if (isLoading) return <PageSkeleton />;
  if (!data) return <LoadError message={error ?? ''} onRetry={refetch} />;

  const living = accounts.find((a) => a.isLiving) ?? null;
  const storage = accounts.filter((a) => !a.isLiving);
  // 이번 달 남은 날짜로 넣어 둔 예정 내역. 홈 '잔액'은 이만큼 더한 월말 금액이다
  const scheduled = cash ? cash.cashMonthEnd - cash.cashNow : 0;
  const total = accounts.reduce((sum, a) => sum + a.balance, 0);
  const livingDays = living ? daysSince(living.confirmedAt) : null;
  const livingStale = living !== null && (livingDays === null || livingDays >= STALE_DAYS);

  const renderRow = (account: Account) => {
    const expanded = expandedId === account.id;
    const entries = expanded ? history?.slice(0, historyCount) : undefined;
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
                    onChange={(goalId) => void (goalId && linkGoal(goalId, account.id))}
                    disabled={pending !== null}
                    options={[{ value: '', label: pending ? '연결 중…' : '저축 목표 연결' }, ...linkable.map((g) => ({ value: g.id, label: g.name }))]}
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
                  // 저축에서 꺼낸 돈은 음수로 온다
                  const change = e.type === 'deposit' || e.direction === 'in' ? e.amount : -e.amount;
                  return (
                    <HistoryRow
                      key={`${e.type}-${e.id}`}
                      date={e.date}
                      amount={formatSignedCurrency(change)}
                      amountTone={change > 0 ? 'text-accent-mint' : undefined}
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
                      {e.type === 'deposit' ? `${change > 0 ? '저축하기' : '꺼내기'}${DOT}${e.goalName}` : `${e.direction === 'in' ? '←' : '→'}\u00a0${e.counterpart}${e.note ? `${DOT}${e.note}` : ''}`}
                    </HistoryRow>
                  );
                })}
              </History>
            )}
            {history && entries && history.length > entries.length && (
              <LoadMore shown={entries.length} total={history.length} onClick={() => setHistoryCount(entries.length + HISTORY_MORE)} />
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
          scheduled={scheduled}
          onClose={() => setSheet(null)}
          onSaved={refresh}
        />
      )}
      {sheet?.type === 'balances' && (
        <BalancesSheet
          accounts={storage}
          onClose={() => setSheet(null)}
          onSaved={() => {
            showToast(`계좌 ${storage.length}개의 잔액을 갱신했습니다`, 'success');
            return refresh();
          }}
        />
      )}
      {sheet?.type === 'balance' && (
        <BalanceSheet
          account={sheet.account}
          onClose={() => setSheet(null)}
          initialAmount={enteredBalance}
          onSaved={(adjustment) => {
            if (sheet.account.isLiving) {
              setEnteredBalance('');
              showToast(adjustment === 0 ? '잔액이 딱 맞습니다' : `잔액을 맞췄습니다 (보정 ${formatSignedCurrency(adjustment)})`, 'success');
            }
            return refresh();
          }}
          onAddTransaction={
            sheet.account.isLiving
              ? (entered) => {
                  setEnteredBalance(entered);
                  setSheet(null);
                  openTransactionModal();
                }
              : undefined
          }
        />
      )}
      {/* 연결을 풀면 목표 금액이 다시 따로 자산에 잡히고, 잔액을 확인한 뒤의 저축하기는 이 계좌 잔액에서 빠진다 */}
      {confirmUnlink && (
        <ConfirmModal
          title={`'${confirmUnlink.name}' 목표의 연결을 풀까요?`}
          message="목표 금액이 이 계좌와 따로 자산에 다시 더해지고, 마지막으로 잔액을 확인한 뒤의 저축하기는 이 계좌 잔액에서 빠집니다. 돈이 실제로 이 계좌에 있다면 연결을 유지해주세요."
          confirmText="연결 풀기"
          failure="연결을 풀지 못했습니다"
          onConfirm={() => unlinkGoal(confirmUnlink.id)}
          onCancel={() => setConfirmUnlink(null)}
        />
      )}
      {accountToDelete && (
        <ConfirmModal
          title={`'${accountToDelete.name}' 계좌를 삭제할까요?`}
          message={
            accountToDelete.isLiving
              ? `잔액이 다시 내역 기록만으로 계산됩니다${
                  cash
                    ? ` (홈 잔액 ${formatCurrency(cash.cashMonthEnd)} → ${formatCurrency(cash.recordedNow + scheduled)}). 다른 계좌로 옮긴 돈은 그 계좌에 그대로 남습니다.`
                    : '.'
                }`
              : storageDeleteMessage(accountToDelete.linkedGoals)
          }
          failure="계좌를 삭제하지 못했습니다"
          onConfirm={() => deleteAccount(accountToDelete.id)}
          onCancel={() => setAccountToDelete(null)}
        />
      )}
      {transferToDelete && (
        <ConfirmModal
          title="이체 기록을 삭제할까요?"
          message="이 이체를 뺀 잔액으로 두 계좌를 다시 계산합니다. 되돌릴 수 없습니다."
          failure="이체 기록을 삭제하지 못했습니다"
          onConfirm={() => deleteTransfer(transferToDelete.id)}
          onCancel={() => setTransferToDelete(null)}
        />
      )}
      {sheet?.type === 'transfer' && (
        <TransferSheet
          accounts={accounts}
          defaultToId={sheet.toId}
          onClose={() => setSheet(null)}
          onSaved={() => {
            showToast('이체를 기록했습니다', 'success');
            return refresh();
          }}
          onGoal={(move) => {
            useModalStore.getState().setGoalMove(move);
            setSheet(null);
            void leaveDialogGuard().then(() => router.push('/savings'));
          }}
        />
      )}
    </div>
  );
}
