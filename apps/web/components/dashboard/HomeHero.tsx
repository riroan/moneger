'use client';

import { memo } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';

interface HomeHeroProps {
  balance: number;
  lastMonthBalance: number;
  totalIncome: number;
  incomeCount: number;
  totalExpense: number;
  expenseCount: number;
  totalSavings: number;
  savingsCount: number;
  /** 이번 달 예산. 0이면 예산 줄을 내지 않는다 */
  budget: number;
  onBalanceClick?: () => void;
  onIncomeClick?: () => void;
  onExpenseClick?: () => void;
  onSavingsClick?: () => void;
}

/** 긴 금액(100억 이상)은 한 단계 작게 — 잘리는 것보다 작은 편이 낫다 */
function heroSize(text: string) {
  return text.length >= 15 ? 'text-2xl' : text.length >= 13 ? 'text-3xl' : 'text-4xl';
}

/**
 * 모바일 홈 요약: 잔액이 주인공, 그 아래 예산 진행, 수입·지출·저축은 한 줄씩.
 * 카드 4장을 2×2로 두던 때는 네 숫자의 무게가 같아 무엇을 봐야 할지 보이지 않았고, 좁은 칸이라 금액이 잘렸다.
 * 데스크톱은 SummaryCards(카드 4장)를 그대로 쓴다.
 */
function HomeHero(props: HomeHeroProps) {
  const { balance, lastMonthBalance, budget, totalExpense } = props;
  const diff = balance - lastMonthBalance;
  const balanceText = formatCurrency(balance);
  const usedPercent = budget > 0 ? Math.round((totalExpense / budget) * 100) : 0;
  const remaining = budget - totalExpense;
  // DESIGN.md: 66%부터 경고(yellow), 90%부터 위험(coral)
  const budgetTone = usedPercent >= 90 ? 'bg-accent-coral' : usedPercent >= 66 ? 'bg-accent-yellow' : 'bg-accent-mint';

  const rows = [
    { label: '수입', count: props.incomeCount, amount: props.totalIncome, sign: 1, tone: 'text-accent-mint', dot: 'bg-accent-mint', onClick: props.onIncomeClick },
    { label: '지출', count: props.expenseCount, amount: props.totalExpense, sign: -1, tone: 'text-accent-coral', dot: 'bg-accent-coral', onClick: props.onExpenseClick },
    { label: '저축', count: props.savingsCount, amount: props.totalSavings, sign: 0, tone: 'text-accent-blue', dot: 'bg-accent-blue', onClick: props.onSavingsClick },
  ];

  return (
    <section
      aria-label="이번 달 요약"
      className="mb-4 rounded-[16px] border border-[var(--border)] bg-bg-card px-4 pt-4 pb-1.5 animate-[fadeInUp_0.4s_ease-out] sm:hidden"
    >
      <button type="button" onClick={props.onBalanceClick} className="block w-full text-left cursor-pointer">
        <span className="block text-sm text-text-secondary">잔액</span>
        <span className={`mt-1 block font-bold leading-tight tracking-tight tabular-nums whitespace-nowrap text-text-primary ${heroSize(balanceText)}`}>
          {balanceText}
        </span>
        <span className="mt-1 block text-sm text-text-muted">
          지난달보다{' '}
          <span className={`whitespace-nowrap font-medium tabular-nums ${diff > 0 ? 'text-accent-mint' : diff < 0 ? 'text-accent-coral' : ''}`}>
            {formatSignedCurrency(diff)}
          </span>
        </span>
      </button>

      {budget > 0 && (
        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-bg-secondary">
            <div
              className={`h-full rounded-full transition-all duration-300 ${budgetTone}`}
              style={{ width: `${Math.min(usedPercent, 100)}%` }}
            />
          </div>
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-text-muted tabular-nums">
            <span>예산 {usedPercent}% 사용</span>
            <span className={remaining < 0 ? 'text-accent-coral' : ''}>
              {remaining >= 0 ? `${formatCurrency(remaining)} 남음` : `${formatCurrency(-remaining)} 초과`}
            </span>
          </p>
        </div>
      )}

      <ul className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {rows.map((row) => (
          <li key={row.label}>
            <button
              type="button"
              onClick={row.onClick}
              className="flex min-h-11 w-full items-center gap-2 text-left cursor-pointer active:opacity-70"
            >
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
              <span className="text-sm text-text-secondary">{row.label}</span>
              <span className="text-xs text-text-muted">{row.count}건</span>
              <span className={`ml-auto whitespace-nowrap text-base font-semibold tabular-nums ${row.amount === 0 ? 'text-text-muted' : row.tone}`}>
                {row.sign === 0 ? formatCurrency(row.amount) : formatSignedCurrency(row.sign * row.amount)}
              </span>
              <MdChevronRight aria-hidden className="-mr-1 shrink-0 text-lg text-text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default memo(HomeHero);
