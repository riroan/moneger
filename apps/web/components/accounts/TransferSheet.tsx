'use client';

import { useState } from 'react';
import { CurrencyInput } from '@/components/common';
import { formatCurrency } from '@moneger/shared';
import { kstDateInputValue } from '@/hooks/useTransactionForm';
import Sheet, { INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN } from './Sheet';
import type { Account } from './types';
import { errorText } from '@/lib/client/error-text';

interface Props {
  accounts: Account[];
  /** 처음 고를 받는 계좌(목록에서 그 계좌의 '이체'로 열었을 때) */
  defaultToId?: string;
  onClose: () => void;
  onSaved: () => void;
}

/** 계좌 이체 — 수입·지출이 아니라 통계·예산에 잡히지 않는다 */
export default function TransferSheet({ accounts, defaultToId, onClose, onSaved }: Props) {
  const living = accounts.find((a) => a.isLiving);
  const initialTo = defaultToId ?? accounts.find((a) => !a.isLiving)?.id ?? '';
  const initialFrom = (living && living.id !== initialTo ? living.id : accounts.find((a) => a.id !== initialTo)?.id) ?? '';
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(kstDateInputValue(0));
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const label = (a: Account) => `${a.name}${a.isLiving ? ' (생활)' : ''} · ${formatCurrency(a.balance)}`;

  const save = async () => {
    if (!fromId || !toId) return setError('계좌를 골라 주세요');
    if (fromId === toId) return setError('서로 다른 계좌를 골라 주세요');
    if (!(Number(amount) > 0)) return setError('금액을 입력해 주세요');
    setIsSaving(true);
    setError('');
    try {
      const isToday = date === kstDateInputValue(0);
      const res = await fetch('/api/accounts/transfers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromAccountId: fromId,
          toAccountId: toId,
          amount: Number(amount),
          // 오늘이면 지금 시각(맞추기 기준점보다 뒤로), 다른 날이면 그날 KST 정오
          date: isToday ? undefined : `${date}T12:00:00+09:00`,
          note: note.trim() || null,
        }),
      });
      if (res.ok) return onSaved();
      const json = await res.json().catch(() => ({}));
      setError(errorText(json.error, '저장하지 못했습니다'));
    } catch (error) {
      setError(errorText(error, '저장하지 못했습니다'));
    } finally {
      setIsSaving(false);
    }
  };

  const swap = () => {
    setFromId(toId);
    setToId(fromId);
  };

  return (
    <Sheet
      title="계좌 이체"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {isSaving ? '저장 중...' : '이체 기록'}
          </button>
        </>
      }
    >
      <p className="text-xs text-text-muted -mt-1 mb-5 leading-relaxed">
        내 계좌끼리 옮긴 돈을 기록합니다. 수입·지출로 치지 않아 소비 통계와 예산에 영향이 없습니다.
      </p>

      <div className="mb-3">
        <label htmlFor="transfer-from" className={LABEL}>보내는 계좌</label>
        <select id="transfer-from" value={fromId} onChange={(e) => setFromId(e.target.value)} className={`${INPUT} min-h-11`}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{label(a)}</option>
          ))}
        </select>
      </div>

      <div className="flex justify-center mb-3">
        <button
          type="button"
          onClick={swap}
          aria-label="보내는 계좌와 받는 계좌 바꾸기"
          className="h-11 w-11 rounded-full border border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover cursor-pointer"
        >
          ⇅
        </button>
      </div>

      <div className="mb-5">
        <label htmlFor="transfer-to" className={LABEL}>받는 계좌</label>
        <select id="transfer-to" value={toId} onChange={(e) => setToId(e.target.value)} className={`${INPUT} min-h-11`}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>{label(a)}</option>
          ))}
        </select>
      </div>

      <div className="mb-5">
        <label htmlFor="transfer-amount" className={LABEL}>금액</label>
        <CurrencyInput id="transfer-amount" value={amount} onChange={setAmount} />
      </div>

      <div className="mb-5">
        <label htmlFor="transfer-date" className={LABEL}>날짜</label>
        <input
          id="transfer-date"
          type="date"
          value={date}
          max={kstDateInputValue(0)}
          onChange={(e) => setDate(e.target.value)}
          className={INPUT}
        />
      </div>

      <div>
        <label htmlFor="transfer-note" className={LABEL}>메모 <span className="font-normal text-text-muted">(선택)</span></label>
        <input
          id="transfer-note"
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={100}
          placeholder="예: 12월 적금 납입"
          className={INPUT}
        />
      </div>

      {error && <p role="alert" className="text-xs text-accent-coral mt-4">{error}</p>}
    </Sheet>
  );
}
