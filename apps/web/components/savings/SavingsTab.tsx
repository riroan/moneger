'use client';

import { useCallback, useMemo, useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatCurrency } from '@moneger/shared';
import { pnlClass, signedCurrency, signedPercent } from '@/lib/utils/pnl';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import GoalAmount from './GoalAmount';
import { getGoalIcon } from './constants';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { CARD, CardTitle, DisclosureRow, DotList, EmptyState, History, HistoryRow, IconTile, ListAddButton, LoadError, LoadMore, PageColumns, PageSkeleton, QuietButton, RowActions, SummaryHero } from '@/components/common';
import { loadApi, refreshCachedApi, useApi, settle } from '@/lib/client/api';
import { movedAccountsText, type MovedAccount } from '@/components/accounts/types';
import { BEFORE_RECONCILED } from '@/hooks/useTransactionHandlers';
import { useMoreHistory } from '@/hooks/useMoreHistory';
import { useMutate } from '@/hooks/useMutate';
import { useToast } from '@/contexts/ToastContext';
import { send, unwrap } from '@/lib/client/post-once';
import { filledPercent } from '@/lib/utils/percent';
import type { GoalChanges } from './EditSavingsGoalModal';

const AddSavingsGoalModal = lazyClient(() => import('./AddSavingsGoalModal'));
const EditSavingsGoalModal = lazyClient(() => import('./EditSavingsGoalModal'));
const DepositModal = lazyClient(() => import('./DepositModal'));
const SavingsTrendChart = lazyClient(() => import('./SavingsTrendChart'));

const MAX_GOALS = 10;

interface SavingsGoal {
  id: string;
  name: string;
  icon: string;
  targetDate: string;
  currentAmount: number;
  targetAmount: number;
  progressPercent: number;
  /** 이번 달에 더 넣어야 할 돈. 다 모았거나 목표일이 지났으면 0 */
  monthlyRequired: number;
  thisMonthSavings: number;
  isPrimary: boolean;
  /** 목표일이 지난 목표 — 연장하거나 정리하도록 표시한다 */
  isExpired?: boolean;
  /** 연결한 계좌 */
  accountId?: string | null;
  /** 그 계좌의 이름. 계좌 화면이 연결된 목표를 보이듯 여기서도 돈이 있는 곳을 보인다 */
  accountName?: string | null;
  recentDeposits: TransactionWithCategory[];
  /** 저축하기와 꺼내기를 합친 건수 */
  depositCount: number;
  withdrawalCount: number;
  depositTotal: number;
}

interface SavingsTabProps {
  userId: string;
  onDataChange?: () => void;
}

interface BrokerageOverview {
  connections?: { accounts?: { savingsGoalId: string | null; totalEquityKrw: string | null }[] }[];
}

/**
 * 목표별 연결 증권 평가금액(goalId → 평가금액 합).
 * key가 있으면 "연결됨", hasValue=false면 "동기화 중"(아직 유효 스냅샷 없음).
 */
function valuationsByGoal(overview: BrokerageOverview | undefined) {
  const byGoal: Record<string, { marketValueKrw: number; hasValue: boolean }> = {};
  for (const account of (overview?.connections ?? []).flatMap((connection) => connection.accounts ?? [])) {
    if (!account.savingsGoalId) continue;
    const equity = Number(account.totalEquityKrw ?? 0);
    const entry = byGoal[account.savingsGoalId] ?? { marketValueKrw: 0, hasValue: false };
    if (Number.isFinite(equity) && equity > 0) {
      entry.marketValueKrw += equity;
      entry.hasValue = true;
    }
    byGoal[account.savingsGoalId] = entry;
  }
  return byGoal;
}

const isDone = (goal: SavingsGoal) => goal.currentAmount >= goal.targetAmount;

/** 목표를 지우면 무엇이 달라지는지. 계좌에 연결된 목표는 자산을 계좌 잔액으로 세므로 총자산은 그대로다 */
function deleteMessage(goal: SavingsGoal) {
  if (!goal.currentAmount) return '되돌릴 수 없습니다.';
  return `저축한 내역은 남지만, 모은 ${formatCurrency(goal.currentAmount)}은 저축 합계${goal.accountId ? '에서' : '와 총자산에서'} 빠집니다.${goal.accountId ? '' : ' 아직 가진 돈이면 먼저 꺼내기로 잔액에 돌려놓아주세요.'} 되돌릴 수 없습니다.`;
}

