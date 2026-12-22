'use client';

import { useState, useEffect } from 'react';
import { formatNumber } from '@/utils/formatters';
import { CurrencyInput } from '@/components/common';
import { useEscapeKey, useBottomSheet } from '@/hooks';
import { getGoalIcon } from './constants';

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
  onDeposit: (goalId: string, amount: number) => Promise<boolean>;
}

const QUICK_AMOUNTS = [10000, 50000, 100000, 500000];

export default function DepositModal({ isOpen, goal, onClose, onDeposit }: DepositModalProps) {
  const [amount, setAmount] = useState('');
  const [isDepositing, setIsDepositing] = useState(false);
  const [amountError, setAmountError] = useState('');

  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setAmount('');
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
      if (await onDeposit(goal.id, depositAmount)) onClose();
    } finally {
      setIsDepositing(false);
    }
  };

  const handleQuickAmount = (quickAmount: number) => {
    const current = parseInt(amount || '0', 10);
    setAmount((current + quickAmount).toString());
    setAmountError('');
  };

  const sheetRef = useBottomSheet(onClose, { open: isOpen });

  if (!isOpen || !goal) return null;

  const IconComponent = getGoalIcon(goal.icon);
  const remainingAmount = goal.targetAmount - goal.currentAmount;
  const newAmount = goal.currentAmount + (parseInt(amount || '0', 10));
  const newProgress = goal.targetAmount > 0 ? Math.round((newAmount / goal.targetAmount) * 100) : 0;

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center z-[200] animate-[fadeIn_0.2s_ease-out]"
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6 max-sm:sticky max-sm:-top-5 max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:py-2 max-sm:bg-bg-card">
          <h2 className="text-xl sm:text-2xl font-bold text-text-primary">
            저축하기
          </h2>
          <button aria-label="닫기"
            type="button"
            onClick={onClose}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* 목표 정보 */}
        <div
          className="bg-bg-secondary rounded-[14px] flex items-center gap-4 p-4 mb-5"
        >
          <div
            className="w-12 h-12 rounded-[12px] flex items-center justify-center text-xl bg-amber-400/15 text-amber-400"
          >
            <IconComponent />
          </div>
          <div className="flex-1">
            <p className="text-base font-semibold">{goal.name}</p>
            <p className="text-xs text-text-muted">
              현재 <span className="mr-px">₩</span>{formatNumber(goal.currentAmount)} / 목표 <span className="mr-px">₩</span>{formatNumber(goal.targetAmount)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold text-accent-mint">{goal.progressPercent}%</p>
          </div>
        </div>

        {/* 남은 금액 */}
        <div
          className="bg-accent-mint/10 rounded-[12px] text-center p-3 mb-5"
        >
          <p className="text-xs text-text-muted mb-1">목표까지 남은 금액</p>
          <p className="text-lg font-bold text-accent-mint">
            <span className="mr-px">₩</span>{formatNumber(Math.max(remainingAmount, 0))}
          </p>
        </div>

        {/* 저축 금액 입력 */}
        <div className="mb-4">
          <label htmlFor="deposit-modal-1" className="block text-sm font-medium text-text-secondary mb-2">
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
          {amountError && <p className="text-xs text-accent-coral mt-1.5">{amountError}</p>}
        </div>

        {/* 빠른 금액 버튼 */}
        <div className="mb-5">
          <div className="flex flex-wrap gap-2">
            {QUICK_AMOUNTS.map((quickAmount) => (
              <button
                key={quickAmount}
                type="button"
                onClick={() => handleQuickAmount(quickAmount)}
                className="bg-bg-secondary text-text-secondary rounded-[8px] text-xs hover:bg-bg-card-hover transition-colors cursor-pointer min-h-11 py-2 px-3"
              >
                +{formatNumber(quickAmount)}
              </button>
            ))}
            {remainingAmount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAmount(remainingAmount.toString());
                  setAmountError('');
                }}
                className="bg-accent-mint/20 text-accent-mint rounded-[8px] text-xs hover:bg-accent-mint/30 transition-colors cursor-pointer min-h-11 py-2 px-3"
              >
                전액 ({formatNumber(remainingAmount)})
              </button>
            )}
          </div>
        </div>

        {/* 저축 후 예상 */}
        {parseInt(amount || '0', 10) > 0 && (
          <div
            className="bg-bg-secondary rounded-[12px] p-3 mb-5"
          >
            <p className="text-xs text-text-muted mb-2">저축 후 예상</p>
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                <span className="mr-px">₩</span>{formatNumber(newAmount)}
              </p>
              <p className="text-sm font-semibold text-accent-mint">{Math.min(newProgress, 100)}%</p>
            </div>
            <div className="w-full h-2 bg-bg-card rounded-full overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent-mint to-accent-blue transition-all duration-300"
                style={{ width: `${Math.min(newProgress, 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* 버튼 */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
            disabled={isDepositing}
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleDeposit}
            disabled={isDepositing || !amount || parseInt(amount, 10) <= 0}
            className="flex-1 bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            {isDepositing ? '저축 중...' : '저축하기'}
          </button>
        </div>
      </div>
    </div>
  );
}
