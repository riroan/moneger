'use client';

import { useState } from 'react';
import { lazyClient, usePreload } from '@/lib/client/lazy-client';
import { itemColor } from '@/lib/utils/item-color';
import { RECURRING_EXPENSE_LIMITS } from '@/lib/constants';
import { useModalStore } from '@/stores';
import type { TransactionWithCategory } from '@/types';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { CARD, CardTitle, DisclosureRow, DotList, EmptyState, HeroSkeleton, History, HistoryRow, IconTile, ListAddButton, LoadError, LoadMore, PageColumns, PageSkeleton, QuietButton, RowActions, ShareBar, SummaryHero } from '@/components/common';
import { formatCurrency, seoulTime } from '@moneger/shared';
import { aheadLabel, daysAhead } from '@/utils/formatters';
import { getIconComponent } from '@/components/settings/constants';
import { useApi, settle } from '@/lib/client/api';
import type { MonthlyPick } from '@/lib/services/monthly-pick.service';
import { useMoreHistory } from '@/hooks/useMoreHistory';
import { useMutate } from '@/hooks/useMutate';
import { useToast } from '@/contexts/ToastContext';
import { send, unwrap } from '@/lib/client/post-once';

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

/** 올해면 '12월 20일', 해가 바뀌면 '2027년 1월 1일' */
function nextDueLabel(nextDueDate: string): string {
  const [year, month, day] = nextDueDate.split('T')[0].split('-').map(Number);
  return `${year === seoulTime().getFullYear() ? '' : `${year}년 `}${month}월 ${day}일`;
}

