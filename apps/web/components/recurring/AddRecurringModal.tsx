'use client';

import { useState } from 'react';
import { seoulTime } from '@moneger/shared';
import { CurrencyInput, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, SelectBox, Sheet, SwitchRow, FieldError } from '@/components/common';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import { useCategoryStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { useSave } from '@/hooks/useSave';
import { BEFORE_RECONCILED } from '@/hooks/useTransactionHandlers';
import { postOnce, unwrap } from '@/lib/client/post-once';

const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `매월 ${i + 1}일` }));

/** 이번 달 결제일이 이미 지났으면 그날과 다음 결제일을 말로, 아니면 null */
function passedDay(dayOfMonth: number): { day: string; next: string } | null {
  const today = seoulTime();
  const on = (monthsAhead: number) => {
    const last = new Date(today.getFullYear(), today.getMonth() + 1 + monthsAhead, 0);
    return { month: last.getMonth() + 1, day: Math.min(dayOfMonth, last.getDate()) };
  };
  const [due, next] = [on(0), on(1)];
  return due.day < today.getDate() ? { day: `${due.month}월 ${due.day}일`, next: `${next.month}월 ${next.day}일` } : null;
}

interface AddRecurringModalProps {
  onClose: () => void;
  onSave: () => Promise<unknown>;
}

export default function AddRecurringModal({ onClose, onSave }: AddRecurringModalProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [includeThisMonth, setIncludeThisMonth] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  // 앞서 받아 둔 목록이 있으면 여는 즉시 보인다
  const categories = useCategoryStore((state) => state.categories);
  const { isSaving, error, save: runSave } = useSave(onClose);
  const { showToast } = useToast();

  const [descriptionError, setDescriptionError] = useState('');
  const [amountError, setAmountError] = useState('');
  const passed = passedDay(dayOfMonth);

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
      const saved = await unwrap<{ beforeReconciled?: boolean } | undefined>(await postOnce('/api/recurring', {
        amount: parsedAmount,
        description: description.trim(),
        categoryId: categoryId || null,
        dayOfMonth,
        includeThisMonth: !!passed && includeThisMonth,
      }));
      showToast('고정비를 추가했습니다', 'success', { detail: saved?.beforeReconciled ? BEFORE_RECONCILED : undefined });
      await onSave();
    }, '고정비를 추가하지 못했습니다');
  };

  return (
    <Sheet
      title="고정비 추가"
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
            {saveLabel(isSaving, true)}
          </button>
        </>
      }
    >
      {/* 이름 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-1" className={LABEL}>
          이름
        </label>
        <input id="add-recurring-modal-1"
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
          autoFocus
        />
        {descriptionError && <FieldError>{descriptionError}</FieldError>}
      </div>

      {/* 금액 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-2" className={LABEL}>
          금액
        </label>
        <CurrencyInput id="add-recurring-modal-2"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            if (value && parseInt(value, 10) > 0) setAmountError('');
          }}
          hasError={!!amountError}
        />
        {amountError && <FieldError>{amountError}</FieldError>}
      </div>

      {/* 지출일 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-day" className={LABEL}>
          지출일
        </label>
        <SelectBox id="add-recurring-modal-day" options={DAYS} value={dayOfMonth} onChange={setDayOfMonth} />
        {/* 말없이 다음 달부터 시작하면 이번 달 월세가 통째로 빠진 채 지나간다 */}
        {passed && (
          <>
            <SwitchRow label="이번 달 것도 적기" checked={includeThisMonth} onChange={setIncludeThisMonth} className="mt-1" />
            <p className="text-xs text-text-muted" aria-live="polite">
              {includeThisMonth ? `${passed.day} 지출을 지금 바로 적습니다` : `${passed.next}부터 적습니다`}
            </p>
          </>
        )}
      </div>

      {/* 카테고리 */}
      <div>
        <CategoryDropdown
          optional
          categories={categories}
          selectedId={categoryId}
          onSelect={setCategoryId}
          type="EXPENSE"
        />
      </div>
    </Sheet>
  );
}
