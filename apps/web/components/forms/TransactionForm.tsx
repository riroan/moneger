'use client';

import { useTransactionForm, kstDateInputValue, type TransactionFormData } from '@/hooks/useTransactionForm';
import AmountInput from './AmountInput';
import CategoryDropdown from './CategoryDropdown';
import GroupDropdown from './GroupDropdown';
import QuickPicks from './QuickPicks';
import type { QuickPick } from '@/lib/services/quick-pick.service';
import type { Category, TransactionWithCategory } from '@/types';

interface TransactionFormProps {
  mode: 'add' | 'edit';
  initialTransaction?: TransactionWithCategory | null;
  categories: Category[];
  userId: string;
  isSubmitting: boolean;
  /** false를 돌려주면 저장 실패 — 추가 폼은 입력을 지우지 않는다 */
  onSubmit: (data: TransactionFormData) => Promise<boolean | void>;
  onCancel: () => void;
  onDelete?: () => void;
}

export default function TransactionForm({
  mode,
  initialTransaction,
  categories,
  userId,
  isSubmitting,
  onSubmit,
  onCancel,
  onDelete,
}: TransactionFormProps) {
  const { formState, errors, setters, validate, getFormData, reset } = useTransactionForm({
    initialTransaction,
    mode,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validate()) return;

    const ok = await onSubmit(getFormData());

    if (mode === 'add' && ok !== false) {
      reset();
    }
  };

  // 유형을 먼저 바꾼다 — setType이 카테고리를 비우므로, 카테고리는 그 뒤에 채워야 남는다.
  const handlePick = (pick: QuickPick) => {
    setters.setType(pick.type);
    setters.setDescription(pick.description);
    setters.setAmount(String(Math.round(pick.amount)));
    setters.setCategory(pick.categoryId);
    setters.setGroup(pick.groupId ?? '');
  };

  const handleCancel = () => {
    reset();
    onCancel();
  };

  return (
    <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
      {mode === 'add' && (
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
      {mode === 'add' ? (
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setters.setType('EXPENSE')}
            className={`flex-1 rounded-[12px] font-medium transition-all cursor-pointer p-3.5 ${
              formState.type === 'EXPENSE'
                ? 'bg-gradient-to-br from-accent-coral to-accent-yellow text-bg-primary'
                : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
            }`}
          >
            💳 지출
          </button>
          <button
            type="button"
            onClick={() => setters.setType('INCOME')}
            className={`flex-1 rounded-[12px] font-medium transition-all cursor-pointer p-3.5 ${
              formState.type === 'INCOME'
                ? 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary'
                : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
            }`}
          >
            💼 수입
          </button>
        </div>
      ) : (
        <div className="flex rounded-[14px] bg-bg-secondary p-1.5">
          <div
            className={`flex-1 rounded-[10px] font-medium transition-all p-2.5 text-center ${
              formState.type === 'EXPENSE'
                ? 'bg-gradient-to-br from-accent-coral to-accent-yellow text-bg-primary shadow-lg'
                : 'text-text-secondary opacity-50'
            }`}
          >
            지출
          </div>
          <div
            className={`flex-1 rounded-[10px] font-medium transition-all p-2.5 text-center ${
              formState.type === 'INCOME'
                ? 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary shadow-lg'
                : 'text-text-secondary opacity-50'
            }`}
          >
            수입
          </div>
        </div>
      )}

      {/* Date Input — 대부분 오늘·어제 기록이라 달력을 열지 않고 고르는 버튼을 붙인다 */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label htmlFor="transaction-form-1" className="block text-sm text-text-secondary font-medium">
            날짜
          </label>
          <div className="flex gap-1.5">
            {[
              { label: '오늘', offset: 0 },
              { label: '어제', offset: -1 },
            ].map((d) => {
              const value = kstDateInputValue(d.offset);
              const active = formState.date === value;
              return (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => setters.setDate(value)}
                  aria-pressed={active}
                  className={`tap-target cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
                      : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>
        <input id="transaction-form-1"
          type="date"
          value={formState.date}
          onChange={(e) => setters.setDate(e.target.value)}
          className="w-full bg-bg-secondary border border-[var(--border)] rounded-[12px] text-base text-text-primary focus:outline-none focus:border-accent-mint transition-colors py-3.5 px-4"
        />
      </div>

      {/* Description Input */}
      <div>
        <label htmlFor="transaction-form-2" className="block text-sm text-text-secondary font-medium mb-2">
          내용
        </label>
        <input id="transaction-form-2"
          type="text"
          placeholder="예: 점심 식사, 월급 등"
          value={formState.description}
          onChange={(e) => setters.setDescription(e.target.value)}
          className={`w-full bg-bg-secondary border rounded-[12px] text-base text-text-primary focus:outline-none transition-colors py-3.5 px-4 ${
            errors.descriptionError
              ? 'border-accent-coral focus:border-accent-coral'
              : 'border-[var(--border)] focus:border-accent-mint'
          }`}
        />
        {errors.descriptionError && (
          <p className="text-accent-coral text-xs mt-1.5">
            {errors.descriptionError}
          </p>
        )}
      </div>

      {/* Amount Input */}
      <AmountInput
        value={formState.amount}
        onChange={setters.setAmount}
        error={errors.amountError}
        quickAdd
      />

      {/* Category Dropdown */}
      <CategoryDropdown
        categories={categories}
        selectedId={formState.selectedCategory}
        onSelect={setters.setCategory}
        type={formState.type}
        error={errors.categoryError}
      />

      {/* Group Dropdown */}
      <GroupDropdown
        userId={userId}
        selectedId={formState.selectedGroup}
        onSelect={setters.setGroup}
      />

      {/* Action Buttons — 시트 하단에 고정. 작은 화면에선 폼이 길어 '추가'까지 스크롤해야 했다(KRDS 모달: 푸터는 항상 보이게).
          음수 여백·음수 bottom으로 시트 좌우·하단 패딩(홈 바 영역 포함)까지 덮어 아래로 지나가는 내용이 비치지 않게 한다. */}
      <div className="sticky -bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] flex gap-3 border-t border-[var(--border)] bg-bg-card px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:mb-0 sm:mt-2 sm:border-0 sm:p-0">
        <button
          type="button"
          onClick={handleCancel}
          className="flex-1 bg-bg-secondary text-text-primary rounded-[12px] font-medium hover:bg-bg-card-hover transition-colors cursor-pointer p-3.5"
          disabled={isSubmitting}
        >
          취소
        </button>
        {mode === 'edit' && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="flex-1 bg-bg-secondary text-accent-coral border border-accent-coral rounded-[12px] font-medium hover:bg-accent-coral hover:text-bg-primary transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5"
            disabled={isSubmitting}
          >
            삭제
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting || !!errors.amountError || !formState.amount}
          className={`flex-1 rounded-[12px] font-medium transition-all hover:shadow-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed p-3.5 ${
            formState.type === 'EXPENSE'
              ? 'bg-gradient-to-br from-accent-coral to-accent-yellow'
              : 'bg-gradient-to-br from-accent-mint to-accent-blue'
          } text-bg-primary`}
        >
          {isSubmitting ? (mode === 'add' ? '추가 중...' : '수정 중...') : (mode === 'add' ? '추가' : '수정')}
        </button>
      </div>
    </form>
  );
}
