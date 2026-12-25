'use client';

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
}: CurrencyInputProps) {
  const won = useWholeWon(value ? formatNumber(parseInt(value, 10)) : '');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = readAmountEdit(e.target, won.value, (e.nativeEvent as InputEvent).inputType);
    const numericValue = won.read(text).replace(/[^0-9]/g, '');
    if (numericValue === '' || parseInt(numericValue, 10) <= maxAmount) {
      onChange(numericValue);
    }
  };

  return (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted text-base">
        ₩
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
}
