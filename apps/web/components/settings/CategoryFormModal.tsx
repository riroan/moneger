'use client';

import { useState } from 'react';
import { ICON_LIST, ICON_MAP, ICON_LABELS, colorListWith, lookFor, resolveIconId } from './constants';
import { ColorSwatches, CurrencyInput, DANGER_BTN, IconPicker, INPUT, LABEL, PRIMARY_BTN, SECONDARY_BTN, saveLabel, Sheet, FieldError } from '@/components/common';
import type { Category } from '@/types';
import { useSave } from '@/hooks/useSave';
import { useCategoryStore } from '@/stores';

const ICON_OPTIONS = ICON_LIST.map((id) => ({ id, label: ICON_LABELS[id] ?? id, icon: ICON_MAP[id] }));

interface CategoryFormModalProps {
  mode: 'add' | 'edit';
  initialCategory?: Category | null;
  initialType: 'INCOME' | 'EXPENSE';
  onClose: () => void;
  onSubmit: (data: CategoryFormData) => Promise<void>;
  onDelete?: () => void;
  /** 위에 삭제 확인 창이 떠 있는가 — 초점을 그쪽에 넘긴다 */
  isConfirmOpen?: boolean;
}

export interface CategoryFormData {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  icon: string;
  color: string;
  defaultBudget: string;
}

export default function CategoryFormModal({
  mode,
  initialCategory,
  initialType,
  onClose,
  onSubmit,
  onDelete,
  isConfirmOpen = false,
}: CategoryFormModalProps) {
  const editing = mode === 'edit' ? initialCategory : null;
  const categoryType = editing?.type ?? initialType;
  const [categoryName, setCategoryName] = useState(editing?.name ?? '');
  // 고르기 전에는 이름에 맞는 아이콘과 가장 덜 쓴 색 — 늘 같은 빨강이면 홈의 도넛에서 식비와 구별되지 않았다
  const [pickedIcon, setCategoryIcon] = useState(() => (editing ? resolveIconId(editing.icon) ?? 'money' : null));
  const categoryIcon = pickedIcon ?? lookFor(categoryName, []).icon;
  const [categoryColor, setCategoryColor] = useState(() =>
    editing ? editing.color || '#6366F1' : lookFor('', useCategoryStore.getState().categories.filter((c) => c.type === initialType)).color
  );
  const [categoryDefaultBudget, setCategoryDefaultBudget] = useState(editing?.defaultBudget ? String(editing.defaultBudget) : '');
  const [nameError, setNameError] = useState('');
  const { isSaving: isSubmitting, error, save: runSave } = useSave(onClose);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!categoryName || categoryName.trim() === '') {
      setNameError('카테고리 이름을 입력해주세요');
      return;
    }

    await runSave(async () => {
      await onSubmit({
        name: categoryName,
        type: categoryType,
        icon: categoryIcon,
        color: categoryColor,
        defaultBudget: categoryDefaultBudget,
      });
    }, '카테고리를 저장하지 못했습니다', mode === 'add' ? '카테고리를 추가했습니다' : undefined);
  };

  return (
    <Sheet
      title={`${categoryType === 'INCOME' ? '수입' : '지출'} 카테고리 ${mode === 'add' ? '추가' : '수정'}`}
      onClose={onClose}
      error={error}
      onSubmit={handleSubmit}
      trapActive={!isConfirmOpen}
      footer={
        <>
          {mode === 'edit' && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className={DANGER_BTN}
              disabled={isSubmitting}
            >
              삭제
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={SECONDARY_BTN}
            disabled={isSubmitting}
          >
            취소
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={PRIMARY_BTN}
          >
            {saveLabel(isSubmitting, mode === 'add')}
          </button>
        </>
      }
    >
      {/* Name Input */}
      <div className="mb-5">
        <label htmlFor="category-form-modal-1" className={LABEL}>
          카테고리 이름
        </label>
        <input id="category-form-modal-1"
          maxLength={20}
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          value={categoryName}
          onChange={(e) => {
            setCategoryName(e.target.value);
            setNameError('');
          }}
          aria-invalid={!!nameError}
          className={INPUT}
          placeholder="예: 식비, 교통비 등"
        />
        {nameError && (
          <FieldError>{nameError}</FieldError>
        )}
      </div>

      {/* 아이콘보다 자주 고친다 — 맨 아래에 있을 때는 굴려야 보였다 */}
      {categoryType === 'EXPENSE' && (
        <div className="mb-5">
          <label htmlFor="category-form-modal-2" className={LABEL}>
            매달 예산 <span className="font-normal text-text-muted">(선택)</span>
          </label>
          <CurrencyInput id="category-form-modal-2"
            value={categoryDefaultBudget}
            onChange={setCategoryDefaultBudget}
            className="text-base focus:border-accent-blue"
          />
          <p className="text-xs text-text-muted mt-1.5">
            예산 탭에서 한 달만 다르게 정할 수 있습니다
          </p>
        </div>
      )}

      {/* Icon Selection */}
      <div className="mb-5">
        <p id="category-form-modal-group-1" className={LABEL}>
          아이콘
        </p>
        <IconPicker
          labelledBy="category-form-modal-group-1"
          options={ICON_OPTIONS}
          value={categoryIcon}
          onChange={setCategoryIcon}
          color={categoryColor}
          className="grid-cols-5 min-[360px]:grid-cols-6 sm:grid-cols-7"
        />
      </div>

      {/* Color Selection */}
      <div>
        <p id="category-form-modal-group-2" className={LABEL}>
          색상
        </p>
        <ColorSwatches columns={6} labelledBy="category-form-modal-group-2" options={colorListWith(mode === 'edit' ? initialCategory?.color : null)} value={categoryColor} onChange={setCategoryColor} />
      </div>
    </Sheet>
  );
}
