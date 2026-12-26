'use client';

import { useState } from 'react';
import { CurrencyInput, FieldError, DateField, QuietButton, SelectBox } from '@/components/common';
import { formatCurrency } from '@moneger/shared';
import { DATE_REQUIRED, kstDateInputValue } from '@/hooks/useTransactionForm';
import Sheet from '@/components/common/Sheet';
import { PRIMARY_BTN, SECONDARY_BTN } from '@/components/common/button-class';
import { INPUT, LABEL } from '@/components/common/field-class';
import type { Account } from './types';
import { useRecentDays } from '@/hooks/useRecentDays';
import { useSave } from '@/hooks/useSave';
import type { GoalMove } from '@/stores';
import { postOnce, unwrap } from '@/lib/client/post-once';
import { dateFromInput } from '@/lib/date-utils';

interface Props {
  accounts: Account[];
  /** 처음 고를 받는 계좌(목록에서 그 계좌의 '이체'로 열었을 때) */
  defaultToId?: string;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
  /** 이체가 아니라 목표에 저축한(꺼낸) 돈이라고 했다 */
  onGoal: (move: GoalMove) => void;
}

interface AccountSelectProps {
  id: string;
  label: string;
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
  /** 옮긴 뒤 달라질 금액(보내면 음수). 0이면 지금 잔액만 */
  delta: number;
  /** 이체 시각. 오늘이면 null(지금) */
  at: Date | null;
}

/** 칸에는 이름만, 잔액은 아래 줄에. 한 칸에 같이 넣으면 좁은 화면에서 ₩1,450,000이 '₩1,450,0'으로 잘려 다른 금액으로 읽힌다 */
function AccountSelect({ id, label, accounts, value, onChange, delta, at }: AccountSelectProps) {
  const account = accounts.find((a) => a.id === value);
  // 이체 날짜 뒤에 잔액을 확인한 계좌는 이미 반영된 금액이라 바뀌지 않는다
  const reflected = !!account?.confirmedAt && at !== null && new Date(account.confirmedAt) >= at;
  const after = account ? account.balance + (reflected ? 0 : delta) : 0;
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      <SelectBox
        id={id}
        describedBy={`${id}-balance`}
        value={value}
        onChange={onChange}
        options={accounts.map((a) => ({ value: a.id, label: `${a.name}${a.isLiving ? ' (생활)' : ''}` }))}
      />
      {account && (
        <p id={`${id}-balance`} className="mt-1.5 flex flex-wrap justify-end gap-x-1.5 text-xs text-text-muted tabular-nums">
          <span className="whitespace-nowrap">잔액 {formatCurrency(account.balance)}</span>
          {delta !== 0 && (reflected ? (
            <span className="[overflow-wrap:anywhere]">· 그 뒤에 확인한 잔액이라 그대로입니다</span>
          ) : (
            <span className={`whitespace-nowrap font-medium ${after < 0 ? 'text-accent-coral' : 'text-text-secondary'}`}>→ {formatCurrency(after)}</span>
          ))}
        </p>
      )}
    </div>
  );
}

