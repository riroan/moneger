'use client';

import { memo, useMemo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { formatSignedCurrency } from '@moneger/shared';
import { FaMoneyBillWave, FaCreditCard, FaWallet, FaChartLine } from 'react-icons/fa';
import { pressable } from '@/lib/utils/pressable';
import { Skeleton } from '@/components/common';

// 아이콘 컴포넌트를 밖에서 정의하여 재생성 방지
const IncomeIcon = <FaMoneyBillWave className="text-white text-base sm:text-2xl" />;
const ExpenseIcon = <FaCreditCard className="text-white text-base sm:text-2xl" />;
const SavingsIcon = <FaChartLine className="text-white text-base sm:text-2xl" />;
const BalanceIcon = <FaWallet className="text-white text-base sm:text-2xl" />;

interface SummaryCardsProps {
  isLoading?: boolean;
  totalIncome: number;
  totalExpense: number;
  balance: number;
  lastMonthBalance: number;
  incomeCount: number;
  expenseCount: number;
  totalSavings: number;
  savingsCount: number;
  onIncomeClick?: () => void;
  onExpenseClick?: () => void;
  onBalanceClick?: () => void;
  onSavingsClick?: () => void;
}

function SummaryCards({
  isLoading = false,
  totalIncome,
  totalExpense,
  balance,
  lastMonthBalance,
  incomeCount,
  expenseCount,
  totalSavings,
  savingsCount,
  onIncomeClick,
  onExpenseClick,
  onBalanceClick,
  onSavingsClick,
}: SummaryCardsProps) {
  const balanceDiff = balance - lastMonthBalance;

  // cards 배열 메모이제이션
  const cards = useMemo(() => [
    {
      type: 'income',
      icon: IncomeIcon,
      label: '월 수입',
      amount: `₩${formatNumber(totalIncome)}`,
      change: `${incomeCount}건의 수입`,
      positive: true,
      iconBg: 'bg-accent-mint',
      barColor: 'bg-accent-mint',
      badgeClass: 'bg-accent-mint/20 text-accent-mint',
    },
    {
      type: 'expense',
      icon: ExpenseIcon,
      label: '월 지출',
      amount: `₩${formatNumber(totalExpense)}`,
      change: `${expenseCount}건의 지출`,
      positive: false,
      iconBg: 'bg-accent-coral',
      barColor: 'bg-accent-coral',
      badgeClass: 'bg-accent-coral/20 text-accent-coral',
    },
    {
      type: 'savings',
      icon: SavingsIcon,
      label: '월 저축',
      amount: `₩${formatNumber(totalSavings)}`,
      change: `${savingsCount}건의 저축`,
      positive: true,
      iconBg: 'bg-accent-blue',
      barColor: 'bg-accent-blue',
      badgeClass: 'bg-accent-blue/20 text-accent-blue',
    },
    {
      type: 'balance',
      icon: BalanceIcon,
      label: '잔액',
      amount: `${balance >= 0 ? '' : '-'}₩${formatNumber(Math.abs(balance))}`,
      // 금액은 한 덩어리로: 좁은 카드에서 '+'와 '₩635,300'이 두 줄로 갈라지지 않게
      change: (
        <>
          지난달 대비 <span className="whitespace-nowrap">{formatSignedCurrency(balanceDiff)}</span>
        </>
      ),
      positive: balanceDiff >= 0,
      iconBg: 'bg-accent-purple',
      barColor: 'bg-accent-purple',
      badgeClass: 'bg-accent-purple/20 text-accent-purple',
    },
  ], [totalIncome, incomeCount, totalExpense, expenseCount, totalSavings, savingsCount, balance, balanceDiff]);

  return (
    <div
      // 모바일은 HomeHero가 대신한다
      className="hidden sm:grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6"
    >
      {cards.map((card) => {
        const handleClick = card.type === 'income' ? onIncomeClick : card.type === 'expense' ? onExpenseClick : card.type === 'balance' ? onBalanceClick : card.type === 'savings' ? onSavingsClick : undefined;

        return (
          <div
            key={card.type}
            {...(handleClick && pressable(handleClick))}
            className={`bg-bg-card border border-[var(--border)] rounded-[16px] sm:rounded-[20px] relative overflow-hidden transition-all hover:translate-y-[-4px] hover:shadow-[0_20px_40px_rgba(0,0,0,0.3)] animate-[fadeIn_0.2s_ease-out] cursor-pointer focus-visible:outline-2 focus-visible:outline-accent-blue p-3 pb-4 sm:pt-6 sm:px-4 sm:pb-5`}
          >
            {/* 모바일: 그리드 [아이콘 라벨] / 금액 / 뱃지 — 내용 래퍼를 contents로 풀어 라벨이 아이콘 옆에 온다.
                sm 이상: 아이콘 | 오른쪽 정렬 내용(기존). 라벨은 한 번만 렌더(스크린리더 중복 방지). */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-2 sm:flex sm:flex-row sm:gap-4">
              {/* 아이콘 */}
              <div
                className={`w-8 h-8 sm:w-14 sm:h-14 rounded-lg sm:rounded-[12px] flex items-center justify-center text-base sm:text-2xl flex-shrink-0 ${card.iconBg}`}
              >
                {card.icon}
              </div>

              {/* 내용 */}
              <div className="contents sm:block sm:min-w-0 sm:flex-1 sm:text-right">
                <p className="text-text-secondary text-sm sm:mb-1">
                  {card.label}
                </p>
                {/* 카드가 overflow-hidden이라 긴 금액은 뒷자리가 조용히 잘려 다른 숫자로 읽힌다 — 길면 글자를 줄인다 */}
                <p
                  className={`col-span-2 text-text-primary font-bold tracking-tight tabular-nums whitespace-nowrap sm:text-xl sm:mb-1 ${
                    card.amount.length >= 15
                      ? 'text-xs min-[360px]:text-sm'
                      : card.amount.length >= 13
                        ? 'text-sm min-[360px]:text-base'
                        : 'text-base min-[360px]:text-lg'
                  }`}
                >
                  {isLoading ? <Skeleton className="my-1 ml-auto h-5 w-28" /> : <CurrencyDisplay amount={card.amount} />}
                </p>
                <div
                  className={`col-span-2 justify-self-start inline-block rounded-lg sm:rounded-full text-xs font-medium py-1 px-2 sm:py-1.5 sm:px-3 ${card.badgeClass} ${isLoading ? 'invisible' : ''}`}
                >
                  {card.change}
                </div>
              </div>
            </div>

            {/* 하단 색상 바 */}
            <div className={`absolute bottom-0 left-0 right-0 h-1 ${card.barColor}`} />
          </div>
        );
      })}
    </div>
  );
}

export default memo(SummaryCards);
