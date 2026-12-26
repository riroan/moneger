'use client';

import { useState } from 'react';
import { seoulTime } from '@moneger/shared';
import { formatNumber } from '@/utils/formatters';
import { CurrencyInput, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, SelectBox, Sheet, FieldError } from '@/components/common';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import { useCategoryStore } from '@/stores';
import { useSave } from '@/hooks/useSave';
import { changedFields, send, unwrap } from '@/lib/client/post-once';

const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `매월 ${i + 1}일` }));

interface RecurringExpense {
  id: string;
  amount: number;
  description: string;
  type: string;
  dayOfMonth: number;
  nextDueDate: string;
  isActive: boolean;
  category: { id: string; name: string; type: string; color: string | null; icon: string | null } | null;
  history: { id: string; previousAmount: number; newAmount: number; changedAt: string }[];
}

/** 아직 안 나간 이번 달 것의 날짜를 이미 지난 날로 고르면 그날 '12월 20일', 아니면 null */
function passedDay({ isActive, dayOfMonth, nextDueDate }: RecurringExpense, picked: number): string | null {
  const today = seoulTime();
  const month = today.getMonth() + 1;
  const day = Math.min(picked, new Date(today.getFullYear(), month, 0).getDate());
  const isUnpaid = isActive && nextDueDate.slice(0, 7) === `${today.getFullYear()}-${String(month).padStart(2, '0')}`;
  return isUnpaid && picked !== dayOfMonth && day < today.getDate() ? `${month}월 ${day}일` : null;
}

interface EditRecurringModalProps {
  expense: RecurringExpense;
  onClose: () => void;
  onSave: () => Promise<unknown>;
}

export default function EditRecurringModal({ expense, onClose, onSave }: EditRecurringModalProps) {
  const [description, setDescription] = useState(expense.description);
  const [amount, setAmount] = useState(String(expense.amount));
  const [dayOfMonth, setDayOfMonth] = useState(expense.dayOfMonth);
  const [categoryId, setCategoryId] = useState(expense.category?.id ?? '');
  // 앞서 받아 둔 목록이 있으면 여는 즉시 보인다
  const categories = useCategoryStore((state) => state.categories);
  const { isSaving, error, save: runSave } = useSave(onClose);

  const [descriptionError, setDescriptionError] = useState('');
  const [amountError, setAmountError] = useState('');

  const pastDue = passedDay(expense, dayOfMonth);

  const handleSave = async () => {
    let hasError = false;

    if (!description.trim()) {
      setDescriptionError('이름을 입력해주세요');
      hasError = true;
    } else {
      setDescriptionError('');
    }

    const parsedAmount = parseInt(amount || '0', 10);
    if (parsedAmount <= 0) {
      setAmountError('금액을 입력해주세요');
      hasError = true;
    } else {
      setAmountError('');
    }

    if (hasError) return;

    await runSave(async () => {
      const before = { ...expense, categoryId: expense.category?.id };
      const changes = changedFields(before, { amount: parsedAmount, description: description.trim(), categoryId: categoryId || null, dayOfMonth });
      await unwrap(await send(`/api/recurring/${expense.id}`, 'PUT', changes));
      await onSave();
    }, '고정비를 수정하지 못했습니다');
  };

  return (
    <Sheet
      title="고정비 수정"
      onClose={onClose}
      error={error}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={SECONDARY_BTN}
            disabled={isSaving}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={PRIMARY_BTN}
          >
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      {/* 이름 */}
      <div className="mb-5">
        <label htmlFor="edit-recurring-modal-1" className={LABEL}>
          이름
        </label>
        <input id="edit-recurring-modal-1"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (e.target.value.trim()) setDescriptionError('');
          }}
          placeholder="예: 월세, Netflix, 보험료"
          aria-invalid={!!descriptionError}
          className={INPUT}
        />
        {descriptionError && <FieldError>{descriptionError}</FieldError>}
      </div>

      {/* 금액 */}
      <div className="mb-5">
        <label htmlFor="edit-recurring-modal-2" className={LABEL}>
          금액
        </label>
        <CurrencyInput id="edit-recurring-modal-2"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            if (value && parseInt(value, 10) > 0) setAmountError('');
          }}
          hasError={!!amountError}
        />
        {amountError && <FieldError>{amountError}</FieldError>}
        {expense.history.length > 0 && (
          <p className="text-xs text-text-muted mt-1.5">
            이전 금액: ₩{formatNumber(expense.history[0].previousAmount)}
          </p>
        )}
      </div>

      {/* 지출일 */}
      <div className="mb-5">
        <label htmlFor="edit-recurring-modal-day" className={LABEL}>
          지출일
        </label>
        <SelectBox id="edit-recurring-modal-day" options={DAYS} value={dayOfMonth} onChange={setDayOfMonth} />
        {pastDue && <p className="mt-1.5 text-xs text-text-muted">{`이번 달 것은 ${pastDue} 지출로 적습니다`}</p>}
      </div>

      {/* 카테고리 */}
      <div>
        <CategoryDropdown
          optional
          categories={categories}
          selectedId={categoryId}
          current={expense.category}
          onSelect={setCategoryId}
          type="EXPENSE"
        />
      </div>
    </Sheet>
  );
}
