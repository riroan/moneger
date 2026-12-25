'use client';

import { useState } from 'react';
import { formatNumber } from '@/utils/formatters';
import { AMOUNT_LIMITS } from '@/lib/constants';
import { useWholeWon } from '@/hooks/useWholeWon';
import { readAmountEdit } from '@/lib/client/amount-edit';
import { selectAllOnFocus } from '@/lib/client/select-all';

interface CurrencyInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxAmount?: number;
  hasError?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  /** 바깥 <label htmlFor>와 연결할 id */
  id?: string;
  /** 마이너스 통장처럼 0보다 작을 수 있는 칸. 폰의 숫자 자판에는 빼기가 없어 단추도 같이 둔다 */
  allowNegative?: boolean;
}

/** 빼기를 치면 부호가 바뀌고, 붙여 넣은 글이면 그 글의 부호를 따른다. 숫자만 고칠 때는 그대로 */
function signAfter(text: string, isMinus: boolean, inputType?: string): boolean {
  if (inputType === 'insertFromPaste') return /[-−]\s*₩?\s*\d/.test(text);
  return /[-−]/.test(text) ? !isMinus : isMinus;
}

export default function CurrencyInput({
  value,
  onChange,
  placeholder = '0',
  maxAmount = AMOUNT_LIMITS.MAX,
  hasError = false,
  disabled = false,
  autoFocus = false,
  className = '',
  id,
  allowNegative = false,
}: CurrencyInputProps) {
  const won = useWholeWon(value ? formatNumber(Math.abs(parseInt(value, 10))) : '');
  // 부호는 숫자 칸이 아니라 ₩ 앞에 보인다 — 칸을 누르면 전부 선택되므로 안에 두면 다시 칠 때 지워진다
  const [isMinus, setIsMinus] = useState(value.startsWith('-'));
  const signed = (digits: string, minus: boolean) => (minus && Number(digits) > 0 ? `-${digits}` : digits);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = readAmountEdit(e.target, won.value, (e.nativeEvent as InputEvent).inputType);
    const numericValue = won.read(text).replace(/[^0-9]/g, '');
    if (numericValue !== '' && parseInt(numericValue, 10) > maxAmount) return;
    const minus = allowNegative && signAfter(text, isMinus, (e.nativeEvent as InputEvent).inputType);
    setIsMinus(minus);
    onChange(signed(numericValue, minus));
  };

  const toggleMinus = () => {
    setIsMinus(!isMinus);
    onChange(signed(value.replace('-', ''), !isMinus));
  };

  const field = (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted text-base">
        {isMinus && '-'}₩
      </span>
      <input
        id={id}
        type="text"
        autoComplete="off"
        inputMode="numeric"
        value={won.value}
        onChange={handleChange}
        onFocus={selectAllOnFocus}
        onBlur={won.clearDot}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={hasError}
        autoFocus={autoFocus}
        className={`w-full bg-bg-secondary border rounded-[12px] text-right text-lg text-text-primary focus:outline-none focus:border-accent-blue aria-invalid:border-accent-coral border-[var(--border)] transition-colors py-3.5 pr-4 pl-8 ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
      />
    </div>
  );
  if (!allowNegative) return field;

  return (
    <>
      {field}
      <button
        type="button"
        aria-pressed={isMinus}
        disabled={disabled}
        onClick={toggleMinus}
        className={`mt-2 min-h-11 cursor-pointer rounded-lg border px-3 text-sm font-medium transition-colors ${
          isMinus
            ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
            : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
        }`}
      >
        마이너스 잔액
      </button>
    </>
  );
}
