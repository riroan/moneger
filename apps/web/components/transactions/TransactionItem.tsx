'use client';

import { memo, createElement } from 'react';
import { formatSignedCurrency } from '@moneger/shared';
import { DotList, RowText } from '@/components/common';
import { formatListDate, formatListTime, formatCurrencyDisplay } from '@/utils/formatters';
import { getIconComponent } from '@/components/settings/constants';
import { MdSavings } from 'react-icons/md';
import type { TransactionWithCategory } from '@/types';
import { pressable } from '@/lib/utils/pressable';

interface TransactionItemProps {
  transaction: TransactionWithCategory;
  onClick?: () => void;
  /** 날짜별 머리글 아래에선 시각만 보여 준다 */
  timeOnly?: boolean;
}

/**
 * 통화 표시 컴포넌트
 */
const CurrencyDisplay = memo(({ amount }: { amount: string }) => {
  const { sign, currencySymbol, number } = formatCurrencyDisplay(amount);

  return (
    <span className="tabular-nums whitespace-nowrap">
      {sign && <span className="mr-0.5">{sign}</span>}
      {currencySymbol && <span className="mr-px">{currencySymbol}</span>}
      {number}
    </span>
  );
});

CurrencyDisplay.displayName = 'CurrencyDisplay';

function TransactionItem({ transaction: tx, onClick, timeOnly = false }: TransactionItemProps) {
  const isSavings = !!tx.savingsGoalId;
  const isRecurring = !!tx.recurringExpenseId;
  const name = tx.description || tx.category?.name || '거래';
  // 내용을 비운 기록은 이름 자리에 이미 카테고리가 나온다 — 같은 말을 되풀이하지 않는다
  const category = isSavings ? '저축' : tx.category?.name || '미분류';
  const meta = [
    isRecurring && !isSavings && '정기',
    category !== name && category,
    timeOnly ? formatListTime(tx.date) : formatListDate(tx.date),
  ].filter(Boolean);

  const iconType = isSavings ? MdSavings : getIconComponent(tx.category?.icon);

  return (
    <div
      className="scroll-mt-12 py-3 transition-colors cursor-pointer hover:bg-bg-card-hover active:bg-bg-card-hover focus-visible:outline-2 focus-visible:outline-accent-blue"
      // 눌러서 수정하는 행이라 키보드로도 열 수 있게
      {...(onClick && pressable(onClick))}
    >
      <div className="flex items-center">
        {/* 아이콘 */}
        <div
          className="w-10 h-10 rounded-[12px] bg-bg-secondary flex items-center justify-center text-lg flex-shrink-0 mr-3"
          style={{ color: isSavings ? 'var(--accent-blue)' : (tx.category?.color || 'var(--text-primary)') }}
        >
          {createElement(iconType)}
        </div>
        <RowText
          title={name}
          value={formatSignedCurrency(tx.type === 'EXPENSE' ? -tx.amount : tx.amount)}
          valueTone={isSavings ? 'text-accent-blue' : tx.type === 'EXPENSE' ? 'text-accent-coral' : 'text-accent-mint'}
          meta={meta.length > 0 ? <DotList items={meta} /> : undefined}
        />
      </div>
    </div>
  );
}

export default memo(TransactionItem);

export { CurrencyDisplay };