/** 이번 달 몫이 아직 나가지 않았는가 */
function isDueThisMonth({ isActive, nextDueDate }: RecurringExpense): boolean {
  const today = seoulTime();
  return isActive && nextDueDate.slice(0, 7) <= `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
}

/** 건너뛸 달. 기록하지 못한 지난달 몫이 남아 있으면 '12월' */
function dueMonthName({ nextDueDate }: RecurringExpense): string {
  const month = Number(nextDueDate.slice(5, 7));
  return month === seoulTime().getMonth() + 1 ? '이번 달' : `${month}월`;
}

/** 이름 아래 한 마디. 급한 것만 색 */
function dueStatus(expense: RecurringExpense): { text: string; tone: string } {
  if (!expense.isActive) return { text: '일시정지', tone: '' };
  if (expense.processedThisMonth) {
    const month = seoulTime(expense.lastProcessedDate ? new Date(expense.lastProcessedDate) : undefined).getMonth() + 1;
    return { text: `${month}월 처리됨`, tone: 'text-accent-mint' };
  }
  const days = daysAhead(expense.nextDueDate);
  if (days < 0) return { text: `${-days}일 지남`, tone: 'font-medium text-accent-coral' };
  if (days === 0) return { text: '오늘 예정', tone: 'font-medium text-accent-coral' };
  return { text: aheadLabel(days), tone: days <= 3 ? 'font-medium text-accent-yellow' : '' };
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
  onDataChange?: () => void;
}

export default function RecurringTab({ onDataChange }: RecurringTabProps) {
  usePreload([AddRecurringModal, EditRecurringModal]);
  const { data, isLoading, error, refetch } = useApi<RecurringExpense[]>('/api/recurring');
  const { data: summary, error: summaryError, refetch: refetchSummary } = useApi<RecurringSummary>('/api/recurring/summary');
  // 추가 창을 열자마자 보이게 목록 다음에 받아 둔다. 못 받아도 직접 적으면 된다
  const { data: picks, refetch: refetchPicks } = useApi<MonthlyPick[]>(data ? '/api/recurring/picks' : null);
  const expenses = data ?? [];
  const { mutate, pending } = useMutate();
  const { showToast } = useToast();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<RecurringExpense | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { historyOf, loadMore } = useMoreHistory('recurringExpenseId');
  const [deleteTargetExpense, setDeleteTargetExpense] = useState<RecurringExpense | null>(null);
  const openEditModal = useModalStore((s) => s.openEditModal);

  const fetchData = () => {
    onDataChange?.();
    void refetchPicks();
    return settle(Promise.all([refetch(), refetchSummary()]));
  };

  const handleToggleActive = (expense: RecurringExpense) =>
    mutate(`/api/recurring/${expense.id}`, 'PUT', { isActive: !expense.isActive }, {
      failure: '고정비 상태를 바꾸지 못했습니다',
      // 멈춘 것은 목록 끝으로 가서 눌러도 사라진 것처럼 보였다
      done: expense.isActive ? '고정비를 일시정지했습니다' : '고정비를 재개했습니다',
      reload: fetchData,
    });

  /** 직접 내고 내역에도 적었거나 이번 달은 안 나갈 때. 그대로 두면 결제일에 한 번 더 적힌다 */
  const skipMonth = (expense: RecurringExpense, isSkip: boolean): Promise<void> =>
    mutate(`/api/recurring/${expense.id}`, 'PUT', isSkip ? { skipMonth: true, seenDueDate: expense.nextDueDate.slice(0, 10) } : { skipMonth: false }, {
      failure: isSkip ? `${dueMonthName(expense)}을 건너뛰지 못했습니다` : '되돌리지 못했습니다',
      done: isSkip ? `${dueMonthName(expense)}은 건너뜁니다` : `${dueMonthName(expense)}에도 적습니다`,
      action: isSkip ? { label: '되돌리기', onClick: () => void skipMonth(expense, false) } : undefined,
      reload: fetchData,
    });

  // 쓰는 중인 것 먼저, 다음 결제일이 가까운 순
  const sortedExpenses = [...expenses].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || a.nextDueDate.localeCompare(b.nextDueDate)
  );
  const activeExpenses = expenses.filter((e) => e.isActive).sort((a, b) => b.amount - a.amount);
  const itemTotal = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalMonthly = summary?.totalMonthly || 0;
  const activeCount = summary?.activeCount || 0;
  // 이번 달 몫만 센다. 다음 달에 처음 나갈 것까지 세면 하나도 안 나갔는데 다 나갔다고 했다
  const dueCount = (summary?.processedThisMonth ?? 0) + (summary?.remainingCount ?? 0);
  const isAllPaid = activeCount > 0 && dueCount > 0 && summary?.remainingCount === 0;
  const firstDue = activeExpenses.map((e) => e.nextDueDate).sort()[0];
  const processedThisMonth = summary?.processedThisMonth || 0;
  const remainingTotal = summary?.remainingTotal || 0;

  const renderDetail = (expense: RecurringExpense) => {
    const { items, hasMore, isLoading: isLoadingMore } = historyOf(expense.id, expense.recentTransactions, expense.transactionCount);
    return (
      <>
        <RowActions
          name={expense.description}
          onEdit={() => {
            setSelectedExpense(expense);
          }}
          onDelete={() => setDeleteTargetExpense(expense)}
        >
          <QuietButton
            aria-label={`${expense.description} ${expense.isActive ? '일시정지' : '재개'}`}
            onClick={() => handleToggleActive(expense)}
            disabled={pending === `/api/recurring/${expense.id}`}
          >
            {expense.isActive ? '일시정지' : '재개'}
          </QuietButton>
          {isDueThisMonth(expense) && (
            <QuietButton
              aria-label={`${expense.description} ${dueMonthName(expense)} 건너뛰기`}
              onClick={(event) => {
                // 건너뛰면 이 버튼이 사라진다. 키보드로 눌렀으면 그 줄에 머문다
                const row = event.currentTarget.closest('li');
                void skipMonth(expense, true).then(() =>
                  requestAnimationFrame(() => {
                    if (document.activeElement === document.body) row?.querySelector('button')?.focus({ preventScroll: true });
                  })
                );
              }}
              disabled={pending === `/api/recurring/${expense.id}`}
            >
              {dueMonthName(expense)} 건너뛰기
            </QuietButton>
          )}
        </RowActions>

        {expense.isActive && (
          <p className="mt-3 text-xs text-text-muted lg:text-sm">
            {daysAhead(expense.nextDueDate) < 0 ? (
              <><span className="whitespace-nowrap">{nextDueLabel(expense.nextDueDate)}</span> 지출을 아직 기록하지 않았습니다</>
            ) : (
              <>다음 지출은 <span className="whitespace-nowrap">{nextDueLabel(expense.nextDueDate)}</span>입니다</>
            )}
          </p>
        )}

        {expense.history.length > 0 && (
          <History title="금액 변경 이력">
            {expense.history.map((h) => (
              <HistoryRow
                key={h.id}
                date={h.changedAt}
                amount={`${formatCurrency(h.previousAmount)} → ${formatCurrency(h.newAmount)}`}
              />
            ))}
          </History>
        )}

        {expense.transactionCount > 0 && (
          <div>
            <History title="지출 내역" count={expense.transactionCount}>
              {items.map((tx, index) => (
                <HistoryRow key={tx.id} date={tx.date} amount={formatCurrency(tx.amount)} onClick={() => openEditModal(tx)}>
                  {expense.transactionCount - index}회차
                </HistoryRow>
              ))}
            </History>
            {hasMore && <LoadMore onClick={() => loadMore(expense.id)} isLoading={isLoadingMore} shown={items.length} total={expense.transactionCount} />}
          </div>
        )}
      </>
    );
  };

  if (isLoading) return <PageSkeleton />;
  if (!data) return <LoadError message={error ?? ''} onRetry={fetchData} />;

  const isEmpty = expenses.length === 0;

  return (
    <div className="animate-[fadeIn_0.2s_ease-out]">
      <PageColumns
        // 요약을 아직 모르는데 '모두 일시정지했습니다'로 읽지 않는다
        summary={!isEmpty && (!summary ? (
          summaryError ? <LoadError message={summaryError} onRetry={refetchSummary} /> : <HeroSkeleton stats={1} hasBar />
        ) : (
          <SummaryHero
            label="이번 달 남은 고정비"
            value={activeCount === 0 ? '-' : formatCurrency(remainingTotal)}
            valueTone={isAllPaid ? 'text-accent-mint' : 'text-text-primary'}
            progress={activeCount > 0 && dueCount > 0 ? (processedThisMonth / dueCount) * 100 : undefined}
            sub={
              activeCount === 0
                ? '모두 일시정지했습니다'
                : isAllPaid
                  // '모두 나갔습니다'라고 하지 않는다 — 남은 하나를 건너뛰거나 멈춰도 여기로 온다
                  ? '이번 달에 더 나갈 고정비가 없습니다'
                  : dueCount === 0
                    ? firstDue ? `다음 지출은 ${nextDueLabel(firstDue)}입니다` : '이번 달에 나갈 것이 없습니다'
                    : `${dueCount}건 중 ${processedThisMonth}건 나갔습니다`
            }
            stats={activeCount > 0 ? [{ label: '매월 나가는 돈', value: formatCurrency(totalMonthly) }] : []}
          />
        ))}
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
                    leading={<IconTile icon={getIconComponent(expense.category?.icon)} color={expense.category?.color} />}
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

      {deleteTargetExpense && (
        <ConfirmModal
          title={`'${deleteTargetExpense.description}' 고정비를 삭제할까요?`}
          message="이미 적힌 내역은 그대로 남습니다."
          failure="고정비를 삭제하지 못했습니다"
          onCancel={() => setDeleteTargetExpense(null)}
          onConfirm={async () => {
            await unwrap(await send(`/api/recurring/${deleteTargetExpense.id}`, 'DELETE'));
            showToast('고정비를 삭제했습니다', 'success');
            await fetchData();
            setDeleteTargetExpense(null);
          }}
        />
      )}

      {/* 모달 */}
      {isAddModalOpen && (
        <AddRecurringModal
          picks={picks}
          onClose={() => setIsAddModalOpen(false)}
          onSave={fetchData}
        />
      )}

      {selectedExpense && (
        <EditRecurringModal
          expense={selectedExpense}
          onClose={() => setSelectedExpense(null)}
          onSave={fetchData}
        />
      )}
    </div>
  );
}
