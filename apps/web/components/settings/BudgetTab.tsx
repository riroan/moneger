'use client';

import { useState, useCallback } from 'react';
import { formatNumber } from '@/utils/formatters';
import { useOutsideClick } from '@/hooks';
import type { Category, Budget } from '@/types';
import { getIconComponent } from './constants';
import SettingsRow from './SettingsRow';
import { MdChevronLeft, MdChevronRight, MdExpandMore } from 'react-icons/md';
import { CARD, CardTitle, ListSkeleton, MonthPanel } from '@/components/common';
import { DOT } from '@/lib/utils/dot';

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
  const [isBudgetDatePickerOpen, setIsBudgetDatePickerOpen] = useState(false);

  const closeDatePicker = useCallback(() => setIsBudgetDatePickerOpen(false), []);
  const budgetDatePickerRef = useOutsideClick<HTMLDivElement>(closeDatePicker, isBudgetDatePickerOpen);

  const expenseCategories = categories.filter(cat => cat.type === 'EXPENSE');

  const isBudgetPreviousMonthDisabled = () => {
    if (!oldestTransactionDate) return false;
    const oldestMonth = oldestTransactionDate.month - 1;
    return budgetDate.getFullYear() === oldestTransactionDate.year && budgetDate.getMonth() === oldestMonth;
  };

  const isBudgetNextMonthDisabled = () => {
    const nextMonth = new Date(budgetDate);
    nextMonth.setMonth(budgetDate.getMonth() + 1);
    const now = new Date();
    return nextMonth.getFullYear() > now.getFullYear() ||
      (nextMonth.getFullYear() === now.getFullYear() && nextMonth.getMonth() > now.getMonth());
  };

  const handleBudgetPreviousMonth = () => {
    if (!isBudgetPreviousMonthDisabled()) {
      onBudgetDateChange(new Date(budgetDate.getFullYear(), budgetDate.getMonth() - 1, 1));
    }
  };

  const handleBudgetNextMonth = () => {
    if (!isBudgetNextMonthDisabled()) {
      onBudgetDateChange(new Date(budgetDate.getFullYear(), budgetDate.getMonth() + 1, 1));
    }
  };

  const handleBudgetMonthSelect = (year: number, month: number) => {
    onBudgetDateChange(new Date(year, month, 1));
    setIsBudgetDatePickerOpen(false);
  };

  const formatYearMonth = (date: Date) => {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
  };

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
    <div>
      <section className={`${CARD} mb-4 py-2 sm:py-2`}>
        {isLoading ? (
          <ListSkeleton rows={1} />
        ) : (
          <SettingsRow
            title="기본 소비예산"
            sub={hasDefaultExpenseBudget ? '모든 달에 적용' : '없으면 카테고리 예산을 더해 씁니다'}
            value={hasDefaultExpenseBudget ? won(defaultExpenseBudget) : '미설정'}
            isUnset={!hasDefaultExpenseBudget}
            onClick={onOpenDefaultBudgetModal}
          />
        )}
      </section>

      <section className={`${CARD} mb-4 pb-2`}>
        {/* 넓은 화면은 제목 오른쪽에 달 이동 */}
        <div className="mb-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <CardTitle className="mb-3 sm:mb-0">월별 예산</CardTitle>

        <div ref={budgetDatePickerRef} className="relative flex select-none items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-3">
          <button aria-label="이전 달"
            onClick={handleBudgetPreviousMonth}
            disabled={isBudgetPreviousMonthDisabled()}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <MdChevronLeft aria-hidden className="text-2xl" />
          </button>
          <button
            type="button"
            onClick={() => setIsBudgetDatePickerOpen(!isBudgetDatePickerOpen)}
            aria-expanded={isBudgetDatePickerOpen}
            className="inline-flex min-h-11 min-w-[96px] items-center justify-center gap-0.5 whitespace-nowrap text-sm font-semibold tabular-nums cursor-pointer sm:min-w-[120px] sm:text-base"
          >
            {formatYearMonth(budgetDate)}
            <MdExpandMore aria-hidden className="text-lg text-text-muted" />
          </button>
          <button aria-label="다음 달"
            onClick={handleBudgetNextMonth}
            disabled={isBudgetNextMonthDisabled()}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <MdChevronRight aria-hidden className="text-2xl" />
          </button>

          {isBudgetDatePickerOpen && (
            <MonthPanel
              selected={budgetDate}
              oldest={oldestTransactionDate}
              onSelect={handleBudgetMonthSelect}
              className="left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0"
            />
          )}
        </div>
        </div>

        {isLoading ? (
          <ListSkeleton rows={6} />
        ) : (
          <>
            <SettingsRow
              title="이 달 소비예산"
              sub={
                totalBudget
                  ? '이 달만 따로 정함'
                  : hasDefaultExpenseBudget
                    ? '기본 소비예산'
                    : categoryBudgetTotal > 0
                      ? '카테고리 예산 합계'
                      : undefined
              }
              value={effectiveTotalBudget > 0 ? won(effectiveTotalBudget) : '미설정'}
              isUnset={effectiveTotalBudget <= 0}
              onClick={onOpenTotalBudgetModal}
            />

            <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-[var(--border)] pb-1 pt-4">
              <h3 className="text-sm font-semibold text-text-primary sm:text-base">카테고리별</h3>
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
    </div>
  );
}
