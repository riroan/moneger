'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, DANGER_BTN, DateField, FieldError, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import type { TransactionWithCategory } from '@/types';
import ConfirmModal from '@/components/settings/ConfirmModal';
import { useRecentDays } from '@/hooks/useRecentDays';
import { useSave } from '@/hooks/useSave';
import { useApi } from '@/lib/client/api';
import { DATE_REQUIRED, toDateInputValue } from '@/hooks/useTransactionForm';

interface EditSavingsTransactionModalProps {
  isOpen: boolean;
  transaction: TransactionWithCategory | null;
  onClose: () => void;
  onSave: (data: { amount: number; date?: string }) => Promise<void>;
  onDelete: () => Promise<void>;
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
}: Omit<EditSavingsTransactionModalProps, 'isOpen' | 'transaction'> & { transaction: TransactionWithCategory }) {
  const initialDate = toDateInputValue(new Date(transaction.date));
  /** 꺼낸 내역은 음수로 적혀 있다. 창에서는 크기만 고친다 */
  const isWithdrawal = transaction.amount < 0;
  const size = Math.abs(transaction.amount);
  const amountLabel = isWithdrawal ? '꺼낸 금액' : '저축 금액';
  const [amount, setAmount] = useState(String(size));
  const [date, setDate] = useState(initialDate);
  const [amountError, setAmountError] = useState('');
  const recentDays = useRecentDays();
  const [dateError, setDateError] = useState('');
  const { isSaving, error, save: runSave } = useSave(onClose);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  // 지운 목표의 내역을 지우면 돈은 목표로 돌아가지 않고 잔액만 달라진다. 목록을 모르면(요금제·오류) 보통 때처럼 말한다
  const { data: goals } = useApi<{ id: string }[]>('/api/savings');
  const isGoalGone = !!goals && !!transaction.savingsGoalId && !goals.some((goal) => goal.id === transaction.savingsGoalId);
  const deleteMessage = isGoalGone
    ? `이 저축 목표는 이미 삭제했습니다. 내역을 삭제하면 잔액이 ${formatCurrency(size)} ${isWithdrawal ? '줄어듭니다' : '늘어납니다'}.`
    : isWithdrawal
      ? `${formatCurrency(size)}이 저축 목표로 돌아갑니다.`
      : `저축 목표의 금액에서 ${formatCurrency(size)}이 빠집니다.`;

  const save = () => {
    const parsed = parseInt(amount || '0', 10);
    if (parsed <= 0) setAmountError(`${amountLabel}을 입력해주세요`);
    if (!date) setDateError(DATE_REQUIRED);
    if (parsed <= 0 || !date) return;
    // 바꾸지 않은 날짜는 보내지 않는다 — 적은 시각이 사라진다
    void runSave(() => onSave({ amount: parsed, date: date !== initialDate ? date : undefined }), '저축 내역을 수정하지 못했습니다');
  };

  return (
    <Sheet
      title={isWithdrawal ? '꺼낸 내역 수정' : '저축 내역 수정'}
      sub={transaction.description || undefined}
      onClose={onClose}
      error={error}
      trapActive={!isDeleteConfirmOpen}
      footer={
        <>
          <button type="button" onClick={() => setIsDeleteConfirmOpen(true)} disabled={isSaving} className={DANGER_BTN}>
            삭제
          </button>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
      after={
        isDeleteConfirmOpen && <ConfirmModal
          title={isWithdrawal ? '꺼낸 내역을 삭제할까요?' : '이 저축 내역을 삭제할까요?'}
          message={deleteMessage}
          failure="저축 내역을 삭제하지 못했습니다"
          onCancel={() => setIsDeleteConfirmOpen(false)}
          onConfirm={onDelete}
        />
      }
    >
      <div className="mb-5">
        <label htmlFor="edit-savings-amount" className={LABEL}>{amountLabel}</label>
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
          <p className="mt-2 text-xs text-text-muted">
            {isGoalGone ? '이미 삭제한 저축 목표라 바꾼 만큼 잔액만 달라집니다' : '바꾼 만큼 저축 목표의 금액도 달라집니다'}
          </p>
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
        max={recentDays[0].value}
      />
    </Sheet>
  );
}
