import { renderHook, act } from '@testing-library/react';
import { useTransactionForm } from '../useTransactionForm';
import type { TransactionWithCategory } from '@/types';

describe('useTransactionForm', () => {
  describe('initial state', () => {
    it('should have default values in add mode', () => {
      const { result } = renderHook(() => useTransactionForm());

      expect(result.current.formState.type).toBe('EXPENSE');
      expect(result.current.formState.amount).toBe('');
      expect(result.current.formState.description).toBe('');
      expect(result.current.formState.selectedCategory).toBe('');
    });

    it('should initialize with transaction data in edit mode', () => {
      const transaction: TransactionWithCategory = {
        id: '1',
        type: 'INCOME',
        amount: 50000,
        description: '급여',
        date: new Date().toISOString(),
        categoryId: 'cat-1',
        savingsGoalId: null,
        category: {
          id: 'cat-1',
          name: '급여',
          icon: 'money',
          color: '#10B981',
          type: 'INCOME',
        },
      };

      const { result } = renderHook(() =>
        useTransactionForm({ initialTransaction: transaction, mode: 'edit' })
      );

      expect(result.current.formState.type).toBe('INCOME');
      expect(result.current.formState.amount).toBe('50,000');
      expect(result.current.formState.description).toBe('급여');
      expect(result.current.formState.selectedCategory).toBe('cat-1');
    });
  });

  describe('handleAmountChange', () => {
    it('should format amount with commas', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('1234567');
      });

      expect(result.current.formState.amount).toBe('1,234,567');
      expect(result.current.errors.amountError).toBe('');
    });

    it('should clear amount when empty string', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('1000');
      });

      act(() => {
        result.current.setters.setAmount('');
      });

      expect(result.current.formState.amount).toBe('');
    });

    it('should show error for non-numeric input', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('abc');
      });

      expect(result.current.errors.amountError).toBe('숫자만 입력할 수 있습니다');
    });

    // '130,500'까지 치고 한글이 섞이면 금액은 맞게 남아 있는데 저장이 되지 않았다
    it('글자가 섞여도 남은 금액이 맞으면 저장할 수 있다', () => {
      const { result } = renderHook(() => useTransactionForm());
      act(() => result.current.setters.setAmount('130500'));
      act(() => result.current.setters.setAmount('130,500ㅁ'));
      act(() => result.current.setters.setCategory('c1'));

      let isValid = false;
      act(() => {
        isValid = result.current.validate();
      });
      expect(isValid).toBe(true);
      expect(result.current.errors.amountError).toBe('');
      expect(result.current.getFormData().amount).toBe(130500);
    });

    it('should show error for zero amount', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('0');
      });

      expect(result.current.errors.amountError).toBe('0보다 큰 금액을 입력해주세요');
    });

    it('should show error for amount exceeding 1000억', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('100000000001');
      });

      expect(result.current.errors.amountError).toBe('1000억 원을 초과할 수 없습니다');
    });
  });

  describe('handleDescriptionChange', () => {
    it('should update description', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setDescription('점심 식사');
      });

      expect(result.current.formState.description).toBe('점심 식사');
    });
  });

  describe('handleCategoryChange', () => {
    it('should update selected category', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setCategory('cat-1');
      });

      expect(result.current.formState.selectedCategory).toBe('cat-1');
    });

    it('should clear category error when category is selected', () => {
      const { result } = renderHook(() => useTransactionForm());

      // First validate to set error
      act(() => {
        result.current.validate();
      });

      expect(result.current.errors.categoryError).toBe('카테고리를 선택해주세요');

      // Then select category
      act(() => {
        result.current.setters.setCategory('cat-1');
      });

      expect(result.current.errors.categoryError).toBe('');
    });
  });

  describe('handleTypeChange', () => {
    it('should update type and reset category', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setCategory('cat-1');
      });

      act(() => {
        result.current.setters.setType('INCOME');
      });

      expect(result.current.formState.type).toBe('INCOME');
      expect(result.current.formState.selectedCategory).toBe('');
    });
  });

  it('이미 고른 유형을 다시 눌러도 카테고리는 그대로', () => {
    const { result } = renderHook(() => useTransactionForm());
    act(() => result.current.setters.setCategory('cat-1'));
    act(() => result.current.setters.setType('EXPENSE'));
    expect(result.current.formState.selectedCategory).toBe('cat-1');
    act(() => result.current.setters.setType('INCOME'));
    expect(result.current.formState.selectedCategory).toBe('');
  });

  it('날짜를 비우면 저장하지 않고 이유를 말한다. 고르면 사라진다', () => {
    const { result } = renderHook(() => useTransactionForm());
    act(() => {
      result.current.setters.setAmount('1000');
      result.current.setters.setCategory('cat-1');
      result.current.setters.setDate('');
    });
    let ok = true;
    act(() => void (ok = result.current.validate()));
    expect(ok).toBe(false);
    expect(result.current.errors.dateError).toBe('날짜를 선택해주세요');
    act(() => result.current.setters.setDate('2026-12-20'));
    expect(result.current.errors.dateError).toBe('');
    act(() => void (ok = result.current.validate()));
    expect(ok).toBe(true);
  });

  describe('validate', () => {
    it('should return false and set errors when form is empty', () => {
      const { result } = renderHook(() => useTransactionForm());

      let isValid: boolean = false;
      act(() => {
        isValid = result.current.validate();
      });

      expect(isValid).toBe(false);
      expect(result.current.errors.amountError).toBe('금액을 입력해주세요');
      expect(result.current.errors.categoryError).toBe('카테고리를 선택해주세요');
    });

    it('내용은 비워 두어도 된다(목록에는 카테고리 이름이 나온다)', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('5000');
        result.current.setters.setCategory('cat-1');
      });

      let isValid = false;
      act(() => {
        isValid = result.current.validate();
      });

      expect(isValid).toBe(true);
      expect(result.current.getFormData().description).toBe('');
    });

    it('should return true when form is valid', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setAmount('10000');
        result.current.setters.setDescription('점심');
        result.current.setters.setCategory('cat-1');
      });

      let isValid: boolean = false;
      act(() => {
        isValid = result.current.validate();
      });

      expect(isValid).toBe(true);
    });
  });

  describe('getFormData', () => {
    it('should return form data', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setType('INCOME');
        result.current.setters.setAmount('50,000');
        result.current.setters.setDescription('급여');
        result.current.setters.setCategory('cat-1');
      });

      const formData = result.current.getFormData();

      expect(formData.type).toBe('INCOME');
      expect(formData.amount).toBe(50000);
      expect(formData.description).toBe('급여');
      expect(formData.categoryId).toBe('cat-1');
    });
  });

  describe('date', () => {
    const kstToday = () =>
      new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const pastTransaction: TransactionWithCategory = {
      id: '1',
      type: 'EXPENSE',
      amount: 12000,
      description: '점심',
      date: '2026-09-21T03:00:00.000Z', // KST 2026-09-21 12:00
      categoryId: 'cat-1',
      savingsGoalId: null,
      category: { id: 'cat-1', name: '식비', icon: 'food', color: '#ff6b6b', type: 'EXPENSE' },
    };

    it('should default to today (KST) in add mode and omit unchanged date', () => {
      const { result } = renderHook(() => useTransactionForm());

      expect(result.current.formState.date).toBe(kstToday());
      expect(result.current.getFormData().date).toBeUndefined();
    });

    it('should send a backdated date in add mode', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setDate('2026-09-21');
      });

      expect(result.current.getFormData().date).toBe('2026-09-21');
    });

    it('should initialize from the transaction date (KST) in edit mode', () => {
      const { result } = renderHook(() =>
        useTransactionForm({ initialTransaction: pastTransaction, mode: 'edit' })
      );

      expect(result.current.formState.date).toBe('2026-09-21');
      expect(result.current.getFormData().date).toBeUndefined();

      act(() => {
        result.current.setters.setDate('2026-09-23');
      });

      expect(result.current.getFormData().date).toBe('2026-09-23');
    });

    it('should reset date back to today', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setDate('2026-09-21');
      });
      act(() => {
        result.current.reset();
      });

      expect(result.current.formState.date).toBe(kstToday());
    });
  });

  describe('reset', () => {
    it('should reset all form state', () => {
      const { result } = renderHook(() => useTransactionForm());

      act(() => {
        result.current.setters.setType('INCOME');
        result.current.setters.setAmount('50000');
        result.current.setters.setDescription('급여');
        result.current.setters.setCategory('cat-1');
        result.current.validate(); // Set some potential errors
      });

      act(() => {
        result.current.reset();
      });

      expect(result.current.formState.type).toBe('EXPENSE');
      expect(result.current.formState.amount).toBe('');
      expect(result.current.formState.description).toBe('');
      expect(result.current.formState.selectedCategory).toBe('');
      expect(result.current.errors.amountError).toBe('');
      expect(result.current.errors.categoryError).toBe('');
    });
  });
});
