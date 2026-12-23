'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { MdKeyboardArrowDown } from 'react-icons/md';
import { SAVINGS_GOAL } from '@/lib/constants';
import { CurrencyInput } from '@/components/common';
import { useOutsideClickWithRef, useEscapeKey, useBottomSheet } from '@/hooks';
import { GOAL_ICONS } from './constants';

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

  useEscapeKey(isOpen, onClose);

  const [isYearOpen, setIsYearOpen] = useState(false);
  const [isMonthOpen, setIsMonthOpen] = useState(false);
  const [yearDropdownPos, setYearDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const [monthDropdownPos, setMonthDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const yearRef = useRef<HTMLDivElement>(null);
  const monthRef = useRef<HTMLDivElement>(null);
  const yearButtonRef = useRef<HTMLButtonElement>(null);
  const monthButtonRef = useRef<HTMLButtonElement>(null);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: SAVINGS_GOAL.YEARS_RANGE }, (_, i) => currentYear + i);
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  const closeYearDropdown = useCallback(() => setIsYearOpen(false), []);
  const closeMonthDropdown = useCallback(() => setIsMonthOpen(false), []);

  // 시트보다 위 — Esc·뒤로가 펼친 목록만 닫는다
  useEscapeKey(isYearOpen, closeYearDropdown);
  useEscapeKey(isMonthOpen, closeMonthDropdown);
  useOutsideClickWithRef(yearRef, closeYearDropdown);
  useOutsideClickWithRef(monthRef, closeMonthDropdown);

  useEffect(() => {
    if (goal && isOpen) {
      setName(goal.name);
      setSelectedIcon(goal.icon);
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

  const handleClose = () => {
    setIsYearOpen(false);
    setIsMonthOpen(false);
    onClose();
  };

  const sheetRef = useBottomSheet(handleClose, { open: isOpen });

  if (!isOpen || !goal) return null;

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-[200] animate-[fadeIn_0.2s_ease-out]"
      onClick={handleClose}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="저축 목표 수정"
        className="bg-bg-card border border-[var(--border)] sheet rounded-t-[24px] sm:rounded-[24px] border-b-0 sm:border-b w-full max-w-md animate-[slideUp_0.25s_ease-out] sm:animate-[fadeInUp_0.3s_ease-out] max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto overflow-x-hidden px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-8 sm:m-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6 max-sm:sticky max-sm:-top-5 max-sm:z-10 max-sm:-mx-5 max-sm:px-5 max-sm:py-2 max-sm:bg-bg-card">
          <h2 className="text-xl sm:text-xl font-bold text-text-primary">
            저축 목표 수정
          </h2>
          <button aria-label="닫기"
            type="button"
            onClick={handleClose}
            className="tap-target text-text-secondary hover:text-text-primary transition-colors text-2xl w-8 h-8 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* 목표 이름 */}
        <div className="mb-5">
          <label htmlFor="edit-savings-goal-modal-1" className="block text-sm font-medium text-text-secondary mb-2">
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
            className={`w-full bg-bg-secondary border rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-blue transition-colors py-3.5 px-4 ${
              nameError ? 'border-accent-coral' : 'border-[var(--border)]'
            }`}
          />
          {nameError && <p className="text-xs text-accent-coral mt-1.5">{nameError}</p>}
        </div>

        {/* 아이콘 선택 */}
        <div className="mb-5">
          <p id="edit-savings-goal-modal-group-1" className="block text-sm font-medium text-text-secondary mb-2">
            아이콘
          </p>
          <div role="group" aria-labelledby="edit-savings-goal-modal-group-1" className="grid grid-cols-4 gap-2">
            {GOAL_ICONS.map((item) => {
              const IconComponent = item.icon;
              const isSelected = selectedIcon === item.id;
              return (
                <button aria-label={item.label} aria-pressed={isSelected}
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedIcon(item.id)}
                  className={`flex items-center justify-center rounded-[12px] transition-all cursor-pointer p-3 ${
                    isSelected
                      ? 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary'
                      : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                  }`}
                >
                  <IconComponent className="text-xl" />
                </button>
              );
            })}
          </div>
        </div>

        {/* 목표 금액 */}
        <div className="mb-5">
          <label htmlFor="edit-savings-goal-modal-2" className="block text-sm font-medium text-text-secondary mb-2">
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
          <label htmlFor="edit-savings-goal-modal-3" className="block text-sm font-medium text-text-secondary mb-2">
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
          <p id="edit-savings-goal-modal-group-2" className="block text-sm font-medium text-text-secondary mb-2">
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

        {/* 목표 날짜 */}
        <div className="mb-6">
          <p id="edit-savings-goal-modal-group-3" className="block text-sm font-medium text-text-secondary mb-2">
            목표 날짜
          </p>
          <div role="group" aria-labelledby="edit-savings-goal-modal-group-3" className="flex gap-3">
            {/* 연도 선택 */}
            <div ref={yearRef} className="flex-1 relative">
              <button
                ref={yearButtonRef}
                type="button"
                onClick={() => {
                  if (!isYearOpen && yearButtonRef.current) {
                    const rect = yearButtonRef.current.getBoundingClientRect();
                    setYearDropdownPos({
                      top: rect.bottom + 8,
                      left: rect.left,
                      width: rect.width,
                    });
                  }
                  setIsYearOpen(!isYearOpen);
                  setIsMonthOpen(false);
                }}
                className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-text-primary focus:outline-none focus:border-accent-blue transition-colors cursor-pointer flex items-center justify-between py-3.5 px-4"
              >
                <span>{targetYear}</span>
                <span className="text-text-muted flex items-center">
                  년
                  <MdKeyboardArrowDown className={`text-lg transition-transform ml-1 ${isYearOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {isYearOpen && (
                <div
                  className="fixed bg-bg-card border border-[var(--border)] rounded-[12px] overflow-y-auto overflow-x-hidden z-[300] shadow-[0_8px_24px_rgba(0,0,0,0.3)] max-h-[200px]"
                  style={{
                    top: yearDropdownPos.top,
                    left: yearDropdownPos.left,
                    width: yearDropdownPos.width,
                  }}
                >
                  {years.map((year) => (
                    <button
                      key={year}
                      type="button"
                      onClick={() => {
                        setTargetYear(year);
                        setIsYearOpen(false);
                      }}
                      className={`w-full text-left hover:bg-bg-card-hover transition-colors border-b border-[var(--border)] last:border-b-0 cursor-pointer py-3 px-4 ${
                        targetYear === year ? 'bg-bg-card-hover text-accent-mint' : 'text-text-primary'
                      }`}
                    >
                      {year}년
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 월 선택 */}
            <div ref={monthRef} className="flex-1 relative">
              <button
                ref={monthButtonRef}
                type="button"
                onClick={() => {
                  if (!isMonthOpen && monthButtonRef.current) {
                    const rect = monthButtonRef.current.getBoundingClientRect();
                    setMonthDropdownPos({
                      top: rect.bottom + 8,
                      left: rect.left,
                      width: rect.width,
                    });
                  }
                  setIsMonthOpen(!isMonthOpen);
                  setIsYearOpen(false);
                }}
                className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-text-primary focus:outline-none focus:border-accent-blue transition-colors cursor-pointer flex items-center justify-between py-3.5 px-4"
              >
                <span>{targetMonth}</span>
                <span className="text-text-muted flex items-center">
                  월
                  <MdKeyboardArrowDown className={`text-lg transition-transform ml-1 ${isMonthOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>
              {isMonthOpen && (
                <div
                  className="fixed bg-bg-card border border-[var(--border)] rounded-[12px] overflow-y-auto overflow-x-hidden z-[300] shadow-[0_8px_24px_rgba(0,0,0,0.3)] max-h-[200px]"
                  style={{
                    top: monthDropdownPos.top,
                    left: monthDropdownPos.left,
                    width: monthDropdownPos.width,
                  }}
                >
                  {months.map((month) => (
                    <button
                      key={month}
                      type="button"
                      onClick={() => {
                        setTargetMonth(month);
                        setIsMonthOpen(false);
                      }}
                      className={`w-full text-left hover:bg-bg-card-hover transition-colors border-b border-[var(--border)] last:border-b-0 cursor-pointer py-3 px-4 ${
                        targetMonth === month ? 'bg-bg-card-hover text-accent-mint' : 'text-text-primary'
                      }`}
                    >
                      {month}월
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 버튼 */}
        <div className="sheet-footer sheet-footer-lg">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
            disabled={isSaving}
          >
            취소
          </button>
<button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary rounded-[12px] font-medium hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
          >
            {isSaving ? '저장 중...' : '저장'}
          </button>
        </div>
      </div>

    </div>
  );
}