/** 계좌 이체 — 수입·지출이 아니라 통계·예산에 잡히지 않는다 */
export default function TransferSheet({ accounts: current, defaultToId, onClose, onSaved, onGoal }: Props) {
  // 연 때의 잔액. 저장하고 새 잔액이 오면 미리보기가 옮긴 금액을 한 번 더 뺐다
  const [accounts] = useState(current);
  const living = accounts.find((a) => a.isLiving);
  const initialTo = defaultToId ?? accounts.find((a) => !a.isLiving)?.id ?? '';
  const initialFrom = (living && living.id !== initialTo ? living.id : accounts.find((a) => a.id !== initialTo)?.id) ?? '';
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(kstDateInputValue(0));
  const [note, setNote] = useState('');
  const recentDays = useRecentDays();
  const { isSaving, error, setError, save: runSave } = useSave(onClose);
  const [fieldErrors, setFieldErrors] = useState<{ amount?: string; date?: string }>({});

  const save = async () => {
    if (!fromId || !toId) return setError('계좌를 골라주세요');
    if (fromId === toId) return setError('서로 다른 계좌를 골라주세요');
    const errors = { amount: Number(amount) > 0 ? undefined : '금액을 입력해주세요', date: date ? undefined : DATE_REQUIRED };
    setFieldErrors(errors);
    if (errors.amount || errors.date) return;
    await runSave(async () => {
      await unwrap(await postOnce('/api/accounts/transfers', {
        fromAccountId: fromId,
        toAccountId: toId,
        amount: Number(amount),
        date: isToday ? undefined : date,
        note: note.trim() || null,
      }));
      await onSaved();
    }, '이체를 기록하지 못했습니다');
  };

  const swap = () => {
    setFromId(toId);
    setToId(fromId);
  };
  // 반대쪽과 같은 계좌를 고르면 두 칸을 맞바꾼다 — 저장할 때 막히지 않게
  const pickFrom = (id: string) => (id === toId ? swap() : setFromId(id));
  const pickTo = (id: string) => (id === fromId ? swap() : setToId(id));
  const moved = fromId === toId ? 0 : Number(amount) || 0;
  // 생활비와 목표가 걸린 적금 사이를 오가는 돈은 보통 저축이다. 이체로 적으면 목표와 저축률이 그대로라 따로 알린다
  const [from, to] = [fromId, toId].map((id) => accounts.find((a) => a.id === id));
  const linkedGoals = (from?.isLiving ? to?.linkedGoals : to?.isLiving ? from?.linkedGoals : null) ?? [];
  const isToday = date === recentDays[0].value;
  // 오늘이면 지금 시각(맞추기 기준점보다 뒤로), 다른 날이면 서버가 적을 시각
  const movedAt = isToday ? null : dateFromInput(date);

  return (
    <Sheet
      error={error}
      title="계좌 이체"
      sub="수입·지출로 치지 않아 통계와 예산은 그대로입니다"
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={isSaving} className={SECONDARY_BTN}>
            취소
          </button>
          <button type="button" onClick={save} disabled={isSaving} className={PRIMARY_BTN}>
            {isSaving ? '저장 중…' : '이체 기록'}
          </button>
        </>
      }
    >
      <AccountSelect id="transfer-from" label="보내는 계좌" accounts={accounts} value={fromId} onChange={pickFrom} delta={-moved} at={movedAt} />

      <div className="my-1 flex justify-center">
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
        <AccountSelect id="transfer-to" label="받는 계좌" accounts={accounts} value={toId} onChange={pickTo} delta={moved} at={movedAt} />
        {linkedGoals.length > 0 && (
          <div className="mt-2">
            <p className="text-xs leading-5 text-text-secondary">
              목표{from?.isLiving ? '에 모으는' : '에서 꺼내는'} 돈이면 이체 대신 저축으로 적어주세요
            </p>
            {linkedGoals.map((goal) => (
              <QuietButton key={goal.id} onClick={() => onGoal({ goalId: goal.id, withdraw: !from?.isLiving, amount, date })} className="mt-2 w-full max-sm:whitespace-normal">
                {from?.isLiving ? `'${goal.name}'에 저축하기` : `'${goal.name}'에서 꺼내기`}
              </QuietButton>
            ))}
          </div>
        )}
      </div>

      <div className="mb-5">
        <label htmlFor="transfer-amount" className={LABEL}>금액</label>
        <CurrencyInput
          id="transfer-amount"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setFieldErrors((prev) => ({ ...prev, amount: undefined }));
          }}
          hasError={!!fieldErrors.amount}
        />
        {fieldErrors.amount && <FieldError>{fieldErrors.amount}</FieldError>}
      </div>

      <div className="mb-5">
        <DateField
          id="transfer-date"
          label="날짜"
          value={date}
          max={recentDays[0].value}
          onChange={(value) => {
            setDate(value);
            setFieldErrors((prev) => ({ ...prev, date: undefined }));
          }}
          error={fieldErrors.date}
          shortcuts={recentDays}
        />
      </div>

      <div>
        <label htmlFor="transfer-note" className={LABEL}>메모 <span className="font-normal text-text-muted">(선택)</span></label>
        <input
          id="transfer-note"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={100}
          placeholder="예: 비상금 옮기기"
          className={INPUT}
        />
      </div>

    </Sheet>
  );
}
