'use client';

import { useEffect, useEffectEvent } from 'react';
import { useTransactionForm, type TransactionFormData } from '@/hooks/useTransactionForm';
import { useRecentDays } from '@/hooks/useRecentDays';
import { usePlan } from '@/hooks/usePlan';
import { useSave } from '@/hooks/useSave';
import { clearDraft, saveDraft } from '@/lib/client/draft';
import AmountInput from './AmountInput';
import CategoryDropdown from './CategoryDropdown';
import DescriptionInput from './DescriptionInput';
import GroupDropdown from './GroupDropdown';
import QuickPicks from './QuickPicks';
import type { QuickPick } from '@/lib/services/quick-pick.service';
import type { TransactionPreset } from '@/stores/useModalStore';
import type { Category, TransactionWithCategory } from '@/types';
import { DANGER_BTN, DateField, PRIMARY_BTN, SECONDARY_BTN, SaveError, saveLabel, Segmented } from '@/components/common';

const TYPES = [
  { value: 'EXPENSE', label: '지출', tone: 'bg-accent-coral/15 text-accent-coral' },
  { value: 'INCOME', label: '수입', tone: 'bg-accent-mint/15 text-accent-mint' },
] as const;

interface TransactionFormProps {
  mode: 'add' | 'edit';
  initialTransaction?: TransactionWithCategory | null;
  categories: Category[];
  userId: string;
  /** 저장하지 못했으면 던진다 — 입력을 그대로 두고 이유를 보인다 */
  onSubmit: (data: TransactionFormData) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
  preset?: TransactionPreset | null;
}

