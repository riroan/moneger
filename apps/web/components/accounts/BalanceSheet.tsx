'use client';

import { useState } from 'react';
import { CurrencyInput } from '@/components/common';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import Sheet, { LABEL, PRIMARY_BTN, SECONDARY_BTN } from './Sheet';
import type { Account } from './types';
import { errorText } from '@/lib/client/error-text';

interface Props {
  account: Account;
  onClose: () => void;
  onSaved: (adjustment: number) => void;
  /** 생활 계좌: 차이가 기록 안 한 내역 때문이면 먼저 내역을 추가하러 간다 */
  onAddTransaction?: () => void;
}

/**
 * 보관 계좌: 지금 잔액 갱신.
 * 생활 계좌: 잔액 맞추기 — 실제 통장 잔액을 넣으면 Moneger 계산과의 차이를 보여 주고, 차액으로 맞춘다.
 */
export default function BalanceSheet({ account, onClose, onSaved, onAddTransaction }: Props) {
  const [amount, setAmount] = useState(account.isLiving ? '' : String(account.balance));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const entered = amount === '' ? null : Number(amount);
  const diff = entered === null ? null : entered - account.balance;

  const save = async () => {
    if (entered === null) return setError('잔액을 입력해 주세요');
    setIsSaving(true);
    setError('');
    try {
      const res = await fetch(`/api/accounts/${account.id}/balance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: entered }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) return onSaved(json.data?.adjustment ?? 0);
      setError(errorText(json.error, '저장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '저장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  const title = account.isLiving ? '잔액 맞추기' : '잔액 갱신';

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving || entered === null} className={PRIMARY_BTN}>
            {isSaving ? '저장 중...' : account.isLiving && diff !== null && diff !== 0 ? '차액으로 맞추기' : '저장'}
          </button>
        </>
      }
    >
      <p className="text-sm text-text-secondary mb-4">
        {account.name}
        {account.institution && <span className="text-text-muted"> · {account.institution}</span>}
      </p>

      <div>
        <label htmlFor="balance-sheet-amount" className={LABEL}>
          {account.isLiving ? '지금 통장 잔액' : '지금 잔액'}
        </label>
        <CurrencyInput id="balance-sheet-amount" value={amount} onChange={setAmount} placeholder="은행 앱에 찍힌 금액" autoFocus />
      </div>

      {account.isLiving && (
        <div className="mt-4 rounded-[12px] bg-bg-secondary p-4 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3">
            <span className="text-text-muted">Moneger 계산</span>
            <span className="tabular-nums text-text-secondary">{formatCurrency(account.balance)}</span>
          </div>
          <div className="flex justify-between gap-3 mt-1.5">
            <span className="text-text-muted">실제 통장</span>
            <span className="tabular-nums text-text-secondary">{entered === null ? '-' : formatCurrency(entered)}</span>
          </div>
          <div className="flex justify-between gap-3 mt-2 pt-2 border-t border-[var(--border)] font-semibold">
            <span className="text-text-primary">차이</span>
            <span
              className={`tabular-nums ${
                diff === null || diff === 0 ? 'text-text-primary' : diff < 0 ? 'text-accent-coral' : 'text-accent-mint'
              }`}
            >
              {diff === null ? '-' : diff === 0 ? '딱 맞습니다' : formatSignedCurrency(diff)}
            </span>
          </div>
          {diff !== null && diff !== 0 && (
            <div className="mt-3 text-xs leading-relaxed text-text-muted">
              {diff < 0 ? '기록하지 않은 지출이 있을 수 있습니다.' : '기록하지 않은 수입이 있거나, 카드값이 아직 안 빠져나갔을 수 있습니다.'}
              {' '}차액으로 맞추면 수입·지출 통계에는 잡히지 않고 &lsquo;보정&rsquo;으로만 남습니다.
              {onAddTransaction && (
                <button
                  type="button"
                  onClick={onAddTransaction}
                  className="tap-target ml-1 font-medium text-accent-blue underline-offset-2 hover:underline cursor-pointer"
                >
                  내역 먼저 추가
                </button>
              )}
            </div>
          )}
          <p className="mt-3 text-xs text-text-muted">카드 결제일 직후에 맞추면 가장 정확합니다.</p>
        </div>
      )}

      {error && <p role="alert" className="text-xs text-accent-coral mt-4">{error}</p>}
    </Sheet>
  );
}