export default function SavingsTab({ userId, onDataChange }: SavingsTabProps) {
  usePreload([AddSavingsGoalModal, EditSavingsGoalModal, DepositModal, SavingsTrendChart]);
  const { data, isLoading, error, refetch } = useApi<SavingsGoal[]>('/api/savings');
  // 저축하면 목표와 추세 그래프가 같이 바뀐다
  const fetchSavingsGoals = useCallback(() => {
    refreshCachedApi('/api/savings/trend');
    return refetch();
  }, [refetch]);
  const savingsGoals = data ?? [];
  // 연결된 증권 계좌의 평가금액은 보조 정보 — 실패해도 목표 카드는 정상 표시
  const { data: brokerage, refetch: fetchGoalValuations } = useApi<BrokerageOverview>('/api/brokerage/overview');
  const goalValuations = useMemo(() => valuationsByGoal(brokerage), [brokerage]);
  const { mutate, pending } = useMutate();
  const { showToast } = useToast();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<SavingsGoal | null>(null);
  const [picked, setMoving] = useState<{ goal: SavingsGoal; withdraw: boolean; amount?: string; date?: string } | null>(null);
  // 계좌 이체 시트에서 넘어왔으면 그 목표와 금액으로 바로 연다
  const { goalMove, setGoalMove } = useModalStore();
  const movedTo = goalMove && savingsGoals.find((goal) => goal.id === goalMove.goalId);
  const moving = picked ?? (goalMove && movedTo ? { goal: movedTo, withdraw: goalMove.withdraw, amount: goalMove.amount, date: goalMove.date } : null);
  const [deleteTargetGoal, setDeleteTargetGoal] = useState<SavingsGoal | null>(null);
  const [expandedGoals, setExpandedGoals] = useState<Set<string>>(new Set());
  const { historyOf, loadMore } = useMoreHistory('savingsGoalId');
  const openSavingsTransactionModal = useModalStore((s) => s.openSavingsTransactionModal);

  const toggleExpand = useCallback((goalId: string) => {
    setExpandedGoals((prev) => {
      const next = new Set(prev);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  }, []);

  const totalSavings = savingsGoals.reduce((sum, goal) => sum + goal.currentAmount, 0);
  const totalTarget = savingsGoals.reduce((sum, goal) => sum + goal.targetAmount, 0);
  const activeGoalCount = savingsGoals.filter((goal) => !goal.isExpired).length;
  // 각 목표별 남은 금액의 합 (초과 달성 시 0)
  const totalMonthlyRemaining = savingsGoals.reduce(
    (sum, goal) => sum + goal.monthlyRequired,
    0
  );

  const handleAddGoal = async (goalData: {
    name: string;
    icon: string;
    targetAmount: number;
    currentAmount: number;
    targetYear: number;
    targetMonth: number;
    accountId: string | null;
  }) => {
    await unwrap(await send('/api/savings', 'POST', goalData));
    await settle(fetchSavingsGoals());
    onDataChange?.();
  };

  const handleEditGoal = async (id: string, changes: GoalChanges) => {
    const saved = await unwrap<{ movedAccounts?: MovedAccount[] } | undefined>(await send(`/api/savings/${id}`, 'PUT', changes));
    const detail = movedAccountsText(saved?.movedAccounts);
    if (detail) showToast('저축 목표를 수정했습니다', 'success', { detail });
    await settle(Promise.all([fetchSavingsGoals(), fetchGoalValuations()]));
    onDataChange?.();
  };

  const handleGoalClick = (goal: SavingsGoal) => {
    setSelectedGoal(goal);
  };

  const handleDepositClick = (e: React.MouseEvent, goal: SavingsGoal) => {
    e.stopPropagation();
    setMoving({ goal, withdraw: false });
  };

  const handleMove = async (goalId: string, withdraw: boolean, amount: number, date?: string) => {
    const saved = await unwrap<{ beforeReconciled?: boolean } | undefined>(await send(`/api/savings/${goalId}/deposit`, 'POST', { amount, date, withdraw }));
    showToast(withdraw ? '꺼낸 돈을 기록했습니다' : '저축을 기록했습니다', 'success', { detail: saved?.beforeReconciled ? BEFORE_RECONCILED : undefined });
    // 펼쳐 둔 저축 내역까지 다시 받는다 — 회차만 밀리고 방금 저축한 것이 빠져 있었다
    useModalStore.getState().notifyTransactionChange();
    await settle(loadApi('/api/savings'));
    onDataChange?.();
  };

  const handleTogglePrimary = (goal: SavingsGoal) =>
    mutate(`/api/savings/${goal.id}`, 'PATCH', { isPrimary: !goal.isPrimary }, {
      failure: '대표 목표를 바꾸지 못했습니다',
      done: goal.isPrimary ? '대표 목표를 해제했습니다' : '대표 목표로 설정했습니다',
      reload: () => {
        onDataChange?.();
        return settle(fetchSavingsGoals());
      },
    });

  const canAddGoal = savingsGoals.length < MAX_GOALS;

  /** 이름 줄 아래에 늘 보이는 것: 모은 돈, 막대, 이번 달 할 일과 저축하기 */
  const renderProgress = (goal: SavingsGoal) => (
    <>
      <GoalAmount current={goal.currentAmount} target={goal.targetAmount} percent={goal.progressPercent} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 text-xs tabular-nums lg:text-sm">
          {isDone(goal) ? (
            <span className="font-medium text-accent-mint">목표를 다 모았습니다</span>
          ) : goal.isExpired ? (
            <span className="text-text-muted">수정에서 목표일을 늘릴 수 있습니다</span>
          ) : goal.monthlyRequired === 0 ? (
            <span className="font-medium text-accent-mint">이번 달 목표 달성</span>
          ) : (
            <span className="text-text-secondary">
              이번 달 더 필요 <span className="whitespace-nowrap">{formatCurrency(goal.monthlyRequired)}</span>
            </span>
          )}
        </p>
        {/* 다 모은 목표에서는 더 넣으라고 재촉하지 않는다 */}
        <QuietButton accent={!isDone(goal)} className="shrink-0" onClick={(e) => handleDepositClick(e, goal)} aria-label={`${goal.name} 저축하기`}>
          저축하기
        </QuietButton>
      </div>
    </>
  );

  const renderDetail = (goal: SavingsGoal) => {
    const valuation = goalValuations[goal.id];
    const pnl = (valuation?.marketValueKrw ?? 0) - goal.currentAmount;
    const { items: deposits, hasMore, isLoading: isLoadingMore } = historyOf(goal.id, goal.recentDeposits, goal.depositCount);
    // 최근 것부터. 꺼낸 것은 회차로 세지 않는다
    let nth = goal.depositCount - goal.withdrawalCount;
    return (
      <>
        <RowActions name={goal.name} onEdit={() => handleGoalClick(goal)} onDelete={() => setDeleteTargetGoal(goal)}>
          <QuietButton
            aria-label={`${goal.name} — ${goal.isPrimary ? '대표 목표 해제' : '대표 목표로 설정'}`}
            onClick={() => handleTogglePrimary(goal)}
            disabled={pending === `/api/savings/${goal.id}`}
          >
            {goal.isPrimary ? '대표 해제' : '대표 설정'}
          </QuietButton>
          {goal.currentAmount > 0 && (
            <QuietButton aria-label={`${goal.name}에서 꺼내기`} onClick={() => setMoving({ goal, withdraw: true })}>꺼내기</QuietButton>
          )}
        </RowActions>

        {/* 증권 계좌를 연결한 목표: 넣은 돈 대비 평가금액. 손익 색은 증권 화면과 같다 */}
        {valuation && (
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs tabular-nums lg:text-sm">
            {valuation.hasValue ? (
              <>
                <span className="whitespace-nowrap text-text-secondary">증권 평가금액 {formatCurrency(valuation.marketValueKrw)}</span>
                <span className={`whitespace-nowrap font-medium ${pnlClass(pnl)}`}>
                  {signedCurrency(pnl)}
                  {goal.currentAmount > 0 && <> {signedPercent(pnl / goal.currentAmount)}</>}
                </span>
              </>
            ) : (
              <span className="text-text-muted">증권 평가금액 동기화 중…</span>
            )}
          </div>
        )}

        <div>
          <History title="저축 내역" count={goal.depositCount} empty={deposits.length === 0 ? '아직 저축한 내역이 없습니다' : undefined}>
            {deposits.map((deposit) => (
              <HistoryRow key={deposit.id} date={deposit.date} amount={formatCurrency(deposit.amount)} onClick={() => openSavingsTransactionModal(deposit)}>
                {deposit.amount < 0 ? '꺼냄' : `${nth--}회차`}
              </HistoryRow>
            ))}
          </History>
          {hasMore && (
            <LoadMore onClick={() => loadMore(goal.id)} isLoading={isLoadingMore} shown={deposits.length} total={goal.depositCount} />
          )}
        </div>
      </>
    );
  };

  if (isLoading) return <PageSkeleton />;
  if (!data) return <LoadError message={error ?? ''} onRetry={fetchSavingsGoals} />;

  const isEmpty = savingsGoals.length === 0;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={!isEmpty && (
          <SummaryHero
            label="총 저축액"
            value={formatCurrency(totalSavings)}
            progress={totalTarget > 0 ? (totalSavings / totalTarget) * 100 : undefined}
            sub={
              totalTarget > 0
                ? `목표 ${formatCurrency(totalTarget)} 중 ${filledPercent(totalSavings, totalTarget)}%`
                : '만든 목표가 없습니다'
            }
            stats={
              // 한 목표를 넘치게 모아 합계가 목표를 넘어도, 다른 목표의 이번 달 몫은 남아 있다
              activeGoalCount === 0 || (totalSavings >= totalTarget && totalMonthlyRemaining === 0)
                ? []
                : [
                    totalMonthlyRemaining === 0
                      ? { label: '이번 달', value: '목표 달성', tone: 'text-accent-mint' }
                      : { label: '이번 달 더 필요', value: formatCurrency(totalMonthlyRemaining) },
                  ]
            }
          />
        )}
        aside={savingsGoals.length > 0 && (
          <section className={CARD}>
            <CardTitle className="mb-4">저축 추세</CardTitle>
            <SavingsTrendChart userId={userId} />
          </section>
        )}
      >
        <section className={CARD}>
          {!isEmpty && <CardTitle
            count={`${savingsGoals.length}/${MAX_GOALS}`}
            action={<ListAddButton label="저축 목표 추가" isFull={!canAddGoal} onClick={() => setIsAddModalOpen(true)} />}
          >
            저축 목표
          </CardTitle>}

          {savingsGoals.length > 0 ? (
            <ul className="flat-list">
              {savingsGoals.map((goal) => (
                  <DisclosureRow
                    key={goal.id}
                    leading={<IconTile icon={getGoalIcon(goal.icon)} color="var(--accent-blue)" />}
                    title={goal.name}
                    value={`${goal.progressPercent}%`}
                    meta={
                      <DotList
                        items={[
                          goal.isPrimary && <span key="primary" className="font-medium text-accent-yellow">대표</span>,
                          goal.isExpired && !isDone(goal) && <span key="expired" className="font-medium text-accent-yellow">목표일 지남</span>,
                          goal.targetDate,
                          goal.accountName,
                        ]}
                      />
                    }
                    expanded={expandedGoals.has(goal.id)}
                    onToggle={() => toggleExpand(goal.id)}
                    always={renderProgress(goal)}
                  >
                    {renderDetail(goal)}
                  </DisclosureRow>
              ))}
            </ul>
          ) : (
            <EmptyState title="첫 저축 목표를 만들어보세요" action={{ label: '목표 만들기', onClick: () => setIsAddModalOpen(true) }}>
              모을 금액과 날짜를 정하면 매달 얼마를 모아야 하는지 계산합니다
            </EmptyState>
          )}
        </section>
      </PageColumns>

      {deleteTargetGoal && (
        <ConfirmModal
          title={`'${deleteTargetGoal.name}' 목표를 삭제할까요?`}
          message={deleteMessage(deleteTargetGoal)}
          failure="목표를 삭제하지 못했습니다"
          onCancel={() => setDeleteTargetGoal(null)}
          onConfirm={async () => {
            await unwrap(await send(`/api/savings/${deleteTargetGoal.id}`, 'DELETE'));
            showToast('목표를 삭제했습니다', 'success');
            await settle(fetchSavingsGoals());
            setDeleteTargetGoal(null);
            onDataChange?.();
          }}
        />
      )}

      {/* 저축 목표 추가 모달 */}
      {isAddModalOpen && <AddSavingsGoalModal onClose={() => setIsAddModalOpen(false)} onSave={handleAddGoal} />}

      {/* 저축 목표 수정 모달 */}
      {selectedGoal && <EditSavingsGoalModal goal={selectedGoal} onClose={() => setSelectedGoal(null)} onSave={handleEditGoal} />}

      {/* 저축하기 모달 */}
      {moving && (
        <DepositModal
          goal={moving.goal}
          withdraw={moving.withdraw}
          initialAmount={moving.amount}
          initialDate={moving.date}
          onClose={() => {
            setMoving(null);
            setGoalMove(null);
          }}
          onSave={(amount, date) => handleMove(moving.goal.id, moving.withdraw, amount, date)}
        />
      )}
    </div>
  );
}
