'use client';

import { useState, useEffect } from 'react';
import { ICON_LIST, ICON_MAP, ICON_LABELS, COLOR_LIST, resolveIconId } from './constants';
import { ColorSwatches, CurrencyInput, DANGER_BTN, IconPicker, INPUT, INPUT_ERROR, LABEL, PRIMARY_BTN, SECONDARY_BTN, Sheet } from '@/components/common';
import type { Category } from '@/types';
import { errorText } from '@/lib/client/error-text';

const ICON_OPTIONS = ICON_LIST.map((id) => ({ id, label: ICON_LABELS[id] ?? id, icon: ICON_MAP[id] }));

interface CategoryFormModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialCategory?: Category | null;
  initialType: 'INCOME' | 'EXPENSE';
  onClose: () => void;
  onSubmit: (data: CategoryFormData) => Promise<void>;
  onDelete?: () => void;
}

export interface CategoryFormData {
  name: string;
  type: 'INCOME' | 'EXPENSE';
  icon: string;
  color: string;
  defaultBudget: string;
}

export default function CategoryFormModal({
  isOpen,
  mode,
  initialCategory,
  initialType,
  onClose,
  onSubmit,
  onDelete,
}: CategoryFormModalProps) {
  const [categoryName, setCategoryName] = useState('');
  const [categoryType, setCategoryType] = useState<'INCOME' | 'EXPENSE'>(initialType);
  const [categoryIcon, setCategoryIcon] = useState('box');
  const [categoryColor, setCategoryColor] = useState('#EF4444');
  const [categoryDefaultBudget, setCategoryDefaultBudget] = useState('');
  const [nameError, setNameError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialCategory) {
        setCategoryName(initialCategory.name);
        setCategoryType(initialCategory.type);
        setCategoryIcon(resolveIconId(initialCategory.icon) ?? 'money');
        setCategoryColor(initialCategory.color || '#6366F1');
        setCategoryDefaultBudget(initialCategory.defaultBudget ? initialCategory.defaultBudget.toString() : '');
      } else {
        setCategoryName('');
        setCategoryType(initialType);
        setCategoryIcon(initialType === 'INCOME' ? 'money' : 'cart');
        setCategoryColor(initialType === 'INCOME' ? '#10B981' : '#EF4444');
        setCategoryDefaultBudget('');
      }
      setNameError('');
    }
  }, [isOpen, mode, initialCategory, initialType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!categoryName || categoryName.trim() === '') {
      setNameError('카테고리 이름을 입력해주세요');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        name: categoryName,
        type: categoryType,
        icon: categoryIcon,
        color: categoryColor,
        defaultBudget: categoryDefaultBudget,
      });
      handleClose();
    } catch (error) {
      setNameError(errorText(error, '카테고리를 저장하지 못했습니다'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setCategoryName('');
    setCategoryType('EXPENSE');
    setCategoryIcon('box');
    setCategoryColor('#EF4444');
    setCategoryDefaultBudget('');
    setNameError('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <Sheet
      title={`${categoryType === 'INCOME' ? '수입' : '지출'} 카테고리 ${mode === 'add' ? '추가' : '수정'}`}
      onClose={handleClose}
      onSubmit={handleSubmit}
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
            onClick={handleClose}
            className={SECONDARY_BTN}
            disabled={isSubmitting}
          >
            취소
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !categoryName}
            className={PRIMARY_BTN}
          >
            {isSubmitting ? (mode === 'add' ? '추가 중...' : '저장 중...') : (mode === 'add' ? '추가' : '저장')}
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
          value={categoryName}
          onChange={(e) => {
            setCategoryName(e.target.value);
            setNameError('');
          }}
          className={nameError ? INPUT_ERROR : INPUT}
          placeholder="예: 식비, 교통비 등"
        />
        {nameError && (
          <p className="text-accent-coral text-xs mt-1.5">
            {nameError}
          </p>
        )}
      </div>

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
      <div className={categoryType === 'EXPENSE' ? 'mb-5' : 'mb-6'}>
        <p id="category-form-modal-group-2" className={LABEL}>
          색상
        </p>
        <ColorSwatches columns={6} labelledBy="category-form-modal-group-2" options={COLOR_LIST} value={categoryColor} onChange={setCategoryColor} />
      </div>

      {/* Default Budget (Expense only) */}
      {categoryType === 'EXPENSE' && (
        <div>
          <label htmlFor="category-form-modal-2" className={LABEL}>
            기본 예산 <span className="font-normal text-text-muted">(선택)</span>
          </label>
          <CurrencyInput id="category-form-modal-2"
            value={categoryDefaultBudget}
            onChange={setCategoryDefaultBudget}
            className="text-base focus:border-accent-blue"
          />
          <p className="text-xs text-text-muted mt-1.5">
            월별 예산을 설정하지 않으면 기본 예산이 적용됩니다.
          </p>
        </div>
      )}
    </Sheet>
  );
}
