import type { ReactNode } from 'react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { CARD, CardTitle, EmptyState, ListAddButton, ListSkeleton, QuietButton, SummaryHero } from '@/components/common';
import TransactionItem from '@/components/transactions/TransactionItem';
import type { TransactionWithCategory } from '@/types';
import PickButton from './PickButton';

interface GroupTotals {
  name: string;
  description: string | null;
  totalIncome: number;
  totalExpense: number;
  netAmount: number;
  transactionCount: number;
}

/** 그룹 하나의 요약. 그룹 화면의 오른쪽 칸과 그룹 상세 화면이 같이 쓴다 */
export function GroupHero({ group, as: Tag = 'h2', onEdit, onDelete }: { group: GroupTotals; as?: 'h1' | 'h2'; onEdit: () => void; onDelete: () => void }) {
  return (
    <SummaryHero
      label={<Tag className="font-medium text-text-primary [overflow-wrap:anywhere]">{group.name}</Tag>}
      value={formatCurrency(group.totalExpense)}
      // 건수는 바로 아래 '내역'에 있다
      sub={group.description ? <span className="[overflow-wrap:anywhere]">{group.description}</span> : undefined}
      stats={
        group.totalIncome > 0
          ? [
              { label: '들어온 돈', value: formatCurrency(group.totalIncome), tone: 'text-accent-mint' },
              { label: '합계', value: formatSignedCurrency(group.netAmount) },
            ]
          : []
      }
    >
      <div className="mt-3 flex gap-2">
        <QuietButton aria-label="그룹 수정" onClick={onEdit}>수정</QuietButton>
        <QuietButton danger className="max-sm:ml-auto" aria-label="그룹 삭제" onClick={onDelete}>삭제</QuietButton>
      </div>
    </SummaryHero>
  );
}

interface GroupTransactionsProps {
  group: GroupTotals;
  transactions: TransactionWithCategory[];
  isLoading: boolean;
  isLoadingMore: boolean;
  /** 못 불러왔을 때 목록 자리에 놓을 것 */
  error?: ReactNode;
  onLoadMore: () => void;
  onPick: () => void;
  onAdd: () => void;
  onOpen: (transaction: TransactionWithCategory) => void;
}

/** 그룹에 모인 내역 */
export function GroupTransactions({ group, transactions, isLoading, isLoadingMore, error, onLoadMore, onPick, onAdd, onOpen }: GroupTransactionsProps) {
  return (
    <section className={CARD}>
      <CardTitle
        className="mb-1"
        count={group.transactionCount > 0 ? group.transactionCount : undefined}
        action={
          <>
            <PickButton onClick={onPick} />
            {group.transactionCount > 0 && <ListAddButton label="이 그룹에 내역 추가" onClick={onAdd} />}
          </>
        }
      >
        내역
      </CardTitle>
      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : error && transactions.length === 0 ? (
        error
      ) : transactions.length > 0 ? (
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {transactions.map((transaction) => (
            <TransactionItem key={transaction.id} transaction={transaction} onClick={() => onOpen(transaction)} />
          ))}
          {group.transactionCount > transactions.length && (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={isLoadingMore}
              className="min-h-11 cursor-pointer text-sm text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
            >
              {isLoadingMore ? '불러오는 중…' : `더 보기 (${transactions.length}/${group.transactionCount})`}
            </button>
          )}
        </div>
      ) : (
        <EmptyState action={{ label: '내역 추가', onClick: onAdd }}>이미 적은 내역을 넣거나, 내역을 적을 때 이 그룹을 고르면 모입니다</EmptyState>
      )}
    </section>
  );
}
