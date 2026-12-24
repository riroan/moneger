'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatDateOnly } from '@/utils/formatters';
import { formatCurrency } from '@moneger/shared';
import { pnlClass, signedCurrency, signedPercent } from '@/lib/utils/pnl';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import { FaGift, FaHeartbeat } from 'react-icons/fa';
import { MdSavings, MdHome, MdDirectionsCar, MdSchool, MdFlight, MdDevices } from 'react-icons/md';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { CARD, CardTitle, DisclosureRow, EmptyState, ListAddButton, LoadError, PageColumns, PageSkeleton, QuietButton, SummaryHero } from '@/components/common';
import { refreshCachedApi, useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';
import { filledPercent } from '@/lib/utils/percent';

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
  monthlyRequired: number;
  monthlyTarget: number;
  thisMonthSavings: number;
  isPrimary: boolean;
  /** 목표일이 지난 목표 — 연장하거나 정리하도록 표시한다 */
  isExpired?: boolean;
  /** 연결한 계좌 */
  accountId?: string | null;
  recentDeposits: TransactionWithCategory[];
  depositCount: number;
  depositTotal: number;
}

// 아코디언 "더보기"로 추가 로드된 입금 페이지 상태 (goalId별).
interface DepositPage {
  items: TransactionWithCategory[];
  cursor: string | null;
  hasMore: boolean;
  loading: boolean;
}


interface SavingsTabProps {
  userId: string;
  onDataChange?: () => void;
}

const GOAL_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  home: MdHome,
  car: MdDirectionsCar,
  school: MdSchool,
  travel: MdFlight,
  device: MdDevices,
  gift: FaGift,
  health: FaHeartbeat,
  savings: MdSavings,
};

interface BrokerageOverview {
  connections?: { accounts?: { savingsGoalId: string | null; totalEquityKrw: string | null }[] }[];
}

