'use client';

import { useState } from 'react';
import { dateOnly, dateText, termShortcuts } from '@/lib/utils/loan';
import { DateField, FieldError, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet } from '@/components/common';
import type { Loan } from './types';
import { DOT } from '@/lib/utils/dot';
import { errorText } from '@/lib/client/error-text';
import { SAVE_LIMIT_MS, withTimeLimit } from '@/lib/client/time-limit';

interface LoanExtendModalProps {
  loan: Loan;
  onClose: () => void;
  onSaved: () => void;
}

export default function LoanExtendModal({ loan, onClose, onSaved }: LoanExtendModalProps) {
  const current = dateOnly(loan.maturityDate);
  const [maturityDate, setMaturityDate] = useState('');
  const [rate, setRate] = useState(String(loan.interestRate));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [dateError, setDateError] = useState('');
  const [rateError, setRateError] = useState('');

  const handleSave = async () => {
    const parsedRate = parseFloat(rate);
    const nextDateError = !maturityDate
      ? '새 만기일을 입력해주세요'
      : maturityDate <= current ? '새 만기일은 현재 만기보다 늦어야 합니다' : '';
    const nextRateError = !Number.isFinite(parsedRate) || parsedRate < 0 ? '금리를 입력해주세요' : '';
    setDateError(nextDateError);
    setRateError(nextRateError);
    if (nextDateError || nextRateError) return;

    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/loans/${loan.id}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maturityDate, interestRate: parsedRate }),
        signal: withTimeLimit(SAVE_LIMIT_MS),
      });
      if (res.ok) {
        onSaved();
        return;
      }
      const json = await res.json();
      setError(errorText(json.error, '연장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '연장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet
      title="만기 연장"
      sub={`${loan.name}${DOT}현재 만기 ${dateText(current)}`}
      onClose={onClose}
      error={error}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className={SECONDARY_BTN}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={PRIMARY_BTN}
          >
            {isSaving ? '연장 중…' : '연장'}
          </button>
        </>
      }
    >
      <div className="mb-5">
        <DateField
          id="loan-extend-modal-1"
          label="새 만기일"
          value={maturityDate}
          min={current}
          onChange={(value) => {
            setMaturityDate(value);
            setDateError('');
          }}
          error={dateError}
          shortcuts={termShortcuts(current)}
        />
      </div>

      <div>
        <label htmlFor="loan-extend-modal-2" className={LABEL}>
          연 금리 (%) <span className="font-normal text-text-muted">바뀌었다면 수정해주세요</span>
        </label>
        <input id="loan-extend-modal-2"
          type="number"
          autoComplete="off"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={rate}
          onChange={(e) => {
            setRate(e.target.value);
            setRateError('');
          }}
          aria-invalid={!!rateError}
          className={INPUT}
        />
        {rateError && <FieldError>{rateError}</FieldError>}
      </div>
    </Sheet>
  );
}
