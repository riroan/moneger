'use client';

import { memo, createElement } from 'react';
import { formatNumber, formatListDate, formatListTime, formatCurrencyDisplay } from '@/utils/formatters';
import { getIconComponent } from '@/components/settings/constants';
import { MdSavings } from 'react-icons/md';
import type { TransactionWithCategory } from '@/types';
import { needsOwnLine } from '@/lib/utils/line-fit';
import { pressable } from '@/lib/utils/pressable';
import { DOT } from '@/lib/utils/dot';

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
  const labels = [isRecurring && !isSavings && '정기', category !== name && category].filter(Boolean);
  const when = timeOnly ? formatListTime(tx.date) : formatListDate(tx.date);
  const amount = `${tx.type === 'EXPENSE' ? '-' : '+'}₩${formatNumber(tx.amount)}`;
  // 좁은 화면에서 긴 이름은 한 줄을 다 쓰고, 금액은 아래 줄 오른쪽으로
  const isStacked = needsOwnLine(name, amount);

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
        {/* 내용 영역 */}
        {/* 이름은 자르지 않고 줄을 바꾼다 — 큰글씨(320px)에서 '내 집 마련 청…'으로 끊겨 구분이 안 됐다 */}
        <div className={`flex-1 min-w-0 ${isStacked ? 'max-[359px]:flex max-[359px]:flex-wrap max-[359px]:items-baseline max-[359px]:gap-x-1' : ''}`}>
          {/* 상단: 내용 + 금액 */}
          <div className={`flex items-baseline justify-between gap-3 ${isStacked ? 'max-[359px]:contents' : ''}`}>
            <div className={`text-sm sm:text-base font-medium [overflow-wrap:anywhere] flex-1 min-w-0 ${isStacked ? 'max-[359px]:basis-full' : ''}`}>
              {name}
            </div>
            <div className={`text-sm sm:text-base font-semibold whitespace-nowrap ${
              tx.savingsGoalId ? 'text-accent-blue' : tx.type === 'EXPENSE' ? 'text-accent-coral' : 'text-accent-mint'
            } ${isStacked ? 'max-[359px]:order-last max-[359px]:ml-auto' : ''}`}>
              <CurrencyDisplay amount={amount} />
            </div>
          </div>
          {/* 하단: 시간 + 카테고리 */}
          <div className={`flex items-center justify-between gap-3 text-xs sm:text-sm text-text-muted ${isStacked ? 'max-[359px]:contents' : ''}`}>
            <span className="shrink-0 tabular-nums">{when}</span>
            {labels.length > 0 && (
              <span className={`min-w-0 text-right [overflow-wrap:anywhere] ${isStacked && when ? "max-[359px]:before:mr-1 max-[359px]:before:content-['·']" : ''}`}>
                {labels.join(DOT)}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(TransactionItem);

export { CurrencyDisplay };
