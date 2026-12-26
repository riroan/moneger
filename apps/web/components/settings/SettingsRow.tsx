import type { IconType } from 'react-icons';
import { MdChevronRight } from 'react-icons/md';
import { IconTile } from '@/components/common';

interface SettingsRowProps {
  title: string;
  sub?: string;
  /** 없으면 이름만 있는 줄 */
  value?: string;
  isUnset?: boolean;
  icon?: IconType;
  color?: string | null;
  onClick: () => void;
}

/** 누르면 고치는 한 줄: (아이콘) 이름 … 값 › — 줄마다 '설정 →'를 되풀이하지 않는다. */
export default function SettingsRow({ title, sub, value, isUnset = false, icon, color, onClick }: SettingsRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-bg-card-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-blue cursor-pointer"
    >
      {icon && <IconTile icon={icon} color={color} />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-text-primary [overflow-wrap:anywhere] lg:text-base">{title}</span>
        {sub && <span className="mt-0.5 block text-xs text-text-muted lg:text-sm">{sub}</span>}
      </span>
      {value && (
        <span
          className={`shrink-0 whitespace-nowrap tabular-nums ${
            isUnset ? 'text-sm text-text-muted' : 'text-sm font-semibold text-text-primary lg:text-base'
          }`}
        >
          {value}
        </span>
      )}
      <MdChevronRight aria-hidden className="-mx-1 shrink-0 text-xl text-text-muted" />
    </button>
  );
}
