'use client';

import { useState } from 'react';
import { SAVINGS_GOAL } from '@/lib/constants';
import { CurrencyInput, IconPicker, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet, YearMonthSelect } from '@/components/common';
import { GOAL_ICONS } from './constants';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

interface AddSavingsGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (goal: {
    name: string;
    icon: string;
    targetAmount: number;
    currentAmount: number;
    startYear: number;
    startMonth: number;
    targetYear: number;
    targetMonth: number;
  }) => Promise<boolean>;
}

export default function AddSavingsGoalModal({ isOpen, onClose, onSave }: AddSavingsGoalModalProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('home');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [startYear, setStartYear] = useState(currentYear);
  const [startMonth, setStartMonth] = useState(currentMonth);
  const [targetYear, setTargetYear] = useState(currentYear + 1);
  const [targetMonth, setTargetMonth] = useState(12);
  const [isSaving, setIsSaving] = useState(false);

  const [nameError, setNameError] = useState('');
  const [targetAmountError, setTargetAmountError] = useState('');

  // 시작 날짜: 30년 전 ~ 이번 달
  const startYears = Array.from({ length: 31 }, (_, i) => currentYear - 30 + i);
  // 목표 날짜: 올해 ~ YEARS_RANGE년 후
  const years = Array.from({ length: SAVINGS_GOAL.YEARS_RANGE }, (_, i) => currentYear + i);

  // 시작 월 필터: 시작 연도가 현재 연도면 현재 월까지만
  const filteredStartMonths = startYear === currentYear
    ? MONTHS.filter((m) => m <= currentMonth)
    : MONTHS;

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
        startYear,
        startMonth,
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
    setStartYear(currentYear);
    setStartMonth(currentMonth);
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
            {isSaving ? '저장 중...' : '추가'}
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
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) setNameError('');
          }}
          placeholder="예: 내 집 마련, 여행 자금"
          className={nameError ? INPUT_ERROR : INPUT}
          autoFocus
        />
        {nameError && <p className="text-xs text-accent-coral mt-1.5">{nameError}</p>}
      </div>

      {/* 아이콘 선택 */}
      <div className="mb-5">
        <p id="add-savings-goal-modal-group-1" className={LABEL}>
          아이콘
        </p>
        <IconPicker labelledBy="add-savings-goal-modal-group-1" options={GOAL_ICONS} value={selectedIcon} onChange={setSelectedIcon} />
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
        {targetAmountError && <p className="text-xs text-accent-coral mt-1.5">{targetAmountError}</p>}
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
        <YearMonthSelect
          label="시작 날짜"
          years={startYears}
          months={filteredStartMonths}
          year={startYear}
          month={startMonth}
          onYear={(year) => {
            setStartYear(year);
            // 올해를 고르면 아직 오지 않은 달은 이번 달로
            if (year === currentYear && startMonth > currentMonth) setStartMonth(currentMonth);
          }}
          onMonth={setStartMonth}
        />
      </div>

      <YearMonthSelect
        label="목표 날짜"
        years={years}
        months={MONTHS}
        year={targetYear}
        month={targetMonth}
        onYear={setTargetYear}
        onMonth={setTargetMonth}
      />
    </Sheet>
  );
}
