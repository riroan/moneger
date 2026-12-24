'use client';

import { FieldError } from '@/components/common';
import { useWholeWon } from '@/hooks/useWholeWon';
import { selectAllOnFocus } from '@/lib/client/select-all';
import QuickAmounts from './QuickAmounts';

interface AmountInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  /** 금액 칸 아래 '+1만' 같은 더하기 버튼 — 모바일에서 숫자 키패드 없이 흔한 금액을 바로 채운다 */
  quickAdd?: boolean;
}

const QUICK_ADD = [1_000, 10_000, 50_000, 100_000];

export default function AmountInput({
  value,
  onChange,
  error,
  placeholder = '0',
  quickAdd = false,
}: AmountInputProps) {
  const won = useWholeWon(value);

  const add = (delta: number) => {
    won.clearDot();
    const current = parseInt(value.replace(/,/g, ''), 10) || 0;
    onChange(String(current + delta));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(won.read(e.target.value));
  };

  return (
    <div>
      <label htmlFor="amount-input-1" className="block text-sm text-text-secondary font-medium mb-2">
        금액
      </label>
      <div className="relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted text-base">₩</span>
        <input id="amount-input-1"
          type="text"
          autoComplete="off"
          inputMode="numeric"
          placeholder={placeholder}
          value={won.value}
          onChange={handleChange}
          onFocus={selectAllOnFocus}
          onBlur={won.clearDot}
          className={`w-full bg-bg-secondary border rounded-[12px] text-right text-text-primary text-lg focus:outline-none transition-colors py-3.5 pr-4 pl-8 ${
            error
              ? 'border-accent-coral focus:border-accent-coral'
              : 'border-[var(--border)] focus:border-accent-blue'
          }`}
        />
      </div>
      {quickAdd && <QuickAmounts amounts={QUICK_ADD} onAdd={add} />}
      {error && (
        <FieldError>{error}</FieldError>
      )}
    </div>
  );
}
