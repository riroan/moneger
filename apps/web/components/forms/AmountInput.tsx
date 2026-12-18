'use client';

interface AmountInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  /** 금액 칸 아래 '+1만' 같은 더하기 버튼 — 모바일에서 숫자 키패드 없이 흔한 금액을 바로 채운다 */
  quickAdd?: boolean;
}

const QUICK_ADD = [
  { label: '+1천', value: 1_000 },
  { label: '+1만', value: 10_000 },
  { label: '+5만', value: 50_000 },
  { label: '+10만', value: 100_000 },
];

export default function AmountInput({
  value,
  onChange,
  error,
  placeholder = '0',
  quickAdd = false,
}: AmountInputProps) {
  const add = (delta: number) => {
    const current = parseInt(value.replace(/,/g, ''), 10) || 0;
    onChange(String(current + delta));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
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
          inputMode="numeric"
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          className={`w-full bg-bg-secondary border rounded-[12px] text-right text-text-primary text-lg focus:outline-none transition-colors py-3.5 pr-4 pl-8 ${
            error
              ? 'border-accent-coral focus:border-accent-coral'
              : 'border-[var(--border)] focus:border-accent-mint'
          }`}
        />
      </div>
      {quickAdd && (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {QUICK_ADD.map((q) => (
            <button
              key={q.value}
              type="button"
              onClick={() => add(q.value)}
              aria-label={`${q.label.slice(1)}원 더하기`}
              className="min-h-11 cursor-pointer rounded-lg border border-[var(--border)] bg-bg-secondary text-sm font-medium tabular-nums text-text-secondary transition-colors hover:bg-bg-card-hover active:bg-bg-card-hover"
            >
              {q.label}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="text-accent-coral text-sm mt-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
