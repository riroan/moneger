'use client';

import { formatNumber } from '@/utils/formatters';
import type { Category, Budget } from '@/types';
import { getIconComponent } from './constants';
import SettingsRow from './SettingsRow';
import { CARD, CardTitle, ListSkeleton, PageColumns } from '@/components/common';
import MonthNav from '@/components/layout/MonthNav';
import { DOT } from '@/lib/utils/dot';
import { seoulTime } from '@moneger/shared';

interface BudgetTabProps {
  categories: Category[];
  budgets: Budget[];
  defaultExpenseBudget: number | null;
  isLoadingCategories: boolean;
  isLoadingBudgets: boolean;
  budgetDate: Date;
  oldestTransactionDate: { year: number; month: number } | null;
  onBudgetDateChange: (date: Date) => void;
  onOpenTotalBudgetModal: () => void;
  onOpenDefaultBudgetModal: () => void;
  onOpenBudgetModal: (category: Category) => void;
}

export default function BudgetTab({
  categories,
  budgets,
  defaultExpenseBudget,
  isLoadingCategories,
  isLoadingBudgets,
  budgetDate,
  oldestTransactionDate,
  onBudgetDateChange,
  onOpenTotalBudgetModal,
  onOpenDefaultBudgetModal,
  onOpenBudgetModal,
}: BudgetTabProps) {
  const expenseCategories = categories.filter(cat => cat.type === 'EXPENSE');

  // 다음 달 예산은 이번 달이 끝나기 전에 정한다. 그보다 먼 달은 기본 예산으로 충분하다
  const now = seoulTime();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const getBudgetForCategory = (categoryId: string) => {
    return budgets.find(b => b.categoryId === categoryId);
  };

  const totalBudget = budgets.find(b => b.categoryId == null);
  const hasDefaultExpenseBudget = defaultExpenseBudget != null && defaultExpenseBudget > 0;
  const categoryBudgetTotal = expenseCategories.reduce((sum, category) => {
    const budget = getBudgetForCategory(category.id);
    return sum + (budget?.amount ?? category.defaultBudget ?? 0);
  }, 0);
  const effectiveTotalBudget = totalBudget?.amount ?? (hasDefaultExpenseBudget ? defaultExpenseBudget : categoryBudgetTotal);

  const won = (amount: number) => `₩${formatNumber(amount)}`;
  const isLoading = isLoadingBudgets || isLoadingCategories;

  return (
    <PageColumns
      summary={
        <section className={`${CARD} py-2 lg:py-2`}>
          {isLoading ? (
            <ListSkeleton rows={1} />
          ) : (
            <SettingsRow
              title="기본 예산"
              sub={hasDefaultExpenseBudget ? '모든 달에 적용' : '없으면 카테고리 예산을 더해 씁니다'}
              value={hasDefaultExpenseBudget ? won(defaultExpenseBudget) : '미설정'}
              isUnset={!hasDefaultExpenseBudget}
              onClick={onOpenDefaultBudgetModal}
            />
          )}
        </section>
      }
    >
      <section className={`${CARD} pb-2`}>
        {/* 넓은 화면은 제목 오른쪽에 달 이동 */}
        <div className="relative mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle className="">월별 예산</CardTitle>
          <MonthNav
            currentDate={budgetDate}
            onSelect={(year, month) => onBudgetDateChange(new Date(year, month, 1))}
            oldestDate={oldestTransactionDate}
            latest={{ year: nextMonth.getFullYear(), month: nextMonth.getMonth() + 1 }}
            className="justify-between"
          />
        </div>

        {isLoading ? (
          <ListSkeleton rows={6} />
        ) : (
          <>
            <SettingsRow
              title="이 달 예산"
              sub={
                totalBudget
                  ? '이 달만 따로 정함'
                  : hasDefaultExpenseBudget
                    ? '기본 예산'
                    : categoryBudgetTotal > 0
                      ? '예산을 정한 카테고리만 셉니다'
                      : undefined
              }
              // 0원으로 정한 것도 정한 것이다
              value={totalBudget || effectiveTotalBudget > 0 ? won(effectiveTotalBudget) : '미설정'}
              isUnset={!totalBudget && effectiveTotalBudget <= 0}
              onClick={onOpenTotalBudgetModal}
            />

            {/* 오른쪽은 아래 줄들의 금액과 끝을 맞춘다(화살표 자리) */}
            <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-[var(--border)] pb-1 pr-6 pt-4">
              <h3 className="text-sm font-semibold text-text-primary lg:text-base">카테고리별</h3>
              {categoryBudgetTotal > 0 && (
                <span className="whitespace-nowrap text-xs tabular-nums text-text-muted">합계 {won(categoryBudgetTotal)}</span>
              )}
            </div>

            {expenseCategories.length === 0 ? (
              <p className="py-6 text-center text-sm text-text-muted">지출 카테고리가 없습니다</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {expenseCategories.map((category) => {
                  const budget = getBudgetForCategory(category.id);
                  const amount = budget?.amount ?? category.defaultBudget ?? 0;
                  const isUnset = budget == null && amount <= 0;
                  return (
                    <SettingsRow
                      key={category.id}
                      title={category.name}
                      sub={
                        budget == null
                          ? isUnset ? undefined : '매달'
                          : category.defaultBudget
                            ? `이 달만${DOT}매달 ${won(category.defaultBudget)}`
                            : '이 달만'
                      }
                      value={isUnset ? '미설정' : won(amount)}
                      isUnset={isUnset}
                      icon={getIconComponent(category.icon)}
                      color={category.color}
                      onClick={() => onOpenBudgetModal(category)}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </PageColumns>
  );
}
