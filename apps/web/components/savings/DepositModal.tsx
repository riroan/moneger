'use client';

import { useState, useEffect } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, DateField, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet, FieldError } from '@/components/common';
import QuickAmounts from '@/components/forms/QuickAmounts';
import { kstDateInputValue } from '@/hooks/useTransactionForm';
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

  useEffect(() => {
    if (isOpen) {
      setAmount('');
      setDate(kstDateInputValue());
      setAmountError('');
    }
  }, [isOpen]);

  const handleDeposit = async () => {
    if (!goal) return;

    const depositAmount = parseInt(amount || '0', 10);
    if (depositAmount <= 0) {
      setAmountError('저축 금액을 입력해주세요');
      return;
    }

    setIsDepositing(true);
    try {
      if (await onDeposit(goal.id, depositAmount, date && date !== kstDateInputValue() ? date : undefined)) onClose();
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
          {remainingAmount > 0 && (
            <button
              type="button"
              onClick={() => {
                setAmount(remainingAmount.toString());
                setAmountError('');
              }}
              className="mt-2 w-full min-h-11 cursor-pointer rounded-lg bg-accent-blue/15 px-3 text-sm font-medium tabular-nums text-accent-blue transition-colors hover:bg-accent-blue/25"
            >
              남은 {formatCurrency(remainingAmount)} 모두 채우기
            </button>
          )}
      </div>

      {/* 넣기 전에는 지금, 금액을 적으면 넣은 뒤의 모습 — 상자 대신 막대 하나 */}
      <div aria-live="polite">
        <div className="h-2 overflow-hidden rounded-full bg-bg-secondary" aria-hidden="true">
          <div className="h-full rounded-full bg-accent-blue transition-[width] duration-300" style={{ width: `${Math.min(newProgress, 100)}%` }} />
        </div>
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
          onChange={setDate}
          shortcuts={[
            { label: '오늘', value: kstDateInputValue(0) },
            { label: '어제', value: kstDateInputValue(-1) },
          ]}
        />
      </div>
    </Sheet>
  );
}
