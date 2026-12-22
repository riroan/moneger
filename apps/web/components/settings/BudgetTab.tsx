'use client';

import { useState, useCallback } from 'react';
import { formatNumber } from '@/utils/formatters';
import { useOutsideClick } from '@/hooks';
import type { Category, Budget } from '@/types';
import { FaCreditCard } from 'react-icons/fa';
import { getIconComponent } from './constants';
import SettingsRow from './SettingsRow';
import { MdChevronLeft } from 'react-icons/md';
import { MdChevronRight } from 'react-icons/md';
import { ListSkeleton } from '@/components/common';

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
  const [budgetPickerYear, setBudgetPickerYear] = useState(() => new Date().getFullYear());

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

  const handleBudgetDatePickerToggle = () => {
    if (!isBudgetDatePickerOpen) {
      setBudgetPickerYear(budgetDate.getFullYear());
    }
    setIsBudgetDatePickerOpen(!isBudgetDatePickerOpen);
  };

  const handleBudgetMonthSelect = (year: number, month: number) => {
    onBudgetDateChange(new Date(year, month, 1));
    setIsBudgetDatePickerOpen(false);
  };

  const isBudgetPastMonth = (year: number, month: number) => {
    if (!oldestTransactionDate) return false;
    const oldestMonth = oldestTransactionDate.month - 1;
    return year < oldestTransactionDate.year ||
      (year === oldestTransactionDate.year && month < oldestMonth);
  };

  const isBudgetPastYear = (year: number) => {
    if (!oldestTransactionDate) return false;
    return year < oldestTransactionDate.year;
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
      <h2 className="mb-4 hidden text-xl font-bold text-text-primary md:block">예산</h2>

      <section className="mb-4 rounded-[16px] border border-[var(--border)] bg-bg-card px-4 py-2 sm:rounded-[20px]">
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

      <section className="mb-4 rounded-[16px] border border-[var(--border)] bg-bg-card p-4 pb-2 sm:rounded-[20px]">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold sm:text-lg">
          <FaCreditCard aria-hidden className="text-base text-accent-coral" /> 월별 예산
        </h2>

        <div ref={budgetDatePickerRef} className="flex items-center justify-center bg-bg-card border border-[var(--border)] rounded-xl relative select-none py-2 px-3 mb-3 gap-2">
          <button aria-label="이전 달"
            onClick={handleBudgetPreviousMonth}
            disabled={isBudgetPreviousMonthDisabled()}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <MdChevronLeft aria-hidden className="text-2xl" />
          </button>
          <button
            type="button"
            onClick={handleBudgetDatePickerToggle}
            aria-expanded={isBudgetDatePickerOpen}
            className="min-w-[96px] text-center text-sm font-semibold tabular-nums cursor-pointer sm:min-w-[120px] sm:text-base"
          >
            {formatYearMonth(budgetDate)}
          </button>
          <button aria-label="다음 달"
            onClick={handleBudgetNextMonth}
            disabled={isBudgetNextMonthDisabled()}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <MdChevronRight aria-hidden className="text-2xl" />
          </button>

          {isBudgetDatePickerOpen && (
            <div
              className="absolute top-full left-1/2 -translate-x-1/2 bg-bg-card border border-[var(--border)] rounded-[16px] z-50 select-none w-[min(320px,calc(100vw-2rem))] p-5 mt-0.5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <button aria-label="이전 해"
                  onClick={() => setBudgetPickerYear(prev => prev - 1)}
                  disabled={isBudgetPastYear(budgetPickerYear - 1)}
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-8 h-8 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <MdChevronLeft aria-hidden className="text-2xl" />
                </button>
                <div className="text-text-primary font-semibold text-base">
                  {budgetPickerYear}년
                </div>
                <button aria-label="다음 해"
                  onClick={() => setBudgetPickerYear(prev => prev + 1)}
                  disabled={budgetPickerYear >= new Date().getFullYear()}
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-8 h-8 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <MdChevronRight aria-hidden className="text-2xl" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 12 }, (_, i) => i).map(month => {
                  const isSelected = budgetDate.getFullYear() === budgetPickerYear && budgetDate.getMonth() === month;
                  const now = new Date();
                  const isFuture = budgetPickerYear > now.getFullYear() ||
                    (budgetPickerYear === now.getFullYear() && month > now.getMonth());
                  const isPast = isBudgetPastMonth(budgetPickerYear, month);
                  const isDisabled = isFuture || isPast;
                  return (
                    <button
                      key={month}
                      onClick={() => handleBudgetMonthSelect(budgetPickerYear, month)}
                      disabled={isDisabled}
                      className={`rounded-[8px] font-medium transition-all py-2.5 text-sm ${
                        isDisabled
                          ? 'bg-bg-secondary text-text-muted opacity-30 cursor-not-allowed'
                          : isSelected
                          ? 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary cursor-pointer'
                          : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover cursor-pointer'
                      }`}
                    >
                      {month + 1}월
                    </button>
                  );
                })}
              </div>
            </div>
          )}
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
                          ? isUnset ? undefined : '기본 예산'
                          : category.defaultBudget
                            ? `이 달만 · 기본 ${won(category.defaultBudget)}`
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