/**
 * 목표별 연결 증권 평가액(goalId → 평가액 합).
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
function deleteMessage(goal: SavingsGoal | null) {
  if (!goal?.currentAmount) return '되돌릴 수 없습니다.';
  return `저축한 내역은 남지만, 모은 ${formatCurrency(goal.currentAmount)}은 저축 합계${goal.accountId ? '에서' : '와 총자산에서'} 빠집니다. 되돌릴 수 없습니다.`;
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
  // 연결된 증권 계좌의 평가액은 보조 정보 — 실패해도 목표 카드는 정상 표시
  const { data: brokerage, refetch: fetchGoalValuations } = useApi<BrokerageOverview>('/api/brokerage/overview');
  const goalValuations = useMemo(() => valuationsByGoal(brokerage), [brokerage]);
  const mutate = useMutate();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [selectedGoal, setSelectedGoal] = useState<SavingsGoal | null>(null);
  const [depositGoal, setDepositGoal] = useState<SavingsGoal | null>(null);
  const [deleteTargetGoal, setDeleteTargetGoal] = useState<SavingsGoal | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // 입금 내역 아코디언: 펼친 목표 + "더보기"로 추가 로드된 페이지(goalId별).
  const [expandedGoals, setExpandedGoals] = useState<Set<string>>(new Set());
  const [moreByGoal, setMoreByGoal] = useState<Record<string, DepositPage>>({});
  const openSavingsTransactionModal = useModalStore((s) => s.openSavingsTransactionModal);

  // 저축 내역 시트는 화면 밖(MainLayout)에 있다. 거기서 고치거나 지우거나 되돌리면 목표도 다시 읽는다.
  // recentDeposits가 /api/savings에 들어 있어 이 한 번으로 모든 목표의 최근 저축과 합계가 갱신된다.
  const transactionVersion = useModalStore((s) => s.transactionVersion);
  const seenVersionRef = useRef(transactionVersion);
  useEffect(() => {
    if (seenVersionRef.current === transactionVersion) return;
    seenVersionRef.current = transactionVersion;
    setMoreByGoal({}); // 더 불러온 쪽은 버리고 최근 것부터 다시
    fetchSavingsGoals();
    fetchGoalValuations();
  }, [transactionVersion, fetchSavingsGoals, fetchGoalValuations]);

  const toggleExpand = useCallback((goalId: string) => {
    setExpandedGoals((prev) => {
      const next = new Set(prev);
      if (next.has(goalId)) next.delete(goalId);
      else next.add(goalId);
      return next;
    });
  }, []);

  // "더보기": 첫 클릭은 API 1페이지(최근 embed의 상위집합)로 교체, 이후 cursor로 append.
  const loadMore = useCallback(
    async (goalId: string) => {
      const prev = moreByGoal[goalId];
      if (prev?.loading) return;
      const cursor = prev?.cursor ?? null;
      setMoreByGoal((m) => ({
        ...m,
        [goalId]: { items: prev?.items ?? [], cursor, hasMore: prev?.hasMore ?? true, loading: true },
      }));
      try {
        const params = new URLSearchParams({ savingsGoalId: goalId, limit: '20' });
        if (cursor) params.set('cursor', cursor);
        const res = await fetch(`/api/transactions?${params.toString()}`);
        if (!res.ok) throw new Error('failed');
        const json = await res.json();
        setMoreByGoal((m) => ({
          ...m,
          [goalId]: {
            items: [...(prev?.items ?? []), ...((json.data ?? []) as TransactionWithCategory[])],
            cursor: json.nextCursor ?? null,
            hasMore: !!json.hasMore,
            loading: false,
          },
        }));
      } catch {
        setMoreByGoal((m) => ({
          ...m,
          [goalId]: { items: prev?.items ?? [], cursor, hasMore: false, loading: false },
        }));
      }
    },
    [moreByGoal]
  );

  const totalSavings = savingsGoals.reduce((sum, goal) => sum + goal.currentAmount, 0);
  const totalTarget = savingsGoals.reduce((sum, goal) => sum + goal.targetAmount, 0);
  const activeGoalCount = savingsGoals.filter((goal) => !goal.isExpired).length;
  // 각 목표별 남은 금액의 합 (초과 달성 시 0)
  const totalMonthlyRemaining = savingsGoals.reduce(
    (sum, goal) => sum + Math.max(0, goal.monthlyTarget - goal.thisMonthSavings),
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
    const saved = await mutate('/api/savings', 'POST', goalData, '목표를 추가하지 못했습니다');
    if (saved) {
      await fetchSavingsGoals();
      onDataChange?.();
    }
    return saved;
  };

  const handleEditGoal = async (goalData: {
    id: string;
    name: string;
    icon: string;
    targetAmount: number;
    targetYear: number;
    targetMonth: number;
    startAmount?: number;
    accountId?: string | null;
    brokerageAccountIds?: string[];
  }) => {
    const saved = await mutate(`/api/savings/${goalData.id}`, 'PUT', goalData, '목표를 수정하지 못했습니다');
    if (saved) {
      await Promise.all([fetchSavingsGoals(), fetchGoalValuations()]);
      onDataChange?.();
    }
    return saved;
  };

  const handleDeleteGoal = async (id: string) => {
    const saved = await mutate(`/api/savings/${id}`, 'DELETE', undefined, '목표를 삭제하지 못했습니다', '목표를 삭제했습니다');
    if (saved) {
      await fetchSavingsGoals();
      onDataChange?.();
    }
    return saved;
  };

  const handleGoalClick = (goal: SavingsGoal) => {
    setSelectedGoal(goal);
    setIsEditModalOpen(true);
  };

  const handleDepositClick = (e: React.MouseEvent, goal: SavingsGoal) => {
    e.stopPropagation();
    setDepositGoal(goal);
    setIsDepositModalOpen(true);
  };

  const handleDeposit = async (goalId: string, amount: number, date?: string) => {
    const saved = await mutate(`/api/savings/${goalId}/deposit`, 'POST', { amount, date }, '저축을 기록하지 못했습니다');
    if (saved) {
      await fetchSavingsGoals();
      onDataChange?.();
    }
    return saved;
  };

  const handleTogglePrimary = async (e: React.MouseEvent, goalId: string, currentIsPrimary: boolean) => {
    e.stopPropagation();

    const saved = await mutate(`/api/savings/${goalId}`, 'PATCH', { isPrimary: !currentIsPrimary }, '대표 목표를 바꾸지 못했습니다');
    if (saved) {
      await fetchSavingsGoals();
      onDataChange?.();
    }
  };

  const canAddGoal = savingsGoals.length < MAX_GOALS;

  const getIconComponent = (iconName: string) => {
    return GOAL_ICON_MAP[iconName] || MdSavings;
  };

  /** 이름 줄 아래에 늘 보이는 것: 모은 돈, 막대, 이번 달 할 일과 저축하기 */
  const renderProgress = (goal: SavingsGoal) => (
    <div className="mt-3">
      <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
        <span className="whitespace-nowrap text-lg font-bold leading-tight text-text-primary sm:text-xl">{formatCurrency(goal.currentAmount)}</span>
        <span className="whitespace-nowrap text-xs text-text-muted sm:text-sm">/ {formatCurrency(goal.targetAmount)}</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-bg-secondary">
        <div
          className="h-full rounded-full bg-accent-blue transition-all duration-300"
          style={{ width: `${Math.min(goal.progressPercent, 100)}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 text-xs tabular-nums sm:text-sm">
          {isDone(goal) ? (
            <span className="font-medium text-accent-mint">목표를 다 모았습니다</span>
          ) : goal.isExpired ? (
            <span className="text-text-muted">수정에서 목표일을 늘릴 수 있습니다</span>
          ) : goal.thisMonthSavings >= goal.monthlyTarget ? (
            <span className="font-medium text-accent-mint">이번 달 목표 달성</span>
          ) : (
            <span className="text-text-secondary">
              이번 달 더 필요 <span className="whitespace-nowrap">{formatCurrency(goal.monthlyTarget - goal.thisMonthSavings)}</span>
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={(e) => handleDepositClick(e, goal)}
          aria-label={`${goal.name} 저축하기`}
          // 다 모은 목표에서는 더 넣으라고 재촉하지 않는다
          className={`min-h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition-opacity hover:opacity-80 ${
            isDone(goal) ? 'bg-bg-secondary text-text-secondary' : 'bg-accent-blue/15 text-accent-blue'
          }`}
        >
          저축하기
        </button>
      </div>
    </div>
  );

  const renderDetail = (goal: SavingsGoal) => {
    const valuation = goalValuations[goal.id];
    const pnl = (valuation?.marketValueKrw ?? 0) - goal.currentAmount;
    const more = moreByGoal[goal.id];
    const deposits = more?.items ?? goal.recentDeposits;
    const showLoadMore = more ? more.hasMore : goal.recentDeposits.length >= 5;
    return (
      <>
        <div className="flex flex-wrap gap-2">
          <QuietButton aria-label={`${goal.name} 수정`} onClick={() => handleGoalClick(goal)}>수정</QuietButton>
          <QuietButton
            aria-label={`${goal.name} — ${goal.isPrimary ? '대표 목표 해제' : '대표 목표로 설정'}`}
            onClick={(e) => handleTogglePrimary(e, goal.id, goal.isPrimary)}
          >
            {goal.isPrimary ? '대표 해제' : '대표로 설정'}
          </QuietButton>
          <QuietButton danger className="ml-auto" aria-label={`${goal.name} 삭제`} onClick={() => setDeleteTargetGoal(goal)}>
            삭제
          </QuietButton>
        </div>

        {/* 증권 계좌를 연결한 목표: 넣은 돈 대비 평가액. 손익 색은 증권 화면과 같다 */}
        {valuation && (
          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs tabular-nums sm:text-sm">
            {valuation.hasValue ? (
              <>
                <span className="whitespace-nowrap text-text-secondary">증권 평가액 {formatCurrency(valuation.marketValueKrw)}</span>
                <span className={`whitespace-nowrap font-medium ${pnlClass(pnl)}`}>
                  {signedCurrency(pnl)}
                  {goal.currentAmount > 0 && <span className="ml-1">{signedPercent(pnl / goal.currentAmount)}</span>}
                </span>
              </>
            ) : (
              <span className="text-text-muted">증권 평가액 동기화 중…</span>
            )}
          </div>
        )}

        <div className="mt-4">
          <p className="mb-1 text-xs font-medium text-text-secondary">저축 내역{goal.depositCount > 0 && ` ${goal.depositCount}건`}</p>
          {deposits.length === 0 ? (
            <p className="text-xs text-text-muted">아직 저축한 내역이 없습니다</p>
          ) : (
            deposits.map((deposit, index) => (
              <button
                key={deposit.id}
                type="button"
                onClick={() => openSavingsTransactionModal(deposit)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-left text-sm tabular-nums"
              >
                <span className="shrink-0 text-xs text-text-muted">{formatDateOnly(deposit.date)}</span>
                <span className="flex-1 text-text-muted">{goal.depositCount - index}회차</span>
                <span className="shrink-0 whitespace-nowrap text-text-secondary">{formatCurrency(deposit.amount)}</span>
              </button>
            ))
          )}
          {deposits.length > 0 && showLoadMore && (
            <button
              type="button"
              onClick={() => loadMore(goal.id)}
              disabled={more?.loading}
              className="min-h-11 w-full cursor-pointer text-sm text-text-muted transition-colors hover:text-text-secondary disabled:opacity-50"
            >
              {more?.loading ? '불러오는 중…' : '더보기'}
            </button>
          )}
        </div>
      </>
    );
  };

  if (isLoading) return <PageSkeleton heroRows={1} rows={3} />;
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
              activeGoalCount === 0 || totalSavings >= totalTarget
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
              {savingsGoals.map((goal) => {
                const Icon = getIconComponent(goal.icon);
                return (
                  <DisclosureRow
                    key={goal.id}
                    leading={
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-bg-secondary text-lg text-accent-blue">
                        <Icon />
                      </span>
                    }
                    title={goal.name}
                    value={`${goal.progressPercent}%`}
                    meta={
                      <>
                        {goal.isPrimary && <span className="whitespace-nowrap font-medium text-accent-yellow">대표 · </span>}
                        {goal.isExpired && <span className="whitespace-nowrap font-medium text-accent-yellow">목표일 지남 · </span>}
                        <span className="whitespace-nowrap">{goal.targetDate}</span>
                      </>
                    }
                    expanded={expandedGoals.has(goal.id)}
                    onToggle={() => toggleExpand(goal.id)}
                    always={renderProgress(goal)}
                  >
                    {renderDetail(goal)}
                  </DisclosureRow>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="첫 저축 목표를 만들어보세요" action={{ label: '목표 만들기', onClick: () => setIsAddModalOpen(true) }}>
              모을 금액과 날짜를 정하면 매달 얼마를 모아야 하는지 계산합니다
            </EmptyState>
          )}
        </section>
      </PageColumns>

      <ConfirmModal
        isOpen={deleteTargetGoal !== null}
        title={`'${deleteTargetGoal?.name ?? ''}' 목표를 삭제할까요?`}
        message={deleteMessage(deleteTargetGoal)}
        confirmText="삭제"
        isLoading={isDeleting}
        onCancel={() => setDeleteTargetGoal(null)}
        onConfirm={async () => {
          if (!deleteTargetGoal) return;
          setIsDeleting(true);
          try {
            if (await handleDeleteGoal(deleteTargetGoal.id)) setDeleteTargetGoal(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />

      {/* 저축 목표 추가 모달 */}
      <AddSavingsGoalModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={handleAddGoal}
      />

      {/* 저축 목표 수정 모달 */}
      <EditSavingsGoalModal
        isOpen={isEditModalOpen}
        goal={selectedGoal}
        userId={userId}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedGoal(null);
        }}
        onSave={handleEditGoal}
      />

      {/* 저축하기 모달 */}
      <DepositModal
        isOpen={isDepositModalOpen}
        goal={depositGoal}
        onClose={() => {
          setIsDepositModalOpen(false);
          setDepositGoal(null);
        }}
        onDeposit={handleDeposit}
      />
    </div>
  );
}
