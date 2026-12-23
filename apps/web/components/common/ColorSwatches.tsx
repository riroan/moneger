import { MdCheck } from 'react-icons/md';

interface ColorSwatchesProps {
  labelledBy: string;
  options: readonly { value: string; name: string }[];
  value: string;
  onChange: (value: string) => void;
  /** 한 줄에 몇 개 */
  columns: 4 | 6;
}

/** 색 고르기. 고른 색은 테두리와 체크로 보인다 — 흰 테두리만 두르면 라이트에서 안 보였다 */
export default function ColorSwatches({ labelledBy, options, value, onChange, columns }: ColorSwatchesProps) {
  return (
    <div role="group" aria-labelledby={labelledBy} className={`grid gap-2.5 ${columns === 4 ? 'grid-cols-4' : 'grid-cols-6'}`}>
      {options.map((color) => {
        const isPicked = value.toUpperCase() === color.value.toUpperCase();
        return (
          <button
            key={color.value}
            type="button"
            onClick={() => onChange(color.value)}
            aria-label={color.name}
            aria-pressed={isPicked}
            className={`flex h-11 items-center justify-center rounded-[10px] cursor-pointer ${
              isPicked ? 'ring-2 ring-text-primary ring-offset-2 ring-offset-bg-card' : ''
            }`}
            style={{ backgroundColor: color.value }}
          >
            {isPicked && <MdCheck aria-hidden className="text-xl text-white drop-shadow-[0_0_2px_rgb(0_0_0/0.8)]" />}
          </button>
        );
      })}
    </div>
  );
}
