'use client';

import { useToast } from '@/contexts/ToastContext';
import { useState, useEffect } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, FieldError, LABEL, PRIMARY_BTN, QuietButton, SECONDARY_BTN, saveLabel, Segmented, Sheet } from '@/components/common';
import type { Category } from '@/types';
import { errorText } from '@/lib/client/error-text';
import { spendingHints, type PastSpending } from '@/lib/utils/past-spending';

const SPANS = [
  { value: 'every', label: '매달' },
  { value: 'month', label: '이 달만' },
] as const;

interface BudgetEditModalProps {
  isOpen: boolean;
  category: Category | null;
  budgetDate: Date;
  initialAmount?: number;
  hasOverride?: boolean;
  mode?: 'category' | 'total' | 'defaultTotal';
  fallbackAmount?: number;
  fallbackLabel?: string;
  /** 지난 달들의 지출. 아직 못 받았으면 없이 연다 */
  pastSpending?: PastSpending;
  onClose: () => void;
  /** everyMonth는 카테고리 예산에서만 고른다 */
  onSave: (amount: number, everyMonth: boolean) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export default function BudgetEditModal({
  isOpen,
  category,
  budgetDate,
  initialAmount,
  hasOverride = false,
  mode = 'category',
  fallbackAmount = 0,
  fallbackLabel = '카테고리 합산',
  pastSpending,
  onClose,
  onSave,
  onDelete,
}: BudgetEditModalProps) {
  const [budgetAmount, setBudgetAmount] = useState('');
  const [amountError, setAmountError] = useState('');
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // 예산은 매달 같은 것이 보통이다. 이 달만 정하면 다음 달에 사라지는데 시트가 말해 주지 않았다
  const [span, setSpan] = useState<'every' | 'month'>('every');
  const everyMonthAmount = mode === 'category' ? category?.defaultBudget : null;

  useEffect(() => {
    if (isOpen) {
      setBudgetAmount((initialAmount ?? everyMonthAmount)?.toString() ?? '');
      setSpan(hasOverride ? 'month' : 'every');
      setAmountError('');
    }
  }, [isOpen, initialAmount, everyMonthAmount, hasOverride]);

  const formatYearMonth = (date: Date) => {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월`;
  };

  const handleSave = async () => {
    // '모든 달'은 비우면 예산이 없어진다. '이 달'은 0원짜리 예산이 되어 기본 예산까지 가리므로, 비운 채로는 저장하지 않는다
    const isThisMonthOnly = mode === 'total' || (mode === 'category' && span === 'month');
    if (budgetAmount === '' && isThisMonthOnly) {
      setAmountError('금액을 입력해주세요');
      return;
    }
    const amount = parseInt(budgetAmount || '0', 10);
    setIsSaving(true);
    try {
      await onSave(amount, mode === 'category' && span === 'every');
      onClose();
    } catch (e) {
      // 전에는 실패해도 안내 없이 끝났다 — 입력은 그대로 두고 알린다
      showToast(errorText(e, '예산을 저장하지 못했습니다'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const fill = (value: string) => {
    setBudgetAmount(value);
    if (value) setAmountError('');
  };

  const handleDelete = async () => {
    if (!onDelete) return;

    setIsDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (e) {
      showToast(errorText(e, '예산을 지우지 못했습니다'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen || (mode === 'category' && !category)) return null;

  const isTotalBudget = mode === 'total';
  const isDefaultTotalBudget = mode === 'defaultTotal';
  const hints = spendingHints(pastSpending, category?.id);
  const title = isDefaultTotalBudget ? '기본 예산' : isTotalBudget ? '이 달 예산' : `${category?.name} 예산`;

  return (
    <Sheet
      title={title}
      sub={isDefaultTotalBudget || (mode === 'category' && span === 'every') ? '모든 달에 적용' : formatYearMonth(budgetDate)}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={SECONDARY_BTN}
            disabled={isSaving || isDeleting}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isDeleting}
            className={PRIMARY_BTN}
          >
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <label htmlFor="budget-edit-modal-1" className={LABEL}>금액</label>
      <CurrencyInput id="budget-edit-modal-1" value={budgetAmount} onChange={fill} hasError={!!amountError} autoFocus />
      {amountError && <FieldError>{amountError}</FieldError>}
      {/* 얼마로 정할지는 얼마를 써 왔는지에서 나온다 — 누르면 그 금액으로 채운다 */}
      {hints.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {hints.map((hint) => (
            <QuietButton key={hint.label} data-fill className="gap-1.5" onClick={() => fill(String(hint.amount))}>
              {hint.label} <span className="font-semibold tabular-nums text-text-primary">{formatCurrency(hint.amount)}</span>
            </QuietButton>
          ))}
        </div>
      )}
      {mode !== 'category' && fallbackAmount > 0 && !hasOverride && (
        <p className="mt-2 text-xs tabular-nums text-text-muted">
          지금은 {fallbackLabel} {formatCurrency(fallbackAmount)}이 적용됩니다
        </p>
      )}

      {mode === 'category' && <Segmented label="적용할 달" options={SPANS} value={span} onChange={setSpan} className="mt-3" />}

      <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
        {hasOverride && onDelete && (
          <QuietButton onClick={handleDelete} disabled={isSaving || isDeleting}>
            {isDeleting ? '지우는 중…' : isDefaultTotalBudget ? '기본값 지우기' : '이 달 설정 지우기'}
          </QuietButton>
        )}
      </div>
    </Sheet>
  );
}
