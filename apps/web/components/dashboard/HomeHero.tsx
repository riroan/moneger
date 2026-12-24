'use client';

import { memo } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { Skeleton } from '@/components/common';
import { heroSize } from '@/lib/utils/line-fit';

interface HomeHeroProps {
  balance: number;
  lastMonthBalance: number;
  /** 보고 있는 달과 앞 달을 부르는 말 — '이번 달'·'지난달', 지난 달을 볼 때는 '11월'·'10월' */
  monthName?: string;
  prevMonthName?: string;
  totalIncome: number;
  incomeCount: number;
  totalExpense: number;
  expenseCount: number;
  totalSavings: number;
  savingsCount: number;
  isLoading?: boolean;
  /** 불러오는 동안 예산 자리를 비워 둘지 — 지난번에 예산이 있었는지로 정한다 */
  reserveBudget?: boolean;
  /** 이번 달 예산. 0이면 예산 줄을 내지 않는다 */
  budget: number;
  /** 남은 예산의 하루 몫. 지난달을 볼 때는 없다 */
  dailyBudget?: number | null;
  onBalanceClick?: () => void;
  onIncomeClick?: () => void;
  onExpenseClick?: () => void;
  onSavingsClick?: () => void;
}

/**
 * 홈 요약: 잔액이 주인공, 그 아래 예산 진행, 수입·지출·저축은 한 줄씩.
 * 카드 4장을 나란히 두던 때는 네 숫자의 무게가 같아 무엇을 봐야 할지 보이지 않았고, 좁은 칸이라 금액이 잘렸다.
 * 넓은 화면은 왼쪽에 잔액·예산, 오른쪽에 세 줄.
 */
function HomeHero(props: HomeHeroProps) {
  const { isLoading = false, reserveBudget = true, balance, lastMonthBalance, budget, totalExpense, dailyBudget = null, monthName = '이번 달', prevMonthName = '지난달' } = props;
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
      aria-label={`${monthName} 요약`}
      className="mb-4 rounded-[16px] border border-[var(--border)] bg-bg-card px-4 pt-4 pb-1.5 animate-[fadeIn_0.2s_ease-out] sm:grid sm:grid-cols-2 sm:items-center sm:gap-8 sm:rounded-[20px] sm:p-5"
    >
      <div>
      <button type="button" onClick={props.onBalanceClick} className="block w-full text-left cursor-pointer">
        <span className="block text-sm text-text-secondary">잔액</span>
        <span className={`mt-1 block font-bold leading-tight tracking-tight tabular-nums whitespace-nowrap text-text-primary ${isLoading ? 'py-1' : heroSize(balanceText)}`}>
          {isLoading ? <Skeleton className="h-[37px] w-48" /> : balanceText}
        </span>
        <span className="mt-1 block text-sm text-text-muted">
          {!isLoading && diff === 0 ? `${prevMonthName}과 같습니다` : (
            <>
              {prevMonthName}보다{' '}
              {isLoading ? <Skeleton className="inline-block h-3.5 w-16 align-middle" /> : (
                <span className={`whitespace-nowrap font-medium tabular-nums ${diff > 0 ? 'text-accent-mint' : 'text-accent-coral'}`}>
                  {formatSignedCurrency(diff)}
                </span>
              )}
            </>
          )}
        </span>
      </button>

      {isLoading && reserveBudget && (
        <div className="mt-4">
          <Skeleton className="h-2 w-full rounded-full" />
          <div className="mt-1.5 flex h-4 items-center justify-between">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
      )}
      {!isLoading && budget > 0 && (
        <div className="mt-4">
          <div role="img" aria-label={`예산 ${usedPercent}% 사용`} className="h-2 w-full overflow-hidden rounded-full bg-bg-secondary">
            <div
              className={`h-full rounded-full transition-all duration-300 ${budgetTone}`}
              style={{ width: `${Math.min(usedPercent, 100)}%` }}
            />
          </div>
          <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-text-muted tabular-nums">
            <span className={remaining < 0 ? 'text-accent-coral' : ''}>
              예산 {remaining >= 0 ? `${formatCurrency(remaining)} 남음` : `${formatCurrency(-remaining)} 초과`}
            </span>
            {/* 얼마나 썼는지는 막대가 말한다. 오늘 쓸 수 있는 돈이 매일 보는 숫자다 */}
            <span>
              {dailyBudget !== null && dailyBudget > 0 && dailyBudget < remaining ? (
                <>
                  하루 <span className="font-medium text-text-primary">{formatCurrency(dailyBudget)}</span>
                </>
              ) : (
                `${usedPercent}% 사용`
              )}
            </span>
          </p>
        </div>
      )}

      </div>

      <ul className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)] sm:mt-0 sm:border-l sm:border-t-0 sm:pl-8">
        {rows.map((row) => (
          <li key={row.label}>
            <button
              type="button"
              onClick={row.onClick}
              className="flex min-h-11 w-full items-center gap-2 text-left cursor-pointer active:opacity-70"
            >
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
              <span className="text-sm text-text-secondary">{row.label}</span>
              {!isLoading && (
                // 100억이 넘으면 좁은 화면에선 건수를 접는다 — 금액이 화살표를 카드 밖으로 밀어냈다
                <span className={`text-xs text-text-muted ${row.amount >= 10_000_000_000 ? 'max-[359px]:hidden' : ''}`}>{row.count}건</span>
              )}
              {isLoading && <Skeleton className="ml-auto h-4 w-24" />}
              <span className={`${isLoading ? 'hidden' : 'ml-auto'} whitespace-nowrap font-semibold tabular-nums ${row.amount >= 10_000_000_000 ? 'text-sm' : 'text-[min(1rem,5.8vw)]'} ${row.amount === 0 ? 'text-text-muted' : row.tone}`}>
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
