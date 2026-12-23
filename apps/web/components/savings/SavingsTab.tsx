'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatNumber, formatDateOnly } from '@/utils/formatters';
import { formatCurrency } from '@moneger/shared';
import { pnlClass, pnlMark, signedCurrency, signedPercent } from '@/lib/utils/pnl';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import { MdExpandMore } from 'react-icons/md';
import { FaPlus, FaGift, FaHeartbeat, FaStar, FaRegStar } from 'react-icons/fa';
import { MdSavings, MdTrendingUp, MdHome, MdDirectionsCar, MdSchool, MdFlight, MdDevices, MdEdit, MdDelete, MdCalendarToday, MdCheckCircle } from 'react-icons/md';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { EmptyState, LoadError, PageSkeleton, SummaryHero } from '@/components/common';
import { refreshCachedApi, useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';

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
  // 전역 저축 입금 모달(조회/삭제). 아코디언 항목 탭 → 이 모달을 연다.
  const openSavingsTransactionModal = useModalStore((s) => s.openSavingsTransactionModal);
  const isSavingsTxModalOpen = useModalStore((s) => s.isSavingsTransactionModalOpen);

  // 전역 저축 입금 모달이 닫히면(삭제 등 변경 가능) 목표·평가액을 다시 불러 동기화.
  // recentDeposits가 /api/savings에 embed돼 있어 이 한 번으로 모든 목표의 최근 입금·합계가 갱신된다.
  // 입금이 다른 목표로 이동/삭제된 경우, 다중 펼침, "닫힘 시점 펼친 목표≠편집 대상" 모두 처리.
  const prevModalOpenRef = useRef(false);
  useEffect(() => {
    if (prevModalOpenRef.current && !isSavingsTxModalOpen) {
      setMoreByGoal({}); // 페이징 리셋 → embed된 최근 입금부터 다시 표시
      fetchSavingsGoals();
      fetchGoalValuations();
    }
    prevModalOpenRef.current = isSavingsTxModalOpen;
  }, [isSavingsTxModalOpen, fetchSavingsGoals, fetchGoalValuations]);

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
    startYear: number;
    startMonth: number;
    targetYear: number;
    targetMonth: number;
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
    brokerageAccountIds: string[];
  }) => {
    const saved = await mutate(`/api/savings/${goalData.id}`, 'PUT', goalData, '목표를 수정하지 못했습니다');
    if (saved) {
      await Promise.all([fetchSavingsGoals(), fetchGoalValuations()]);
      onDataChange?.();
    }
    return saved;
  };

  const handleDeleteGoal = async (id: string) => {
    const saved = await mutate(`/api/savings/${id}`, 'DELETE', undefined, '목표를 삭제하지 못했습니다');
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

  const handleDeposit = async (goalId: string, amount: number) => {
    const saved = await mutate(`/api/savings/${goalId}/deposit`, 'POST', { amount }, '저축을 기록하지 못했습니다');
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

  if (isLoading) return <PageSkeleton heroRows={1} rows={3} />;
  if (!data) return <LoadError message={error ?? ''} onRetry={fetchSavingsGoals} />;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <SummaryHero
        label="총 저축액"
        value={formatCurrency(totalSavings)}
        progress={totalTarget > 0 ? (totalSavings / totalTarget) * 100 : undefined}
        sub={
          totalTarget > 0
            ? `목표 ${formatCurrency(totalTarget)} 중 ${Math.round((totalSavings / totalTarget) * 100)}%`
            : '만든 목표가 없습니다'
        }
        stats={
          activeGoalCount === 0
            ? []
            : [
                totalMonthlyRemaining === 0
                  ? { label: '이번 달', value: '목표 달성', tone: 'text-accent-mint' }
                  : { label: '이번 달 더 필요', value: formatCurrency(totalMonthlyRemaining) },
              ]
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 저축 목표 카드 */}
        <div
          className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
              <MdSavings className="text-lg sm:text-xl text-accent-yellow" /> 저축 목표
              <span className="text-xs sm:text-sm text-text-muted font-normal">({savingsGoals.length}/{MAX_GOALS})</span>
            </h2>
            {canAddGoal ? (
              <button
                onClick={() => setIsAddModalOpen(true)}
                className="tap-target text-xs sm:text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
              >
                <FaPlus className="text-xs" /> 목표 추가
              </button>
            ) : (
              <span className="text-xs sm:text-sm text-text-muted">최대 개수 도달</span>
            )}
          </div>

          {savingsGoals.length > 0 ? (
            <div className="flat-list flex flex-col gap-3">
              {savingsGoals.map((goal) => {
                const IconComponent = getIconComponent(goal.icon);
                const valuation = goalValuations[goal.id];
                const isLinked = valuation != null;
                const hasValue = valuation?.hasValue ?? false;
                const marketValue = valuation?.marketValueKrw ?? 0;
                const pnl = marketValue - goal.currentAmount;
                const expanded = expandedGoals.has(goal.id);
                const more = moreByGoal[goal.id];
                const deposits = more?.items ?? goal.recentDeposits;
                const showLoadMore = more ? more.hasMore : goal.recentDeposits.length >= 5;
                return (
                  <div
                    key={goal.id}
                    className="flat-row bg-bg-secondary hover:bg-bg-card-hover rounded-[14px] transition-colors p-4"
                  >
                    {/* 상단: 아이콘 + 이름/배지/날짜 (이름은 길면 줄임, 배지는 항상 보임) */}
                    <div className="flex items-start gap-3 mb-2">
                      <button
                        onClick={(e) => handleTogglePrimary(e, goal.id, goal.isPrimary)}
                        className="w-11 h-11 rounded-[10px] flex items-center justify-center text-lg relative cursor-pointer transition-all hover:scale-105 bg-accent-yellow/15 text-accent-yellow shrink-0"
                        title={goal.isPrimary ? '대표 목표 해제' : '대표 목표로 설정'}
                        aria-label={`${goal.name} — ${goal.isPrimary ? '대표 목표 해제' : '대표 목표로 설정'}`}
                      >
                        <IconComponent />
                        <div className={`absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center transition-all ${
                          goal.isPrimary ? 'bg-accent-yellow' : 'bg-text-muted/50'
                        }`}>
                          {goal.isPrimary ? (
                            <FaStar className="text-[8px] text-bg-card" />
                          ) : (
                            <FaRegStar className="text-[8px] text-white/70" />
                          )}
                        </div>
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm sm:text-base font-medium [overflow-wrap:anywhere] max-w-full">{goal.name}</p>
                          {goal.isPrimary && (
                            <span className="text-xs text-accent-yellow font-medium shrink-0">대표</span>
                          )}
                          {goal.isExpired && (
                            <span className="text-xs font-medium rounded-lg px-2 py-0.5 bg-accent-yellow/20 text-accent-yellow shrink-0">
                              목표일 지남
                            </span>
                          )}
                          {isLinked && (
                            <span className="text-xs font-medium rounded-lg px-2 py-0.5 bg-accent-blue/20 text-accent-blue shrink-0">
                              연동
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-text-muted mt-0.5">{goal.targetDate}</p>
                        {/* 이번 달 할 일은 이름 바로 아래에 — 버튼 줄 밑 오른쪽 끝에 있어 눈에 안 띄었다 */}
                        <p className="text-xs sm:text-sm mt-0.5 tabular-nums">
                          {goal.isExpired ? (
                            <span className="text-text-muted">
                              {goal.progressPercent >= 100 ? '목표를 채웠습니다' : '수정에서 목표일을 늘릴 수 있습니다'}
                            </span>
                          ) : goal.thisMonthSavings >= goal.monthlyTarget ? (
                            <span className="font-medium text-accent-mint">이번 달 완료!</span>
                          ) : (
                            <span className="text-text-secondary">이번 달 ₩{formatNumber(goal.monthlyTarget - goal.thisMonthSavings)} 더 필요</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {/* 모은 돈은 왼쪽, 진척은 오른쪽 — 막대의 시작과 끝에 맞춘다 */}
                    <div className="mb-2 mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 tabular-nums">
                      <span className="text-xl font-bold leading-tight text-text-primary whitespace-nowrap sm:text-2xl">
                        {formatCurrency(goal.currentAmount)}
                      </span>
                      <span className="text-xs text-text-muted whitespace-nowrap">
                        / {formatCurrency(goal.targetAmount)}
                        <span className="ml-1.5 text-sm font-semibold text-accent-mint">{goal.progressPercent}%</span>
                      </span>
                    </div>

                    {/* 진행률 바 (원금/목표 기준 — 비연결 목표와 의미 동일) */}
                    <div className="w-full h-2 bg-bg-card rounded-full overflow-hidden mb-3">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-accent-mint to-accent-blue transition-all duration-300"
                        style={{ width: `${Math.min(goal.progressPercent, 100)}%` }}
                      />
                    </div>

                    {/* 연동 목표: 원금(위 currentAmount) 대비 평가액·손익 보조줄.
                        손익 색/마크는 InvestmentsTab과 동일 컨벤션(pnl 유틸 재사용). */}
                    {isLinked && (
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 mb-3 text-xs sm:text-sm tabular-nums">
                        {hasValue ? (
                          <>
                            <span className="text-text-secondary whitespace-nowrap">
                              평가액 {formatCurrency(marketValue)}
                            </span>
                            <span className={`font-medium whitespace-nowrap ${pnlClass(pnl)}`}>
                              {pnlMark(pnl)} {signedCurrency(pnl)}
                              {goal.currentAmount > 0 && (
                                <span className="ml-1 opacity-70">{signedPercent(pnl / goal.currentAmount)}</span>
                              )}
                            </span>
                          </>
                        ) : (
                          <span className="text-text-muted">평가액 동기화 중…</span>
                        )}
                      </div>
                    )}

                    {/* 하단: 저축하기 + 편집/삭제 버튼 (한 줄) */}
                    <div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => handleDepositClick(e, goal)}
                          className="min-h-11 text-sm text-accent-mint rounded-[10px] hover:opacity-80 transition-colors cursor-pointer flex flex-1 items-center justify-center gap-1.5 px-3.5 font-medium bg-accent-mint/15 whitespace-nowrap"
                        >
                          <FaPlus className="text-xs" /> 저축하기
                        </button>
                        <button
                          onClick={() => handleGoalClick(goal)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:bg-bg-card hover:text-text-secondary transition-colors cursor-pointer"
                          title="수정"
                          aria-label={`${goal.name} 수정`}
                        >
                          <MdEdit className="text-base" />
                        </button>
                        <button
                          onClick={() => setDeleteTargetGoal(goal)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-text-muted hover:bg-bg-card hover:text-accent-coral transition-colors cursor-pointer"
                          title="삭제"
                          aria-label={`${goal.name} 삭제`}
                        >
                          <MdDelete className="text-base" />
                        </button>
                      </div>
                    </div>

                    {/* 입금 내역 아코디언 (조회 + 탭하면 조회/삭제 모달). 기본 접힘.
                        상단 구분선으로 액션 영역과 분리. */}
                    <button
                      onClick={() => toggleExpand(goal.id)}
                      className="mt-1 w-full min-h-11 flex items-center justify-center gap-1 text-sm text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
                      aria-expanded={expanded}
                    >
                      입금 내역
                      <MdExpandMore className={`text-sm transition-transform ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    {expanded && (
                      <div className="mt-1 flex flex-col gap-0.5">
                        {deposits.length === 0 ? (
                          <p className="text-xs text-text-muted text-center py-3">아직 입금 내역이 없습니다</p>
                        ) : (
                          <>
                            {deposits.map((deposit, index) => (
                              <button
                                key={deposit.id}
                                onClick={() => openSavingsTransactionModal(deposit)}
                                className="flex min-h-11 items-center gap-2 py-1.5 px-2 rounded-[8px] hover:bg-bg-card transition-colors cursor-pointer text-left"
                              >
                                <span className="text-xs text-text-muted tabular-nums shrink-0 w-[64px]">
                                  {formatDateOnly(deposit.date)}
                                </span>
                                <span className="text-sm text-text-secondary tabular-nums flex-1">
                                  {goal.depositCount - index}회차
                                </span>
                                <span className="text-sm text-accent-mint tabular-nums whitespace-nowrap shrink-0">
                                  {signedCurrency(deposit.amount)}
                                </span>
                              </button>
                            ))}
                            {showLoadMore && (
                              <button
                                onClick={() => loadMore(goal.id)}
                                disabled={more?.loading}
                                className="text-xs text-text-muted hover:text-text-secondary transition-colors cursor-pointer min-h-11 disabled:opacity-50"
                              >
                                {more?.loading ? '불러오는 중…' : '더보기'}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState action={{ label: '목표 만들기', onClick: () => setIsAddModalOpen(true) }}>
              모을 금액과 날짜를 정하면 매달 얼마를 모아야 하는지 계산합니다
            </EmptyState>
          )}
        </div>

        {/* 오른쪽 컬럼: 추세 + 이번 달 진행. 목표가 없으면 빈 카드를 늘어놓지 않는다 */}
        {savingsGoals.length > 0 && (
        <div className="flex flex-col gap-4">
          {/* 저축 추세 차트 */}
          <div
            className="bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                <MdTrendingUp className="text-lg sm:text-xl text-accent-mint" /> 저축 추세
              </h2>
            </div>

            <SavingsTrendChart userId={userId} />
          </div>

          {/* 이번 달 진행 — 모바일은 위 목표마다 '이번 달 … 더 필요'가 있어 같은 말이 된다 */}
          <div
            className="hidden sm:block bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] p-4"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base sm:text-lg font-semibold flex items-center gap-2">
                <MdCalendarToday className="text-lg sm:text-xl text-accent-blue" /> 이번 달 진행
              </h2>
            </div>

            {savingsGoals.some((goal) => !goal.isExpired) ? (
              <div className="flex flex-col gap-2">
                {savingsGoals.filter((goal) => !goal.isExpired).map((goal) => {
                  const IconComponent = getIconComponent(goal.icon);
                  const progress = goal.monthlyTarget > 0
                    ? Math.min(Math.round((goal.thisMonthSavings / goal.monthlyTarget) * 100), 100)
                    : 0;
                  const isComplete = goal.thisMonthSavings >= goal.monthlyTarget;

                  return (
                    <div
                      key={goal.id}
                      className="bg-bg-secondary rounded-[12px] p-3"
                    >
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-7 h-7 rounded-[8px] flex items-center justify-center text-sm bg-accent-yellow/15 text-accent-yellow">
                          <IconComponent />
                        </div>
                        <p className="text-sm font-medium flex-1 [overflow-wrap:anywhere]">{goal.name}</p>
                        {isComplete ? (
                          <MdCheckCircle className="text-lg text-accent-mint" />
                        ) : (
                          <span className="text-xs text-text-muted">
                            {progress}%
                          </span>
                        )}
                      </div>
                      <div className="w-full h-1.5 bg-bg-card rounded-full overflow-hidden mb-1.5">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isComplete ? 'bg-accent-mint' : progress >= 50 ? 'bg-accent-blue' : 'bg-text-muted'
                          }`}
                          style={{ width: `${isComplete ? 100 : Math.max(progress, goal.thisMonthSavings > 0 ? 2 : 0)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between overflow-hidden">
                        <p className="text-xs text-text-muted [overflow-wrap:anywhere]">
                          <span className="mr-px">₩</span>{formatNumber(goal.thisMonthSavings)}
                          <span className="mx-1">/</span>
                          <span className="mr-px">₩</span>{formatNumber(goal.monthlyTarget)}
                        </p>
                        {isComplete && (
                          <p className="text-xs font-medium text-accent-mint">완료!</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center text-text-muted py-8 text-sm">
                기한이 남은 목표가 없습니다
              </div>
            )}
          </div>
        </div>
        )}
      </div>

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
