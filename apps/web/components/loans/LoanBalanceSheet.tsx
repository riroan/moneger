'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import { errorText } from '@/lib/client/error-text';
import { send } from '@/lib/client/post-once';
import { moreOrLessAmount } from '@/lib/utils/percent';
import type { Loan } from './types';

interface Props {
  loan: Loan;
  onClose: () => void;
  onSaved: () => void;
}

/** 다달이 갚아 줄어든 잔액만 고친다. 계좌의 '잔액 갱신'과 같은 자리, 같은 모양 */
export default function LoanBalanceSheet({ loan, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(String(loan.balance));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [amountError, setAmountError] = useState('');

  const diff = amount === '' ? 0 : Number(amount) - loan.balance;

  const save = async () => {
    if (amount === '') return setAmountError('잔액을 입력해주세요. 다 갚았으면 0을 적어주세요');
    setIsSaving(true);
    setError('');
    try {
      const res = await send(`/api/loans/${loan.id}`, 'PATCH', { balance: Number(amount) });
      if (res.ok) return onSaved();
      const json = await res.json().catch(() => ({}));
      setError(errorText(json.error, '저장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '저장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet
      error={error}
      title="잔액 갱신"
      sub={loan.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <label htmlFor="loan-balance-amount" className={LABEL}>
        남은 대출 잔액
      </label>
      <CurrencyInput
        id="loan-balance-amount"
        value={amount}
        onChange={(value) => {
          setAmount(value);
          setAmountError('');
        }}
        placeholder="은행 앱의 금액"
        hasError={!!amountError}
        autoFocus
      />
      {amountError && <FieldError>{amountError}</FieldError>}
      {diff !== 0 && (
        <p className="mt-2 text-xs text-text-muted tabular-nums" aria-live="polite">
          지금 잔액보다 {moreOrLessAmount(diff)}
        </p>
      )}
    </Sheet>
  );
}
