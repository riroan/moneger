'use client';

import { useState, useCallback } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { formatDateOnly } from '@/utils/formatters';
import { itemColor } from '@/lib/utils/item-color';
import { RECURRING_EXPENSE_LIMITS } from '@/lib/constants';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { CARD, CardTitle, DisclosureRow, DotList, EmptyState, ListAddButton, LoadError, PageColumns, PageSkeleton, QuietButton, ShareBar, SummaryHero } from '@/components/common';
import { formatCurrency } from '@moneger/shared';
import { useApi } from '@/lib/client/api';
import { useMutate } from '@/hooks/useMutate';

const AddRecurringModal = lazyClient(() => import('./AddRecurringModal'));
const EditRecurringModal = lazyClient(() => import('./EditRecurringModal'));

interface RecurringExpense {
  id: string;
  amount: number;
  description: string;
  type: string;
  dayOfMonth: number;
  nextDueDate: string;
  isActive: boolean;
  processedThisMonth: boolean;
  lastProcessedDate: string | null;
  category: { id: string; name: string; type: string; color: string | null; icon: string | null } | null;
  history: { id: string; previousAmount: number; newAmount: number; changedAt: string }[];
  recentTransactions: TransactionWithCategory[];
  transactionCount: number;
}

interface TxPage {
  items: TransactionWithCategory[];
  cursor: string | null;
  hasMore: boolean;
  loading: boolean;
}

/**
 * nextDueDate 기준 남은 일수 (KST). 음수/0 = 오늘/지남.
 */
