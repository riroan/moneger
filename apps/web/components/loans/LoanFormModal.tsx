'use client';

import { useState } from 'react';
import { CurrencyInput } from '@/components/common';
import { useEscapeKey, useBottomSheet } from '@/hooks';
import { dateOnly } from '@/lib/utils/loan';
import type { Loan } from './types';
import { errorText } from '@/lib/client/error-text';

interface LoanFormModalProps {
  /** null이면 새 대출, 있으면 수정(만기는 연장으로만 바꾼다) */
  loan: Loan | null;
  onClose: () => void;
  onSaved: () => void;
}

const INPUT =
  'w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3.5 px-4';

export default function LoanFormModal({ loan, onClose, onSaved }: LoanFormModalProps) {
  const [name, setName] = useState(loan?.name ?? '');
  const [balance, setBalance] = useState(loan ? String(loan.balance) : '');
  const [rate, setRate] = useState(loan ? String(loan.interestRate) : '');
  const [startDate, setStartDate] = useState(loan ? dateOnly(loan.startDate) : '');
  const [maturityDate, setMaturityDate] = useState(loan ? dateOnly(loan.maturityDate) : '');
  const [note, setNote] = useState(loan?.note ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(true, onClose);

  const handleSave = async () => {
    const parsedBalance = parseInt(balance || '0', 10);
    const parsedRate = parseFloat(rate);
    if (!name.trim()) return setError('이름을 입력해주세요');
    if (!(parsedBalance > 0)) return setError('잔액을 입력해주세요');
    if (!Number.isFinite(parsedRate) || parsedRate < 0) return setError('금리를 입력해주세요');
    if (parsedRate > 100) return setError('금리는 0~100% 사이로 입력해주세요');
    if (!loan && (!startDate || !maturityDate)) return setError('시작일과 만기일을 입력해주세요');
    if (!loan && maturityDate <= startDate) return setError('만기일은 시작일보다 늦어야 합니다');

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

  const sheetRef = useBottomSheet(onClose);

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/70 flex items-end sm:items-center justify-center animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={loan ? '대출 수정' : '대출 추가'}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6 max-sm:sticky max-sm:-top-5 max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:py-2 max-sm:bg-bg-card">
          <h2 className="text-xl font-bold text-text-primary">{loan ? '대출 수정' : '대출 추가'}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="mb-5">
          <label htmlFor="loan-form-modal-1" className="block text-sm font-medium text-text-secondary mb-2">이름</label>
          <input id="loan-form-modal-1"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            placeholder="예: 전세대출"
            className={INPUT}
            autoFocus
          />
        </div>

        <div className="mb-5">
          <label htmlFor="loan-form-modal-2" className="block text-sm font-medium text-text-secondary mb-2">대출 잔액</label>
          <CurrencyInput id="loan-form-modal-2" value={balance} onChange={setBalance} />
        </div>

        <div className="mb-5">
          <label htmlFor="loan-form-modal-3" className="block text-sm font-medium text-text-secondary mb-2">연 금리 (%)</label>
          <input id="loan-form-modal-3"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            placeholder="예: 3.5"
            className={INPUT}
          />
        </div>

        {loan ? (
          <p className="text-xs text-text-muted mb-5">
            만기는 {dateOnly(loan.maturityDate)}입니다. 바꾸려면 &lsquo;연장&rsquo;을 사용해주세요.
          </p>
        ) : (
          // 날짜 입력은 폭이 좁으면 값과 달력 아이콘이 겹친다 — 모바일은 한 줄에 하나
          <div className="grid grid-cols-1 gap-3 mb-5 sm:grid-cols-2">
            <div>
              <label htmlFor="loan-form-modal-4" className="block text-sm font-medium text-text-secondary mb-2">시작일</label>
              <input id="loan-form-modal-4" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT} />
            </div>
            <div>
              <label htmlFor="loan-form-modal-5" className="block text-sm font-medium text-text-secondary mb-2">만기일</label>
              <input id="loan-form-modal-5" type="date" value={maturityDate} onChange={(e) => setMaturityDate(e.target.value)} className={INPUT} />
            </div>
          </div>
        )}

        <div className="mb-6">
          <label htmlFor="loan-form-modal-6" className="block text-sm font-medium text-text-secondary mb-2">메모 (선택)</label>
          <input id="loan-form-modal-6"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={100}
            placeholder="은행, 상품명 등"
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
            {isSaving ? '저장 중...' : '저장'}
          </button>
        </div>
      </div>
    </div>
  );
}
