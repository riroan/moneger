'use client';

import { useState, useEffect } from 'react';
import { SAVINGS_GOAL } from '@/lib/constants';
import { CurrencyInput, IconPicker, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet, YearMonthSelect } from '@/components/common';
import { GOAL_ICONS } from './constants';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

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

interface BrokerageAccountOption {
  id: string;
  displayName: string;
  broker: string;
  savingsGoalId: string | null;
}

interface EditSavingsGoalModalProps {
  isOpen: boolean;
  goal: SavingsGoal | null;
  userId: string;
  onClose: () => void;
  onSave: (goal: {
    id: string;
    name: string;
    icon: string;
    targetAmount: number;
    targetYear: number;
    targetMonth: number;
    brokerageAccountIds: string[];
  }) => Promise<boolean>;
}

function parseTargetDate(targetDate: string): { year: number; month: number } {
  const match = targetDate.match(/(\d{4})년\s*(\d{1,2})월/);
  if (match) {
    return { year: parseInt(match[1], 10), month: parseInt(match[2], 10) };
  }
  return { year: new Date().getFullYear() + 1, month: 12 };
}

export default function EditSavingsGoalModal({ isOpen, goal, userId, onClose, onSave }: EditSavingsGoalModalProps) {
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('home');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetYear, setTargetYear] = useState(new Date().getFullYear() + 1);
  const [targetMonth, setTargetMonth] = useState(12);
  const [isSaving, setIsSaving] = useState(false);
  // 증권 계좌 연결(1목표 ↔ N계좌). 전체 계좌 목록 + 이 목표에 연결할 계좌 선택.
  const [brokerageAccounts, setBrokerageAccounts] = useState<BrokerageAccountOption[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  const [nameError, setNameError] = useState('');
  const [targetAmountError, setTargetAmountError] = useState('');

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: SAVINGS_GOAL.YEARS_RANGE }, (_, i) => currentYear + i);

  useEffect(() => {
    if (goal && isOpen) {
      setName(goal.name);
      // 목록에 없는 옛 아이콘은 화면에 저금통으로 보인다 — 고르기에서도 같은 것을 고른 상태로
      setSelectedIcon(GOAL_ICONS.some((item) => item.id === goal.icon) ? goal.icon : 'savings');
      setTargetAmount(goal.targetAmount.toString());
      setCurrentAmount(goal.currentAmount.toString());
      const { year, month } = parseTargetDate(goal.targetDate);
      setTargetYear(year);
      setTargetMonth(month);
      setNameError('');
      setTargetAmountError('');
    }
  }, [goal, isOpen]);

  // 증권 계좌 목록 로드 (/api/brokerage/overview 재사용). 이 목표에 이미 연결된 계좌를 선택 상태로 초기화.
  useEffect(() => {
    if (!goal || !isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/brokerage/overview`);
        if (!response.ok) return;
        const data = await response.json();
        const list: BrokerageAccountOption[] = (data.data?.connections ?? []).flatMap(
          (connection: {
            broker: string;
            accounts?: Array<{
              id: string;
              displayName: string;
              nickname: string | null;
              savingsGoalId: string | null;
            }>;
          }) =>
            (connection.accounts ?? []).map((account) => ({
              id: account.id,
              // 별명이 있으면 별명으로. 계좌번호만 보이면 어느 계좌인지 고르기 어렵다.
              displayName: account.nickname?.trim() || account.displayName,
              broker: connection.broker,
              savingsGoalId: account.savingsGoalId,
            }))
        );
        if (cancelled) return;
        setBrokerageAccounts(list);
        setSelectedAccountIds(list.filter((account) => account.savingsGoalId === goal.id).map((account) => account.id));
      } catch {
        // 연결 UI는 보조 — 실패해도 목표 수정은 가능.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [goal, isOpen, userId]);

  const toggleAccount = (accountId: string) => {
    setSelectedAccountIds((prev) =>
      prev.includes(accountId) ? prev.filter((id) => id !== accountId) : [...prev, accountId]
    );
  };

  const handleSave = async () => {
    if (!goal) return;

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
        id: goal.id,
        name: name.trim(),
        icon: selectedIcon,
        targetAmount: targetNum,
        targetYear,
        targetMonth,
        brokerageAccountIds: selectedAccountIds,
      });
      if (!saved) return; // 실패하면 입력을 남겨 둔다
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !goal) return null;

  return (
    <Sheet
      title="저축 목표 수정"
      onClose={onClose}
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
            {isSaving ? '저장 중...' : '저장'}
          </button>
        </>
      }
    >
      {/* 목표 이름 */}
      <div className="mb-5">
        <label htmlFor="edit-savings-goal-modal-1" className={LABEL}>
          목표 이름
        </label>
        <input id="edit-savings-goal-modal-1"
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) setNameError('');
          }}
          placeholder="예: 내 집 마련, 여행 자금"
          className={nameError ? INPUT_ERROR : INPUT}
        />
        {nameError && <p className="text-xs text-accent-coral mt-1.5">{nameError}</p>}
      </div>

      {/* 아이콘 선택 */}
      <div className="mb-5">
        <p id="edit-savings-goal-modal-group-1" className={LABEL}>
          아이콘
        </p>
        <IconPicker labelledBy="edit-savings-goal-modal-group-1" options={GOAL_ICONS} value={selectedIcon} onChange={setSelectedIcon} />
      </div>

      {/* 목표 금액 */}
      <div className="mb-5">
        <label htmlFor="edit-savings-goal-modal-2" className={LABEL}>
          목표 금액
        </label>
        <CurrencyInput id="edit-savings-goal-modal-2"
          value={targetAmount}
          onChange={(value) => {
            setTargetAmount(value);
            if (value && parseInt(value, 10) > 0) setTargetAmountError('');
          }}
          hasError={!!targetAmountError}
        />
        {targetAmountError && <p className="text-xs text-accent-coral mt-1.5">{targetAmountError}</p>}
      </div>

      {/* 현재 저축액 (읽기 전용) */}
      <div className="mb-5">
        <label htmlFor="edit-savings-goal-modal-3" className={LABEL}>
          현재 저축액
        </label>
        <CurrencyInput id="edit-savings-goal-modal-3"
          value={currentAmount}
          onChange={() => {}}
          disabled
          className="bg-bg-secondary/50 text-text-muted"
        />
        <p className="text-xs text-text-muted mt-1.5">
          저축액은 &apos;저축하기&apos; 버튼으로만 변경할 수 있습니다
        </p>
      </div>

      {/* 증권 계좌 연결 (원금 vs 평가액) */}
      <div className="mb-5">
        <p id="edit-savings-goal-modal-group-2" className={LABEL}>
          증권 계좌 연결
        </p>
        {brokerageAccounts.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--border)] bg-bg-secondary p-4 text-sm text-text-muted">
            연결된 증권 계좌가 없습니다.
            <a href="/investments" className="text-accent-blue hover:underline ml-1">
              증권 연결 설정으로 →
            </a>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {brokerageAccounts.map((account) => {
                const isSelected = selectedAccountIds.includes(account.id);
                const takenByOther =
                  account.savingsGoalId != null && account.savingsGoalId !== goal.id && !isSelected;
                return (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => toggleAccount(account.id)}
                    className={`min-h-[44px] flex flex-col items-start justify-center rounded-[12px] px-3 py-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-blue/20 text-accent-blue'
                        : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                    }`}
                  >
                    <span className="text-sm font-medium [overflow-wrap:anywhere] w-full">{account.displayName}</span>
                    <span className="text-xs text-text-muted [overflow-wrap:anywhere] w-full">
                      {account.broker}
                      {takenByOther ? ' · 다른 목표 연결됨' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-text-muted mt-2">
              연결하면 이 목표의 원금이 자산 합계에서 중복 계산되지 않고, 평가액·손익이 함께 표시됩니다.
            </p>
          </>
        )}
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
