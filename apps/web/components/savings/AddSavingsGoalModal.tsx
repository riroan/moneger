'use client';

import { useState } from 'react';
import { CurrencyInput, IconPicker, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet, FieldError } from '@/components/common';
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
  const [isSaving, setIsSaving] = useState(false);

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
          className={nameError ? INPUT_ERROR : INPUT}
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
