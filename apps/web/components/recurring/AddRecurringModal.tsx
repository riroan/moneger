'use client';

import { useState } from 'react';
import { CurrencyInput, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, SelectBox, Sheet, FieldError } from '@/components/common';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import { useCategoryStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { errorText } from '@/lib/client/error-text';

const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `매월 ${i + 1}일` }));

interface AddRecurringModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export default function AddRecurringModal({ isOpen, onClose, onSave }: AddRecurringModalProps) {
  const { showToast } = useToast();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [categoryId, setCategoryId] = useState('');
  // 앞서 받아 둔 목록이 있으면 여는 즉시 보인다
  const categories = useCategoryStore((state) => state.categories);
  const [isSaving, setIsSaving] = useState(false);

  const [descriptionError, setDescriptionError] = useState('');
  const [amountError, setAmountError] = useState('');


  const resetForm = () => {
    setDescription('');
    setAmount('');
    setDayOfMonth(1);
    setCategoryId('');
    setDescriptionError('');
    setAmountError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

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

    setIsSaving(true);
    try {
      const res = await fetch('/api/recurring', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parsedAmount,
          description: description.trim(),
          categoryId: categoryId || null,
          dayOfMonth,
        }),
      });
      if (res.ok) {
        resetForm();
        onSave();
        onClose();
      } else {
        const json = await res.json().catch(() => null);
        setDescriptionError(errorText(json?.error, '고정비를 추가하지 못했습니다'));
      }
    } catch (error) {
      showToast(errorText(error, '고정비를 추가하지 못했습니다'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Sheet
      title="고정비 추가"
      onClose={handleClose}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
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
          className={descriptionError ? INPUT_ERROR : INPUT}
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
      </div>

      {/* 카테고리 */}
      <div>
        <CategoryDropdown
          categories={categories}
          selectedId={categoryId}
          onSelect={setCategoryId}
          type="EXPENSE"
        />
      </div>
    </Sheet>
  );
}
