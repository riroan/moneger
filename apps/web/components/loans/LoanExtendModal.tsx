'use client';

import { useState } from 'react';
import { dateOnly, dateText, termShortcuts } from '@/lib/utils/loan';
import { DateField, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet } from '@/components/common';
import type { Loan } from './types';
import { DOT } from '@/lib/utils/dot';
import { errorText } from '@/lib/client/error-text';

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

  const handleSave = async () => {
    const parsedRate = parseFloat(rate);
    if (!maturityDate) return setError('새 만기일을 입력해주세요');
    if (maturityDate <= current) return setError('새 만기일은 현재 만기보다 늦어야 합니다');
    if (!Number.isFinite(parsedRate) || parsedRate < 0) return setError('금리를 입력해주세요');

    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/loans/${loan.id}/extend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ maturityDate, interestRate: parsedRate }),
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
          onChange={setMaturityDate}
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
          onChange={(e) => setRate(e.target.value)}
          className={INPUT}
        />
      </div>
    </Sheet>
  );
}
