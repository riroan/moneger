'use client';

import { memo, type ReactNode } from 'react';
import Link from 'next/link';
import { MdChevronRight } from 'react-icons/md';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { BudgetMeter, CARD, Skeleton } from '@/components/common';
import { heroSize } from '@/lib/utils/line-fit';

interface HomeHeroProps {
  balance: number;
  /** 그 달에 잔액이 얼마나 달라졌나 = 수입-지출-저축. 잔액 맞추기로 바뀐 몫은 뺀다 */
  monthChange: number;
  /** 보고 있는 달을 부르는 말 — '이번 달', 지난 달을 볼 때는 '11월' */
  monthName?: string;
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
  /** 예산과 견줄 쓴 돈. 카테고리에만 예산을 정했으면 그 카테고리 것만 */
  budgetSpent: number;
  dailyBudget?: number | null;
  /** 전체 예산 없이 카테고리에만 정한 예산인지. 말하지 않으면 90만 원을 쓰고도 '예산 20만 원 남음'으로 읽힌다 */
  isCategoryBudget?: boolean;
  onBalanceClick?: () => void;
  onIncomeClick?: () => void;
  onExpenseClick?: () => void;
  /** 없으면 줄만 보이고 눌리지 않는다(저축을 못 쓰는 요금제) — 화살표를 따라가면 잠긴 화면이었다 */
  onSavingsClick?: () => void;
  /** 쓰기 시작한 지 얼마 안 됐고 예산이 없다 — 설정에 있어 있는 줄 모른다. 안 정하기로 한 사람에게 계속 권하지는 않는다 */
  canSuggestBudget?: boolean;
  /** 예산 정하는 곳. 지난 달을 보고 있었으면 그 달 */
  budgetHref?: string;
}

/**
 * 홈 요약: 잔액이 주인공, 그 아래 예산 진행, 수입·지출·저축은 한 줄씩.
 * 카드 4장을 나란히 두던 때는 네 숫자의 무게가 같아 무엇을 봐야 할지 보이지 않았고, 좁은 칸이라 금액이 잘렸다.
 * 넓은 화면에서도 같은 카드가 왼쪽 기둥에 들어간다(PageColumns와 같은 짜임).
 */
function HomeHero(props: HomeHeroProps) {
  const { isLoading = false, reserveBudget = true, balance, monthChange, budget, budgetSpent, dailyBudget = null, isCategoryBudget = false, canSuggestBudget = false, monthName = '이번 달', budgetHref = '/settings?tab=budget' } = props;
  const balanceText = formatCurrency(balance);

  const rows = [
    { label: '수입', count: props.incomeCount, amount: props.totalIncome, sign: 1, tone: 'text-accent-mint', dot: 'bg-accent-mint', onClick: props.onIncomeClick },
    { label: '지출', count: props.expenseCount, amount: props.totalExpense, sign: -1, tone: 'text-accent-coral', dot: 'bg-accent-coral', onClick: props.onExpenseClick },
    { label: '저축', count: props.savingsCount, amount: props.totalSavings, sign: 0, tone: 'text-accent-blue', dot: 'bg-accent-blue', onClick: props.onSavingsClick },
  ];

  return (
    <section
      aria-label={`${monthName} 요약`}
      className={`${CARD} pb-1.5 animate-[fadeIn_0.2s_ease-out] lg:pb-2.5`}
    >
      <button type="button" onClick={props.onBalanceClick} className="block w-full text-left cursor-pointer">
        <span className="block text-sm text-text-secondary">잔액</span>
        <span className="@container mt-1 block">
          <span
            className={`block font-bold leading-tight tracking-tight tabular-nums whitespace-nowrap text-text-primary ${isLoading ? 'py-1' : ''}`}
            style={isLoading ? undefined : heroSize(balanceText)}
          >
            {isLoading ? <Skeleton className="h-[37px] w-48" /> : balanceText}
          </span>
        </span>
        <span className="mt-1 block text-sm text-text-muted">
          {/* '지난달보다'라고 하면 첫 달에도 견주고, 잔액을 맞춘 달에는 실제 지난달 잔액과 어긋난다.
              색은 아래 세 줄에 있다 — 저축을 많이 한 달이 빨갛게 보일 까닭이 없다 */}
          {monthName}{' '}
          {isLoading ? <Skeleton className="inline-block h-3.5 w-16 align-middle" /> : monthChange === 0 ? '변화 없음' : (
            <span className="whitespace-nowrap font-medium tabular-nums text-text-secondary">{formatSignedCurrency(monthChange)}</span>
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
        <Link href={budgetHref} className="-mb-2 mt-2 block py-2 active:opacity-70">
          <BudgetMeter
            spent={budgetSpent}
            budget={budget}
            label={isCategoryBudget ? '카테고리 예산' : undefined}
            // 얼마나 썼는지는 막대가 말한다. 오늘 쓸 수 있는 돈이 매일 보는 숫자다
            right={
              dailyBudget !== null && dailyBudget > 0 && dailyBudget < budget - budgetSpent ? (
                <>
                  하루 <span className="font-medium text-text-primary">{formatCurrency(dailyBudget)}</span>
                </>
              ) : undefined
            }
          />
        </Link>
      )}
      {canSuggestBudget && !isLoading && budget === 0 && (
        <Link href={budgetHref} className="-mb-2 mt-1 flex min-h-11 items-center justify-between gap-3 text-sm text-text-muted active:opacity-70">
          하루 쓸 돈을 보려면
          <span className="shrink-0 font-medium text-accent-blue">예산 정하기</span>
        </Link>
      )}

      <ul className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
        {rows.map((row) => (
          <li key={row.label}>
            <HeroRow onClick={row.onClick}>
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
              {row.onClick && <MdChevronRight aria-hidden className="-mr-1 shrink-0 text-lg text-text-muted" />}
            </HeroRow>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HeroRow({ onClick, children }: { onClick?: () => void; children: ReactNode }) {
  const className = 'flex min-h-11 w-full items-center gap-2 text-left';
  if (!onClick) return <div className={className}>{children}</div>;
  return <button type="button" onClick={onClick} className={`${className} cursor-pointer active:opacity-70`}>{children}</button>;
}

export default memo(HomeHero);
