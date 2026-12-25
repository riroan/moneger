'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import { useSave } from '@/hooks/useSave';
import { send, unwrap } from '@/lib/client/post-once';
import { moreOrLessAmount } from '@/lib/utils/percent';
import type { Loan } from './types';

interface Props {
  loan: Loan;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}

/** 다달이 갚아 줄어든 잔액만 고친다. 계좌의 '잔액 갱신'과 같은 자리, 같은 모양 */
export default function LoanBalanceSheet({ loan, onClose, onSaved }: Props) {
  const [amount, setAmount] = useState(String(loan.balance));
  const { isSaving, error, save: runSave } = useSave(onClose);
  const [amountError, setAmountError] = useState('');

  const diff = amount === '' ? 0 : Number(amount) - loan.balance;

  const save = async () => {
    if (amount === '') return setAmountError('잔액을 입력해주세요. 다 갚았으면 0을 적어주세요');
    await runSave(async () => {
      await unwrap(await send(`/api/loans/${loan.id}`, 'PATCH', { balance: Number(amount) }));
      await onSaved();
    }, '대출 잔액을 갱신하지 못했습니다');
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
          {/* 잔액만 줄이면 갚은 만큼 순자산이 늘어 보인다 */}
          {diff < 0 && <span className="mt-0.5 block">갚은 돈은 내역이나 고정비로 적어야 현금에서 빠집니다</span>}
        </p>
      )}
    </Sheet>
  );
}
