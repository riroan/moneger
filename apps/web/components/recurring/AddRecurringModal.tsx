'use client';

import { useState } from 'react';
import { seoulTime } from '@moneger/shared';
import { CurrencyInput, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, SelectBox, Sheet, SwitchRow, FieldError } from '@/components/common';
import CategoryDropdown from '@/components/forms/CategoryDropdown';
import { PickChip, PickChips } from '@/components/forms/PickChips';
import type { MonthlyPick } from '@/lib/services/monthly-pick.service';
import { useCategoryStore } from '@/stores';
import { useToast } from '@/contexts/ToastContext';
import { useSave } from '@/hooks/useSave';
import { BEFORE_RECONCILED } from '@/hooks/useTransactionHandlers';
import { postOnce, unwrap } from '@/lib/client/post-once';

const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `매월 ${i + 1}일` }));

/** 이번 달 결제일과 다음 결제일을 말로 */
function dueDays(dayOfMonth: number): { isPassed: boolean; day: string; next: string } {
  const today = seoulTime();
  const on = (monthsAhead: number) => {
    const last = new Date(today.getFullYear(), today.getMonth() + 1 + monthsAhead, 0);
    return { month: last.getMonth() + 1, day: Math.min(dayOfMonth, last.getDate()) };
  };
  const [due, next] = [on(0), on(1)];
  return { isPassed: due.day < today.getDate(), day: `${due.month}월 ${due.day}일`, next: `${next.month}월 ${next.day}일` };
}

interface AddRecurringModalProps {
  /** 매달 손으로 적어 온 지출. 누르면 이름·금액·날짜·카테고리를 채운다 */
  picks?: MonthlyPick[];
  onClose: () => void;
  onSave: () => Promise<unknown>;
}

export default function AddRecurringModal({ picks = [], onClose, onSave }: AddRecurringModalProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [includeThisMonth, setIncludeThisMonth] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [tapped, setTapped] = useState<MonthlyPick | null>(null);
  // 앞서 받아 둔 목록이 있으면 여는 즉시 보인다
  const categories = useCategoryStore((state) => state.categories);
  const { isSaving, error, save: runSave } = useSave(onClose);
  const { showToast } = useToast();

  const [descriptionError, setDescriptionError] = useState('');
  const [amountError, setAmountError] = useState('');
  const due = dueDays(dayOfMonth);
  // 이번 달 것을 손으로 적었는데 이번 달부터 시작하면 두 번 적힌다. 눌러서 채운 뒤 이름·금액·날짜 가운데 하나만 다듬었으면 같은 지출이다 —
  // '보험'을 눌러 '자동차보험' 82,000원 28일로 고친 것까지 같다고 보면 28일 것이 빠진다
  const name = description.trim();
  const isStillTapped = !!tapped && !!name
    && [name.includes(tapped.description), String(Math.round(tapped.amount)) === amount, tapped.dayOfMonth === dayOfMonth].filter(Boolean).length > 1;
  const picked = isStillTapped ? tapped : picks.find((pick) => pick.description === name);
  const isPaid = !!picked?.isPaidThisMonth;
  const canInclude = due.isPassed && !isPaid;

  const fill = (pick: MonthlyPick) => {
    setTapped(pick);
    setDescription(pick.description);
    setAmount(String(Math.round(pick.amount)));
    setDayOfMonth(pick.dayOfMonth);
    setCategoryId(categories.some((category) => category.id === pick.categoryId) ? pick.categoryId : '');
    setDescriptionError('');
    setAmountError('');
  };

  const handleSave = async () => {
    let hasError = false;

    if (!name) {
      setDescriptionError('이름을 입력해주세요');
      hasError = true;
    } else {
      setDescriptionError('');
    }

    const parsedAmount = parseInt(amount || '0', 10);
    if (parsedAmount <= 0) {
      setAmountError('금액을 입력해주세요');
      hasError = true;
    } else {
      setAmountError('');
    }

    if (hasError) return;

    await runSave(async () => {
      const saved = await unwrap<{ beforeReconciled?: boolean } | undefined>(await postOnce('/api/recurring', {
        amount: parsedAmount,
        description: name,
        categoryId: categoryId || null,
        dayOfMonth,
        includeThisMonth: canInclude && includeThisMonth,
        startNextMonth: isPaid,
      }));
      showToast('고정비를 추가했습니다', 'success', { detail: saved?.beforeReconciled ? BEFORE_RECONCILED : undefined });
      await onSave();
    }, '고정비를 추가하지 못했습니다');
  };

  return (
    <Sheet
      title="고정비 추가"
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
            {saveLabel(isSaving, true)}
          </button>
        </>
      }
    >
      {picks.length > 0 && (
        <div className="mb-5">
          <PickChips title="매달 적은 내역">
            {picks.map((pick) => (
              <PickChip
                key={`${pick.categoryId}-${pick.description}`}
                name={pick.description}
                amount={pick.amount}
                color={pick.categoryColor}
                active={pick.categoryId === picked?.categoryId && pick.description === name && String(Math.round(pick.amount)) === amount && pick.dayOfMonth === dayOfMonth}
                onClick={() => fill(pick)}
              />
            ))}
          </PickChips>
        </div>
      )}

      {/* 이름 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-1" className={LABEL}>
          이름
        </label>
        <input id="add-recurring-modal-1"
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            if (e.target.value.trim()) setDescriptionError('');
          }}
          placeholder="예: 월세, Netflix, 보험료"
          aria-invalid={!!descriptionError}
          className={INPUT}
          autoFocus
        />
        {descriptionError && <FieldError>{descriptionError}</FieldError>}
      </div>

      {/* 금액 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-2" className={LABEL}>
          금액
        </label>
        <CurrencyInput id="add-recurring-modal-2"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            if (value && parseInt(value, 10) > 0) setAmountError('');
          }}
          hasError={!!amountError}
        />
        {amountError && <FieldError>{amountError}</FieldError>}
      </div>

      {/* 지출일 */}
      <div className="mb-5">
        <label htmlFor="add-recurring-modal-day" className={LABEL}>
          지출일
        </label>
        <SelectBox id="add-recurring-modal-day" options={DAYS} value={dayOfMonth} onChange={setDayOfMonth} />
        {/* 말없이 다음 달부터 시작하면 이번 달 월세가 통째로 빠진 채 지나간다 */}
        {isPaid && <p className="mt-2 text-xs text-text-muted" aria-live="polite">이번 달 것은 이미 적어 {due.next}부터 적습니다</p>}
        {canInclude && (
          <>
            <SwitchRow label="이번 달 것도 적기" checked={includeThisMonth} onChange={setIncludeThisMonth} className="mt-1" />
            <p className="text-xs text-text-muted" aria-live="polite">
              {includeThisMonth ? `${due.day} 지출을 지금 바로 적습니다` : `${due.next}부터 적습니다`}
            </p>
          </>
        )}
      </div>

      {/* 카테고리 */}
      <div>
        <CategoryDropdown
          optional
          categories={categories}
          selectedId={categoryId}
          onSelect={setCategoryId}
          type="EXPENSE"
        />
      </div>
    </Sheet>
  );
}
