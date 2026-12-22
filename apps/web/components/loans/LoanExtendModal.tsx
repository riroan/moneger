'use client';

import { useState } from 'react';
import { useEscapeKey, useBottomSheet } from '@/hooks';
import { dateOnly } from '@/lib/utils/loan';
import type { Loan } from './types';
import { errorText } from '@/lib/client/error-text';

interface LoanExtendModalProps {
  loan: Loan;
  onClose: () => void;
  onSaved: () => void;
}

const INPUT =
  'w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3.5 px-4';

export default function LoanExtendModal({ loan, onClose, onSaved }: LoanExtendModalProps) {
  const current = dateOnly(loan.maturityDate);
  const [maturityDate, setMaturityDate] = useState('');
  const [rate, setRate] = useState(String(loan.interestRate));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(true, onClose);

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

  const sheetRef = useBottomSheet(onClose);

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="만기 연장"
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-bold text-text-primary">만기 연장</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>
        <p className="text-sm text-text-muted tabular-nums mb-6">
          {loan.name} · 현재 만기 {current}
        </p>

        <div className="mb-5">
          <label htmlFor="loan-extend-modal-1" className="block text-sm font-medium text-text-secondary mb-2">새 만기일</label>
          <input id="loan-extend-modal-1"
            type="date"
            value={maturityDate}
            min={current}
            onChange={(e) => setMaturityDate(e.target.value)}
            className={INPUT}
            autoFocus
          />
        </div>

        <div className="mb-6">
          <label htmlFor="loan-extend-modal-2" className="block text-sm font-medium text-text-secondary mb-2">
            연 금리 (%) — 연장하며 바뀌었다면 수정
          </label>
          <input id="loan-extend-modal-2"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className={INPUT}
          />
        </div>

        <div className="sheet-footer">
          {error && <p role="alert" className="basis-full text-sm text-accent-coral">{error}</p>}
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer disabled:opacity-50 p-3.5"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            {isSaving ? '연장 중...' : '연장'}
          </button>
        </div>
      </div>
    </div>
  );
}
