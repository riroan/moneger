import type { ComponentType, CSSProperties } from 'react';

interface IconPickerProps {
  labelledBy: string;
  options: readonly { id: string; label: string; icon: ComponentType<{ className?: string; style?: CSSProperties }> }[];
  value: string;
  onChange: (id: string) => void;
  /** 고른 아이콘을 이 색으로 — 같이 고르는 색을 미리 보여 준다 */
  color?: string;
  /** 칸 나누기 클래스 */
  className?: string;
}

/** 아이콘 고르기. 고른 칸은 어디서나 파란 테두리 하나로 — 전에는 시트마다 그라디언트·꽉 찬 파랑·고리로 달랐다 */
export default function IconPicker({ labelledBy, options, value, onChange, color, className = 'grid-cols-4' }: IconPickerProps) {
  return (
    <div role="group" aria-labelledby={labelledBy} className={`grid gap-2 ${className}`}>
      {options.map(({ id, label, icon: Icon }) => {
        const isPicked = value === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-label={label}
            aria-pressed={isPicked}
            className={`flex h-11 items-center justify-center rounded-[10px] text-text-secondary transition-colors cursor-pointer ${
              isPicked ? 'bg-accent-blue/15 ring-2 ring-accent-blue' : 'bg-bg-secondary hover:bg-bg-card-hover'
            }`}
          >
            <Icon className={`text-xl ${isPicked && !color ? 'text-accent-blue' : ''}`} style={isPicked && color ? { color } : undefined} />
          </button>
        );
      })}
    </div>
  );
}
