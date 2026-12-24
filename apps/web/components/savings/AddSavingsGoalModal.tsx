'use client';

import { useState } from 'react';
import { CurrencyInput, SelectBox, IconPicker, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet, FieldError } from '@/components/common';
import { useApi } from '@/lib/client/api';
import { usePlan } from '@/hooks';
import { useAuthStore } from '@/stores';
import type { Account } from '@/components/accounts/types';
import { GOAL_ICONS } from './constants';
import GoalDateField from './GoalDateField';

interface AddSavingsGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (goal: {
    name: string;
    icon: string;
    targetAmount: number;
    currentAmount: number;
    targetYear: number;
    targetMonth: number;
    accountId: string | null;
  }) => Promise<boolean>;
}

export default function AddSavingsGoalModal({ isOpen, onClose, onSave }: AddSavingsGoalModalProps) {
  const currentYear = new Date().getFullYear();

  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('home');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetYear, setTargetYear] = useState(currentYear + 1);
  const [targetMonth, setTargetMonth] = useState(12);
  const [accountId, setAccountId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 계좌를 등록해 두었을 때만 묻는다. 요금제에 계좌가 없거나 못 받으면 이 칸 없이 그대로 만든다
  const { features } = usePlan(useAuthStore((state) => state.userId));
  const { data: accountData } = useApi<{ accounts: Account[] }>(isOpen && features.includes('ASSETS') ? '/api/accounts' : null);
  const accounts = (accountData?.accounts ?? []).filter((account) => !account.isLiving);

  const pickAccount = (id: string) => {
    setAccountId(id);
    // 그 계좌를 통째로 이 목표로 쓰는 경우가 많다. 다른 목표와 나눠 쓰거나 이미 적었으면 그대로 둔다
    const account = accounts.find((item) => item.id === id);
    if (account && !currentAmount && account.linkedGoals.length === 0 && account.balance > 0) setCurrentAmount(String(account.balance));
  };

  const [nameError, setNameError] = useState('');
  const [targetAmountError, setTargetAmountError] = useState('');

  const handleSave = async () => {
    let hasError = false;

    if (!name.trim()) {
      setNameError('목표 이름을 입력해주세요');
      hasError = true;
    } else {
      setNameError('');
    }

    const targetNum = parseInt(targetAmount || '0', 10);
    if (targetNum <= 0) {
      setTargetAmountError('목표 금액을 입력해주세요');
      hasError = true;
    } else {
      setTargetAmountError('');
    }

    if (hasError) return;

    setIsSaving(true);
    try {
      const saved = await onSave({
        name: name.trim(),
        icon: selectedIcon,
        targetAmount: targetNum,
        currentAmount: parseInt(currentAmount || '0', 10),
        targetYear,
        targetMonth,
        accountId: accountId || null,
      });
      if (!saved) return; // 실패하면 입력을 남겨 둔다
      resetForm();
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setName('');
    setSelectedIcon('home');
    setTargetAmount('');
    setCurrentAmount('');
    setTargetYear(currentYear + 1);
    setTargetMonth(12);
    setAccountId('');
    setNameError('');
    setTargetAmountError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Sheet
      title="저축 목표 추가"
      onClose={handleClose}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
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
            {saveLabel(isSaving, true)}
          </button>
        </>
      }
    >
      {/* 목표 이름 */}
      <div className="mb-5">
        <label htmlFor="add-savings-goal-modal-1" className={LABEL}>
          목표 이름
        </label>
        <input id="add-savings-goal-modal-1"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) setNameError('');
          }}
          placeholder="예: 내 집 마련, 여행 자금"
          aria-invalid={!!nameError}
          className={INPUT}
          autoFocus
        />
        {nameError && <FieldError>{nameError}</FieldError>}
      </div>

      {/* 목표 금액 */}
      <div className="mb-5">
        <label htmlFor="add-savings-goal-modal-2" className={LABEL}>
          목표 금액
        </label>
        <CurrencyInput id="add-savings-goal-modal-2"
          value={targetAmount}
          onChange={(value) => {
            setTargetAmount(value);
            if (value && parseInt(value, 10) > 0) setTargetAmountError('');
          }}
          hasError={!!targetAmountError}
        />
        {targetAmountError && <FieldError>{targetAmountError}</FieldError>}
      </div>

      {/* 이 돈이 있는 계좌. 따로 등록한 적금과 목표를 이어 두지 않으면 같은 돈이 자산에 두 번 잡힌다 */}
      {accounts.length > 0 && (
        <div className="mb-5">
          <label htmlFor="add-savings-goal-modal-account" className={LABEL}>
            돈이 있는 계좌 <span className="font-normal text-text-muted">(선택)</span>
          </label>
          <SelectBox
            id="add-savings-goal-modal-account"
            value={accountId}
            options={[{ value: '', label: '고르지 않음' }, ...accounts.map((account) => ({ value: account.id, label: account.name }))]}
            onChange={pickAccount}
          />
          <p className="mt-1.5 text-xs text-text-muted">등록한 계좌에 모으고 있다면 골라주세요. 자산에 한 번만 셉니다</p>
        </div>
      )}

      {/* 현재 저축액 */}
      <div className="mb-5">
        <label htmlFor="add-savings-goal-modal-3" className={LABEL}>
          현재 저축액 <span className="font-normal text-text-muted">(선택)</span>
        </label>
        <CurrencyInput id="add-savings-goal-modal-3"
          value={currentAmount}
          onChange={setCurrentAmount}
        />
      </div>

      <div className="mb-5">
        <GoalDateField
          year={targetYear}
          month={targetMonth}
          onChange={(year, month) => {
            setTargetYear(year);
            setTargetMonth(month);
          }}
          targetAmount={parseInt(targetAmount || '0', 10)}
          currentAmount={parseInt(currentAmount || '0', 10)}
        />
      </div>

      {/* 아이콘 선택 */}
      <div>
        <p id="add-savings-goal-modal-group-1" className={LABEL}>
          아이콘
        </p>
        <IconPicker labelledBy="add-savings-goal-modal-group-1" options={GOAL_ICONS} value={selectedIcon} onChange={setSelectedIcon} />
      </div>
    </Sheet>
  );
}
