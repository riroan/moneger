'use client';

import { useState, useCallback } from 'react';
import { getKSTDateParts } from '@moneger/shared';
import type { TransactionPreset } from '@/stores/useModalStore';
import type { TransactionWithCategory } from '@/types';
import { AMOUNT_LIMITS } from '@/lib/constants';

/** 날짜 칸을 비우고 저장할 때 */
export const DATE_REQUIRED = '날짜를 선택해주세요';

/** Date를 <input type="date">가 쓰는 KST 기준 YYYY-MM-DD로 변환 */
export function toDateInputValue(date: Date): string {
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
  /** 추가할 때 미리 정해진 날·그룹 */
  preset?: TransactionPreset | null;
}

export function useTransactionForm(options: UseTransactionFormOptions = {}) {
  const { initialTransaction, mode = 'add', preset } = options;
  const isEdit = mode === 'edit' && !!initialTransaction;
  const draft = preset?.draft;
  const initialDate = toDateInputValue(
    isEdit ? new Date(initialTransaction.date) : new Date()
  );

  // Form state (lazy-initialized from initialTransaction in edit mode)
  const [type, setType] = useState<'INCOME' | 'EXPENSE'>(() =>
    isEdit ? initialTransaction.type : draft?.type ?? 'EXPENSE'
  );
  const [amount, setAmount] = useState(() =>
    isEdit ? initialTransaction.amount.toLocaleString('ko-KR') : draft?.amount ?? preset?.amount?.toLocaleString('ko-KR') ?? ''
  );
  const [description, setDescription] = useState(() =>
    isEdit ? initialTransaction.description || '' : draft?.description ?? preset?.description ?? ''
  );
  const [selectedCategory, setSelectedCategory] = useState(() =>
    isEdit ? initialTransaction.categoryId || '' : draft?.categoryId ?? ''
  );
  const [selectedGroup, setSelectedGroup] = useState(() =>
    isEdit ? initialTransaction.groupId || '' : draft?.groupId ?? preset?.groupId ?? ''
  );
  const [date, setDate] = useState(draft?.date ?? preset?.date ?? initialDate);

  // Error state
  const [amountError, setAmountError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [dateError, setDateError] = useState('');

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

  const handleCategoryChange = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setCategoryError('');
  }, []);

  const handleGroupChange = useCallback((groupId: string) => {
    setSelectedGroup(groupId);
  }, []);

  const handleTypeChange = useCallback((newType: 'INCOME' | 'EXPENSE') => {
    if (newType === type) return;
    setType(newType);
    setSelectedCategory('');
  }, [type]);

  const handleDateChange = useCallback((value: string) => {
    setDate(value);
    setDateError('');
  }, []);

  const validate = useCallback((): boolean => {
    let hasError = false;

    // 보이는 금액이 맞으면 저장한다 — 글자를 잘못 섞어 쳤다가 '숫자만'이 떴던 뒤에도 금액 칸에는 맞는 금액이 남아 있다
    if (!(parseInt(amount.replace(/,/g, '')) > 0)) {
      setAmountError(amount ? '0보다 큰 금액을 입력해주세요' : '금액을 입력해주세요');
      hasError = true;
    } else {
      setAmountError('');
    }

    if (!selectedCategory) {
      setCategoryError('카테고리를 선택해주세요');
      hasError = true;
    }

    // 비운 채 보내면 추가는 오늘로, 수정은 원래 날짜로 적히고 저장됐다고만 나왔다
    if (!date) {
      setDateError(DATE_REQUIRED);
      hasError = true;
    }

    return !hasError;
  }, [amount, selectedCategory, date]);

  const getFormData = useCallback((): TransactionFormData => {
    return {
      type,
      amount: parseInt(amount.replace(/,/g, '')),
      description: description.trim(),
      categoryId: selectedCategory,
      groupId: selectedGroup,
      // 추가의 '오늘'은 지금 다시 본다 — 자정 전에 연 창을 자정 뒤에 저장하면 보이는 날짜와 다른 날에 적혔다
      date: date === (isEdit ? initialDate : kstDateInputValue()) ? undefined : date,
    };
  }, [type, amount, description, selectedCategory, selectedGroup, date, isEdit, initialDate]);

  const reset = useCallback(() => {
    setType('EXPENSE');
    setAmount('');
    setDescription('');
    setSelectedCategory('');
    setSelectedGroup('');
    setDate(toDateInputValue(new Date()));
    setAmountError('');
    setCategoryError('');
    setDateError('');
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
      categoryError,
      dateError,
    },
    // Setters
    setters: {
      setType: handleTypeChange,
      setAmount: handleAmountChange,
      setDescription,
      setCategory: handleCategoryChange,
      setGroup: handleGroupChange,
      setDate: handleDateChange,
    },
    // Actions
    validate,
    getFormData,
    reset,
  };
}
