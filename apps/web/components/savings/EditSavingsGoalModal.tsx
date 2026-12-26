'use client';

import { useState } from 'react';
import { formatCurrency, seoulTime } from '@moneger/shared';
import { CurrencyInput, IconPicker, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet, FieldError } from '@/components/common';
import { useSave } from '@/hooks/useSave';
import { useApi } from '@/lib/client/api';
import { brokerName } from '@/lib/utils/broker-name';
import { GOAL_ICONS } from './constants';
import GoalAccountField from './GoalAccountField';
import GoalDateField from './GoalDateField';
import { changedFields } from '@/lib/client/post-once';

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

interface BrokerageOverview {
  connections?: {
    broker: string;
    accounts?: { id: string; displayName: string; nickname: string | null; savingsGoalId: string | null }[];
  }[];
}

/** 바꾼 것만 */
export interface GoalChanges {
  name?: string;
  icon?: string;
  targetAmount?: number;
  targetYear?: number;
  targetMonth?: number;
  startAmount?: number;
  /** null이면 연결을 푼다 */
  accountId?: string | null;
  /** 못 받은 목록이나 옛 목록으로 연결을 덮어쓰지 않게 고른 뒤에만 */
  brokerageAccountIds?: string[];
}

interface EditSavingsGoalModalProps {
  goal: SavingsGoal;
  onClose: () => void;
  onSave: (id: string, changes: GoalChanges) => Promise<void>;
}

function parseTargetDate(targetDate: string): { year: number; month: number } {
  const match = targetDate.match(/(\d{4})년\s*(\d{1,2})월/);
  if (match) {
    return { year: parseInt(match[1], 10), month: parseInt(match[2], 10) };
  }
  return { year: seoulTime().getFullYear() + 1, month: 12 };
}

const startAmountOf = (goal: SavingsGoal) => Math.max(0, Math.round(goal.currentAmount - goal.depositTotal));

export default function EditSavingsGoalModal({ goal, onClose, onSave }: EditSavingsGoalModalProps) {
  const [name, setName] = useState(goal.name);
  // 목록에 없는 옛 아이콘은 화면에 저금통으로 보인다 — 고르기에서도 같은 것을 고른 상태로
  const [selectedIcon, setSelectedIcon] = useState(() => (GOAL_ICONS.some((item) => item.id === goal.icon) ? goal.icon : 'savings'));
  const [targetAmount, setTargetAmount] = useState(String(goal.targetAmount));
  const [startAmount, setStartAmount] = useState(String(startAmountOf(goal)));
  const [accountId, setAccountId] = useState(goal.accountId ?? '');
  const [targetYear, setTargetYear] = useState(() => parseTargetDate(goal.targetDate).year);
  const [targetMonth, setTargetMonth] = useState(() => parseTargetDate(goal.targetDate).month);
  const { isSaving, error, save: runSave } = useSave(onClose);
  // 증권 계좌 연결(1목표 ↔ N계좌). 저축 화면이 이미 받아 둔 목록을 쓴다
  const { data: overview } = useApi<BrokerageOverview>('/api/brokerage/overview');
  const brokerageAccounts = (overview?.connections ?? []).flatMap((connection) =>
    (connection.accounts ?? []).map((account) => ({
      ...account,
      // 별명이 있으면 별명으로. 계좌번호만 보이면 어느 계좌인지 고르기 어렵다.
      name: account.nickname?.trim() || account.displayName,
      broker: connection.broker,
    }))
  );
  /** 누르기 전에는 null — 고르지 않았으면 보내지 않아, 다른 곳에서 바꾼 연결을 옛 목록으로 되돌리지 않는다 */
  const [pickedAccountIds, setPickedAccountIds] = useState<string[] | null>(null);
  const linkedAccountIds = brokerageAccounts.filter((account) => account.savingsGoalId === goal.id).map((account) => account.id);
  const selectedAccountIds = pickedAccountIds ?? linkedAccountIds;

  const [nameError, setNameError] = useState('');
  const [targetAmountError, setTargetAmountError] = useState('');

  // 같은 돈이 두 번 잡히지 않게 보관 계좌와 증권 계좌 가운데 한쪽만
  const pickAccount = (next: string) => {
    setAccountId(next);
    if (next && selectedAccountIds.length > 0) setPickedAccountIds([]);
  };
  const toggleAccount = (id: string) => {
    const isOn = selectedAccountIds.includes(id);
    setPickedAccountIds(isOn ? selectedAccountIds.filter((picked) => picked !== id) : [...selectedAccountIds, id]);
    if (!isOn) setAccountId('');
  };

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
    const startNum = parseInt(startAmount || '0', 10);

    await runSave(async () => {
      const { year, month } = parseTargetDate(goal.targetDate);
      const before = { ...goal, targetYear: year, targetMonth: month, startAmount: startAmountOf(goal) };
      await onSave(goal.id, {
        ...changedFields(before, { name: name.trim(), icon: selectedIcon, targetAmount: targetNum, targetYear, targetMonth, startAmount: startNum, accountId: accountId || null }),
        ...(pickedAccountIds && { brokerageAccountIds: pickedAccountIds }),
      });
    }, '목표를 수정하지 못했습니다');
  };

  return (
    <Sheet
      title="저축 목표 수정"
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

      <GoalAccountField id="edit-savings-goal-modal-account" value={accountId} onChange={pickAccount} note={accountId && linkedAccountIds.length > 0 && selectedAccountIds.length === 0 ? '증권 계좌 연결은 풀립니다' : undefined} />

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
          currentAmount={parseInt(startAmount || '0', 10) + goal.depositTotal}
          savedThisMonth={goal.thisMonthSavings}
        />
      </div>

      {/* 증권 계좌 연결 (원금 vs 평가금액). 연결할 증권 계좌가 있을 때만 */}
      {brokerageAccounts.length > 0 && (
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
                  <span className="text-sm font-medium [overflow-wrap:anywhere] w-full">{account.name}</span>
                  <span className="text-xs text-text-muted [overflow-wrap:anywhere] w-full">
                    {brokerName(account.broker)}
                    {takenByOther ? ' · 다른 목표 연결됨' : ''}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-text-muted mt-2">
            {goal.accountId && !accountId && selectedAccountIds.length > 0
              ? '위에서 고른 계좌 대신 증권 계좌에 연결합니다'
              : '연결하면 자산에서 원금 대신 평가금액으로 한 번만 세고, 손익도 보여줍니다'}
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