export default function TransactionForm({
  mode,
  initialTransaction,
  categories,
  userId,
  onSubmit,
  onCancel,
  onDelete,
  preset,
}: TransactionFormProps) {
  const { formState, errors, setters, isCategoryOptional, validate, getFormData } = useTransactionForm({
    initialTransaction,
    mode,
    preset,
  });
  const { isSaving, error: saveError, save } = useSave(onCancel);

  // 앱이 가려진 동안에만 적던 것을 기기에 둔다 — 그 사이 앱이 꺼지면 다음에 열 때 되살린다(MainLayout)
  const { type, amount, description, selectedCategory, selectedGroup, date } = formState;
  const hasInput = mode === 'add' && !isSaving && (amount !== '' || description.trim() !== '');
  const keepDraft = useEffectEvent(() => {
    if (document.visibilityState === 'visible' || !hasInput) return clearDraft();
    // 컴퓨터에서는 탭을 옮길 때마다 가려진다 — 새로 연 탭에 적던 시트가 뜨지 않게
    if (!window.matchMedia?.('(hover: none)').matches) return;
    saveDraft(userId, { type, amount, description, categoryId: selectedCategory, groupId: selectedGroup, date, wishlistItemId: preset?.wishlistItemId });
  });
  useEffect(() => {
    if (mode !== 'add') return;
    const onVisibility = () => keepDraft();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearDraft();
    };
  }, [mode]);

  const { features } = usePlan(userId);
  const recentDays = useRecentDays();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validate()) return;

    await save(() => onSubmit(getFormData()), mode === 'add' ? '내역을 추가하지 못했습니다' : '내역을 수정하지 못했습니다');
  };

  // 유형을 먼저 바꾼다 — setType이 카테고리를 비우므로, 카테고리는 그 뒤에 채워야 남는다.
  const handlePick = (pick: QuickPick) => {
    setters.setType(pick.type);
    setters.setDescription(pick.description);
    setters.setAmount(String(Math.round(pick.amount)));
    setters.setCategory(pick.categoryId);
    // 그룹을 보다가 연 시트면 그 그룹에 그대로 적는다
    setters.setGroup(preset?.groupId ?? pick.groupId ?? '');
  };

  // 대부분 오늘·어제 기록이라 달력을 열지 않고 고르는 버튼을 붙인다. 달력에서 고른 날에 추가할 때는 어느 날인지 먼저 보인다
  const dateField = (
    <DateField
      id="transaction-form-1"
      label="날짜"
      value={formState.date}
      onChange={setters.setDate}
      error={errors.dateError}
      shortcuts={recentDays}
    />
  );

  // 그룹을 쓸 수 없는 요금제에는 내지 않는다 — '메뉴에서 만들어주세요'라고 해 놓고 그 화면은 잠겨 있었다
  const groupField = features.includes('GROUPS') && (
    <GroupDropdown userId={userId} selectedId={formState.selectedGroup} onSelect={setters.setGroup} />
  );

  // 기본 카테고리 '저축'은 지출이라 홈의 저축과 저축 목표에 잡히지 않는다. 저축 기능이 없는 요금제에는 이 카테고리뿐이라 알리지 않는다
  const looksLikeSaving =
    mode === 'add' && type === 'EXPENSE' && features.includes('SAVINGS') &&
    categories.some((category) => category.id === selectedCategory && category.name === '저축');

  // 수입으로 적으면 예산과 카테고리 지출은 그대로 남는다
  const incomeHint =
    mode !== 'add' || type !== 'INCOME' ? null
    : /환불|반품|취소/.test(description) ? '원래 지출의 금액을 줄이면 예산과 카테고리에도 반영됩니다'
    : /적금|예금|저축|만기|해지/.test(description) && features.includes('SAVINGS') ? "저축 목표에서 꺼낸 돈이면 저축 화면에서 '꺼내기'로 적어주세요"
    : null;

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      {preset?.groupId && groupField}
      {preset?.date && dateField}

      {/* 위시리스트에서 왔으면 무엇을 샀는지 이미 정해져 있다 — 다른 기록을 고르면 그 물건이 산 것으로 정리됐다 */}
      {mode === 'add' && !preset?.wishlistItemId && (
        <QuickPicks
          onPick={handlePick}
          current={{
            type: formState.type,
            description: formState.description,
            categoryId: formState.selectedCategory,
            amount: formState.amount ? parseInt(formState.amount.replace(/,/g, '')) : null,
          }}
        />
      )}

      {/* Transaction Type Toggle */}
      {/* 수정에서도 바꿀 수 있다 — 전에는 토글처럼 생겼는데 눌리지 않았다. 종류를 바꾸면 카테고리는 다시 고른다 */}
      <Segmented label="내역 종류" options={TYPES} value={formState.type} onChange={setters.setType} />

      {/* 가장 먼저 떠오르는 값(얼마 → 어디에)부터. 날짜는 대부분 오늘이라 뒤로 — 작은 화면에서 금액·카테고리가 첫 화면에 들어온다 */}
      {/* Amount Input */}
      <AmountInput
        value={formState.amount}
        onChange={setters.setAmount}
        error={errors.amountError}
        // 고칠 때는 더하기보다 새로 친다(칸을 누르면 전체 선택)
        quickAdd={mode === 'add'}
      />

      {/* Category Dropdown */}
      <CategoryDropdown
        byUse
        optional={isCategoryOptional}
        categories={categories}
        selectedId={formState.selectedCategory}
        current={initialTransaction?.category}
        onSelect={setters.setCategory}
        type={formState.type}
        error={errors.categoryError}
      />
      {looksLikeSaving && (
        <p className="-mt-3 text-xs leading-5 text-text-secondary">
          지출로 셉니다. 저축 목표에 모으는 돈이면 저축 화면에서 &apos;저축하기&apos;로 적어주세요.
        </p>
      )}

      <DescriptionInput
        value={formState.description}
        onChange={setters.setDescription}
        categoryId={formState.selectedCategory}
        categories={categories.filter((category) => category.type === formState.type)}
        onCategory={setters.setCategory}
      />
      {incomeHint && <p className="-mt-3 text-xs leading-5 text-text-secondary">{incomeHint}</p>}

      {!preset?.date && dateField}

      {!preset?.groupId && groupField}

      {/* Action Buttons — 시트 하단에 고정. 작은 화면에선 폼이 길어 '추가'까지 스크롤해야 했다 */}
      <div className="sheet-footer">
        <SaveError>{saveError}</SaveError>
        {mode === 'edit' && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className={DANGER_BTN}
            disabled={isSaving}
          >
            삭제
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className={SECONDARY_BTN}
          disabled={isSaving}
        >
          취소
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className={PRIMARY_BTN}
        >
          {saveLabel(isSaving, mode === 'add')}
        </button>
      </div>
    </form>
  );
}
