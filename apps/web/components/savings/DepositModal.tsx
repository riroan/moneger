'use client';

import { useState } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, DateField, LABEL, Meter, PRIMARY_BTN, QuietButton, SECONDARY_BTN, Sheet, FieldError } from '@/components/common';
import QuickAmounts from '@/components/forms/QuickAmounts';
import { DATE_REQUIRED, kstDateInputValue } from '@/hooks/useTransactionForm';
import { useRecentDays } from '@/hooks/useRecentDays';
import { useSave } from '@/hooks/useSave';
import { filledPercent } from '@/lib/utils/percent';

interface SavingsGoal {
  id: string;
  name: string;
  icon: string;
  targetDate: string;
  currentAmount: number;
  targetAmount: number;
  progressPercent: number;
  monthlyRequired: number;
}

interface DepositModalProps {
  goal: SavingsGoal;
  /** 넣는 대신 모은 돈을 꺼낸다 */
  withdraw?: boolean;
  /** 다른 화면에서 이미 적은 금액 */
  initialAmount?: string;
  initialDate?: string;
  onClose: () => void;
  /** date: 오늘이 아닐 때만 YYYY-MM-DD */
  onSave: (amount: number, date?: string) => Promise<void>;
}

const QUICK_AMOUNTS = [10000, 50000, 100000, 500000];

export default function DepositModal({ goal: current, withdraw = false, initialAmount = '', initialDate, onClose, onSave }: DepositModalProps) {
  // 연 때의 목표. 저장하고 새 금액이 오면 '넣은 뒤'가 한 번 더 더해졌다
  const [goal] = useState(current);
  const verb = withdraw ? '꺼내기' : '저축하기';
  const [amount, setAmount] = useState(initialAmount);
  const recentDays = useRecentDays();
  const [date, setDate] = useState(() => initialDate || kstDateInputValue());
  const { isSaving, error, save: runSave } = useSave(onClose);
  const [amountError, setAmountError] = useState('');
  const [dateError, setDateError] = useState('');

  const moving = parseInt(amount || '0', 10);

  const handleSave = async () => {
    const isTooMuch = withdraw && moving > goal.currentAmount;
    if (moving <= 0) setAmountError(withdraw ? '꺼낼 금액을 입력해주세요' : '저축 금액을 입력해주세요');
    else if (isTooMuch) setAmountError(`모은 돈은 ${formatCurrency(goal.currentAmount)}입니다. 이자까지 받았으면 이자는 수입으로 적어주세요`);
    if (!date) setDateError(DATE_REQUIRED);
    if (moving <= 0 || isTooMuch || !date) return;

    await runSave(() => onSave(moving, date !== kstDateInputValue() ? date : undefined), withdraw ? '꺼낸 돈을 기록하지 못했습니다' : '저축을 기록하지 못했습니다');
  };

  const handleQuickAmount = (quickAmount: number) => {
    setAmount((moving + quickAmount).toString());
    setAmountError('');
  };

  const remainingAmount = goal.targetAmount - goal.currentAmount;
  const newAmount = Math.max(0, goal.currentAmount + (withdraw ? -moving : moving));
  const newProgress = filledPercent(newAmount, goal.targetAmount);
  const { monthlyRequired } = goal;
  // 목록에 적힌 금액을 외워 다시 치지 않게 한다
  const fills = withdraw ? [{ value: goal.currentAmount, label: `모은 ${formatCurrency(goal.currentAmount)} 모두 꺼내기` }] : [
    { value: monthlyRequired, label: `이번 달 필요한 ${formatCurrency(monthlyRequired)} 채우기`, isShown: monthlyRequired > 0 && monthlyRequired < remainingAmount },
    { value: remainingAmount, label: `남은 ${formatCurrency(remainingAmount)} 모두 채우기`, isShown: remainingAmount > 0 },
  ].filter((fill) => fill.isShown);

  return (
    <Sheet
      title={verb}
      sub={goal.name}
      onClose={onClose}
      error={error}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={SECONDARY_BTN}
            disabled={isSaving}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className={PRIMARY_BTN}
          >
            {isSaving ? (withdraw ? '저장 중…' : '저축 중…') : verb}
          </button>
        </>
      }
    >
      {/* 저축 금액 입력 */}
      <div className="mb-4">
        <label htmlFor="deposit-modal-1" className={LABEL}>
          {withdraw ? '꺼낼 금액' : '저축 금액'}
        </label>
        <CurrencyInput id="deposit-modal-1"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            if (value && parseInt(value, 10) > 0) setAmountError('');
          }}
          hasError={!!amountError}
        />
        {amountError && <FieldError>{amountError}</FieldError>}
        {withdraw && !amountError && (
          <p className="mt-2 text-xs leading-5 text-text-muted">꺼낸 돈은 잔액으로 돌아옵니다. 이미 쓴 돈이면 지출도 적어주세요.</p>
        )}
      </div>

      {/* 빠른 금액 버튼 */}
      <div className="mb-5">
        <QuickAmounts amounts={QUICK_AMOUNTS} onAdd={handleQuickAmount} />
        {fills.map((fill, i) => (
          <QuietButton
            key={fill.label}
            data-fill
            accent={i === 0}
            onClick={() => {
              setAmount(fill.value.toString());
              setAmountError('');
            }}
            className="mt-2 w-full tabular-nums max-sm:whitespace-normal"
          >
            {fill.label}
          </QuietButton>
        ))}
      </div>

      {/* 적기 전에는 지금, 금액을 적으면 넣은(꺼낸) 뒤의 모습 — 상자 대신 막대 하나 */}
      <div aria-live="polite">
        <Meter value={newProgress} />
        <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm tabular-nums text-text-muted">
          <span className="whitespace-nowrap">
            {moving > 0 ? (withdraw ? '꺼낸 뒤 ' : '넣은 뒤 ') : '지금 '}
            <b className="font-semibold text-text-primary">{formatCurrency(newAmount)}</b> · {newProgress}%
          </span>
          <span className="whitespace-nowrap">목표 {formatCurrency(goal.targetAmount)}</span>
        </p>
      </div>
      <div className="mt-5">
        <DateField
          id="deposit-modal-2"
          label="날짜"
          value={date}
          onChange={(value) => {
            setDate(value);
            setDateError('');
          }}
          error={dateError}
          shortcuts={recentDays}
          max={recentDays[0].value}
        />
      </div>
    </Sheet>
  );
}
