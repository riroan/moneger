'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, DANGER_BTN, DateField, FieldError, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import type { TransactionWithCategory } from '@/types';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useRecentDays } from '@/hooks/useRecentDays';
import { useSave } from '@/hooks/useSave';
import { DATE_REQUIRED, toDateInputValue } from '@/hooks/useTransactionForm';

interface EditSavingsTransactionModalProps {
  isOpen: boolean;
  transaction: TransactionWithCategory | null;
  onClose: () => void;
  onSave: (data: { amount: number; date?: string }) => Promise<void>;
  onDelete: () => void;
  isSubmitting?: boolean;
}

export default function EditSavingsTransactionModal({ isOpen, transaction, ...rest }: EditSavingsTransactionModalProps) {
  if (!isOpen || !transaction) return null;
  return <Content key={transaction.id} transaction={transaction} {...rest} />;
}

function Content({
  transaction,
  onClose,
  onSave,
  onDelete,
  isSubmitting = false,
}: Omit<EditSavingsTransactionModalProps, 'isOpen' | 'transaction'> & { transaction: TransactionWithCategory }) {
  const initialDate = toDateInputValue(new Date(transaction.date));
  const [amount, setAmount] = useState(String(transaction.amount));
  const [date, setDate] = useState(initialDate);
  const [amountError, setAmountError] = useState('');
  const recentDays = useRecentDays();
  const [dateError, setDateError] = useState('');
  const { error, save: runSave } = useSave();
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  const save = () => {
    const parsed = parseInt(amount || '0', 10);
    if (parsed <= 0) setAmountError('저축 금액을 입력해주세요');
    if (!date) setDateError(DATE_REQUIRED);
    if (parsed <= 0 || !date) return;
    // 바꾸지 않은 날짜는 보내지 않는다 — 적은 시각이 사라진다
    void runSave(() => onSave({ amount: parsed, date: date !== initialDate ? date : undefined }), '저축 내역을 수정하지 못했습니다');
  };

  return (
    <Sheet
      title="저축 내역 수정"
      sub={transaction.description || undefined}
      onClose={onClose}
      error={error}
      trapActive={!isDeleteConfirmOpen}
      footer={
        <>
          <button type="button" onClick={() => setIsDeleteConfirmOpen(true)} disabled={isSubmitting} className={DANGER_BTN}>
            삭제
          </button>
          <button type="button" onClick={onClose} disabled={isSubmitting} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSubmitting} className={PRIMARY_BTN}>
            {saveLabel(isSubmitting)}
          </button>
        </>
      }
      after={
        <ConfirmModal
          isOpen={isDeleteConfirmOpen}
          title="이 저축 내역을 삭제할까요?"
          message={`저축 목표의 금액에서 ${formatCurrency(transaction.amount)}이 빠집니다.`}
          confirmText="삭제"
          isLoading={isSubmitting}
          onCancel={() => setIsDeleteConfirmOpen(false)}
          onConfirm={() => {
            onDelete();
            setIsDeleteConfirmOpen(false);
          }}
        />
      }
    >
      <div className="mb-5">
        <label htmlFor="edit-savings-amount" className={LABEL}>저축 금액</label>
        <CurrencyInput
          id="edit-savings-amount"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setAmountError('');
          }}
          hasError={!!amountError}
        />
        {amountError ? (
          <FieldError>{amountError}</FieldError>
        ) : (
          <p className="mt-2 text-xs text-text-muted">바꾼 만큼 저축 목표의 금액도 달라집니다</p>
        )}
      </div>
      <DateField
        id="edit-savings-date"
        label="날짜"
        value={date}
        onChange={(value) => {
          setDate(value);
          setDateError('');
        }}
        error={dateError}
        shortcuts={recentDays}
      />
    </Sheet>
  );
}
