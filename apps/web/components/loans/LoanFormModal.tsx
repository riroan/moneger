'use client';

import { useState } from 'react';
import { DateField, CurrencyInput, FieldError, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import { dateOnly, dateText, termShortcuts } from '@/lib/utils/loan';
import type { Loan } from './types';
import { errorText } from '@/lib/client/error-text';

interface LoanFormModalProps {
  /** null이면 새 대출, 있으면 수정(만기는 연장으로만 바꾼다) */
  loan: Loan | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function LoanFormModal({ loan, onClose, onSaved }: LoanFormModalProps) {
  const [name, setName] = useState(loan?.name ?? '');
  const [balance, setBalance] = useState(loan ? String(loan.balance) : '');
  const [rate, setRate] = useState(loan ? String(loan.interestRate) : '');
  const [startDate, setStartDate] = useState(loan ? dateOnly(loan.startDate) : '');
  const [maturityDate, setMaturityDate] = useState(loan ? dateOnly(loan.maturityDate) : '');
  const [note, setNote] = useState(loan?.note ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<'name' | 'balance' | 'rate' | 'startDate' | 'maturityDate', string>>>({});
  const clear = (field: keyof typeof fieldErrors) => setFieldErrors((prev) => ({ ...prev, [field]: undefined }));

  const handleSave = async () => {
    const parsedBalance = parseInt(balance || '0', 10);
    const parsedRate = parseFloat(rate);
    const errors: typeof fieldErrors = {};
    if (!name.trim()) errors.name = '이름을 입력해주세요';
    if (!(parsedBalance > 0)) errors.balance = '잔액을 입력해주세요';
    if (!Number.isFinite(parsedRate) || parsedRate < 0) errors.rate = '금리를 입력해주세요';
    else if (parsedRate > 100) errors.rate = '금리는 0~100% 사이로 입력해주세요';
    if (!loan) {
      if (!startDate) errors.startDate = '시작일을 입력해주세요';
      if (!maturityDate) errors.maturityDate = '만기일을 입력해주세요';
      else if (startDate && maturityDate <= startDate) errors.maturityDate = '만기일은 시작일보다 늦어야 합니다';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(loan ? `/api/loans/${loan.id}` : '/api/loans', {
        method: loan ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          balance: parsedBalance,
          interestRate: parsedRate,
          note: note.trim() || null,
          ...(loan ? {} : { startDate, maturityDate }),
        }),
      });
      if (res.ok) {
        onSaved();
        return;
      }
      const json = await res.json();
      setError(errorText(json.error, '저장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '저장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet
      title={loan ? '대출 수정' : '대출 추가'}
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
            {saveLabel(isSaving, !loan)}
          </button>
        </>
      }
    >
      <div className="mb-5">
        <label htmlFor="loan-form-modal-1" className={LABEL}>이름</label>
        <input id="loan-form-modal-1"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clear('name');
          }}
          maxLength={30}
          placeholder="예: 전세대출"
          aria-invalid={!!fieldErrors.name}
          className={INPUT}
          autoFocus={!loan}
        />
        {fieldErrors.name && <FieldError>{fieldErrors.name}</FieldError>}
      </div>

      <div className="mb-5">
        <label htmlFor="loan-form-modal-2" className={LABEL}>대출 잔액</label>
        <CurrencyInput
          id="loan-form-modal-2"
          value={balance}
          onChange={(value) => {
            setBalance(value);
            clear('balance');
          }}
          hasError={!!fieldErrors.balance}
        />
        {fieldErrors.balance && <FieldError>{fieldErrors.balance}</FieldError>}
      </div>

      <div className="mb-5">
        <label htmlFor="loan-form-modal-3" className={LABEL}>연 금리 (%)</label>
        <input id="loan-form-modal-3"
          type="number"
          autoComplete="off"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={rate}
          onChange={(e) => {
            setRate(e.target.value);
            clear('rate');
          }}
          placeholder="예: 3.5"
          aria-invalid={!!fieldErrors.rate}
          className={INPUT}
        />
        {fieldErrors.rate && <FieldError>{fieldErrors.rate}</FieldError>}
      </div>

      {loan ? (
        <p className="text-xs text-text-muted mb-5">
          만기({dateText(loan.maturityDate)})는 만기 연장에서 바꿀 수 있습니다
        </p>
      ) : (
        // 날짜 입력은 폭이 좁으면 값과 달력 아이콘이 겹친다 — 모바일은 한 줄에 하나
        <div className="grid grid-cols-1 gap-3 mb-5 sm:grid-cols-2">
          <DateField
            id="loan-form-modal-4"
            label="시작일"
            value={startDate}
            onChange={(value) => {
              setStartDate(value);
              clear('startDate');
            }}
            error={fieldErrors.startDate}
          />
          <DateField
            id="loan-form-modal-5"
            label="만기일"
            value={maturityDate}
            onChange={(value) => {
              setMaturityDate(value);
              clear('maturityDate');
            }}
            error={fieldErrors.maturityDate}
            shortcuts={termShortcuts(startDate)}
          />
        </div>
      )}

      <div>
        <label htmlFor="loan-form-modal-6" className={LABEL}>메모 <span className="font-normal text-text-muted">(선택)</span></label>
        <input id="loan-form-modal-6"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={100}
          placeholder="은행, 상품명 등"
          className={INPUT}
        />
      </div>
    </Sheet>
  );
}
