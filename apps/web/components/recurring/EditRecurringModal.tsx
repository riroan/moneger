'use client';

import { useState, useEffect } from 'react';
import { seoulTime } from '@moneger/shared';
import { formatNumber } from '@/utils/formatters';
import { CurrencyInput, DANGER_BTN, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, SelectBox, Sheet, FieldError } from '@/components/common';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useCategoryStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { errorText } from '@/lib/client/error-text';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';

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
  isOpen: boolean;
  expense: RecurringExpense | null;
  onClose: () => void;
  onSave: () => void;
  onDelete: (id: string) => Promise<boolean>;
}

export default function EditRecurringModal({ isOpen, expense, onClose, onSave, onDelete }: EditRecurringModalProps) {
  const { showToast } = useToast();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [categoryId, setCategoryId] = useState('');
  // 앞서 받아 둔 목록이 있으면 여는 즉시 보인다
  const categories = useCategoryStore((state) => state.categories);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const [descriptionError, setDescriptionError] = useState('');
  const [amountError, setAmountError] = useState('');


  useEffect(() => {
    if (isOpen && expense) {
      setDescription(expense.description);
      setAmount(expense.amount.toString());
      setDayOfMonth(expense.dayOfMonth);
      setCategoryId(expense.category?.id || '');
      setDescriptionError('');
      setAmountError('');
    }
  }, [isOpen, expense]);

  const pastDue = expense && passedDay(expense, dayOfMonth);

  const handleClose = () => {
    setIsDeleteConfirmOpen(false);
    onClose();
  };

  const handleSave = async () => {
    if (!expense) return;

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
      const res = await fetch(`/api/recurring/${expense.id}`, {
        method: 'PUT',
        signal: withTimeLimit(SAVE_LIMIT_MS),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parsedAmount,
          description: description.trim(),
          categoryId: categoryId || null,
          dayOfMonth,
        }),
      });
      if (res.ok) {
        onSave();
        onClose();
      } else {
        const json = await res.json().catch(() => null);
        setDescriptionError(errorText(json?.error, '고정비를 수정하지 못했습니다'));
      }
    } catch (error) {
      showToast(errorText(error, '고정비를 수정하지 못했습니다'), 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteClick = () => {
    setIsDeleteConfirmOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!expense) return;

    setIsDeleting(true);
    try {
      const deleted = await onDelete(expense.id);
      setIsDeleteConfirmOpen(false);
      if (deleted) onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen || !expense) return null;

  return (
    <Sheet
      title="고정비 수정"
      onClose={handleClose}
      trapActive={!isDeleteConfirmOpen}
      footer={
        <>
          <button
            type="button"
            onClick={handleDeleteClick}
            disabled={isSaving || isDeleting}
            className={DANGER_BTN}
          >
            삭제
          </button>
          <button
            type="button"
            onClick={handleClose}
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
      after={
        <ConfirmModal
        isOpen={isDeleteConfirmOpen}
        title={`'${expense?.description ?? ''}' 고정비를 삭제할까요?`}
        message="이미 적힌 내역은 그대로 남습니다."
        confirmText="삭제"
        isLoading={isDeleting}
        onCancel={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleDeleteConfirm}
                />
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