function getDaysUntilDue(nextDueDate: string): number {
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(Date.now() + kstOffset);
  const todayStr = kstNow.toISOString().split('T')[0];
  const dueStr = nextDueDate.split('T')[0];
  const diffMs = new Date(dueStr).getTime() - new Date(todayStr).getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/** 올해면 '12월 20일', 해가 바뀌면 '2027년 1월 1일' */
function nextDueLabel(nextDueDate: string): string {
  const [year, month, day] = nextDueDate.split('T')[0].split('-').map(Number);
  return `${year === new Date().getFullYear() ? '' : `${year}년 `}${month}월 ${day}일`;
}

/** 이름 아래 한 마디. 급한 것만 색 */
function dueStatus(expense: RecurringExpense): { text: string; tone: string } {
  if (!expense.isActive) return { text: '일시정지', tone: '' };
  if (expense.processedThisMonth) {
    const month = (expense.lastProcessedDate ? new Date(expense.lastProcessedDate) : new Date()).getMonth() + 1;
    return { text: `${month}월 처리됨`, tone: 'text-accent-mint' };
  }
  const days = getDaysUntilDue(expense.nextDueDate);
  if (days < 0) return { text: `${-days}일 지남`, tone: 'font-medium text-accent-coral' };
  if (days === 0) return { text: '오늘 예정', tone: 'font-medium text-accent-coral' };
  return { text: `${days}일 후`, tone: days <= 3 ? 'font-medium text-accent-yellow' : '' };
}


interface RecurringSummary {
  balance: number;
  remainingTotal: number;
  disposableAmount: number;
  totalMonthly: number;
  activeCount: number;
  processedThisMonth: number;
  remainingCount: number;
  categoryBreakdown: { name: string; color: string | null; amount: number; percentage: number }[];
}

interface RecurringTabProps {
  userId: string;
  onDataChange?: () => void;
}

export default function RecurringTab({ userId, onDataChange }: RecurringTabProps) {
  usePreload([AddRecurringModal, EditRecurringModal]);
  const { data, isLoading, error, refetch } = useApi<RecurringExpense[]>('/api/recurring');
  const { data: summary, refetch: refetchSummary } = useApi<RecurringSummary>('/api/recurring/summary');
  const expenses = data ?? [];
  const mutate = useMutate();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<RecurringExpense | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [moreByExpense, setMoreByExpense] = useState<Record<string, TxPage>>({});
  const [deleteTargetExpense, setDeleteTargetExpense] = useState<RecurringExpense | null>(null);
  const openEditModal = useModalStore((s) => s.openEditModal);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchData = async () => {
    await Promise.all([refetch(), refetchSummary()]);
  };

  const handleDelete = async (id: string) => {
    const deleted = await mutate(`/api/recurring/${id}`, 'DELETE', undefined, '고정비를 삭제하지 못했습니다', '고정비를 삭제했습니다');
    if (deleted) {
      await fetchData();
      onDataChange?.();
    }
    return deleted;
  };

  const handleToggleActive = async (expense: RecurringExpense) => {
    const saved = await mutate(`/api/recurring/${expense.id}`, 'PUT', { isActive: !expense.isActive }, '고정비 상태를 바꾸지 못했습니다');
    if (!saved) return;
    await fetchData();
    onDataChange?.();
  };

  const loadMoreTx = useCallback(
    async (expenseId: string) => {
      const prev = moreByExpense[expenseId];
      if (prev?.loading) return;
      const cursor = prev?.cursor ?? null;
      setMoreByExpense((m) => ({
        ...m,
        [expenseId]: { items: prev?.items ?? [], cursor, hasMore: prev?.hasMore ?? true, loading: true },
      }));
      try {
        const params = new URLSearchParams({ recurringExpenseId: expenseId, limit: '20' });
        if (cursor) params.set('cursor', cursor);
        const res = await fetch(`/api/transactions?${params.toString()}`);
        if (!res.ok) throw new Error('failed');
        const json = await res.json();
        const items = (json.data ?? []) as TransactionWithCategory[];
        setMoreByExpense((m) => ({
          ...m,
          [expenseId]: {
            items: [...(prev?.items ?? []), ...items],
            cursor: json.nextCursor ?? null,
            hasMore: !!json.hasMore,
            loading: false,
          },
        }));
      } catch {
        setMoreByExpense((m) => ({
          ...m,
          [expenseId]: { items: prev?.items ?? [], cursor, hasMore: false, loading: false },
        }));
      }
    },
    [moreByExpense, userId]
  );

  // 쓰는 중인 것 먼저, 다음 결제일이 가까운 순
  const sortedExpenses = [...expenses].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || a.nextDueDate.localeCompare(b.nextDueDate)
  );
  const activeExpenses = expenses.filter((e) => e.isActive).sort((a, b) => b.amount - a.amount);
  const itemTotal = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalMonthly = summary?.totalMonthly || 0;
  const activeCount = summary?.activeCount || 0;
  // 이번 달 몫만 센다. 다음 달에 처음 나갈 것까지 세면 하나도 안 나갔는데 '모두 나갔습니다'가 됐다
  const dueCount = (summary?.processedThisMonth ?? 0) + (summary?.remainingCount ?? 0);
  const isAllPaid = activeCount > 0 && dueCount > 0 && summary?.remainingCount === 0;
  const firstDue = activeExpenses.map((e) => e.nextDueDate).sort()[0];
  const processedThisMonth = summary?.processedThisMonth || 0;
  const remainingTotal = summary?.remainingTotal || 0;

  const renderDetail = (expense: RecurringExpense) => {
    const more = moreByExpense[expense.id];
    const items = more?.items ?? expense.recentTransactions;
    const showLoadMore = more ? more.hasMore : expense.transactionCount > 5;
    return (
      <>
        <div className="flex flex-wrap gap-2">
          <QuietButton
            aria-label={`${expense.description} 수정`}
            onClick={() => {
              setSelectedExpense(expense);
              setIsEditModalOpen(true);
            }}
          >
            수정
          </QuietButton>
          <QuietButton
            aria-label={`${expense.description} ${expense.isActive ? '일시정지' : '재개'}`}
            onClick={() => handleToggleActive(expense)}
          >
            {expense.isActive ? '일시정지' : '재개'}
          </QuietButton>
          <QuietButton danger className="ml-auto" aria-label={`${expense.description} 삭제`} onClick={() => setDeleteTargetExpense(expense)}>
            삭제
          </QuietButton>
        </div>

        {expense.isActive && (
          <p className="mt-3 text-xs text-text-muted sm:text-sm">
            {getDaysUntilDue(expense.nextDueDate) < 0 ? (
              <><span className="whitespace-nowrap">{nextDueLabel(expense.nextDueDate)}</span> 지출을 아직 기록하지 않았습니다</>
            ) : (
              <>다음 지출은 <span className="whitespace-nowrap">{nextDueLabel(expense.nextDueDate)}</span>입니다</>
            )}
          </p>
        )}

        {expense.history.length > 0 && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-medium text-text-secondary">금액 변경 이력</p>
            {expense.history.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 py-1 text-xs tabular-nums">
                <span className="text-text-muted">{formatDateOnly(h.changedAt)}</span>
                <span className="text-text-secondary">
                  <span className="whitespace-nowrap">{formatCurrency(h.previousAmount)}</span> →{' '}
                  <span className="whitespace-nowrap">{formatCurrency(h.newAmount)}</span>
                </span>
              </div>
            ))}
          </div>
        )}

        {expense.transactionCount > 0 && (
          <div className="mt-4">
            <p className="mb-1 text-xs font-medium text-text-secondary">지출 내역 {expense.transactionCount}건</p>
            {items.map((tx, index) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => openEditModal(tx)}
                className="flex min-h-11 w-full cursor-pointer items-center gap-2 text-left text-sm tabular-nums transition-colors hover:text-text-primary"
              >
                <span className="shrink-0 text-xs text-text-muted">{formatDateOnly(tx.date)}</span>
                <span className="flex-1 text-text-muted">{expense.transactionCount - index}회차</span>
                <span className="shrink-0 whitespace-nowrap text-text-secondary">{formatCurrency(tx.amount)}</span>
              </button>
            ))}
            {showLoadMore && (
              <button
                type="button"
                onClick={() => loadMoreTx(expense.id)}
                disabled={more?.loading}
                className="min-h-11 w-full cursor-pointer text-sm text-text-muted transition-colors hover:text-text-secondary disabled:opacity-50"
              >
                {more?.loading ? '불러오는 중…' : '더보기'}
              </button>
            )}
          </div>
        )}
      </>
    );
  };

  if (isLoading) return <PageSkeleton heroRows={1} rows={4} />;
  if (!data) return <LoadError message={error ?? ''} onRetry={fetchData} />;

  const isEmpty = expenses.length === 0;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        summary={!isEmpty && (
          <SummaryHero
            label="이번 달 남은 고정비"
            value={activeCount === 0 ? '-' : formatCurrency(remainingTotal)}
            valueTone={isAllPaid ? 'text-accent-mint' : 'text-text-primary'}
            progress={activeCount > 0 && dueCount > 0 ? (processedThisMonth / dueCount) * 100 : undefined}
            sub={
              activeCount === 0
                ? '모두 일시정지했습니다'
                : isAllPaid
                  ? '이번 달 고정비가 모두 나갔습니다'
                  : dueCount === 0
                    ? firstDue ? `다음 지출은 ${nextDueLabel(firstDue)}입니다` : '이번 달에 나갈 것이 없습니다'
                    : `${dueCount}건 중 ${processedThisMonth}건 나갔습니다`
            }
            stats={activeCount > 0 ? [{ label: '매월 나가는 돈', value: formatCurrency(totalMonthly) }] : []}
          />
        )}
        aside={activeExpenses.length > 1 && (
          <section className={CARD}>
            <CardTitle className="mb-4">항목별 비중</CardTitle>
            <ShareBar
              items={activeExpenses.map((e, i) => ({
                key: e.id,
                label: e.description,
                ratio: itemTotal > 0 ? (e.amount / itemTotal) * 100 : 0,
                color: itemColor(i),
              }))}
            />
          </section>
        )}
      >
        <section className={CARD}>
          {!isEmpty && <CardTitle
            count={`${expenses.length}/${RECURRING_EXPENSE_LIMITS.MAX_COUNT}`}
            action={
              <ListAddButton
                label="고정비 추가"
                isFull={expenses.length >= RECURRING_EXPENSE_LIMITS.MAX_COUNT}
                onClick={() => setIsAddModalOpen(true)}
              />
            }
          >
            고정비 목록
          </CardTitle>}

          {expenses.length > 0 ? (
            <ul className="flat-list">
              {sortedExpenses.map((expense) => {
                const status = dueStatus(expense);
                return (
                  <DisclosureRow
                    key={expense.id}
                    title={expense.description}
                    // 이 목록은 전부 지출이라 빨강이 알려 주는 게 없다 — 색은 '지남·오늘·곧'에만
                    value={formatCurrency(expense.amount)}
                    meta={
                      <DotList
                        items={[
                          <span key="status" className={status.tone}>{status.text}</span>,
                          `매월 ${expense.dayOfMonth}일`,
                          expense.category?.name,
                        ]}
                      />
                    }
                    isMuted={!expense.isActive}
                    expanded={expandedId === expense.id}
                    onToggle={() => setExpandedId(expandedId === expense.id ? null : expense.id)}
                  >
                    {renderDetail(expense)}
                  </DisclosureRow>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="매달 나가는 돈을 등록해보세요" action={{ label: '고정비 등록', onClick: () => setIsAddModalOpen(true) }}>
              월세·구독료처럼 한 번 등록해두면 날짜에 맞춰 자동으로 기록합니다
            </EmptyState>
          )}
        </section>
      </PageColumns>

      <ConfirmModal
        isOpen={deleteTargetExpense !== null}
        title={`'${deleteTargetExpense?.description ?? ''}' 고정비를 삭제할까요?`}
        message="이미 적힌 내역은 그대로 남습니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onCancel={() => setDeleteTargetExpense(null)}
        onConfirm={async () => {
          if (!deleteTargetExpense) return;
          setIsDeleting(true);
          try {
            if (await handleDelete(deleteTargetExpense.id)) setDeleteTargetExpense(null);
          } finally {
            setIsDeleting(false);
          }
        }}
      />

      {/* 모달 */}
      <AddRecurringModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={() => { fetchData(); onDataChange?.(); }}
      />

      <EditRecurringModal
        isOpen={isEditModalOpen}
        expense={selectedExpense}
        onClose={() => { setIsEditModalOpen(false); setSelectedExpense(null); }}
        onSave={() => { fetchData(); onDataChange?.(); }}
        onDelete={handleDelete}
      />
    </div>
  );
}
