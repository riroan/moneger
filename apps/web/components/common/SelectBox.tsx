import { MdKeyboardArrowDown } from 'react-icons/md';

interface SelectBoxProps<T extends string | number> {
  id?: string;
  /** 바깥에 <label htmlFor>가 없을 때 */
  ariaLabel?: string;
  describedBy?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

/**
 * 몇 개 중 하나 고르기(연·월·일). 기기의 기본 선택기를 쓴다 — 아이폰에서는 휠로 돌리고, 데스크톱에서는 글쇠로 찾는다.
 * 직접 그린 목록은 화면 아래에서 잘리고 31칸을 손으로 밀어야 했다.
 */
export default function SelectBox<T extends string | number>({ id, ariaLabel, describedBy, options, value, onChange, disabled }: SelectBoxProps<T>) {
  return (
    <div className="relative min-w-0 flex-1">
      <select
        id={id}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const picked = options.find((option) => String(option.value) === e.target.value);
          if (picked) onChange(picked.value);
        }}
        className="min-h-12 w-full cursor-pointer appearance-none truncate rounded-[12px] border border-[var(--border)] bg-bg-secondary py-3 pl-4 pr-10 text-base text-text-primary transition-colors focus:border-accent-blue focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
      >
        {/* 지난 목표처럼 지금 고를 수 있는 범위 밖의 값도 그대로 보여 준다 */}
        {!options.some((option) => option.value === value) && <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <MdKeyboardArrowDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xl text-text-muted" />
    </div>
  );
}
