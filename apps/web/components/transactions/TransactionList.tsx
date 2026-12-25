'use client';

import { forwardRef, memo, useMemo } from 'react';
import TransactionItem from './TransactionItem';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import type { TransactionWithCategory } from '@/types';
import { EmptyState, ListSkeleton } from '@/components/common';

interface TransactionListProps {
  transactions: TransactionWithCategory[];
  isLoading: boolean;
  hasMore?: boolean;
  emptyMessage?: string;
  onTransactionClick: (transaction: TransactionWithCategory) => void;
  /** 빈 목록에 놓을 버튼 */
  emptyAction?: { label: string; onClick: () => void };
  showDateHeaders?: boolean;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const formatDateHeader = (dateString: string) => {
  // dateString은 "YYYY-MM-DD" 형식
  const [year, month, day] = dateString.split('-').map(Number);
  // 로컬 시간대로 Date 생성 (시간대 문제 방지)
  const date = new Date(year, month - 1, day);
  const dayOfWeek = DAY_NAMES[date.getDay()];
  // 올해가 아니면 연도까지 — 몇 년 치를 내려가다 보면 어느 해인지 알 수 없었다
  const yearText = year === new Date().getFullYear() ? '' : `${year}년 `;
  return `${yearText}${month}월 ${day}일 (${dayOfWeek})`;
};

/** 날짜 머리글 오른쪽의 그날 합계 — 있는 것만, 색과 부호는 홈 달력의 하루 합계와 같다. 한 건뿐이면 바로 아래 줄과 같은 금액이라 뺀다 */
function DayTotals({ transactions }: { transactions: TransactionWithCategory[] }) {
  if (transactions.length < 2) return null;
  let income = 0;
  let expense = 0;
  let savings = 0;
  for (const tx of transactions) {
    if (tx.savingsGoalId) savings += tx.amount;
    else if (tx.type === 'INCOME') income += tx.amount;
    else expense += tx.amount;
  }
  return (
    <span className="flex flex-wrap justify-end gap-x-2 whitespace-nowrap font-medium tabular-nums">
      {income > 0 && <span className="text-accent-mint">{formatSignedCurrency(income)}</span>}
      {expense > 0 && <span className="text-accent-coral">{formatSignedCurrency(-expense)}</span>}
      {savings > 0 && <span className="text-accent-blue">{formatCurrency(savings)}</span>}
    </span>
  );
}

interface DayGroupProps {
  date: string;
  /** 같은 날의 내역이 다음 쪽에 더 있을 수 있다 */
  isPartial: boolean;
  transactions: TransactionWithCategory[];
  onTransactionClick: (transaction: TransactionWithCategory) => void;
}

/** 다음 쪽을 붙이거나 필터를 누를 때 내용이 그대로인 날은 다시 그리지 않는다 — 200줄쯤 내리면 눈에 띄게 느렸다 */
const DayGroup = memo(
  function DayGroup({ date, isPartial, transactions, onTransactionClick }: DayGroupProps) {
    return (
      // 화면 밖의 날은 브라우저가 배치를 건너뛴다 — 오래 내린 목록에서 시트를 열 때 전체를 다시 배치하느라 멈칫했다.
      // 상자 밖은 잘리므로 초점 테두리 몫(4px)만큼 넓혀 둔다
      <div
        className="-m-1 p-1"
        style={{ contentVisibility: 'auto', containIntrinsicSize: `auto ${2.75 + transactions.length * 4.25}rem` }}
      >
        {/* 하루에 여러 건이면 머리글이 위로 사라져 어느 날인지 알 수 없었다 → 그날이 끝날 때까지 위에 붙어 있는다 */}
        <div className="sticky top-[var(--sticky-top)] z-10 flex items-baseline justify-between gap-3 border-b border-[var(--border)] bg-bg-card py-2 text-xs">
          <h3 className="shrink-0 font-semibold text-text-secondary">{formatDateHeader(date)}</h3>
          {/* 덜 받은 날의 합계는 틀린 숫자다 */}
          {!isPartial && <DayTotals transactions={transactions} />}
        </div>
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {transactions.map((tx) => (
            <TransactionItem key={tx.id} transaction={tx} onClick={() => onTransactionClick(tx)} timeOnly />
          ))}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.date === next.date &&
    prev.isPartial === next.isPartial &&
    prev.onTransactionClick === next.onTransactionClick &&
    prev.transactions.length === next.transactions.length &&
    prev.transactions.every((tx, i) => tx === next.transactions[i])
);

const TransactionList = forwardRef<HTMLDivElement, TransactionListProps>(
  ({ transactions, isLoading, hasMore = false, emptyMessage = '내역이 없습니다', emptyAction, onTransactionClick, showDateHeaders = false }, ref) => {
    // 날짜별로 거래 그룹화 (로컬 시간대 기준)
    const groupedTransactions = useMemo(() => {
      if (!showDateHeaders) return null;

      const groups: { date: string; transactions: TransactionWithCategory[] }[] = [];
      let currentDate = '';

      transactions.forEach((tx) => {
        // ISO 문자열을 Date 객체로 변환 후 로컬 시간대 기준으로 날짜 추출
        const date = new Date(tx.date);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const txDate = `${year}-${month}-${day}`;

        if (txDate !== currentDate) {
          currentDate = txDate;
          groups.push({ date: txDate, transactions: [tx] });
        } else {
          groups[groups.length - 1].transactions.push(tx);
        }
      });

      return groups;
    }, [transactions, showDateHeaders]);

    if (transactions.length === 0 && isLoading) {
      return (
        <ListSkeleton rows={6} />
      );
    }

    if (transactions.length === 0) {
      return <EmptyState action={emptyAction}>{emptyMessage}</EmptyState>;
    }

    // 날짜 헤더가 있는 경우
    if (showDateHeaders && groupedTransactions) {
      return (
        <div className="-mt-2 flex flex-col gap-4">
          {groupedTransactions.map((group, index) => (
            <DayGroup key={group.date} date={group.date} isPartial={hasMore && index === groupedTransactions.length - 1} transactions={group.transactions} onTransactionClick={onTransactionClick} />
          ))}

          {/* 무한 스크롤 트리거 */}
          {hasMore && <div ref={ref} className="h-5" />}

          {/* 로딩 인디케이터 */}
          {isLoading && transactions.length > 0 && (
            <ListSkeleton rows={2} />
          )}
        </div>
      );
    }

    return (
      <div className="flex flex-col divide-y divide-[var(--border)]">
        {transactions.map((tx) => (
          <TransactionItem
            key={tx.id}
            transaction={tx}
            onClick={() => onTransactionClick(tx)}
          />
        ))}

        {/* 무한 스크롤 트리거 */}
        {hasMore && <div ref={ref} className="h-5" />}

        {/* 로딩 인디케이터 */}
        {isLoading && transactions.length > 0 && (
          <ListSkeleton rows={2} />
        )}
      </div>
    );
  }
);

TransactionList.displayName = 'TransactionList';

export default TransactionList;
