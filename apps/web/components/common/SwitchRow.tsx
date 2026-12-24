import type { ReactNode } from 'react';

interface SwitchRowProps {
  /** 무엇을 켜는지. 켜짐·꺼짐에 따라 바꾸지 않는다 */
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** 보이는 말만으로 모자랄 때(보이는 말을 포함해야 한다) */
  ariaLabel?: string;
  className?: string;
}

/**
 * 켜고 끄기. 행 전체가 하나의 role="switch" 버튼이다 — 작은 트랙만 누를 수 있으면 손가락으로 맞히기 어렵고,
 * 레이블을 눌러도 바뀌어야 한다(KRDS 토글 스위치). 켜짐·꺼짐은 aria-checked와 손잡이 위치로 전달한다.
 */
export default function SwitchRow({ label, checked, onChange, ariaLabel, className = '' }: SwitchRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-sm text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue/70 ${className}`}
    >
      {label}
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent-blue' : 'bg-text-muted'}`}>
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
