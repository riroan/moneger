'use client';

import { useState, useEffect } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, DateField, LABEL, Meter, PRIMARY_BTN, QuietButton, SECONDARY_BTN, Sheet, FieldError } from '@/components/common';
import QuickAmounts from '@/components/forms/QuickAmounts';
import { DATE_REQUIRED, kstDateInputValue } from '@/hooks/useTransactionForm';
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
  isOpen: boolean;
  goal: SavingsGoal | null;
  onClose: () => void;
  /** date: 오늘이 아닐 때만 YYYY-MM-DD */
  onDeposit: (goalId: string, amount: number, date?: string) => Promise<boolean>;
}

const QUICK_AMOUNTS = [10000, 50000, 100000, 500000];

export default function DepositModal({ isOpen, goal, onClose, onDeposit }: DepositModalProps) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => kstDateInputValue());
  const [isDepositing, setIsDepositing] = useState(false);
  const [amountError, setAmountError] = useState('');
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setAmount('');
      setDate(kstDateInputValue());
      setAmountError('');
      setDateError('');
    }
  }, [isOpen]);

  const handleDeposit = async () => {
    if (!goal) return;

    const depositAmount = parseInt(amount || '0', 10);
    if (depositAmount <= 0) setAmountError('저축 금액을 입력해주세요');
    if (!date) setDateError(DATE_REQUIRED);
    if (depositAmount <= 0 || !date) return;

    setIsDepositing(true);
    try {
      if (await onDeposit(goal.id, depositAmount, date !== kstDateInputValue() ? date : undefined)) onClose();
    } finally {
      setIsDepositing(false);
    }
  };

  const handleQuickAmount = (quickAmount: number) => {
    const current = parseInt(amount || '0', 10);
    setAmount((current + quickAmount).toString());
    setAmountError('');
  };

  if (!isOpen || !goal) return null;

  const remainingAmount = goal.targetAmount - goal.currentAmount;
  const adding = parseInt(amount || '0', 10);
  const newAmount = goal.currentAmount + adding;
  const newProgress = filledPercent(newAmount, goal.targetAmount);
  const { monthlyRequired } = goal;
  // 목록에 적힌 금액을 외워 다시 치지 않게 한다
  const fills = [
    { value: monthlyRequired, label: `이번 달 필요한 ${formatCurrency(monthlyRequired)} 채우기`, isShown: monthlyRequired > 0 && monthlyRequired < remainingAmount },
    { value: remainingAmount, label: `남은 ${formatCurrency(remainingAmount)} 모두 채우기`, isShown: remainingAmount > 0 },
  ].filter((fill) => fill.isShown);

  return (
    <Sheet
      title="저축하기"
      sub={goal.name}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className={SECONDARY_BTN}
            disabled={isDepositing}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleDeposit}
            disabled={isDepositing}
            className={PRIMARY_BTN}
          >
            {isDepositing ? '저축 중…' : '저축하기'}
          </button>
        </>
      }
    >
      {/* 저축 금액 입력 */}
      <div className="mb-4">
        <label htmlFor="deposit-modal-1" className={LABEL}>
          저축 금액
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

      {/* 넣기 전에는 지금, 금액을 적으면 넣은 뒤의 모습 — 상자 대신 막대 하나 */}
      <div aria-live="polite">
        <Meter value={newProgress} />
        <p className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm tabular-nums text-text-muted">
          <span className="whitespace-nowrap">
            {adding > 0 ? '넣은 뒤 ' : '지금 '}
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
          shortcuts={[
            { label: '오늘', value: kstDateInputValue(0) },
            { label: '어제', value: kstDateInputValue(-1) },
          ]}
        />
      </div>
    </Sheet>
  );
}
