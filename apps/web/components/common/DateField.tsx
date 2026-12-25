import FieldError from './FieldError';
import { INPUT } from './field-class';

interface DateFieldProps {
  id: string;
  label: string;
  /** YYYY-MM-DD */
  value: string;
  onChange: (value: string) => void;
  /** 달력을 열지 않고 고르는 버튼. 자주 쓰는 두세 개만 */
  shortcuts?: { label: string; value: string }[];
  min?: string;
  max?: string;
  error?: string;
}

/** 날짜 칸과, 이름 옆의 바로 고르기 버튼(오늘·어제, 1년 뒤…) */
export default function DateField({ id, label, value, onChange, shortcuts = [], min, max, error }: DateFieldProps) {
  return (
    <div>
      <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-text-secondary">
          {label}
        </label>
        <div className="flex gap-1.5">
          {shortcuts.map((shortcut) => {
            const active = value === shortcut.value;
            return (
              <button
                key={shortcut.label}
                type="button"
                onClick={() => onChange(shortcut.value)}
                aria-pressed={active}
                className={`tap-target cursor-pointer whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-accent-blue bg-accent-blue/20 text-text-primary'
                    : 'border-[var(--border)] bg-bg-secondary text-text-secondary hover:bg-bg-card-hover'
                }`}
              >
                {shortcut.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="relative">
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          className={`peer ${INPUT} ${value ? '' : 'not-focus:[&::-webkit-datetime-edit]:opacity-0'}`}
        />
        {/* iPhone은 빈 날짜 칸에 아무것도 적지 않아 회색 상자만 보인다. 자판으로 적는 동안에는 비킨다 */}
        {!value && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base text-text-muted peer-focus:hidden">
            날짜 선택
          </span>
        )}
      </div>
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
