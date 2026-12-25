'use client';

import { useState, useEffect } from 'react';
import { formatCurrency } from '@moneger/shared';
import { CurrencyInput, IconPicker, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet, FieldError } from '@/components/common';
import { brokerName } from '@/lib/utils/broker-name';
import { GOAL_ICONS } from './constants';
import GoalAccountField from './GoalAccountField';
import GoalDateField from './GoalDateField';

interface SavingsGoal {
  id: string;
  name: string;
  icon: string;
  targetDate: string;
  currentAmount: number;
  /** 연결한 보관 계좌 */
  accountId?: string | null;
  /** 저축하기로 모은 합계. 나머지는 목표를 만들 때 있던 돈 */
  depositTotal: number;
  targetAmount: number;
  progressPercent: number;
  monthlyRequired: number;
  thisMonthSavings: number;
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
    /** 고쳤을 때만 */
    startAmount?: number;
    /** 바꿨을 때만. null이면 연결을 푼다 */
    accountId?: string | null;
    /** 계좌 목록을 받았을 때만 — 못 받은 채 저장하면 연결이 모두 풀린다 */
    brokerageAccountIds?: string[];
  }) => Promise<boolean>;
}

function parseTargetDate(targetDate: string): { year: number; month: number } {
  const match = targetDate.match(/(\d{4})년\s*(\d{1,2})월/);
  if (match) {
    return { year: parseInt(match[1], 10), month: parseInt(match[2], 10) };
  }
  return { year: new Date().getFullYear() + 1, month: 12 };
}

const startAmountOf = (goal: SavingsGoal) => Math.max(0, Math.round(goal.currentAmount - goal.depositTotal));

export default function EditSavingsGoalModal({ isOpen, goal, userId, onClose, onSave }: EditSavingsGoalModalProps) {
  const [name, setName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('home');
  const [targetAmount, setTargetAmount] = useState('');
  const [startAmount, setStartAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [targetYear, setTargetYear] = useState(new Date().getFullYear() + 1);
  const [targetMonth, setTargetMonth] = useState(12);
  const [isSaving, setIsSaving] = useState(false);
  // 증권 계좌 연결(1목표 ↔ N계좌). 전체 계좌 목록 + 이 목표에 연결할 계좌 선택.
  const [brokerageAccounts, setBrokerageAccounts] = useState<BrokerageAccountOption[] | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  const [nameError, setNameError] = useState('');
  const [targetAmountError, setTargetAmountError] = useState('');

  useEffect(() => {
    if (goal && isOpen) {
      setName(goal.name);
      // 목록에 없는 옛 아이콘은 화면에 저금통으로 보인다 — 고르기에서도 같은 것을 고른 상태로
      setSelectedIcon(GOAL_ICONS.some((item) => item.id === goal.icon) ? goal.icon : 'savings');
      setTargetAmount(goal.targetAmount.toString());
      setStartAmount(startAmountOf(goal).toString());
      setAccountId(goal.accountId ?? '');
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
    setBrokerageAccounts(null);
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
    const startNum = parseInt(startAmount || '0', 10);

    setIsSaving(true);
    try {
      const saved = await onSave({
        id: goal.id,
        name: name.trim(),
        icon: selectedIcon,
        targetAmount: targetNum,
        targetYear,
        targetMonth,
        ...(startNum !== startAmountOf(goal) && { startAmount: startNum }),
        ...(accountId !== (goal.accountId ?? '') && { accountId: accountId || null }),
        ...(brokerageAccounts && { brokerageAccountIds: selectedAccountIds }),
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
            {saveLabel(isSaving)}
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
        />
        {nameError && <FieldError>{nameError}</FieldError>}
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
        {targetAmountError && <FieldError>{targetAmountError}</FieldError>}
      </div>

      <GoalAccountField id="edit-savings-goal-modal-account" value={accountId} onChange={setAccountId} />

      {/* 저축하기로 모은 돈은 내역에서 고친다. 여기서는 처음 적은 금액만 */}
      <div className="mb-5">
        <label htmlFor="edit-savings-goal-modal-3" className={LABEL}>
          목표를 만들 때 있던 돈
        </label>
        <CurrencyInput id="edit-savings-goal-modal-3" value={startAmount} onChange={setStartAmount} />
        {goal.depositTotal > 0 && (
          <p className="mt-1.5 text-xs text-text-muted">
            그 뒤로 저축한 {formatCurrency(goal.depositTotal)}은 저축 내역에서 고칠 수 있습니다
          </p>
        )}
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
          // 이번 달을 넣은 개월 수로 나누므로 이번 달에 넣은 돈은 아직 안 넣은 것으로 친다(목록의 이번 달 몫과 같게)
          currentAmount={parseInt(startAmount || '0', 10) + goal.depositTotal - goal.thisMonthSavings}
        />
      </div>

      {/* 증권 계좌 연결 (원금 vs 평가금액). 연결할 증권 계좌가 있을 때만 */}
      {brokerageAccounts && brokerageAccounts.length > 0 && (
        <div className="mb-5" role="group" aria-labelledby="edit-savings-goal-modal-group-2">
          <p id="edit-savings-goal-modal-group-2" className={LABEL}>
            증권 계좌 연결
          </p>
          <div className="grid grid-cols-2 gap-2">
            {brokerageAccounts.map((account) => {
              const isSelected = selectedAccountIds.includes(account.id);
              const takenByOther =
                account.savingsGoalId != null && account.savingsGoalId !== goal.id && !isSelected;
              return (
                <button
                  key={account.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleAccount(account.id)}
                  className={`min-h-[44px] flex flex-col items-start justify-center rounded-[12px] px-3 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-accent-blue/20 text-accent-blue'
                      : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                  }`}
                >
                  <span className="text-sm font-medium [overflow-wrap:anywhere] w-full">{account.displayName}</span>
                  <span className="text-xs text-text-muted [overflow-wrap:anywhere] w-full">
                    {brokerName(account.broker)}
                    {takenByOther ? ' · 다른 목표 연결됨' : ''}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-text-muted mt-2">
            연결하면 자산에서 원금 대신 평가금액으로 한 번만 세고, 손익도 보여줍니다
          </p>
        </div>
      )}

      {/* 아이콘 선택 */}
      <div>
        <p id="edit-savings-goal-modal-group-1" className={LABEL}>
          아이콘
        </p>
        <IconPicker labelledBy="edit-savings-goal-modal-group-1" options={GOAL_ICONS} value={selectedIcon} onChange={setSelectedIcon} />
      </div>
    </Sheet>
  );
}
