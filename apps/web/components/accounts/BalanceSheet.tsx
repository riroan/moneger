'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError, DetailRows } from '@/components/common';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import Sheet from '@/components/common/Sheet';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/common/button-class';
import { LABEL } from '@/components/common/field-class';
import type { Account } from './types';
import { send } from '@/lib/client/post-once';
import { errorText } from '@/lib/client/error-text';
import { moreOrLessAmount } from '@/lib/utils/percent';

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

  const [amountError, setAmountError] = useState('');

  const entered = amount === '' ? null : Number(amount);
  const diff = entered === null ? null : entered - account.balance;

  const save = async () => {
    if (entered === null) return setAmountError('잔액을 입력해주세요');
    setIsSaving(true);
    setError('');
    try {
      const res = await send(`/api/accounts/${account.id}/balance`, 'POST', { amount: entered });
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
      error={error}
      title={title}
      sub={account.institution ? `${account.name} · ${account.institution}` : account.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {isSaving ? '저장 중…' : account.isLiving && diff !== null && diff !== 0 ? '차액으로 맞추기' : '저장'}
          </button>
        </>
      }
    >
      <div>
        <label htmlFor="balance-sheet-amount" className={LABEL}>
          {account.isLiving ? '지금 통장 잔액' : '지금 잔액'}
        </label>
        <CurrencyInput
          id="balance-sheet-amount"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setAmountError('');
          }}
          placeholder="은행 앱의 금액"
          hasError={!!amountError}
          autoFocus
          allowNegative={account.isLiving}
        />
        {amountError && <FieldError>{amountError}</FieldError>}
        {!account.isLiving && !!diff && (
          <p className="mt-2 text-xs text-text-muted tabular-nums" aria-live="polite">
            지금 잔액보다 {moreOrLessAmount(diff)}
          </p>
        )}
      </div>

      {account.isLiving && (
        <div className="mt-5" aria-live="polite">
          {/* '실제 통장'은 바로 위 입력 칸이라 되풀이하지 않는다 */}
          <DetailRows
            rows={[
              { key: 'calc', label: 'Moneger 계산', value: formatCurrency(account.balance) },
              {
                key: 'diff',
                label: '차이',
                value: diff === null ? '-' : diff === 0 ? '딱 맞습니다' : formatSignedCurrency(diff),
                tone: diff === null || diff === 0 ? undefined : diff < 0 ? 'text-accent-coral' : 'text-accent-mint',
              },
            ]}
          />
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
          <p className="mt-3 text-xs text-text-muted">카드 결제일 직후에 맞추면 가장 정확합니다</p>
        </div>
      )}

    </Sheet>
  );
}
