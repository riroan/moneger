'use client';

import { useState } from 'react';
import { formatCurrency, formatSignedCurrency } from '@moneger/shared';
import { CurrencyInput, DetailRows, FieldError, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet } from '@/components/common';
import { useSave } from '@/hooks/useSave';
import { send, unwrap } from '@/lib/client/post-once';
import { moreOrLessAmount } from '@/lib/utils/percent';
import { knownBalance, type Account } from './types';

interface Props {
  /** 생활 계좌는 빼고 준다 — 차이를 보고 맞춰야 해서 따로 '잔액 맞추기'로 */
  accounts: Account[];
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}

/** 모으는 계좌의 잔액을 은행 앱을 보며 한 번에 적는다. 계좌마다 펼치고 저장하면 네 개에 열여섯 번을 눌러야 했다 */
export default function BalancesSheet({ accounts: current, onClose, onSaved }: Props) {
  // 연 때의 계좌. 그사이 다른 기기에서 계좌를 추가하면 적을 칸이 없어 화면이 죽었다
  const [accounts] = useState(current);
  const [amounts, setAmounts] = useState<Record<string, string>>(() => Object.fromEntries(accounts.map((a) => [a.id, knownBalance(a)])));
  const [isChecked, setIsChecked] = useState(false);
  const { isSaving, error, save: runSave } = useSave(onClose);

  const before = accounts.reduce((sum, a) => sum + a.balance, 0);
  const after = accounts.reduce((sum, a) => sum + Number(amounts[a.id]), 0);

  const save = async () => {
    setIsChecked(true);
    if (accounts.some((a) => amounts[a.id] === '')) return;
    await runSave(async () => {
      await unwrap(await send('/api/accounts/balances', 'POST', {
        balances: accounts.map((a) => ({ accountId: a.id, amount: Number(amounts[a.id]) })),
      }));
      await onSaved();
    }, '잔액을 갱신하지 못했습니다');
  };

  return (
    <Sheet
      error={error}
      title="잔액 한 번에 갱신"
      sub="그대로 둔 계좌도 오늘 확인한 것으로 남습니다"
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        if (!isSaving) void save();
      }}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="submit" disabled={isSaving} className={PRIMARY_BTN}>
            {saveLabel(isSaving)}
          </button>
        </>
      }
    >
      <ul className="flex flex-col gap-5">
        {accounts.map((account) => {
          const amount = amounts[account.id];
          const diff = amount === '' ? 0 : Number(amount) - account.balance;
          return (
            <li key={account.id}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <label htmlFor={`balances-${account.id}`} className="min-w-0 text-sm font-medium text-text-secondary [overflow-wrap:anywhere]">
                  {account.name}
                  {account.institution && <span className="font-normal text-text-muted"> {account.institution}</span>}
                </label>
                {diff !== 0 && (
                  <span className={`shrink-0 text-xs tabular-nums ${diff > 0 ? 'text-accent-mint' : 'text-accent-coral'}`}>{formatSignedCurrency(diff)}</span>
                )}
              </div>
              <CurrencyInput
                id={`balances-${account.id}`}
                value={amount}
                onChange={(value) => setAmounts({ ...amounts, [account.id]: value })}
                hasError={isChecked && amount === ''}
              />
              {isChecked && amount === '' && <FieldError>잔액을 입력해주세요</FieldError>}
            </li>
          );
        })}
      </ul>
      <div className="mt-5 border-t border-[var(--border)] pt-4" aria-live="polite">
        <DetailRows
          rows={[{ key: 'total', label: '합계', value: formatCurrency(after), sub: after !== before && `지금 합계보다 ${moreOrLessAmount(after - before)}` }]}
        />
      </div>
    </Sheet>
  );
}
