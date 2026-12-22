'use client';

import { forwardRef, useMemo } from 'react';
import TransactionItem from './TransactionItem';
import { formatNumber } from '@/utils/formatters';
import type { TransactionWithCategory } from '@/types';

interface TransactionListProps {
  transactions: TransactionWithCategory[];
  isLoading: boolean;
  hasMore?: boolean;
  emptyMessage?: string;
  onTransactionClick: (transaction: TransactionWithCategory) => void;
  showDateHeaders?: boolean;
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const formatDateHeader = (dateString: string) => {
  // dateString은 "YYYY-MM-DD" 형식
  const [year, month, day] = dateString.split('-').map(Number);
  // 로컬 시간대로 Date 생성 (시간대 문제 방지)
  const date = new Date(year, month - 1, day);
  const dayOfWeek = DAY_NAMES[date.getDay()];
  return `${month}월 ${day}일 (${dayOfWeek})`;
};

/** 날짜 머리글 오른쪽의 그날 합계 — 수입·지출(저축 포함)이 있을 때만 */
function DayTotals({ transactions }: { transactions: TransactionWithCategory[] }) {
  let income = 0;
  let expense = 0;
  for (const tx of transactions) {
    if (tx.type === 'INCOME') income += tx.amount;
    else expense += tx.amount;
  }
  return (
    <span className="flex gap-2 tabular-nums whitespace-nowrap text-text-muted">
      {income > 0 && <span className="text-accent-mint">+{formatNumber(income)}</span>}
      {expense > 0 && <span>-{formatNumber(expense)}</span>}
    </span>
  );
}

const TransactionList = forwardRef<HTMLDivElement, TransactionListProps>(
  ({ transactions, isLoading, hasMore = false, emptyMessage = '거래 내역이 없습니다', onTransactionClick, showDateHeaders = false }, ref) => {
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
        <div className="text-center text-text-muted py-8">
          로딩 중...
        </div>
      );
    }

    if (transactions.length === 0) {
      return (
        <div className="text-center text-text-muted py-8">
          {emptyMessage}
        </div>
      );
    }

    // 날짜 헤더가 있는 경우
    if (showDateHeaders && groupedTransactions) {
      return (
        <div className="flex flex-col gap-5">
          {groupedTransactions.map((group) => (
            <div key={group.date}>
              <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border)] pb-2 text-xs">
                <h3 className="font-semibold text-text-secondary">{formatDateHeader(group.date)}</h3>
                <DayTotals transactions={group.transactions} />
              </div>
              <div className="flex flex-col divide-y divide-[var(--border)]">
                {group.transactions.map((tx) => (
                  <TransactionItem
                    key={tx.id}
                    transaction={tx}
                    onClick={() => onTransactionClick(tx)}
                    timeOnly
                  />
                ))}
              </div>
            </div>
          ))}

          {/* 무한 스크롤 트리거 */}
          {hasMore && <div ref={ref} className="h-5" />}

          {/* 로딩 인디케이터 */}
          {isLoading && transactions.length > 0 && (
            <div className="text-center text-text-muted py-4">
              로딩 중...
            </div>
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
          <div className="text-center text-text-muted py-4">
            로딩 중...
          </div>
        )}
      </div>
    );
  }
);

TransactionList.displayName = 'TransactionList';

export default TransactionList;
