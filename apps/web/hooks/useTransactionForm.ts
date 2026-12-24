'use client';

import { useState, useCallback } from 'react';
import { getKSTDateParts } from '@moneger/shared';
import type { TransactionWithCategory } from '@/types';
import { AMOUNT_LIMITS } from '@/lib/constants';

/** Date를 <input type="date">가 쓰는 KST 기준 YYYY-MM-DD로 변환 */
function toDateInputValue(date: Date): string {
  const { year, month, day } = getKSTDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** 오늘(KST)에서 offsetDays만큼 옮긴 날의 YYYY-MM-DD (어제 = -1) */
export function kstDateInputValue(offsetDays = 0, now: Date = new Date()): string {
  return toDateInputValue(new Date(now.getTime() + offsetDays * 86_400_000));
}

export interface TransactionFormState {
  type: 'INCOME' | 'EXPENSE';
  amount: string;
  description: string;
  selectedCategory: string;
  selectedGroup: string;
  date: string;
}

export interface TransactionFormErrors {
  amountError: string;
  descriptionError: string;
  categoryError: string;
}

export interface TransactionFormData {
  type: 'INCOME' | 'EXPENSE';
  amount: number;
  description: string;
  categoryId: string;
  groupId: string;
  /** 초기값(추가: 오늘 / 수정: 기존 거래일)에서 바뀐 경우에만 보낸다 */
  date?: string;
}

interface UseTransactionFormOptions {
  initialTransaction?: TransactionWithCategory | null;
  mode?: 'add' | 'edit';
}

export function useTransactionForm(options: UseTransactionFormOptions = {}) {
  const { initialTransaction, mode = 'add' } = options;
  const isEdit = mode === 'edit' && !!initialTransaction;
  const initialDate = toDateInputValue(
    isEdit ? new Date(initialTransaction.date) : new Date()
  );

  // Form state (lazy-initialized from initialTransaction in edit mode)
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(() =>
    isEdit ? initialTransaction.type : 'EXPENSE'
  );
  const [amount, setAmount] = useState(() =>
    isEdit ? initialTransaction.amount.toLocaleString('ko-KR') : ''
  );
  const [description, setDescription] = useState(() =>
    isEdit ? initialTransaction.description || '' : ''
  );
  const [selectedCategory, setSelectedCategory] = useState(() =>
    isEdit ? initialTransaction.categoryId || '' : ''
  );
  const [selectedGroup, setSelectedGroup] = useState(() =>
    isEdit ? initialTransaction.groupId || '' : ''
  );
  const [date, setDate] = useState(initialDate);

  // Error state
  const [amountError, setAmountError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [categoryError, setCategoryError] = useState('');

  const handleAmountChange = useCallback((value: string) => {
    const rawValue = value.replace(/,/g, '');

    if (rawValue === '') {
      setAmount('');
      setAmountError('');
      return;
    }

    if (!/^\d+$/.test(rawValue)) {
      setAmountError('숫자만 입력할 수 있습니다');
      return;
    }

    if (parseInt(rawValue) === 0) {
      setAmountError('0보다 큰 금액을 입력해주세요');
      setAmount(rawValue);
      return;
    }

    if (parseInt(rawValue) > AMOUNT_LIMITS.TRANSACTION_MAX) {
      setAmountError('1000억 원을 초과할 수 없습니다');
      return;
    }

    const formattedValue = parseInt(rawValue).toLocaleString('ko-KR');
    setAmount(formattedValue);
    setAmountError('');
  }, []);

  const handleDescriptionChange = useCallback((value: string) => {
    setDescription(value);
    if (value.trim()) {
      setDescriptionError('');
    }
  }, []);

  const handleCategoryChange = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setCategoryError('');
  }, []);

  const handleGroupChange = useCallback((groupId: string) => {
    setSelectedGroup(groupId);
  }, []);

  const handleTypeChange = useCallback((newType: 'INCOME' | 'EXPENSE') => {
    setType(newType);
    setSelectedCategory(''); // Reset category when type changes
  }, []);

  const validate = useCallback((): boolean => {
    let hasError = false;

    if (!amount) setAmountError('금액을 입력해주세요');
    if (!amount || amountError) {
      hasError = true;
    }

    if (!description || description.trim() === '') {
      setDescriptionError('내용을 입력해주세요');
      hasError = true;
    }

    if (!selectedCategory) {
      setCategoryError('카테고리를 선택해주세요');
      hasError = true;
    }

    return !hasError;
  }, [amount, amountError, description, selectedCategory]);

  const getFormData = useCallback((): TransactionFormData => {
    return {
      type,
      amount: parseInt(amount.replace(/,/g, '')),
      description: description.trim(),
      categoryId: selectedCategory,
      groupId: selectedGroup,
      date: date === initialDate ? undefined : date,
    };
  }, [type, amount, description, selectedCategory, selectedGroup, date, initialDate]);

  const reset = useCallback(() => {
    setType('EXPENSE');
    setAmount('');
    setDescription('');
    setSelectedCategory('');
    setSelectedGroup('');
    setDate(toDateInputValue(new Date()));
    setAmountError('');
    setDescriptionError('');
    setCategoryError('');
  }, []);

  return {
    // Form state
    formState: {
      type,
      amount,
      description,
      selectedCategory,
      selectedGroup,
      date,
    },
    // Errors
    errors: {
      amountError,
      descriptionError,
      categoryError,
    },
    // Setters
    setters: {
      setType: handleTypeChange,
      setAmount: handleAmountChange,
      setDescription: handleDescriptionChange,
      setCategory: handleCategoryChange,
      setGroup: handleGroupChange,
      setDate,
    },
    // Actions
    validate,
    getFormData,
    reset,
  };
}
